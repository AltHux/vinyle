import { db } from './db';
import { collectionItems } from './valuation';

// Statystyki kolekcji: z czego składa się półka „Mam” (gatunki, dekady, kraje, wytwórnie, artyści).
// Liczymy pozycje tak samo jak wycena: każde wskazane wydanie osobno, a album bez wskazanego wydania jako jedna pozycja.

export type Bucket = { label: string; count: number; href?: string };

type Info = {
  album_id: number;
  album_year: number | null;
  artist: string;
  artist_slug: string;
  artist_country: string | null;
  release_year: number | null;
  release_country: string | null;
  label: string | null;
};

const TOP = 10;

export type Tally = { buckets: Bucket[]; rest: { kinds: number; count: number } | null; unknown: number };

/** Zlicza wartości i zwraca najczęstsze; resztę podsumowuje jedną liczbą, żeby lista nie rosła bez końca. */
function tally(values: (string | null)[], top = TOP, href?: (label: string) => string | undefined): Tally {
  const counts = new Map<string, number>();
  let unknown = 0;
  for (const v of values) {
    const k = v?.trim();
    if (!k) unknown++;
    else counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl'));
  const buckets: Bucket[] = sorted.slice(0, top).map(([label, count]) => ({ label, count, href: href?.(label) }));
  const tail = sorted.slice(top);
  const rest = tail.length ? { kinds: tail.length, count: tail.reduce((s, [, c]) => s + c, 0) } : null;
  return { buckets, rest, unknown };
}

/** Wytwórnie z Discogs mają czasem dopiski w rodzaju „Columbia (2)” albo kilka nazw po przecinku; bierzemy pierwszą, bez numeru. */
function cleanLabel(label: string | null) {
  if (!label) return null;
  return label.split(/[,;]/)[0].replace(/\s*\(\d+\)\s*$/, '').trim() || null;
}

export function collectionStats(userId: number) {
  const items = collectionItems(userId);
  if (!items.length) return null;

  const albumIds = [...new Set(items.map((i) => i.album_id))];
  const releaseIds = items.map((i) => i.release_id).filter((x): x is number => x != null);
  const ph = (n: number) => Array(n).fill('?').join(',') || 'NULL';

  const albums = new Map(
    (
      db
        .prepare(
          `SELECT a.id, a.year, ar.name artist, ar.slug artist_slug, ar.country artist_country
             FROM albums a JOIN artists ar ON ar.id = a.artist_id WHERE a.id IN (${ph(albumIds.length)})`,
        )
        .all(...albumIds) as { id: number; year: number | null; artist: string; artist_slug: string; artist_country: string | null }[]
    ).map((a) => [a.id, a]),
  );
  const releases = new Map(
    (
      db
        .prepare(`SELECT id, year, country, label FROM releases WHERE id IN (${ph(releaseIds.length)})`)
        .all(...releaseIds) as { id: number; year: number | null; country: string | null; label: string | null }[]
    ).map((r) => [r.id, r]),
  );
  const genreRows = db
    .prepare(
      `SELECT ag.album_id, g.name, g.slug FROM album_genres ag JOIN genres g ON g.id = ag.genre_id
        WHERE ag.album_id IN (${ph(albumIds.length)})`,
    )
    .all(...albumIds) as { album_id: number; name: string; slug: string }[];

  const info: Info[] = items.map((it) => {
    const a = albums.get(it.album_id)!;
    const r = it.release_id ? releases.get(it.release_id) : undefined;
    return {
      album_id: it.album_id,
      album_year: a.year,
      artist: a.artist,
      artist_slug: a.artist_slug,
      artist_country: a.artist_country,
      release_year: r?.year ?? null,
      release_country: r?.country ?? null,
      label: cleanLabel(r?.label ?? null),
    };
  });

  // Gatunki: płyta może mieć kilka, więc suma może przekroczyć liczbę płyt
  const genresOf = new Map<number, string[]>();
  const genreSlug = new Map<string, string>();
  for (const g of genreRows) {
    genresOf.set(g.album_id, [...(genresOf.get(g.album_id) ?? []), g.name]);
    genreSlug.set(g.name, g.slug);
  }
  const genreValues: (string | null)[] = [];
  for (const i of info) {
    const gs = genresOf.get(i.album_id);
    if (gs?.length) genreValues.push(...gs);
    else genreValues.push(null);
  }

  // Dekady: rok pierwszego wydania albumu (to mówi o muzyce), a gdy go brak, rok wskazanego pressingu
  const decadeCounts = new Map<number, number>();
  let decadeUnknown = 0;
  for (const i of info) {
    const y = i.album_year ?? i.release_year;
    if (!y) decadeUnknown++;
    else decadeCounts.set(Math.floor(y / 10) * 10, (decadeCounts.get(Math.floor(y / 10) * 10) ?? 0) + 1);
  }
  const decadeKeys = [...decadeCounts.keys()].sort((a, b) => a - b);
  const decades: Bucket[] = [];
  // Ciągła oś: puste dekady pomiędzy też pokazujemy (z zerem), żeby wykres nie kłamał o odstępach
  if (decadeKeys.length) {
    for (let d = decadeKeys[0]; d <= decadeKeys[decadeKeys.length - 1]; d += 10) {
      decades.push({ label: String(d), count: decadeCounts.get(d) ?? 0 });
    }
  }

  const artistSlug = new Map(info.map((i) => [i.artist, i.artist_slug]));
  const ratings = db
    .prepare(`SELECT AVG(rating) avg, COUNT(rating) n FROM shelf WHERE user_id = ? AND status = 'mam' AND rating IS NOT NULL`)
    .get(userId) as { avg: number | null; n: number };

  const genres = tally(genreValues, TOP, (l) => (genreSlug.has(l) ? `/plyty?g=${genreSlug.get(l)}` : undefined));
  const artists = tally(info.map((i) => i.artist), TOP, (l) => (artistSlug.has(l) ? `/artysta/${artistSlug.get(l)}` : undefined));
  // Kraj: kraj wskazanego wydania, a gdy wydanie jest nieokreślone, kraj artysty
  const countries = tally(info.map((i) => i.release_country ?? i.artist_country));
  const labels = tally(info.map((i) => i.label));

  return {
    items: info.length,
    albums: albumIds.length,
    artistCount: new Set(info.map((i) => i.artist)).size,
    genreCount: genreSlug.size,
    withRelease: releaseIds.length,
    avgRating: ratings.n ? ratings.avg : null,
    rated: ratings.n,
    genres,
    decades: { buckets: decades, unknown: decadeUnknown },
    countries,
    labels,
    artists,
  };
}
