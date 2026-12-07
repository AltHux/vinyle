import { shownCover } from '@/lib/cover-url';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALBUM_CARD_SQL, db, type AlbumCard } from '@/lib/db';
import { AlbumGrid } from '@/components/AlbumGrid';
import { plural } from '@/lib/plural';
import { currentUser } from '@/lib/auth';
import { abs, JsonLd, labelName, labelSlug, metaText } from '@/lib/seo';

type Artist = { id: number; name: string; slug: string; country: string | null };

const getArtist = (slug: string) =>
  db.prepare('SELECT id, name, slug, country FROM artists WHERE slug = ?').get(slug) as Artist | undefined;
const getAlbums = (artistId: number) =>
  db.prepare(`${ALBUM_CARD_SQL} WHERE a.artist_id = ? ORDER BY a.year IS NULL, a.year, a.title`).all(artistId) as AlbumCard[];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const artist = getArtist((await params).slug);
  if (!artist) return { title: 'Nie znaleziono' };
  const albums = getAlbums(artist.id);
  const description = metaText(
    `${artist.name} na winylu: ${albums.length} ${plural(albums.length, 'album', 'albumy', 'albumów')}` +
      (albums.length ? ` (${albums.slice(0, 4).map((a) => a.title + (a.year ? ` ${a.year}` : '')).join(', ')})` : '') +
      '. Dyskografia winylowa, wydania, numery katalogowe, oceny i ceny w sklepach.',
  );
  const ogCover = albums.map((a) => shownCover(a.cover_url)).find(Boolean);
  return {
    title: `${artist.name} – dyskografia winylowa`,
    description,
    alternates: { canonical: `/artysta/${artist.slug}` },
    openGraph: {
      title: `${artist.name} – płyty winylowe`,
      description,
      url: `/artysta/${artist.slug}`,
      type: 'profile',
      ...(ogCover ? { images: [ogCover] } : {}),
    },
  };
}

export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const artist = getArtist((await params).slug);
  if (!artist) notFound();
  const albums = getAlbums(artist.id);
  const user = await currentUser();
  // Co z dyskografii zalogowany ma na półce albo chce mieć
  const mine = new Map(
    user
      ? (db
          .prepare("SELECT s.album_id, s.status FROM shelf s JOIN albums a ON a.id = s.album_id WHERE s.user_id = ? AND a.artist_id = ? AND s.status IN ('mam', 'chce')")
          .all(user.id, artist.id) as { album_id: number; status: string }[]).map((r) => [r.album_id, r.status])
      : [],
  );
  const owned = [...mine.values()].filter((v) => v === 'mam').length;
  const years = albums.map((a) => a.year).filter((y): y is number => y != null);
  const span = years.length ? (Math.min(...years) === Math.max(...years) ? String(years[0]) : `${Math.min(...years)}–${Math.max(...years)}`) : '';
  const genres = db
    .prepare(
      `SELECT g.name, g.slug, COUNT(*) n FROM album_genres ag JOIN genres g ON g.id = ag.genre_id
       JOIN albums a ON a.id = ag.album_id WHERE a.artist_id = ? GROUP BY g.id ORDER BY n DESC, g.name`,
    )
    .all(artist.id) as { name: string; slug: string }[];
  // Wytwórnie, które wydawały płyty wykonawcy; warianty pisowni sklejone pod jednym adresem
  const labelRows = db
    .prepare(
      `SELECT r.label, COUNT(*) n FROM releases r JOIN albums a ON a.id = r.album_id
       WHERE a.artist_id = ? AND r.label IS NOT NULL AND TRIM(r.label) <> '' GROUP BY r.label ORDER BY n DESC`,
    )
    .all(artist.id) as { label: string; n: number }[];
  const labels = [...new Map(labelRows.map((r) => [labelSlug(r.label), labelName(r.label)])).entries()].filter(([s]) => s !== 'x');
  const url = abs(`/artysta/${artist.slug}`);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'MusicGroup',
          name: artist.name,
          url,
          ...(genres.length ? { genre: genres.map((g) => g.name) } : {}),
          album: albums.map((a) => ({
            '@type': 'MusicAlbum',
            name: a.title,
            url: abs(`/plyta/${a.slug}`),
            ...(a.year ? { datePublished: String(a.year) } : {}),
            ...(shownCover(a.cover_url) ? { image: shownCover(a.cover_url)! } : {}),
          })),
        }}
      />
      <span className="eyebrow">Wykonawca</span>
      <h1>{artist.name}</h1>
      <p className="muted">{[artist.country, `${albums.length} ${plural(albums.length, 'płyta', 'płyty', 'płyt')} w bazie`].filter(Boolean).join(' · ')}</p>
      {genres.length > 0 && (
        <div className="chips" style={{ marginTop: 12 }}>
          {genres.map((g) => <Link key={g.slug} href={`/plyty?g=${g.slug}`} className="chip">{g.name}</Link>)}
        </div>
      )}
      <div className="disco-head">
        <h2>Dyskografia</h2>
        <span className="muted small">
          {[span, `${albums.length} ${plural(albums.length, 'album', 'albumy', 'albumów')}`, user && albums.length ? `masz ${owned} z ${albums.length}` : ''].filter(Boolean).join(' · ')}
        </span>
      </div>
      <AlbumGrid
        albums={albums}
        badge={(a) =>
          mine.get(a.id) === 'mam' ? <span className="tag tag-mam">Masz</span> : mine.get(a.id) === 'chce' ? <span className="tag tag-chce">Chcesz</span> : null
        }
      />
      {labels.length > 0 && (
        <>
          <h2>Wytwórnie</h2>
          <div className="chips">
            {labels.map(([slug, name]) => <Link key={slug} href={`/wytwornia/${slug}`} className="chip">{name}</Link>)}
          </div>
        </>
      )}
    </>
  );
}
