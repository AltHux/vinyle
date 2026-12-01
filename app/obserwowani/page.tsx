import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { feed, followCounts, suggestedCollectors } from '@/lib/social';
import { FeedList } from '@/components/FeedList';
import { PersonList } from '@/components/PersonList';
import { plural } from '@/lib/plural';

export const metadata = { title: 'Obserwowani' };

export default async function Page() {
  const user = await requireUser('/obserwowani');
  const items = feed(user.id, 60);
  const { following } = followCounts(user.id, true);
  const suggested = suggestedCollectors(user.id, 8);

  return (
    <div className="feed-page">
      <div>
        <h1>Nowości od obserwowanych</h1>
        <p className="muted">
          {following > 0 ? (
            <>
              Obserwujesz {following} {plural(following, 'osobę', 'osoby', 'osób')}.{' '}
              <Link href={`/u/${user.username}/obserwowani`} style={{ color: 'var(--accent)' }}>Pokaż listę</Link>
            </>
          ) : (
            'Obserwuj innych kolekcjonerów, a tu zobaczysz, co dodają na półki, jak oceniają płyty i co komentują.'
          )}
        </p>
        {items.length > 0 ? (
          <FeedList items={items} />
        ) : (
          following > 0 && <p className="empty">Obserwowane osoby nie mają jeszcze nic na półkach.</p>
        )}
      </div>
      <aside>
        <h2 className="small-h">Kogo obserwować</h2>
        {suggested.length ? (
          <PersonList people={suggested} />
        ) : (
          <p className="muted small">Na razie nikt nowy. Profile kolekcjonerów znajdziesz też przy opiniach i komentarzach pod płytami.</p>
        )}
      </aside>
    </div>
  );
}
