import fs from 'node:fs';
import path from 'node:path';
import { db, DB_PATH } from './db';
import { isDiscogsImage } from './cover-url';
import { vinylColorFrom } from './editions';

// Okładki z Cover Art Archive (MusicBrainz + Internet Archive), które zastępują okładki z Discogs.
// Album łączymy z grupą wydań MusicBrainz najpierw po linku do mastera Discogs (MusicBrainz trzyma takie linki),
// a gdy go nie ma, przez wyszukiwanie po wykonawcy i tytule (tylko pewne trafienia).
// MusicBrainz pozwala na 1 zapytanie na sekundę i wymaga opisowego User-Agent, więc całość idzie w tle.

const MB = process.env.MUSICBRAINZ_API ?? 'https://musicbrainz.org/ws/2';
const CAA = process.env.COVERART_API ?? 'https://coverartarchive.org';
const DELAY_MS = Number(process.env.MUSICBRAINZ_DELAY_MS ?? 1100);
const UA = 'VinyleApp/1.0 ( https://mojevinyle.pl )';
/** Po ilu ms worker ponawia albumy, przy których MusicBrainz zwrócił błąd. */
const RETRY_FAILED_MS = Number(process.env.COVER_RETRY_MS ?? 15 * 60_000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Wspólna kolejka dla wszystkich zapytań do MusicBrainz i Cover Art Archive: jedno co DELAY_MS
const gate = globalThis as unknown as { __mbNextSlot?: number };
async function slot() {
  const now = Date.now();
  const at = Math.max(now, gate.__mbNextSlot ?? 0);
  gate.__mbNextSlot = at + DELAY_MS;
  await sleep(at - now);
}

/** GET z kolejką i ponowieniem przy 503 (przekroczony limit). Zwraca null przy 404. */
async function getJson<T>(url: string, attempt = 0): Promise<T | null> {
  await slot();
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 404) return null;
  if ((res.status === 503 || res.status === 429) && attempt < 3) {
    await sleep(5000 * (attempt + 1));
    return getJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return res.json() as Promise<T>;
}

const norm = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
const lucene = (s: string) => s.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');

type UrlLookup = { relations?: { 'target-type'?: string; release_group?: { id: string } }[] };
type RgSearch = {
  'release-groups'?: { id: string; score: number; title: string; 'primary-type'?: string; 'artist-credit'?: { name: string; artist: { name: string } }[] }[];
};

/** Grupa wydań MusicBrainz (MBID) dla albumu albo null. */
export async function findReleaseGroup(a: { discogsMasterId: number | null; title: string; artist: string }) {
  if (a.discogsMasterId) {
    const res = await getJson<UrlLookup>(
      `${MB}/url?resource=${encodeURIComponent(`https://www.discogs.com/master/${a.discogsMasterId}`)}&inc=release-group-rels&fmt=json`,
    );
    const rg = res?.relations?.find((r) => r.release_group)?.release_group?.id;
    if (rg) return rg;
  }
  const q = `releasegroup:"${lucene(a.title)}" AND artist:"${lucene(a.artist)}"`;
  const res = await getJson<RgSearch>(`${MB}/release-group?query=${encodeURIComponent(q)}&limit=5&fmt=json`);
  // Tylko pewne trafienia: ten sam tytuł i ten sam wykonawca (bez wielkości liter, akcentów i interpunkcji)
  const hit = res?.['release-groups']?.find(
    (g) =>
      g.score >= 90 &&
      norm(g.title) === norm(a.title) &&
      (g['artist-credit'] ?? []).some((c) => norm(c.name) === norm(a.artist) || norm(c.artist.name) === norm(a.artist)),
  );
  return hit?.id ?? null;
}

type CaaListing = { images?: { front: boolean; image: string; thumbnails?: Record<string, string> }[] };

/** Adres przedniej okładki (500 px) z Cover Art Archive albo null. */
export async function caaFront(releaseGroup: string) {
  const res = await getJson<CaaListing>(`${CAA}/release-group/${releaseGroup}`);
  const front = res?.images?.find((i) => i.front);
  if (!front) return null;
  const url = front.thumbnails?.['500'] ?? front.thumbnails?.large ?? front.image;
  return url.replace(/^http:\/\//, 'https://');
}

type AlbumRow = { id: number; title: string; artist: string; discogs_master_id: number | null; cover_url: string | null };

/** Sprawdza jeden album i zapisuje wynik: okładka z CAA, a gdy jej nie ma, okładka z Discogs znika (zostaje generowana). */
export async function checkAlbumCover(a: AlbumRow) {
  const rg = await findReleaseGroup({ discogsMasterId: a.discogs_master_id, title: a.title, artist: a.artist });
  const caa = rg ? await caaFront(rg) : null;
  // Okładkę wpisaną ręcznie (spoza Discogs) zostawiamy; CAA zastępuje tylko brakującą albo tę z Discogs
  const keep = a.cover_url && !isDiscogsImage(a.cover_url) ? a.cover_url : null;
  const cover = keep ?? caa;
  db.prepare('UPDATE albums SET mb_release_group = ?, cover_url = ?, cover_checked_at = CURRENT_TIMESTAMP WHERE id = ?').run(rg, cover, a.id);
  await checkAlbumReleases(a.id, rg);
  return { rg, caa };
}

type MbRelease = {
  id: string;
  disambiguation?: string;
  barcode?: string | null;
  'cover-art-archive'?: { front?: boolean };
  relations?: { url?: { resource?: string } }[];
};

/**
 * Łączy wydania albumu z wydaniami w MusicBrainz (po linku do wydania Discogs) i zapisuje okładkę
 * konkretnego wydania z CAA, opis wydania (np. „red vinyl”, „limited edition”) i kod kreskowy.
 * Jedno zapytanie na 100 wydań grupy; przy dużych grupach najwyżej 3 strony.
 */
export async function checkAlbumReleases(albumId: number, rg: string | null) {
  const ours = db.prepare('SELECT id, discogs_release_id, cover_url FROM releases WHERE album_id = ? AND discogs_release_id IS NOT NULL').all(albumId) as {
    id: number; discogs_release_id: number; cover_url: string | null;
  }[];
  if (rg && ours.length) {
    const byDiscogs = new Map<number, MbRelease>();
    for (let offset = 0; offset < 300; offset += 100) {
      const page = await getJson<{ releases?: MbRelease[]; 'release-count'?: number }>(
        `${MB}/release?release-group=${rg}&inc=url-rels&limit=100&offset=${offset}&fmt=json`,
      );
      for (const r of page?.releases ?? []) {
        for (const rel of r.relations ?? []) {
          const m = rel.url?.resource?.match(/discogs\.com\/release\/(\d+)/);
          if (m) byDiscogs.set(Number(m[1]), r);
        }
      }
      if (!page || offset + 100 >= (page['release-count'] ?? 0)) break;
    }
    const upd = db.prepare(
      `UPDATE releases SET mb_release = ?, mb_note = ?, cover_url = ?, barcode = COALESCE(barcode, ?),
         vinyl_color = COALESCE(vinyl_color, ?) WHERE id = ?`,
    );
    db.transaction(() => {
      for (const r of ours) {
        const mb = byDiscogs.get(r.discogs_release_id);
        const keep = r.cover_url && !isDiscogsImage(r.cover_url) ? r.cover_url : null;
        if (!mb) {
          if (r.cover_url !== keep) db.prepare('UPDATE releases SET cover_url = ? WHERE id = ?').run(keep, r.id);
          continue;
        }
        const front = mb['cover-art-archive']?.front ? `https://coverartarchive.org/release/${mb.id}/front-500` : null;
        const barcode = mb.barcode && /^\d{8,14}$/.test(mb.barcode) ? mb.barcode : null;
        upd.run(mb.id, mb.disambiguation || null, keep ?? front, barcode, vinylColorFrom(mb.disambiguation), r.id);
      }
    })();
  }
  db.prepare('UPDATE albums SET releases_checked_at = CURRENT_TIMESTAMP WHERE id = ?').run(albumId);
}

// ---------- Sprawdzanie całego katalogu w tle ----------

type WorkerState = { running: boolean; stop: boolean; checked: number; found: number; errors: number; lastError: string | null; startedAt: string | null };
const g = globalThis as unknown as { __coverWorker?: WorkerState };
const state = (): WorkerState =>
  (g.__coverWorker ??= { running: false, stop: false, checked: 0, found: 0, errors: 0, lastError: null, startedAt: null });

export function coverWorkerStatus() {
  const counts = db
    .prepare(
      `SELECT COUNT(*) total,
         SUM(cover_checked_at IS NOT NULL) checked,
         SUM(cover_url LIKE 'https://coverartarchive.org/%') caa,
         SUM(cover_url LIKE '%discogs.com/%') discogs,
         SUM(releases_checked_at IS NULL) releasesLeft,
         (SELECT COUNT(*) FROM releases WHERE cover_url LIKE 'https://coverartarchive.org/%') releaseCovers
       FROM albums`,
    )
    .get() as { total: number; checked: number | null; caa: number | null; discogs: number | null; releasesLeft: number | null; releaseCovers: number };
  return {
    ...state(), total: counts.total, done: counts.checked ?? 0, caa: counts.caa ?? 0, discogs: counts.discogs ?? 0,
    releasesLeft: counts.releasesLeft ?? 0, releaseCovers: counts.releaseCovers,
  };
}

export function stopCoverWorker() {
  if (state().running) state().stop = true;
}

/** Uruchamia sprawdzanie niesprawdzonych albumów (nic nie robi, gdy już trwa). Nowe płyty z importów też tu trafiają. */
export function startCoverWorker() {
  const s = state();
  if (s.running) return;
  Object.assign(s, { running: true, stop: false, checked: 0, found: 0, errors: 0, lastError: null, startedAt: new Date().toISOString() });
  const next = db.prepare(
    `SELECT a.id, a.title, ar.name artist, a.discogs_master_id, a.cover_url FROM albums a JOIN artists ar ON ar.id = a.artist_id
     WHERE a.cover_checked_at IS NULL
     -- najpierw płyty, które ludzie mają na półkach albo w sklepach
     ORDER BY (SELECT COUNT(*) FROM shelf s WHERE s.album_id = a.id) DESC, a.id LIMIT 50`,
  );
  // Albumy sprawdzone wcześniej (przed okładkami wydań): dociągamy już tylko wydania
  const nextReleases = db.prepare(
    `SELECT id, mb_release_group FROM albums WHERE cover_checked_at IS NOT NULL AND releases_checked_at IS NULL ORDER BY id LIMIT 50`,
  );
  void (async () => {
    let failures = 0;
    // Albumy, przy których był błąd, pomijamy do końca tego przebiegu (zostają niesprawdzone na następny)
    const failed = new Set<number>();
    try {
      for (;;) {
        if (s.stop) break;
        const todoA = next.all() as AlbumRow[];
        const a = todoA.find((r) => !failed.has(r.id));
        const todoB = a ? [] : (nextReleases.all() as { id: number; mb_release_group: string | null }[]);
        const b = todoB.find((r) => !failed.has(r.id));
        if (!a && !b) {
          // Zostały tylko albumy z błędem (np. chwilowe 503 z MusicBrainz): po przerwie próbujemy ponownie,
          // zamiast kończyć i zostawiać je bez okładki do następnego importu albo restartu serwera.
          // Po 3 nieudanych próbach album uznajemy za sprawdzony (giveUpAfterAttempts), więc pętla się kończy.
          if (!todoA.length && !todoB.length) break;
          failed.clear();
          await sleep(RETRY_FAILED_MS);
          continue;
        }
        const id = (a ?? b)!.id;
        try {
          if (a) {
            const { caa } = await checkAlbumCover(a);
            s.checked++;
            if (caa) s.found++;
          } else {
            await checkAlbumReleases(b!.id, b!.mb_release_group);
          }
          failures = 0;
        } catch (e) {
          s.errors++;
          s.lastError = `${a ? `${a.artist} – ${a.title}` : `album ${id}`}: ${(e as Error).message}`;
          failed.add(id);
          giveUpAfterAttempts(id, Boolean(a));
          // Przy awarii MusicBrainz robimy przerwę i próbujemy dalej (zamiast kończyć całe sprawdzanie)
          if (++failures >= 5) {
            failures = 0;
            failed.clear();
            await sleep(10 * 60_000);
          } else {
            await sleep(30_000);
          }
        }
      }
    } finally {
      s.running = false;
      s.stop = false;
    }
  })();
}

/**
 * Album, przy którym MusicBrainz trzy razy zwrócił błąd, uznajemy za sprawdzony bez wyniku:
 * okładka z Discogs znika (zostaje ręczna, jeśli jest), żeby jeden problematyczny album nie blokował końca sprawdzania.
 */
function giveUpAfterAttempts(albumId: number, coverPhase: boolean) {
  const row = db.prepare('UPDATE albums SET cover_attempts = cover_attempts + 1 WHERE id = ? RETURNING cover_attempts, cover_url').get(albumId) as
    | { cover_attempts: number; cover_url: string | null }
    | undefined;
  if (!row || row.cover_attempts < 3) return;
  if (coverPhase) {
    const keep = row.cover_url && !isDiscogsImage(row.cover_url) ? row.cover_url : null;
    db.prepare('UPDATE albums SET cover_url = ?, cover_checked_at = CURRENT_TIMESTAMP, releases_checked_at = CURRENT_TIMESTAMP WHERE id = ?').run(keep, albumId);
  } else {
    db.prepare('UPDATE albums SET releases_checked_at = CURRENT_TIMESTAMP WHERE id = ?').run(albumId);
  }
}

/** Ile albumów nie ma jeszcze sprawdzonej okładki. */
export function uncheckedCount() {
  return (db.prepare('SELECT COUNT(*) n FROM albums WHERE cover_checked_at IS NULL').get() as { n: number }).n;
}

// ---------- Usuwanie płyt bez okładki ----------

/** Płyty sprawdzone w Cover Art Archive, które nie mają żadnej okładki. */
export function coverlessCount() {
  return (db.prepare('SELECT COUNT(*) n FROM albums WHERE cover_checked_at IS NOT NULL AND cover_url IS NULL').get() as { n: number }).n;
}

/**
 * Usuwa na stałe sprawdzone płyty bez okładki razem z półkami, opiniami, komentarzami, wydaniami i ofertami
 * (kaskada w bazie), a potem wykonawców bez żadnej płyty. Wcześniej robi kopię bazy obok pliku bazy.
 * Działa tylko, gdy okładka każdego albumu jest już sprawdzona.
 */
export async function deleteCoverlessAlbums() {
  // Dociąganie okładek wydań może trwać dalej; ważne, żeby każdy album miał już sprawdzoną okładkę
  const left = uncheckedCount();
  if (left > 0) throw new Error(`Nie wszystkie płyty są sprawdzone (zostało ${left}). Najpierw dokończ sprawdzanie.`);
  const backup = path.join(path.dirname(DB_PATH), `vinyle-przed-usunieciem-${new Date().toISOString().slice(0, 10)}.db`);
  if (!fs.existsSync(backup)) await db.backup(backup);
  return db.transaction(() => {
    const albums = db.prepare('DELETE FROM albums WHERE cover_checked_at IS NOT NULL AND cover_url IS NULL').run().changes;
    const artists = db.prepare('DELETE FROM artists WHERE NOT EXISTS (SELECT 1 FROM albums a WHERE a.artist_id = artists.id)').run().changes;
    return { albums, artists, backup };
  })();
}

// ---------- Wydanie po kodzie kreskowym (skaner) ----------

type MbSearchRelease = { id: string; score?: number; barcode?: string | null; disambiguation?: string };
type MbReleaseLookup = MbRelease & { 'cover-art-archive'?: { front?: boolean } };

/**
 * Wydanie MusicBrainz o danym kodzie kreskowym, razem z informacją, czy CAA ma jego przednią okładkę.
 * Ten sam kod mają czasem różne wersje (np. czarna i kolorowa), więc gdy znamy wydanie Discogs,
 * wybieramy to wydanie MusicBrainz, które do niego linkuje; inaczej pierwsze z okładką.
 */
export async function mbReleaseByBarcode(code: string, discogsReleaseId: number | null) {
  const variants = [...new Set([code, code.replace(/^0+(?=\d{12}$)/, ''), code.length === 12 ? `0${code}` : code])];
  const q = variants.map((v) => `barcode:${v}`).join(' OR ');
  const res = await getJson<{ releases?: MbSearchRelease[] }>(`${MB}/release?query=${encodeURIComponent(q)}&limit=10&fmt=json`);
  const same = (res?.releases ?? []).filter((r) => r.barcode && variants.includes(r.barcode.replace(/\D/g, ''))).slice(0, 3);
  let fallback: { id: string; note: string | null; front: boolean } | null = null;
  for (const r of same) {
    const full = await getJson<MbReleaseLookup>(`${MB}/release/${r.id}?inc=url-rels&fmt=json`);
    if (!full) continue;
    const hit = { id: full.id, note: full.disambiguation || null, front: Boolean(full['cover-art-archive']?.front) };
    const linksDiscogs = (full.relations ?? []).some((rel) => {
      const m = rel.url?.resource?.match(/discogs\.com\/release\/(\d+)/);
      return m && Number(m[1]) === discogsReleaseId;
    });
    if (linksDiscogs) return hit;
    if (!fallback || (!fallback.front && hit.front)) fallback = hit;
  }
  // Żadne nie linkuje do naszego wydania Discogs: bierzemy to z okładką (przód okładki różnych wersji zwykle jest ten sam)
  return fallback;
}

export const caaReleaseFront = (mbid: string) => `https://coverartarchive.org/release/${mbid}/front-500`;
