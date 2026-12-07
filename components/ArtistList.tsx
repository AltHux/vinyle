import Link from 'next/link';
import type { ArtistHit } from '@/lib/search';
import { plural } from '@/lib/plural';
import { Cover } from './Cover';

const years = (a: ArtistHit) =>
  a.first_year ? `${a.first_year}${a.last_year && a.last_year !== a.first_year ? `–${a.last_year}` : ''}` : '';

/** Zespoły w wynikach wyszukiwania: okrągła okładka pierwszej płyty, liczba płyt i lata. */
export function ArtistList({ artists }: { artists: ArtistHit[] }) {
  if (artists.length === 0) return null;
  return (
    <ul className="artist-hits">
      {artists.map((a) => (
        <li key={a.id}>
          <Link href={`/artysta/${a.slug}`} className="artist-hit">
            <div className="artist-hit-cover">
              <Cover title={a.cover_title ?? a.name} artist={a.name} url={a.cover_url} size="sm" />
            </div>
            <strong className="artist-hit-name">{a.name}</strong>
            <span className="muted small">
              {[`${a.albums} ${plural(a.albums, 'płyta', 'płyty', 'płyt')}`, years(a), a.country].filter(Boolean).join(' · ')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
