import { db, slugify } from './db';

/** Publiczny adres serwisu do linków kanonicznych, sitemap i danych strukturalnych. */
export const SITE_URL = (process.env.APP_URL || 'https://mojevinyle.pl').replace(/\/+$/, '');

export const abs = (path: string) => `${SITE_URL}${path}`;

/** Skraca tekst do opisu meta (ok. 160 znaków), nie tnąc słowa w połowie. */
export function metaText(s: string, max = 160) {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(' ', max - 1)).replace(/[\s,.;:–-]+$/, '') + '…';
}

/** Dane strukturalne schema.org jako <script type="application/ld+json">. */
export function JsonLd({ data }: { data: object }) {
  // "<" zamieniamy, żeby tekst z bazy nie mógł zamknąć znacznika <script>
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

/** Nazwa wytwórni bez dopisku Discogs rozróżniającego firmy o tej samej nazwie, np. „Pronit (2)”. */
export const labelName = (raw: string) => raw.replace(/\s*\(\d+\)$/, '').trim();
export const labelSlug = (raw: string) => slugify(labelName(raw));

export type Label = { name: string; slug: string; raw: string[]; albums: number };

/** Wszystkie wytwórnie z katalogu. Warianty pisowni o tym samym adresie łączymy w jedną stronę. */
export function allLabels() {
  const rows = db
    .prepare(
      `SELECT label, COUNT(DISTINCT album_id) albums FROM releases
       WHERE label IS NOT NULL AND TRIM(label) <> '' GROUP BY label`,
    )
    .all() as { label: string; albums: number }[];
  const bySlug = new Map<string, Label & { best: number }>();
  for (const r of rows) {
    const slug = labelSlug(r.label);
    if (slug === 'x') continue;
    const cur = bySlug.get(slug);
    if (!cur) {
      bySlug.set(slug, { name: labelName(r.label), slug, raw: [r.label], albums: r.albums, best: r.albums });
      continue;
    }
    cur.raw.push(r.label);
    cur.albums += r.albums; // przybliżenie: ta sama płyta pod dwiema pisowniami liczy się dwa razy
    if (r.albums > cur.best) Object.assign(cur, { name: labelName(r.label), best: r.albums });
  }
  return bySlug as Map<string, Label>;
}

export const findLabel = (slug: string) => allLabels().get(slug);
