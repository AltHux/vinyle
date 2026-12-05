import { db } from './db';
import { findByBarcode, normalizeBarcode, type BarcodeHit } from './discogs';
import { hit, hits } from './ratelimit';
import { enrichReleaseWithin } from './release-details';

export type ScanAlbum = { id: number; title: string; slug: string; year: number | null; cover_url: string | null; artist: string };
export type ScanRelease = {
  id: number; label: string | null; catalog_no: string | null; year: number | null; country: string | null; format: string | null;
  vinyl_color: string | null; notes: string | null; mb_note: string | null; cover_url: string | null;
};

/** Ile skaner czeka na kolor i zdjęcie wydania; dłuższe sprawdzanie kończy się w tle. */
const DETAILS_WAIT_MS = 6000;

/** Ile kodów spoza katalogu (czyli zapytań do Discogs) jedna osoba może sprawdzić w 10 minut. */
const DISCOGS_LOOKUPS_PER_10_MIN = 40;

/**
 * Wspólne wyszukiwanie płyty po kodzie kreskowym dla skanera sklepu i skanera półki.
 * Najpierw katalog Vinyle, potem Discogs (kody kreskowe i opisy wydań to dane CC0).
 */
export async function lookupBarcode(raw: string, userId: number) {
  const code = normalizeBarcode(raw);
  let found: BarcodeHit | null = null;
  let problem = '';
  if (!code) problem = 'To nie wygląda na kod kreskowy płyty (8, 12 albo 13 cyfr).';
  else {
    const local = db.prepare('SELECT 1 FROM releases WHERE barcode = ?').get(code);
    const key = `scan:user:${userId}`;
    if (!local && hits(key, 10) >= DISCOGS_LOOKUPS_PER_10_MIN) {
      problem = 'Skanujesz bardzo szybko. Odczekaj kilka minut i spróbuj ponownie.';
    } else {
      try {
        if (!local) hit(key);
        found = await findByBarcode(code, userId);
      } catch (e) {
        problem = /token/i.test((e as Error).message)
          ? 'Wyszukiwanie w Discogs jest chwilowo niedostępne (brak klucza API na serwerze).'
          : 'Nie udało się połączyć z Discogs. Spróbuj ponownie za chwilę.';
      }
    }
  }

  // Kolor winylu i zdjęcie tego konkretnego wydania (Discogs CC0 + Cover Art Archive)
  if (found?.releaseId && code) await enrichReleaseWithin(found.releaseId, code, DETAILS_WAIT_MS);

  const album = found
    ? (db
        .prepare('SELECT a.id, a.title, a.slug, a.year, a.cover_url, ar.name artist FROM albums a JOIN artists ar ON ar.id = a.artist_id WHERE a.id = ?')
        .get(found.albumId) as ScanAlbum | undefined)
    : undefined;
  const releases = album
    ? (db.prepare('SELECT id, label, catalog_no, year, country, format, vinyl_color, notes, mb_note, cover_url FROM releases WHERE album_id = ? ORDER BY year').all(album.id) as ScanRelease[])
    : [];
  const release = found?.releaseId ? releases.find((r) => r.id === found.releaseId) : undefined;
  return { code, problem, fromDiscogs: !!found?.fromDiscogs, album, releases, release };
}
