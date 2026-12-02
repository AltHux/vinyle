// Rozpoznawanie wydań kolekcjonerskich (kolorowy i przezroczysty winyl, picture disc, limitowane…)
// z opisu formatu (Discogs), koloru winylu, notatek i opisu wydania z MusicBrainz.

export type EditionTag = { key: string; label: string; color?: string };

const COLORS: [RegExp, string, string][] = [
  [/\b(red|czerwon\w*|crimson|scarlet)\b/i, 'czerwony', '#e5484d'],
  [/\b(blue|niebiesk\w*|navy|cyan|turquoise|teal)\b/i, 'niebieski', '#3e8cf0'],
  [/\b(green|zielon\w*|olive|mint)\b/i, 'zielony', '#3fb27f'],
  [/\b(yellow|żółt\w*|zolt\w*|mustard)\b/i, 'żółty', '#f5d90a'],
  [/\b(orange|pomarańcz\w*|pomarancz\w*)\b/i, 'pomarańczowy', '#f76b15'],
  [/\b(purple|violet|lilac|lavender|fiolet\w*)\b/i, 'fioletowy', '#8e4ec6'],
  [/\b(pink|magenta|różow\w*|rozow\w*)\b/i, 'różowy', '#e93d82'],
  [/\b(gold|golden|złot\w*|zlot\w*)\b/i, 'złoty', '#d4a72c'],
  [/\b(silver|srebrn\w*)\b/i, 'srebrny', '#b0b4ba'],
  [/\b(grey|gray|szar\w*)\b/i, 'szary', '#8b8d98'],
  [/\b(brown|brąz\w*|braz\w*)\b/i, 'brązowy', '#a0703c'],
  [/\b(white|biał\w*|bial\w*|cream)\b/i, 'biały', '#eeeeee'],
];

/** Tagi wydania; pusta lista = zwykłe czarne wydanie. */
export function editionTags(r: { format?: string | null; vinyl_color?: string | null; notes?: string | null; mb_note?: string | null }) {
  // „White Label” to promocyjna etykieta, nie kolor winylu
  const text = [r.format, r.vinyl_color, r.notes, r.mb_note].filter(Boolean).join(', ').replace(/white\s+label/gi, '');
  const tags: EditionTag[] = [];
  if (/picture\s*dis[ck]/i.test(text)) tags.push({ key: 'picture', label: 'Picture disc' });
  if (/\b(clear|transparent|translucent|przezroczyst\w*|crystal)\b/i.test(text)) tags.push({ key: 'clear', label: 'Przezroczysty' });
  if (/\b(splatter|marbled?|swirl|galaxy|smoke|smoky|multicolou?r\w*|tri-?colou?r|half\s*&?\s*half|split)\b/i.test(text))
    tags.push({ key: 'splatter', label: 'Wielobarwny' });
  const colors = COLORS.filter(([re]) => re.test(text));
  for (const [, name, color] of colors.slice(0, 2)) tags.push({ key: 'color', label: name, color });
  if (colors.length === 0 && /\b(colou?red|kolorow\w*)\b/i.test(text)) tags.push({ key: 'color', label: 'kolorowy' });
  if (/\b(ltd|limited|limitowan\w*)\b/i.test(text)) tags.push({ key: 'limited', label: 'Limitowane' });
  if (/\bnumbered\b|numerowan/i.test(text)) tags.push({ key: 'numbered', label: 'Numerowane' });
  if (/\bbox\s*set\b|\bbox\b/i.test(text)) tags.push({ key: 'box', label: 'Box' });
  return tags;
}

/** Czy wydanie jest kolekcjonerskie (inny niż czarny winyl albo limitowane). */
export const isCollector = (r: Parameters<typeof editionTags>[0]) => editionTags(r).length > 0;

/** Kolor winylu po polsku do zapisania w polu „Winyl”, gdy jest pusty. */
export function vinylColorFrom(text: string | null | undefined) {
  if (!text) return null;
  const t = editionTags({ mb_note: text });
  const parts = t.filter((x) => ['picture', 'clear', 'splatter', 'color'].includes(x.key)).map((x) => x.label.toLowerCase());
  return parts.length ? parts.join(', ') : null;
}
