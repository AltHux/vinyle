import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALBUM_CARD_SQL, db, type AlbumCard } from '@/lib/db';
import { AlbumGrid } from '@/components/AlbumGrid';
import { plural } from '@/lib/plural';
import { abs, findLabel, JsonLd, metaText, type Label } from '@/lib/seo';

type Release = {
  year: number | null; catalog_no: string | null; country: string | null; format: string | null;
  title: string; slug: string; artist: string; artist_slug: string;
};

const inList = (n: number) => Array(n).fill('?').join(', ');

function labelData(label: Label) {
  const albums = db
    .prepare(
      `${ALBUM_CARD_SQL} WHERE a.id IN (SELECT album_id FROM releases WHERE label IN (${inList(label.raw.length)}))
       ORDER BY a.year IS NULL, a.year, a.title`,
    )
    .all(...label.raw) as AlbumCard[];
  const releases = db
    .prepare(
      `SELECT r.year, r.catalog_no, r.country, r.format, a.title, a.slug, ar.name artist, ar.slug artist_slug
       FROM releases r JOIN albums a ON a.id = r.album_id JOIN artists ar ON ar.id = a.artist_id
       WHERE r.label IN (${inList(label.raw.length)}) ORDER BY r.year IS NULL, r.year, r.catalog_no, a.title`,
    )
    .all(...label.raw) as Release[];
  const artists = [...new Map(albums.map((a) => [a.artist_slug, a.artist])).entries()].map(([slug, name]) => ({ slug, name }));
  return { albums, releases, artists };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const label = findLabel((await params).slug);
  if (!label) return { title: 'Nie znaleziono' };
  const { albums, artists } = labelData(label);
  const years = albums.map((a) => a.year).filter((y): y is number => y != null);
  const span = years.length ? ` z lat ${Math.min(...years)}–${Math.max(...years)}` : '';
  const description = metaText(
    `Płyty winylowe wytwórni ${label.name}${span}: ${albums.length} ${plural(albums.length, 'album', 'albumy', 'albumów')}` +
      (artists.length ? `, m.in. ${artists.slice(0, 5).map((a) => a.name).join(', ')}` : '') +
      '. Wydania, numery katalogowe i ceny w sklepach.',
  );
  return {
    title: `${label.name} – płyty winylowe wytwórni`,
    description,
    alternates: { canonical: `/wytwornia/${label.slug}` },
    openGraph: { title: `${label.name} – płyty winylowe`, description, url: `/wytwornia/${label.slug}`, type: 'website' },
  };
}

export default async function LabelPage({ params }: { params: Promise<{ slug: string }> }) {
  const label = findLabel((await params).slug);
  if (!label) notFound();
  const { albums, releases, artists } = labelData(label);
  const url = abs(`/wytwornia/${label.slug}`);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `${label.name} – płyty winylowe`,
          url,
          inLanguage: 'pl',
          about: { '@type': 'Organization', name: label.name, url },
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: albums.length,
            itemListElement: albums.slice(0, 100).map((a, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              item: {
                '@type': 'MusicAlbum',
                name: a.title,
                url: abs(`/plyta/${a.slug}`),
                byArtist: { '@type': 'MusicGroup', name: a.artist, url: abs(`/artysta/${a.artist_slug}`) },
                ...(a.year ? { datePublished: String(a.year) } : {}),
              },
            })),
          },
        }}
      />
      <span className="eyebrow">Wytwórnia</span>
      <h1>{label.name}</h1>
      <p className="muted">
        {albums.length} {plural(albums.length, 'album', 'albumy', 'albumów')} · {releases.length}{' '}
        {plural(releases.length, 'wydanie', 'wydania', 'wydań')} w bazie
      </p>
      {artists.length > 0 && (
        <div className="chips" style={{ margin: '12px 0 4px' }}>
          {artists.slice(0, 30).map((a) => (
            <Link key={a.slug} href={`/artysta/${a.slug}`} className="chip">{a.name}</Link>
          ))}
        </div>
      )}

      <h2>Albumy</h2>
      <AlbumGrid albums={albums} />

      <h2>Wydania</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Rok</th><th>Wykonawca i album</th><th>Nr kat.</th><th>Kraj</th><th>Format</th></tr>
          </thead>
          <tbody>
            {releases.map((r, i) => (
              <tr key={i}>
                <td>{r.year ?? '—'}</td>
                <td>
                  <Link href={`/artysta/${r.artist_slug}`}>{r.artist}</Link> – <Link href={`/plyta/${r.slug}`}>{r.title}</Link>
                </td>
                <td className="catno">{r.catalog_no ?? '—'}</td>
                <td>{r.country ?? '—'}</td>
                <td>{r.format ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
