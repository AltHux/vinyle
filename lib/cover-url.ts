// Okładki z Discogs to według regulaminu API Discogs „Restricted Data” bez użycia komercyjnego,
// więc ich nie pokazujemy. Zostają w bazie tylko do czasu, aż sprawdzanie Cover Art Archive je podmieni.

/** Czy adres prowadzi do obrazka z serwerów Discogs. */
export function isDiscogsImage(url: string | null | undefined) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === 'discogs.com' || host.endsWith('.discogs.com');
  } catch {
    return false;
  }
}

/** Adres okładki do pokazania na stronie; null, gdy jej nie ma albo pochodzi z Discogs (wtedy rysujemy generowaną). */
export function shownCover(url: string | null | undefined) {
  return url && !isDiscogsImage(url) ? url : null;
}

/** Czy okładka pochodzi z Cover Art Archive (MusicBrainz). */
export function isCaaImage(url: string | null | undefined) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === 'coverartarchive.org' || host.endsWith('.coverartarchive.org');
  } catch {
    return false;
  }
}
