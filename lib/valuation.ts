import { db } from './db';
import { api } from './discogs';

// Wycena kolekcji: ile są warte płyty, które użytkownik oznaczył jako „Mam”.
// Źródła: oferty zweryfikowanych sklepów w Vinyle (z bazy) oraz rynek Discogs (oficjalne API, ten sam DISCOGS_TOKEN co import).
// Ceny z Discogs i kurs euro z NBP trzymamy w price_cache, a odświeża je zadanie w tle; strona liczy wycenę tylko z bazy.

const DISCOGS_TTL_DAYS = 7;
const RATE_TTL_DAYS = 1;
/** Ile wydań albumu sprawdzić na Discogs, gdy użytkownik nie wskazał swojego pressingu. */
const ALBUM_SAMPLE = 3;

export type Item = {
  album_id: number;
  title: string;
  slug: string;
  cover_url: string | null;
  artist: string;
  release_id: number | null;
  discogs_release_id: number | null;
  release: string | null;
};

type Cached<T> = { data: T; fetched_at: string };
type Stats = { lowest: number | null; currency: string | null; for_sale: number };
/** Sugerowane ceny Discogs dla stanów płyty (na podstawie historii sprzedaży); null, gdy niedostępne. */
type Suggestions = Record<string, { value: number; currency: string }> | null;

function cacheGet<T>(key: string, ttlDays?: number): Cached<T> | null {
  const row = db
    .prepare(`SELECT data, fetched_at FROM price_cache WHERE key = ? ${ttlDays ? `AND fetched_at > datetime('now', ?)` : ''}`)
    .get(...(ttlDays ? [key, `-${ttlDays} days`] : [key])) as { data: string; fetched_at: string } | undefined;
  return row ? { data: JSON.parse(row.data) as T, fetched_at: row.fetched_at } : null;
}
function cacheSet(key: string, data: unknown) {
  db.prepare(
    `INSERT INTO price_cache (key, data, fetched_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT (key) DO UPDATE SET data = excluded.data, fetched_at = CURRENT_TIMESTAMP`,
  ).run(key, JSON.stringify(data));
}

// ---------- Kolekcja ----------

/** Pozycje do wyceny: każde wskazane wydanie osobno, a album „Mam” bez wskazanego wydania jako jedna pozycja. */
export function collectionItems(userId: number): Item[] {
  return db
    .prepare(
      `SELECT a.id album_id, a.title, a.slug, COALESCE(r.cover_url, a.cover_url) cover_url, ar.name artist,
              r.id release_id, r.discogs_release_id,
              NULLIF(TRIM(COALESCE(r.label, '') || COALESCE(' ' || r.catalog_no, '') || COALESCE(' (' || r.year || ')', '')), '') release
         FROM user_releases ur JOIN releases r ON r.id = ur.release_id JOIN albums a ON a.id = r.album_id JOIN artists ar ON ar.id = a.artist_id
        WHERE ur.user_id = ? AND ur.status = 'mam'
       UNION ALL
       SELECT a.id, a.title, a.slug, a.cover_url, ar.name, NULL, NULL, NULL
         FROM shelf s JOIN albums a ON a.id = s.album_id JOIN artists ar ON ar.id = a.artist_id
        WHERE s.user_id = ? AND s.status = 'mam'
          AND NOT EXISTS (SELECT 1 FROM user_releases ur JOIN releases r ON r.id = ur.release_id
                           WHERE ur.user_id = s.user_id AND ur.status = 'mam' AND r.album_id = s.album_id)
       ORDER BY 5 COLLATE NOCASE, 2 COLLATE NOCASE`,
    )
    .all(userId, userId) as Item[];
}

/** Wydania albumu z Discogs, które sprawdzamy, gdy nie wiadomo, który pressing ma użytkownik (najnowsze najpierw). */
function albumSample(albumId: number) {
  return (
    db
      .prepare(
        `SELECT discogs_release_id id FROM releases WHERE album_id = ? AND discogs_release_id IS NOT NULL
         ORDER BY year IS NULL, year DESC, id DESC LIMIT ${ALBUM_SAMPLE}`,
      )
      .all(albumId) as { id: number }[]
  ).map((r) => r.id);
}

// ---------- Sklepy w Vinyle ----------

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** Ceny (w groszach) z ofert zweryfikowanych sklepów: najpierw to samo wydanie, a gdy go nie ma, dowolne wydanie albumu. */
function shopPrices(albumId: number, releaseId: number | null) {
  const rows = db
    .prepare(
      `SELECT i.price, i.release_id FROM shop_items i JOIN shops s ON s.id = i.shop_id
        WHERE i.album_id = ? AND i.quantity > 0 AND s.status = 'approved'`,
    )
    .all(albumId) as { price: number; release_id: number | null }[];
  const exact = releaseId ? rows.filter((r) => r.release_id === releaseId) : [];
  const used = exact.length ? exact : rows;
  return { prices: used.map((r) => r.price), exact: exact.length > 0 };
}

// ---------- Discogs i kurs NBP ----------

/** Kurs średni NBP (tabela A) dla waluty; ostatni zapisany, jeśli dzisiejszego nie da się pobrać. */
function rate(currency: string): number | null {
  if (currency === 'PLN') return 1;
  return cacheGet<number>(`nbp:${currency}`)?.data ?? null;
}
async function refreshRate(currency: string) {
  if (currency === 'PLN' || cacheGet(`nbp:${currency}`, RATE_TTL_DAYS)) return;
  const res = await fetch(`${process.env.NBP_API ?? 'https://api.nbp.pl'}/api/exchangerates/rates/a/${currency.toLowerCase()}/?format=json`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`NBP ${res.status} dla ${currency}`);
  const body = (await res.json()) as { rates: { mid: number }[] };
  cacheSet(`nbp:${currency}`, body.rates[0].mid);
}

/** Kwota w obcej walucie → grosze; null, gdy brak kursu. */
function toGrosze(value: number, currency: string) {
  const r = rate(currency);
  return r == null ? null : Math.round(value * r * 100);
}

// Discogs nie podaje cen w złotych (PLN to dla API „nieprawidłowa waluta”), więc pytamy w euro i przeliczamy kursem NBP
const DISCOGS_CURRENCY = 'EUR';
const SUGGEST_GRADE = 'Very Good Plus (VG+)';

async function refreshDiscogsRelease(id: number) {
  if (!cacheGet(`discogs:stats:${id}`, DISCOGS_TTL_DAYS)) {
    const s = await api<{ num_for_sale?: number; lowest_price?: { value: number; currency: string } | null }>(
      `/marketplace/stats/${id}?curr_abbr=${DISCOGS_CURRENCY}`,
    );
    cacheSet(`discogs:stats:${id}`, {
      lowest: s.lowest_price?.value ?? null,
      currency: s.lowest_price?.currency ?? null,
      for_sale: s.num_for_sale ?? 0,
    } satisfies Stats);
  }
  // Sugerowane ceny wymagają uzupełnionych ustawień sprzedawcy na koncie właściciela tokena; bez nich Discogs zwraca błąd
  if (cacheGet('discogs:suggestions-off', 1) || cacheGet(`discogs:suggest:${id}`, DISCOGS_TTL_DAYS)) return;
  try {
    const sug = await api<Record<string, { value: number; currency: string }>>(`/marketplace/price_suggestions/${id}`);
    cacheSet(`discogs:suggest:${id}`, Object.keys(sug).length ? sug : null);
  } catch (e) {
    const msg = (e as Error).message;
    if (/seller settings|Discogs 40[13]/i.test(msg)) cacheSet('discogs:suggestions-off', msg.slice(0, 200));
    else cacheSet(`discogs:suggest:${id}`, null);
  }
}

// ---------- Wycena ----------

export type Source = { name: string; value: number; detail: string; url?: string };
export type ItemValue = Item & { sources: Source[]; estimate: number | null; low: number | null; high: number | null; missing: boolean };

const discogsUrl = (id: number) => `https://www.discogs.com/sell/release/${id}?ev=rb`;

/** Wycena pozycji z danych w bazie i w pamięci podręcznej (bez zapytań do API). */
export function valueItem(item: Item): ItemValue {
  const sources: Source[] = [];
  let missing = false;

  const shops = shopPrices(item.album_id, item.release_id);
  if (shops.prices.length) {
    const n = shops.prices.length;
    sources.push({
      name: 'Sklepy w Vinyle',
      value: median(shops.prices),
      detail: `${n === 1 ? '1 oferta' : `mediana z ${n} ofert`}${item.release_id && !shops.exact ? ', różne wydania' : ''}`,
      url: `/plyta/${item.slug}#sklepy`,
    });
  }

  const ids = item.discogs_release_id ? [item.discogs_release_id] : albumSample(item.album_id);
  const lows: number[] = [];
  let forSale = 0;
  for (const id of ids) {
    const st = cacheGet<Stats>(`discogs:stats:${id}`);
    if (!st) {
      missing = true;
      continue;
    }
    forSale += st.data.for_sale;
    const g = st.data.lowest != null && st.data.currency ? toGrosze(st.data.lowest, st.data.currency) : null;
    if (g != null) lows.push(g);
  }
  if (lows.length) {
    sources.push({
      name: 'Discogs: najtańsza oferta',
      value: item.discogs_release_id ? lows[0] : median(lows),
      detail: item.discogs_release_id
        ? `${forSale} na sprzedaż`
        : `mediana z ${lows.length} ${lows.length === 1 ? 'wydania' : 'wydań'}, ${forSale} na sprzedaż`,
      url: ids.length === 1 ? discogsUrl(ids[0]) : undefined,
    });
  }
  if (item.discogs_release_id) {
    const sug = cacheGet<Suggestions>(`discogs:suggest:${item.discogs_release_id}`)?.data?.[SUGGEST_GRADE];
    const g = sug ? toGrosze(sug.value, sug.currency) : null;
    if (g != null) sources.push({ name: 'Discogs: sugerowana cena', value: g, detail: 'stan VG+, z historii sprzedaży', url: discogsUrl(item.discogs_release_id) });
  }

  // Szacunek: cena sugerowana z historii sprzedaży, potem mediana ofert sklepów w Vinyle, na końcu najtańsza oferta na Discogs
  const pick = (n: string) => sources.find((s) => s.name === n)?.value;
  const estimate = pick('Discogs: sugerowana cena') ?? pick('Sklepy w Vinyle') ?? pick('Discogs: najtańsza oferta') ?? null;
  const vals = sources.map((s) => s.value);
  return {
    ...item,
    sources,
    estimate,
    low: vals.length ? Math.min(...vals) : null,
    high: vals.length ? Math.max(...vals) : null,
    missing,
  };
}

export function valuation(userId: number) {
  const items = collectionItems(userId).map(valueItem);
  const priced = items.filter((i) => i.estimate != null);
  const sum = (k: 'estimate' | 'low' | 'high') => priced.reduce((s, i) => s + (i[k] ?? 0), 0);
  const fetched = db
    .prepare("SELECT MAX(fetched_at) t FROM price_cache WHERE key LIKE 'discogs:stats:%'")
    .get() as { t: string | null };
  const result = {
    items,
    total: sum('estimate'),
    low: sum('low'),
    high: sum('high'),
    priced: priced.length,
    missing: items.filter((i) => i.missing).length,
    lastFetched: fetched.t,
  };
  saveSnapshot(userId, result);
  return result;
}

/**
 * Zapisuje dzisiejszą wartość kolekcji do historii (wykres na /statystyki).
 * Jedna migawka na dzień: każde przeliczenie tego dnia ją nadpisuje, więc zostaje ostatni stan dnia.
 * Pustej wyceny nie zapisujemy, chyba że kolekcja naprawdę jest pusta (np. po zdjęciu wszystkich płyt z półki).
 */
function saveSnapshot(userId: number, v: { total: number; low: number; high: number; priced: number; items: unknown[] }) {
  if (v.priced === 0 && v.items.length > 0) return;
  const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
  db.prepare(
    `INSERT INTO value_snapshots (user_id, day, total, low, high, priced, items) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day) DO UPDATE SET total = excluded.total, low = excluded.low, high = excluded.high,
       priced = excluded.priced, items = excluded.items`,
  ).run(userId, day, v.total, v.low, v.high, v.priced, v.items.length);
}

export type Snapshot = { day: string; total: number; low: number; high: number; priced: number; items: number };

export function valueHistory(userId: number): Snapshot[] {
  return db
    .prepare('SELECT day, total, low, high, priced, items FROM value_snapshots WHERE user_id = ? ORDER BY day')
    .all(userId) as Snapshot[];
}

// ---------- Odświeżanie w tle ----------

export type Job = { total: number; done: number; started: number; finished?: number; error?: string };
const g = globalThis as unknown as { __vinyleValuation?: { jobs: Map<number, Job>; queue: Promise<void> } };
const state = g.__vinyleValuation ?? (g.__vinyleValuation = { jobs: new Map(), queue: Promise.resolve() });

export function valuationJob(userId: number) {
  return state.jobs.get(userId);
}

/** Wydania z Discogs, których ceny trzeba (od)świeżyć dla kolekcji użytkownika. */
function staleReleases(userId: number, force: boolean) {
  const ids = new Set<number>();
  for (const it of collectionItems(userId)) {
    for (const id of it.discogs_release_id ? [it.discogs_release_id] : albumSample(it.album_id)) ids.add(id);
  }
  return [...ids].filter((id) => force || !cacheGet(`discogs:stats:${id}`, DISCOGS_TTL_DAYS));
}

/**
 * Pobiera brakujące ceny z Discogs w tle. Zadania różnych użytkowników idą po kolei,
 * żeby razem nie przekroczyć limitu Discogs (60 zapytań na minutę).
 */
export function startValuation(userId: number, force = false) {
  const current = state.jobs.get(userId);
  if (current && !current.finished) return current;
  if (!process.env.DISCOGS_TOKEN) {
    const job = { total: 0, done: 0, started: Date.now(), finished: Date.now(), error: 'Brak DISCOGS_TOKEN na serwerze: ceny z Discogs są niedostępne.' };
    state.jobs.set(userId, job);
    return job;
  }
  if (force) db.prepare("DELETE FROM price_cache WHERE key = 'discogs:suggestions-off'").run();
  const ids = staleReleases(userId, force);
  const job: Job = { total: ids.length, done: 0, started: Date.now() };
  state.jobs.set(userId, job);
  state.queue = state.queue.then(async () => {
    try {
      await refreshRate(DISCOGS_CURRENCY).catch(() => undefined);
      if (force) for (const id of ids) db.prepare('DELETE FROM price_cache WHERE key IN (?, ?)').run(`discogs:stats:${id}`, `discogs:suggest:${id}`);
      for (const id of ids) {
        try {
          await refreshDiscogsRelease(id);
        } catch (e) {
          const msg = (e as Error).message;
          if (/token/i.test(msg)) throw e;
          // Wydanie usunięte z Discogs albo chwilowy błąd: zapisujemy brak ceny, żeby nie blokować reszty
          if (/Discogs 404/.test(msg)) cacheSet(`discogs:stats:${id}`, { lowest: null, currency: null, for_sale: 0 } satisfies Stats);
        }
        job.done++;
      }
      // Sugerowane ceny bywają w walucie konta sprzedawcy (np. USD), więc dociągamy też te kursy
      const currencies = db
        .prepare(
          `SELECT DISTINCT json_extract(j.value, '$.currency') c FROM price_cache p, json_each(p.data) j
            WHERE p.key LIKE 'discogs:suggest:%' AND p.data != 'null'`,
        )
        .all() as { c: string | null }[];
      for (const { c } of currencies) if (c) await refreshRate(c).catch(() => undefined);
    } catch (e) {
      job.error = (e as Error).message;
    } finally {
      job.finished = Date.now();
      // Po pobraniu cen od razu zapisujemy migawkę wartości, nawet jeśli użytkownik zamknął stronę
      try {
        valuation(userId);
      } catch {
        // Migawka nie jest krytyczna
      }
    }
  });
  return job;
}

// ---------- Linki do wyszukiwania na innych serwisach ----------

/** Linki do wyników wyszukiwania (bez pobierania danych: OLX nie ma publicznego API, a Allegro wymaga kluczy aplikacji). */
export function searchLinks(artist: string, title: string) {
  const q = `${artist} ${title} winyl`;
  return [
    { name: 'Allegro', url: `https://allegro.pl/listing?string=${encodeURIComponent(q)}` },
    { name: 'OLX', url: `https://www.olx.pl/oferty/q-${encodeURIComponent(`${artist} ${title} winyl`.replace(/\s+/g, '-'))}/` },
    { name: 'Discogs', url: `https://www.discogs.com/search/?q=${encodeURIComponent(`${artist} ${title}`)}&type=all&format_exact=Vinyl` },
  ];
}
