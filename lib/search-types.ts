/** Rodzaje wyszukiwania w wyszukiwarce na górze strony (bez zależności od bazy, używane też w przeglądarce). */
export const SEARCH_TYPES = {
  wszystko: 'Wszystko',
  zespol: 'Zespoły',
  album: 'Albumy',
  piosenka: 'Piosenki',
} as const;
export type SearchType = keyof typeof SEARCH_TYPES;
export const searchType = (s: string | undefined): SearchType => (s && s in SEARCH_TYPES ? (s as SearchType) : 'wszystko');
