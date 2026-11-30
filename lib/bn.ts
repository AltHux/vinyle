import { db, uniqueSlug } from './db';

type DataField = { ind1: string; subfields: Record<string, string>[] };
type Bib = {
  id: number;
  publicationYear: string;
  deleted: boolean;
  marc: { fields: Record<string, string | DataField>[] };
};

type Edition = {
  id: number;
  title: string;
  artist: string;
  year: number | null;
  label: string | null;
  catalogNo: string | null;
  catalogNumbers: string[];
  format: string;
};

const endpoint = 'https://data.bn.org.pl/api/institutions/bibs.json';

function readEdition(record: Bib): Edition | null {
  if (record.deleted || !record.marc?.fields || !Number.isSafeInteger(record.id)) return null;
  const fields = (tag: string) => record.marc.fields.flatMap((field) => field[tag] ?? []);
  const values = (tag: string, code: string) => fields(tag).flatMap((field) =>
    typeof field === 'string' ? [] : field.subfields.flatMap((item) => item[code] ?? []));
  const clean = (value?: string) => value?.trim().replace(/[\s/;:,.]+$/, '') || null;
  const carrier = fields('007').find((field): field is string =>
    typeof field === 'string' && /^sd.[abc]/.test(field));
  const fixed = fields('008')[0];
  if (!carrier || typeof fixed !== 'string' || fixed.slice(15, 18).trim() !== 'pl') return null;

  const title = clean(values('245', 'a')[0]);
  const personalName = clean(values('100', 'a')[0]);
  const artist = clean(values('110', 'a')[0]) ?? personalName?.split(', ').reverse().join(' ');
  if (!title || !artist) return null;

  const catalogs = fields('028').filter((field): field is DataField =>
    typeof field !== 'string' && ['0', '6'].includes(field.ind1));
  const catalogNumbers = [...new Set(catalogs.flatMap((field) => field.subfields.flatMap((item) => clean(item.a) ?? [])))];
  const label = catalogs[0]?.subfields.find((item) => item.b)?.b;
  const speed = { b: '33⅓ obr./min', c: '45 obr./min', a: '16 obr./min' }[carrier[3]];
  const channels = { m: 'mono', s: 'stereo' }[carrier[4]];
  return {
    id: record.id,
    title,
    artist,
    label: clean(label ?? values('264', 'b')[0] ?? values('260', 'b')[0]),
    catalogNo: catalogNumbers[0] ?? null,
    catalogNumbers,
    year: /^\d{4}$/.test(record.publicationYear) ? Number(record.publicationYear) : null,
    format: ['Winyl', speed, channels].filter(Boolean).join(', '),
  };
}

async function fetchEditions(filter: Record<string, string>) {
  const query = new URLSearchParams({ kind: 'nagrania dźwiękowe', limit: '100', ...filter });
  const response = await fetch(`${endpoint}?${query}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`BN Data: HTTP ${response.status}`);
  const data = await response.json() as { bibs: Bib[]; nextPage: string | null };
  return {
    editions: data.bibs.map(readEdition).filter((edition): edition is Edition => edition !== null),
    next: data.nextPage ? new URL(data.nextPage, endpoint).searchParams.get('sinceId') : null,
  };
}

function findMatches(edition: Edition) {
  const albums = db.prepare(`
    SELECT albums.id FROM albums JOIN artists ON artists.id = albums.artist_id
    WHERE lower(albums.title) = lower(?) AND lower(artists.name) = lower(?)
  `).all(edition.title, edition.artist) as { id: number }[];
  const imported = db.prepare('SELECT id FROM releases WHERE bn_id = ?').get(edition.id);
  const findCatalog = db.prepare(`
    SELECT id FROM releases
    WHERE upper(replace(replace(catalog_no, ' ', ''), '-', '')) = ?
  `);
  const catalogMatch = edition.catalogNumbers.some((number) => findCatalog.get(number.toUpperCase().replace(/[ -]/g, '')));
  const sameTitle = db.prepare('SELECT id FROM albums WHERE title = ? COLLATE NOCASE').get(edition.title);
  const status = imported ? 'imported'
    : catalogMatch || albums.length > 1 || (!albums.length && sameTitle) || !edition.catalogNo
      ? 'review'
      : 'ready';
  return { status, albumId: albums.length === 1 ? albums[0].id : null } as const;
}

export async function previewBn(title: string, sinceId?: string) {
  const result = await fetchEditions({ title, ...(sinceId ? { sinceId } : {}) });
  return { ...result, editions: result.editions.map((edition) => ({ ...edition, ...findMatches(edition) })) };
}

export async function importBn(id: number, userId: number) {
  const { editions } = await fetchEditions({ id: String(id), limit: '1' });
  const edition = editions.find((item) => item.id === id);
  if (!edition) return 'missing';

  return db.transaction(() => {
    const { status, albumId } = findMatches(edition);
    if (status !== 'ready') return status;

    let targetAlbum = albumId;
    if (targetAlbum === null) {
      const artist = db.prepare('SELECT id FROM artists WHERE name = ? COLLATE NOCASE').get(edition.artist) as
        { id: number } | undefined;
      const artistId = artist?.id ?? db.prepare('INSERT INTO artists (name, slug) VALUES (?, ?)')
        .run(edition.artist, uniqueSlug('artists', edition.artist)).lastInsertRowid;
      targetAlbum = Number(db.prepare('INSERT INTO albums (title, slug, artist_id, created_by) VALUES (?, ?, ?, ?)')
        .run(edition.title, uniqueSlug('albums', `${edition.artist}-${edition.title}`), artistId, userId).lastInsertRowid);
    }

    db.prepare(`
      INSERT INTO releases (album_id, label, catalog_no, country, year, format, bn_id, created_by)
      VALUES (?, ?, ?, 'Poland', ?, ?, ?, ?)
    `).run(targetAlbum, edition.label, edition.catalogNo, edition.year, edition.format, edition.id, userId);
    return 'saved';
  }).immediate();
}
