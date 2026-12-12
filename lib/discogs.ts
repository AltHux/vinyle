import { db, slugify, uniqueSlug } from './db';
import { caaFront, findReleaseGroup, startCoverWorker } from './coverart';

// Import albumów (masterów) i ich wydań winylowych z Discogs API.
// Limit API dla zalogowanych to 60 zapytań na minutę, więc import idzie w tle, krok po kroku.

const API = process.env.DISCOGS_API ?? 'https://api.discogs.com';
const DELAY_MS = Number(process.env.DISCOGS_DELAY_MS ?? 1100);
const MAX_VERSIONS = 100;

export const DISCOGS_GENRES = [
  'Rock', 'Electronic', 'Pop', 'Jazz', 'Funk / Soul', 'Hip Hop', 'Classical', 'Reggae',
  'Stage & Screen', 'Blues', 'Folk, World, & Country', 'Latin',
];

// Gatunki z Discogs na gatunki w Vinyle; Metal i Punk to w Discogs style rocka
const GENRE_MAP: Record<string, [string, string]> = {
  Rock: ['rock', 'Rock'],
  Electronic: ['elektronika', 'Elektronika'],
  Pop: ['pop', 'Pop'],
  Jazz: ['jazz', 'Jazz'],
  'Funk / Soul': ['soul-funk', 'Soul i funk'],
  'Hip Hop': ['hip-hop', 'Hip-hop'],
  Classical: ['klasyczna', 'Muzyka klasyczna'],
  Reggae: ['reggae', 'Reggae'],
  'Stage & Screen': ['filmowa', 'Muzyka filmowa'],
  Blues: ['blues', 'Blues'],
  'Folk, World, & Country': ['folk', 'Folk i country'],
  Latin: ['latin', 'Muzyka latynoska'],
};
const STYLE_MAP: [RegExp, [string, string]][] = [
  [/metal/i, ['metal', 'Metal']],
  [/punk|hardcore|new wave/i, ['punk', 'Punk i post-punk']],
];

export type ImportParams = (
  | { mode: 'search'; genre?: string; style?: string; country?: string; yearFrom?: number; yearTo?: number; limit: number }
  // Po kolei każdy gatunek z DISCOGS_GENRES, do `limit` nowych płyt w każdym
  | { mode: 'all'; country?: string; yearFrom?: number; yearTo?: number; limit: number }
  | { mode: 'ids'; ids: number[] }
) & {
  // Dodaje tylko płyty, które mają przednią okładkę w Cover Art Archive (sprawdzane przed zapisem)
  onlyWithCover?: boolean;
};

export type Master = {
  id: number | null;
  title: string;
  year?: number;
  artists?: { name: string }[];
  genres?: string[];
  styles?: string[];
  tracklist?: { position?: string; title: string; type_?: string }[];
  notes?: string;
};
type Version = {
  id: number;
  title?: string;
  format?: string;
  label?: string;
  country?: string;
  released?: string;
  catno?: string;
  major_formats?: string[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Importy w tle (adminowy i z kolekcji użytkowników) dzielą jeden limit tokena serwera,
// więc ustawiają się w jednej kolejce: jedno zapytanie co DELAY_MS, niezależnie od liczby importów
const gate = globalThis as unknown as { __discogsNextSlot?: number };
async function backgroundSlot() {
  const now = Date.now();
  const slot = Math.max(now, gate.__discogsNextSlot ?? 0);
  gate.__discogsNextSlot = slot + DELAY_MS;
  await sleep(slot - now);
}

/** `background`: zapytanie z importu w tle, czeka na swoją kolej we wspólnej kolejce. */
export async function api<T>(path: string, attempt = 0, background = false): Promise<T> {
  const token = process.env.DISCOGS_TOKEN?.trim();
  if (!token) throw new Error('Brak zmiennej DISCOGS_TOKEN na serwerze.');
  await (background ? backgroundSlot() : sleep(DELAY_MS));
  let res: Response;
  try {
    res = await fetch(API + path, {
      headers: { Authorization: `Discogs token=${token}`, 'User-Agent': 'VinyleApp/1.0 +https://mojevinyle.pl' },
    });
  } catch (e) {
    const cause = (e as { cause?: { message?: string } }).cause?.message;
    throw new Error(`Brak połączenia z Discogs: ${cause ?? (e as Error).message}`);
  }
  if (res.status === 429 && attempt < 3) {
    await sleep(60_000);
    return api(path, attempt + 1, background);
  }
  if (res.status === 401) throw new Error('Discogs odrzucił token (401). Sprawdź DISCOGS_TOKEN.');
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw Object.assign(new Error(`Discogs ${res.status} dla ${path}${body ? `: ${body}` : ''}`), { status: res.status });
  }
  return res.json() as Promise<T>;
}

/** Nazwy wykonawców w Discogs mają dopiski „(2)” dla rozróżnienia imienników. */
export const cleanArtist = (n: string) => n.replace(/\s\(\d+\)$/, '').replace(/^(.+), The$/, 'The $1').trim();

/** Wyciąga ID masterów z wklejonego tekstu: linki discogs.com/master/123 lub same liczby. */
export function parseMasterIds(text: string): number[] {
  const ids = new Set<number>();
  for (const m of text.matchAll(/master\/(\d+)|^\s*(\d+)\s*$/gim)) ids.add(Number(m[1] ?? m[2]));
  return [...ids];
}

function log(jobId: number, line: string) {
  db.prepare("UPDATE import_jobs SET log = substr(log || ? || char(10), -20000) WHERE id = ?").run(line, jobId);
}

export function genreIds(master: Master) {
  const pairs = new Map<string, string>();
  for (const g of master.genres ?? []) {
    const m = GENRE_MAP[g] ?? [slugify(g), g];
    pairs.set(m[0], m[1]);
  }
  for (const s of master.styles ?? []) for (const [re, m] of STYLE_MAP) if (re.test(s)) pairs.set(m[0], m[1]);
  const find = db.prepare('SELECT id FROM genres WHERE slug = ?');
  const ins = db.prepare('INSERT INTO genres (name, slug) VALUES (?, ?)');
  return [...pairs].map(([slug, name]) => {
    const row = find.get(slug) as { id: number } | undefined;
    return row?.id ?? Number(ins.run(name, slug).lastInsertRowid);
  });
}

/**
 * `keepSameCatno`: zapisuje wydania także wtedy, gdy album ma już wydanie z tym samym numerem katalogowym.
 * Skaner tak dodaje konkretne zeskanowane wydanie (np. limitowany kolorowy winyl ma często ten sam numer co czarny).
 */
function saveMaster(master: Master, versions: Version[], userId: number, keepSameCatno = false) {
  const artistName = cleanArtist(master.artists?.[0]?.name ?? 'Nieznany wykonawca');
  const vinyl = versions.filter((v) => !v.major_formats || v.major_formats.includes('Vinyl'));

  return db.transaction(() => {
    const artist = db.prepare('SELECT id FROM artists WHERE name = ?').get(artistName) as { id: number } | undefined;
    const artistId =
      artist?.id ??
      Number(db.prepare('INSERT INTO artists (name, slug) VALUES (?, ?)').run(artistName, uniqueSlug('artists', artistName)).lastInsertRowid);

    // Ten sam album mógł trafić do bazy ręcznie lub z danych startowych: dopinamy go zamiast dublować
    let album = db
      .prepare('SELECT id FROM albums WHERE discogs_master_id = ? OR (artist_id = ? AND title = ? COLLATE NOCASE)')
      .get(master.id, artistId, master.title) as { id: number } | undefined;
    let created = false;
    if (album) {
      db.prepare('UPDATE albums SET discogs_master_id = COALESCE(?, discogs_master_id), year = COALESCE(year, ?) WHERE id = ?')
        .run(master.id, master.year || null, album.id);
    } else {
      const id = Number(
        db.prepare('INSERT INTO albums (title, slug, artist_id, year, discogs_master_id, created_by) VALUES (?, ?, ?, ?, ?, ?)')
          .run(master.title, uniqueSlug('albums', `${artistName} ${master.title}`), artistId, master.year || null, master.id, userId)
          .lastInsertRowid,
      );
      album = { id };
      created = true;
    }

    const insAG = db.prepare('INSERT OR IGNORE INTO album_genres (album_id, genre_id) VALUES (?, ?)');
    for (const g of genreIds(master)) insAG.run(album.id, g);

    const hasTracks = db.prepare('SELECT 1 FROM tracks WHERE album_id = ?').get(album.id);
    if (!hasTracks) {
      const insT = db.prepare('INSERT INTO tracks (album_id, position, title, sort) VALUES (?, ?, ?, ?)');
      (master.tracklist ?? [])
        .filter((t) => (t.type_ ?? 'track') === 'track')
        .forEach((t, i) => insT.run(album!.id, t.position || null, t.title, i));
    }

    const existingCat = new Set(
      (db.prepare('SELECT catalog_no FROM releases WHERE album_id = ? AND catalog_no IS NOT NULL').all(album.id) as { catalog_no: string }[])
        .map((r) => r.catalog_no.replace(/\s/g, '').toLowerCase()),
    );
    const insR = db.prepare(
      `INSERT OR IGNORE INTO releases (album_id, label, catalog_no, country, year, format, discogs_release_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    let releases = 0;
    // Wydania dodane wcześniej z kolekcji użytkownika nie mają kraju: uzupełniamy go z listy wersji
    const fillCountry = db.prepare('UPDATE releases SET country = COALESCE(country, ?) WHERE discogs_release_id = ?');
    for (const v of vinyl) {
      if (v.country) fillCountry.run(v.country, v.id);
      const catno = v.catno && v.catno !== 'none' ? v.catno : null;
      if (catno && !keepSameCatno && existingCat.has(catno.replace(/\s/g, '').toLowerCase())) continue;
      const year = parseInt(v.released ?? '', 10) || null;
      releases += insR.run(album.id, v.label ?? null, catno, v.country ?? null, year, v.format ?? null, v.id, userId).changes;
    }
    return { created, releases, albumId: album.id };
  })();
}

/**
 * Pobiera mastera z wydaniami winylowymi i zapisuje w katalogu (dopisuje brakujące wydania, tracklistę, gatunki).
 * `onlyWithCover`: najpierw szuka okładki w Cover Art Archive; bez niej nic nie zapisuje i zwraca `noCover`.
 */
export async function fetchAndSaveMaster(masterId: number, userId: number, opts: { onlyWithCover?: boolean } = {}) {
  const master = await api<Master>(`/masters/${masterId}`, 0, true);
  let cover: { rg: string; url: string } | null = null;
  if (opts.onlyWithCover) {
    const rg = await findReleaseGroup({ discogsMasterId: masterId, title: master.title, artist: cleanArtist(master.artists?.[0]?.name ?? '') });
    const url = rg ? await caaFront(rg) : null;
    if (!rg || !url) {
      db.prepare('INSERT OR IGNORE INTO import_skips (discogs_master_id) VALUES (?)').run(masterId);
      return { master, created: false, releases: 0, albumId: null, noCover: true };
    }
    cover = { rg, url };
  }
  const versions = await api<{ versions: Version[] }>(
    `/masters/${masterId}/versions?format=Vinyl&sort=released&sort_order=asc&per_page=${MAX_VERSIONS}`,
    0,
    true,
  );
  const saved = saveMaster(master, versions.versions ?? [], userId);
  if (cover) {
    // Okładka już sprawdzona; okładki konkretnych wydań dociągnie potem sprawdzanie w tle
    db.prepare(
      `UPDATE albums SET mb_release_group = ?, cover_url = COALESCE(cover_url, ?), cover_checked_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    ).run(cover.rg, cover.url, saved.albumId);
  }
  return { master, ...saved, noCover: false };
}

async function importMaster(jobId: number, masterId: number, userId: number, onlyWithCover: boolean) {
  const { master, created, releases, noCover } = await fetchAndSaveMaster(masterId, userId, { onlyWithCover });
  const name = `${cleanArtist(master.artists?.[0]?.name ?? '?')} – ${master.title}`;
  log(jobId, noCover ? `- ${name} (brak okładki w Cover Art Archive, pominięta)` : `${created ? '+' : '~'} ${name} (${releases} wydań)`);
  return created;
}

async function* searchMasters(p: Omit<Extract<ImportParams, { mode: 'search' }>, 'mode'>) {
  const q = new URLSearchParams({ type: 'master', format: 'Vinyl', per_page: '100', sort: 'have', sort_order: 'desc' });
  if (p.genre) q.set('genre', p.genre);
  if (p.style) q.set('style', p.style);
  if (p.country) q.set('country', p.country);
  if (p.yearFrom || p.yearTo) q.set('year', `${p.yearFrom ?? 1900}-${p.yearTo ?? new Date().getFullYear()}`);
  for (let page = 1; ; page++) {
    q.set('page', String(page));
    const res = await api<{ results: { id: number; type: string }[]; pagination: { pages: number } }>(`/database/search?${q}`, 0, true);
    for (const r of res.results) if (r.type === 'master') yield r.id;
    if (page >= res.pagination.pages) return;
  }
}

const stopRequested = new Set<number>();
export function stopImport(jobId: number) {
  stopRequested.add(jobId);
}

/** Uruchamia import w tle i od razu zwraca ID zadania. */
export function startImport(params: ImportParams, userId: number) {
  const running = db.prepare("SELECT id FROM import_jobs WHERE status = 'running'").get();
  if (running) throw new Error('Inny import jeszcze trwa. Poczekaj, aż się skończy, albo go zatrzymaj.');
  if (!process.env.DISCOGS_TOKEN) throw new Error('Brak zmiennej DISCOGS_TOKEN na serwerze. Dodaj ją w ustawieniach Render.');
  const total = params.mode === 'ids' ? params.ids.length : params.mode === 'all' ? params.limit * DISCOGS_GENRES.length : params.limit;
  const jobId = Number(
    db.prepare('INSERT INTO import_jobs (params, total, created_by) VALUES (?, ?, ?)').run(JSON.stringify(params), total, userId).lastInsertRowid,
  );

  void (async () => {
    const seen = new Set<number>();
    const known = db.prepare('SELECT 1 FROM albums WHERE discogs_master_id = ?');
    // Mastery już sprawdzone i bez okładki (także płyty usunięte wcześniej za brak okładki)
    const noCover = db.prepare('SELECT 1 FROM import_skips WHERE discogs_master_id = ?');
    let skippedNoCover = 0;
    const bump = (col: 'imported' | 'skipped') => db.prepare(`UPDATE import_jobs SET ${col} = ${col} + 1 WHERE id = ?`).run(jobId);
    const stopped = () => {
      if (!stopRequested.has(jobId)) return false;
      db.prepare("UPDATE import_jobs SET status = 'stopped', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(jobId);
      return true;
    };
    // Importuje płyty z listy lub wyszukiwania, aż przybędzie `limit` nowych; zwraca false po zatrzymaniu
    const run = async (ids: Iterable<number> | AsyncIterable<number>, limit: number, skipKnown: boolean) => {
      let added = 0;
      for await (const id of ids) {
        if (stopped()) return false;
        if (seen.has(id)) continue;
        seen.add(id);
        // W wyszukiwaniu pomijamy płyty, które już są, żeby limit dotyczył nowych
        if (skipKnown && known.get(id)) continue;
        if (params.onlyWithCover && noCover.get(id)) {
          if (++skippedNoCover % 500 === 0) log(jobId, `… pominięto ${skippedNoCover} płyt znanych z braku okładki`);
          continue;
        }
        try {
          const created = await importMaster(jobId, id, userId, Boolean(params.onlyWithCover));
          bump(created ? 'imported' : 'skipped');
          if (created) added++;
        } catch (e) {
          if (e instanceof Error && /token|DISCOGS_TOKEN/.test(e.message)) throw e;
          log(jobId, `! master ${id}: ${(e as Error).message}`);
          bump('skipped');
        }
        if (added >= limit) break;
      }
      return true;
    };
    try {
      if (params.mode === 'ids') {
        if (!(await run(params.ids, Infinity, false))) return;
      } else if (params.mode === 'search') {
        if (!(await run(searchMasters(params), params.limit, true))) return;
      } else {
        for (const genre of DISCOGS_GENRES) {
          log(jobId, `== ${genre}`);
          if (!(await run(searchMasters({ ...params, genre }), params.limit, true))) return;
        }
      }
      db.prepare("UPDATE import_jobs SET status = 'done', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(jobId);
    } catch (e) {
      log(jobId, `! ${(e as Error).message}`);
      db.prepare("UPDATE import_jobs SET status = 'failed', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(jobId);
    } finally {
      stopRequested.delete(jobId);
      // Nowe albumy dostają okładki z Cover Art Archive
      startCoverWorker();
    }
  })();
  return jobId;
}

// ---------- Wyszukiwanie po kodzie kreskowym (aplikacja sklepu) ----------

/** Kod z czytnika lub wpisany ręcznie → EAN-13 (UPC-A dostaje zero z przodu) albo EAN-8; null przy złym kodzie. */
export function normalizeBarcode(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.length === 12) return `0${d}`;
  if (d.length === 13 || d.length === 8) return d;
  return null;
}

type SearchRelease = { id: number; type: string; master_id?: number; format?: string[] };
export type FullRelease = {
  id: number;
  title: string;
  master_id?: number;
  artists?: { name: string }[];
  year?: number;
  country?: string;
  genres?: string[];
  styles?: string[];
  tracklist?: Master['tracklist'];
  labels?: { name: string; catno?: string }[];
  formats?: { name: string; descriptions?: string[]; text?: string }[];
};

export type BarcodeHit = { albumId: number; releaseId: number | null; fromDiscogs: boolean };

const releaseByDiscogs = (id: number) =>
  db.prepare('SELECT id, album_id FROM releases WHERE discogs_release_id = ?').get(id) as { id: number; album_id: number } | undefined;

/**
 * Szuka płyty po kodzie kreskowym: najpierw w katalogu Vinyle, potem w Discogs.
 * Płytę znalezioną w Discogs od razu importuje do katalogu (album ze wszystkimi wydaniami winylowymi).
 */
export async function findByBarcode(code: string, userId: number): Promise<BarcodeHit | null> {
  const local = db.prepare('SELECT id, album_id FROM releases WHERE barcode = ? LIMIT 1').get(code) as
    | { id: number; album_id: number }
    | undefined;
  if (local) return { albumId: local.album_id, releaseId: local.id, fromDiscogs: false };

  // Discogs zapisuje kody różnie (ze spacjami, UPC bez zera z przodu), więc próbujemy obu wariantów
  let hits: SearchRelease[] = [];
  for (const v of code.length === 13 && code.startsWith('0') ? [code, code.slice(1)] : [code]) {
    const q = new URLSearchParams({ barcode: v, type: 'release', per_page: '25' });
    hits = (await api<{ results: SearchRelease[] }>(`/database/search?${q}`)).results.filter((r) => r.type === 'release');
    if (hits.length) break;
  }
  if (hits.length === 0) return null;
  const hit = hits.find((h) => h.format?.includes('Vinyl')) ?? hits[0];

  let rel = releaseByDiscogs(hit.id);
  if (!rel && hit.master_id && !db.prepare('SELECT 1 FROM albums WHERE discogs_master_id = ?').get(hit.master_id)) {
    const master = await api<Master>(`/masters/${hit.master_id}`);
    const versions = await api<{ versions: Version[] }>(
      `/masters/${hit.master_id}/versions?format=Vinyl&sort=released&sort_order=asc&per_page=${MAX_VERSIONS}`,
    );
    saveMaster(master, versions.versions ?? [], userId);
    rel = releaseByDiscogs(hit.id);
  }
  let albumId = rel?.album_id;
  if (!rel) {
    // Wydania nie ma wśród wersji mastera (albo płyta nie ma mastera): dodajemy je z pełnych danych wydania
    const full = await api<FullRelease>(`/releases/${hit.id}`);
    const label = full.labels?.[0];
    const version: Version = {
      id: full.id,
      label: label?.name,
      catno: label?.catno,
      country: full.country,
      released: full.year ? String(full.year) : undefined,
      format: full.formats?.flatMap((f) => [f.name, ...(f.descriptions ?? [])]).join(', '),
      major_formats: full.formats?.map((f) => f.name),
    };
    const master: Master = {
      id: full.master_id ?? null,
      title: full.title,
      year: full.year,
      artists: full.artists,
      genres: full.genres,
      styles: full.styles,
      tracklist: full.tracklist,
    };
    // Ręcznie wpisane wydanie z tym samym numerem (bez Discogs) dopinamy niżej zamiast dublować
    const artistName = cleanArtist(full.artists?.[0]?.name ?? 'Nieznany wykonawca');
    const manual = version.catno
      ? db
          .prepare(
            `SELECT r.id FROM releases r JOIN albums a ON a.id = r.album_id JOIN artists ar ON ar.id = a.artist_id
             WHERE ((? IS NOT NULL AND a.discogs_master_id = ?) OR (ar.name = ? AND a.title = ? COLLATE NOCASE))
               AND replace(lower(r.catalog_no), ' ', '') = ? AND r.discogs_release_id IS NULL`,
          )
          .get(full.master_id ?? null, full.master_id ?? null, artistName, full.title, version.catno.replace(/\s/g, '').toLowerCase())
      : undefined;
    saveMaster(master, [{ ...version, major_formats: undefined }], userId, !manual);
    rel = releaseByDiscogs(hit.id);
    if (!rel) {
      // To samo wydanie było już wpisane ręcznie (ten sam numer katalogowy): dopinamy do niego Discogs
      const album = db
        .prepare(
          `SELECT a.id FROM albums a JOIN artists ar ON ar.id = a.artist_id
           WHERE (? IS NOT NULL AND a.discogs_master_id = ?) OR (ar.name = ? AND a.title = ? COLLATE NOCASE)`,
        )
        .get(full.master_id ?? null, full.master_id ?? null, artistName, full.title) as { id: number } | undefined;
      albumId = album?.id;
      if (album && version.catno) {
        const same = db
          .prepare("SELECT id FROM releases WHERE album_id = ? AND replace(lower(catalog_no), ' ', '') = ? AND discogs_release_id IS NULL")
          .get(album.id, version.catno.replace(/\s/g, '').toLowerCase()) as { id: number } | undefined;
        if (same) {
          db.prepare('UPDATE releases SET discogs_release_id = ? WHERE id = ?').run(full.id, same.id);
          rel = { id: same.id, album_id: album.id };
        }
      }
    }
  }
  startCoverWorker();
  if (rel) {
    db.prepare('UPDATE releases SET barcode = COALESCE(barcode, ?) WHERE id = ?').run(code, rel.id);
    return { albumId: rel.album_id, releaseId: rel.id, fromDiscogs: true };
  }
  return albumId ? { albumId, releaseId: null, fromDiscogs: true } : null;
}
