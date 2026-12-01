import { db } from './db';

// Wycena kolekcji: ile są warte płyty, które użytkownik oznaczył jako „Mam”.
// Źródło: oferty zweryfikowanych sklepów w Vinyle. Cen z Discogs nie używamy: regulamin API Discogs zalicza ceny
// i statystyki marketplace do „Restricted Data”, których nie wolno używać komercyjnie (bez pisemnej zgody Discogs).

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

// ---------- Wycena ----------

export type Source = { name: string; value: number; detail: string; url?: string };
export type ItemValue = Item & { sources: Source[]; estimate: number | null; low: number | null; high: number | null };

/** Wycena pozycji z ofert sklepów w Vinyle. */
export function valueItem(item: Item): ItemValue {
  const sources: Source[] = [];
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
  const vals = shops.prices;
  return {
    ...item,
    sources,
    estimate: sources[0]?.value ?? null,
    low: vals.length ? Math.min(...vals) : null,
    high: vals.length ? Math.max(...vals) : null,
  };
}

export function valuation(userId: number) {
  const items = collectionItems(userId).map(valueItem);
  const priced = items.filter((i) => i.estimate != null);
  const sum = (k: 'estimate' | 'low' | 'high') => priced.reduce((s, i) => s + (i[k] ?? 0), 0);
  const result = {
    items,
    total: sum('estimate'),
    low: sum('low'),
    high: sum('high'),
    priced: priced.length,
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
