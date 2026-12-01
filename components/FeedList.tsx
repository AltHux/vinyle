import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { Cover } from '@/components/Cover';
import { STATUS_LABEL } from '@/lib/db';
import type { FeedItem } from '@/lib/social';
import { fullDate, timeAgo } from '@/lib/time';

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);

/** Nowości od obserwowanych kolekcjonerów: zmiany na półkach i komentarze. */
export function FeedList({ items, compact = false }: { items: FeedItem[]; compact?: boolean }) {
  return (
    <ul className="feed">
      {items.map((it) => {
        const href = `/plyta/${it.album_slug}${it.comment_id ? `#k${it.comment_id}` : ''}`;
        return (
          <li key={`${it.kind}-${it.comment_id ?? it.username + it.album_slug}`} className="feed-item">
            <Link href={`/u/${it.username}`} aria-label={it.username}>
              <Avatar username={it.username} avatar={it.avatar} size={36} />
            </Link>
            <div className="feed-main">
              <div className="feed-head">
                <Link href={`/u/${it.username}`} className="comment-author">{it.username}</Link>
                <span className="muted small">{it.kind === 'comment' ? 'komentarz' : 'półka'}</span>
                <time className="comment-time" dateTime={it.at.replace(' ', 'T') + 'Z'} title={fullDate(it.at)}>{timeAgo(it.at)}</time>
              </div>
              <Link href={href} className="feed-album">
                <Cover title={it.album_title} artist={it.artist} url={it.cover_url} size="sm" />
                <span>
                  <strong>{it.album_title}</strong>
                  <span className="muted small">{it.artist}</span>
                  <span className="feed-tags">
                    {it.status && <span className={`tag tag-${it.status}`}>{STATUS_LABEL[it.status]}</span>}
                    {it.rating != null && <span className="tag">♥ {it.rating}/10</span>}
                    {it.kind === 'shelf' && it.text && <span className="tag">opinia</span>}
                  </span>
                </span>
              </Link>
              {it.text && <p className="feed-text">{cut(it.text, compact ? 160 : 400)}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
