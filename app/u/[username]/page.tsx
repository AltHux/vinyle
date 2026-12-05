import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALBUM_CARD_SQL, db, STATUS_LABEL, type AlbumCard, type Status } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { AlbumGrid } from '@/components/AlbumGrid';
import { Avatar } from '@/components/Avatar';
import { valuation } from '@/lib/valuation';
import { zl } from '@/lib/shops';
import { followCounts, isFollowing, profileByName } from '@/lib/social';
import { plural } from '@/lib/plural';
import { toggleFollow } from '@/app/actions';

type Row = AlbumCard & { status: Status | null; my_rating: number | null; pressings: string | null };

const TABS = [
  ['mam', 'Mam'],
  ['chce', 'Chcę kupić'],
  ['sluchalem', 'Słuchałem'],
  ['ocenione', 'Ocenione'],
] as const;

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const owner = profileByName(decodeURIComponent((await params).username));
  return {
    title: `Półka: ${owner?.username ?? decodeURIComponent((await params).username)}`,
    // Prywatnych profili nie pokazujemy w wyszukiwarkach
    ...(owner && !owner.profile_public ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function UserShelf({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ p?: string }>;
}) {
  const username = decodeURIComponent((await params).username);
  const owner = profileByName(username);
  if (!owner) notFound();
  const me = await currentUser();
  const isMe = me?.id === owner.id;
  const counts2 = followCounts(owner.id, isMe);
  const following = me && !isMe ? isFollowing(me.id, owner.id) : false;

  // Prywatny profil: inni widzą tylko nazwę i zdjęcie (te i tak są widoczne przy opiniach i komentarzach)
  if (!owner.profile_public && !isMe) {
    return (
      <>
        <div className="profile-head user-head">
          <Avatar username={owner.username} avatar={owner.avatar} size={88} />
          <div>
            <h1 style={{ margin: 0 }}>{owner.username}</h1>
            <p className="muted" style={{ margin: '4px 0' }}>
              <span className="tag tag-private">Profil prywatny</span>
            </p>
          </div>
        </div>
        <p className="muted">
          {owner.username} nie udostępnia swojej półki ani obserwowanych. Opinie i komentarze tej osoby znajdziesz pod płytami w katalogu.
        </p>
        {following && (
          <form action={toggleFollow}>
            <input type="hidden" name="username" value={owner.username} />
            <input type="hidden" name="action" value="unfollow" />
            <button className="btn btn-ghost btn-small">Przestań obserwować</button>
          </form>
        )}
      </>
    );
  }
  const { p = 'mam' } = await searchParams;
  const tab = TABS.some(([k]) => k === p) ? p : 'mam';

  const rows = db
    .prepare(
      `SELECT c.*, s.status, s.rating my_rating,
              (SELECT GROUP_CONCAT(COALESCE(r.label, '') || COALESCE(' ' || r.catalog_no, '') || COALESCE(' (' || r.year || ')', ''), '; ')
                 FROM user_releases ur JOIN releases r ON r.id = ur.release_id
                WHERE ur.user_id = s.user_id AND r.album_id = s.album_id AND ur.status = s.status) pressings
       FROM shelf s JOIN (${ALBUM_CARD_SQL}) c ON c.id = s.album_id
       WHERE s.user_id = ? ORDER BY s.updated_at DESC`,
    )
    .all(owner.id) as Row[];
  const counts = {
    mam: rows.filter((r) => r.status === 'mam').length,
    chce: rows.filter((r) => r.status === 'chce').length,
    sluchalem: rows.filter((r) => r.status === 'sluchalem').length,
    ocenione: rows.filter((r) => r.my_rating != null).length,
  };
  const shown = tab === 'ocenione'
    ? rows.filter((r) => r.my_rating != null).sort((a, b) => (b.my_rating ?? 0) - (a.my_rating ?? 0))
    : rows.filter((r) => r.status === tab);
  const byId = new Map(shown.map((r) => [r.id, r]));

  return (
    <>
      <div className="profile-head user-head">
        <Avatar username={owner.username} avatar={owner.avatar} size={88} />
        <div>
          <h1 style={{ margin: 0 }}>{isMe ? 'Moja półka' : `Półka użytkownika ${owner.username}`}</h1>
          <p className="muted" style={{ margin: '4px 0' }}>
            {owner.username} · w Vinyle od {owner.created_at.slice(0, 10)}
            {isMe && <> · <Link href={`/u/${owner.username}`} style={{ color: 'var(--accent)' }}>link do udostępnienia</Link></>}
            {isMe && <> · <Link href="/profil" style={{ color: 'var(--accent)' }}>edytuj profil</Link></>}
            {isMe && <> · <Link href="/polka/skanuj" style={{ color: 'var(--accent)' }}>skanuj kod kreskowy</Link></>}
            {isMe && <> · <Link href="/polka/import" style={{ color: 'var(--accent)' }}>importuj z Discogs</Link></>}
          </p>
          {owner.bio && <p className="bio">{owner.bio}</p>}
          <div className="follow-row">
            <Link href={`/u/${owner.username}/obserwujacy`}>
              <b>{counts2.followers}</b> {plural(counts2.followers, 'obserwujący', 'obserwujących', 'obserwujących')}
            </Link>
            <Link href={`/u/${owner.username}/obserwowani`}>
              <b>{counts2.following}</b> {plural(counts2.following, 'obserwowany', 'obserwowanych', 'obserwowanych')}
            </Link>
            {isMe && !owner.profile_public && (
              <span className="tag tag-private" title="Inni widzą tylko Twoją nazwę i zdjęcie">Profil prywatny · tylko Ty to widzisz</span>
            )}
            {!isMe && (
              me ? (
                <form action={toggleFollow}>
                  <input type="hidden" name="username" value={owner.username} />
                  <input type="hidden" name="action" value={following ? 'unfollow' : 'follow'} />
                  <button className={following ? 'btn btn-ghost btn-small' : 'btn btn-small'} title={following ? 'Kliknij, żeby przestać obserwować' : undefined}>
                    {following ? 'Obserwujesz ✓' : 'Obserwuj'}
                  </button>
                </form>
              ) : (
                <Link href={`/logowanie?next=${encodeURIComponent(`/u/${owner.username}`)}`} className="btn btn-small">Obserwuj</Link>
              )
            )}
          </div>
        </div>
      </div>
      {isMe && counts.mam > 0 && (() => {
        // Wycena tylko dla właściciela półki, z ofert sklepów w Vinyle
        const v = valuation(owner.id);
        return (
          <div className="shelf-value">
            <span>
              Wartość kolekcji: <b>{v.priced ? `ok. ${zl(v.total)}` : 'jeszcze nie wyceniona'}</b>
              {v.priced > 0 && v.priced < v.items.length && <span className="muted small"> (z ceną {v.priced} z {v.items.length})</span>}
            </span>
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link href="/statystyki" className="btn btn-small btn-ghost">Statystyki</Link>
              <Link href="/wycena" className="btn btn-small btn-ghost">{v.priced ? 'Szczegóły wyceny' : 'Wyceń kolekcję'}</Link>
            </span>
          </div>
        );
      })()}
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/u/${owner.username}?p=${k}`} className={tab === k ? 'active' : ''}>
            {label}<span>{counts[k]}</span>
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="muted">
          Pusto. {isMe && <Link href="/plyty" style={{ color: 'var(--accent)' }}>Przeglądaj katalog</Link>}
          {isMe && <>, <Link href="/polka/skanuj" style={{ color: 'var(--accent)' }}>zeskanuj kod kreskowy płyty</Link> albo <Link href="/polka/import" style={{ color: 'var(--accent)' }}>zaimportuj kolekcję z Discogs</Link>.</>}
        </p>
      ) : (
        <AlbumGrid
          albums={shown}
          badge={(a) => {
            const r = byId.get(a.id)!;
            return (
              <>
                {tab === 'ocenione' && r.status && <span className={`tag tag-${r.status}`}>{STATUS_LABEL[r.status]}</span>}
                {r.my_rating != null && <span title="Ocena użytkownika">♥ {r.my_rating}/10</span>}
                {r.pressings && <span className="small" style={{ flexBasis: '100%' }}>{r.pressings}</span>}
              </>
            );
          }}
        />
      )}
    </>
  );
}
