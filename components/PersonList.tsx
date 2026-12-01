import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { plural } from '@/lib/plural';
import type { PersonRow } from '@/lib/social';

/** Lista kolekcjonerów (obserwujący, obserwowani, polecani). */
export function PersonList({ people }: { people: PersonRow[] }) {
  return (
    <ul className="people">
      {people.map((p) => (
        <li key={p.id}>
          <Link href={`/u/${p.username}`} className="person">
            <Avatar username={p.username} avatar={p.avatar} size={44} />
            <span>
              <strong>{p.username}</strong>
              <span className="muted small">
                {p.profile_public ? `${p.mam} ${plural(p.mam, 'płyta', 'płyty', 'płyt')} na półce` : 'profil prywatny'}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
