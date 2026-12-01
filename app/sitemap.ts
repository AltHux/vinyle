import type { MetadataRoute } from 'next';
import { db } from '@/lib/db';
import { abs, allLabels } from '@/lib/seo';

// Mapa strony budowana z bazy przy każdym zapytaniu (katalog stale rośnie)
export const dynamic = 'force-dynamic';

const date = (s: string | null) => (s ? new Date(s.replace(' ', 'T') + 'Z') : undefined);

export default function sitemap(): MetadataRoute.Sitemap {
  const albums = db.prepare('SELECT slug, created_at FROM albums ORDER BY id').all() as { slug: string; created_at: string }[];
  const artists = db
    .prepare('SELECT ar.slug, MAX(a.created_at) updated FROM artists ar JOIN albums a ON a.artist_id = ar.id GROUP BY ar.id ORDER BY ar.id')
    .all() as { slug: string; updated: string | null }[];
  const genres = db.prepare('SELECT slug FROM genres ORDER BY name').all() as { slug: string }[];
  const shops = db.prepare("SELECT slug FROM shops WHERE status = 'approved' ORDER BY id").all() as { slug: string }[];

  const urls: MetadataRoute.Sitemap = [
    { url: abs('/'), changeFrequency: 'daily', priority: 1 },
    { url: abs('/plyty'), changeFrequency: 'daily', priority: 0.9 },
    { url: abs('/gatunki'), changeFrequency: 'weekly' as const, priority: 0.6 },
    { url: abs('/sklepy'), changeFrequency: 'weekly' as const, priority: 0.6 },
    ...genres.map((g) => ({ url: abs(`/plyty?g=${g.slug}`), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...albums.map((a) => ({ url: abs(`/plyta/${a.slug}`), lastModified: date(a.created_at), changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...artists.map((a) => ({ url: abs(`/artysta/${a.slug}`), lastModified: date(a.updated), changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...[...allLabels().values()].map((l) => ({ url: abs(`/wytwornia/${l.slug}`), changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...shops.map((s) => ({ url: abs(`/sklepy/${s.slug}`), changeFrequency: 'weekly' as const, priority: 0.5 })),
    { url: abs('/regulamin'), changeFrequency: 'yearly', priority: 0.1 },
    { url: abs('/prywatnosc'), changeFrequency: 'yearly', priority: 0.1 },
  ];
  return urls.slice(0, 50000); // limit jednego pliku sitemap
}
