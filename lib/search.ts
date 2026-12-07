import { ALBUM_CARD_SQL, db, type AlbumCard } from './db';

export { SEARCH_TYPES, searchType, type SearchType } from './search-types';

/** Tekst do porównań: małe litery, bez polskich znaków i akcentów („Ścianka” = „scianka”). */
export function fold(s: string) {
  if (/^[\x00-\x7f]*$/.test(s)) return s.toLowerCase(); // szybka ścieżka: większość tytułów to sam ASCII
  return s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// SQLite nie zna polskich znaków w LIKE, więc porównujemy przez funkcję fold()
const g = globalThis as unknown as { __vinyleFold?: boolean };
if (!g.__vinyleFold) {
  db.function('fold', { deterministic: true }, (s: unknown) => (typeof s === 'string' ? fold(s) : s));
  g.__vinyleFold = true;
}

/** Wzorzec LIKE dla złożonego tekstu, z ucieczką % i _. */
const like = (q: string) => `%${fold(q.trim()).replace(/[\\%_]/g, (c) => '\\' + c)}%`;

export type ArtistHit = {
  id: number;
  name: string;
  slug: string;
  country: string | null;
  albums: number;
  first_year: number | null;
  last_year: number | null;
  cover_url: string | null;
  cover_title: string | null;
  total: number;
};

/** Zespoły i wykonawcy: najpierw dokładne trafienie, potem zaczynające się od frazy, potem najwięcej płyt. */
export function searchArtists(q: string, limit = 24): ArtistHit[] {
  const f = fold(q.trim());
  if (!f) return [];
  return db
    .prepare(
      `SELECT ar.id, ar.name, ar.slug, ar.country,
              COUNT(a.id) AS albums, COUNT(*) OVER () AS total, MIN(a.year) AS first_year, MAX(a.year) AS last_year,
              (SELECT cover_url FROM albums x WHERE x.artist_id = ar.id AND x.cover_url IS NOT NULL ORDER BY x.year IS NULL, x.year LIMIT 1) AS cover_url,
              (SELECT title FROM albums x WHERE x.artist_id = ar.id ORDER BY x.year IS NULL, x.year LIMIT 1) AS cover_title
       FROM artists ar JOIN albums a ON a.artist_id = ar.id
       WHERE fold(ar.name) LIKE ? ESCAPE '\\'
       GROUP BY ar.id
       ORDER BY fold(ar.name) = ? DESC, fold(ar.name) LIKE ? ESCAPE '\\' DESC, albums DESC, ar.name COLLATE NOCASE
       LIMIT ?`,
    )
    .all(like(q), f, like(q).slice(1), limit) as ArtistHit[];
}

/** Albumy po tytule (typ „album”) albo po tytule lub wykonawcy (typ „wszystko”). */
export function searchAlbums(q: string, withArtist: boolean, extraWhere: string[] = [], extraParams: (string | number)[] = []) {
  const where = [withArtist ? "(fold(a.title) LIKE ? ESCAPE '\\' OR fold(ar.name) LIKE ? ESCAPE '\\')" : "fold(a.title) LIKE ? ESCAPE '\\'", ...extraWhere];
  const params = withArtist ? [like(q), like(q), ...extraParams] : [like(q), ...extraParams];
  return { where, params };
}

export type TrackHit = {
  title: string;
  position: string | null;
  album_title: string;
  album_slug: string;
  cover_url: string | null;
  year: number | null;
  artist: string;
  artist_slug: string;
  total: number;
};

/** Piosenki z list utworów; ten sam utwór na kilku płytach pokazujemy przy każdej. */
export function searchTracks(q: string, limit = 100): TrackHit[] {
  const f = fold(q.trim());
  if (!f) return [];
  return db
    .prepare(
      `SELECT t.title, t.position, a.title AS album_title, a.slug AS album_slug, a.cover_url, a.year,
              ar.name AS artist, ar.slug AS artist_slug, COUNT(*) OVER () AS total
       FROM tracks t JOIN albums a ON a.id = t.album_id JOIN artists ar ON ar.id = a.artist_id
       WHERE fold(t.title) LIKE ? ESCAPE '\\'
       ORDER BY fold(t.title) = ? DESC, (SELECT COUNT(*) FROM shelf s WHERE s.album_id = a.id) DESC, a.year IS NULL, a.year
       LIMIT ?`,
    )
    .all(like(q), f, limit) as TrackHit[];
}

/** Albumy wykonawcy do dyskografii. */
export const artistAlbums = (artistId: number) =>
  db.prepare(`${ALBUM_CARD_SQL} WHERE a.artist_id = ? ORDER BY a.year IS NULL, a.year, a.title`).all(artistId) as AlbumCard[];
