import { db, type Status } from './db';

/** Publiczny profil pokazuje półkę, opis i obserwujących; prywatny tylko nazwę i zdjęcie. */
export type Profile = {
  id: number;
  username: string;
  avatar: string | null;
  bio: string | null;
  created_at: string;
  profile_public: number;
};

export function profileByName(username: string) {
  return db
    .prepare('SELECT id, username, avatar, bio, created_at, profile_public FROM users WHERE username = ?')
    .get(username) as Profile | undefined;
}

export function isFollowing(followerId: number, followeeId: number) {
  return Boolean(db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?').get(followerId, followeeId));
}

/**
 * Liczby obserwujących i obserwowanych. Osoby z prywatnym profilem nie są pokazywane innym na listach,
 * więc liczymy je tylko właścicielowi profilu (żeby liczba zgadzała się z listą).
 */
export function followCounts(userId: number, forOwner: boolean) {
  const pub = forOwner ? '' : 'AND u.profile_public = 1';
  const one = (sql: string) => (db.prepare(sql).get(userId) as { n: number }).n;
  return {
    followers: one(`SELECT COUNT(*) n FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.followee_id = ? ${pub}`),
    following: one(`SELECT COUNT(*) n FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ? ${pub}`),
  };
}

export type PersonRow = { id: number; username: string; avatar: string | null; profile_public: number; mam: number };

const PERSON_SQL = `u.id, u.username, u.avatar, u.profile_public,
  (SELECT COUNT(*) FROM shelf s WHERE s.user_id = u.id AND s.status = 'mam') mam`;

export function followList(userId: number, which: 'obserwujacy' | 'obserwowani', forOwner: boolean) {
  const [join, where] = which === 'obserwujacy' ? ['f.follower_id', 'f.followee_id'] : ['f.followee_id', 'f.follower_id'];
  return db
    .prepare(
      `SELECT ${PERSON_SQL} FROM follows f JOIN users u ON u.id = ${join}
       WHERE ${where} = ? ${forOwner ? '' : 'AND u.profile_public = 1'} ORDER BY f.created_at DESC LIMIT 500`,
    )
    .all(userId) as PersonRow[];
}

/** Kogo warto obserwować: publiczne profile z największą kolekcją, poza mną i już obserwowanymi. */
export function suggestedCollectors(meId: number | null, limit = 8) {
  return db
    .prepare(
      `SELECT ${PERSON_SQL} FROM users u
       WHERE u.profile_public = 1 AND u.id != ?
         AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.followee_id = u.id)
         AND EXISTS (SELECT 1 FROM shelf s WHERE s.user_id = u.id)
       ORDER BY mam DESC, u.id LIMIT ?`,
    )
    .all(meId ?? 0, meId ?? 0, limit) as PersonRow[];
}

export type FeedItem = {
  kind: 'shelf' | 'comment';
  at: string;
  username: string;
  avatar: string | null;
  album_title: string;
  album_slug: string;
  cover_url: string | null;
  artist: string;
  status: Status | null;
  rating: number | null;
  /** Opinia z półki albo treść komentarza */
  text: string | null;
  comment_id: number | null;
};

/**
 * Nowości od obserwowanych: zmiany na ich półkach (status, ocena, opinia) i komentarze pod płytami.
 * Tylko od osób z publicznym profilem; ktoś, kto ukryje profil, znika z feedu obserwujących.
 */
export function feed(meId: number, limit = 50) {
  return db
    .prepare(
      `SELECT * FROM (
         SELECT 'shelf' kind, s.updated_at at, u.username, u.avatar, a.title album_title, a.slug album_slug, a.cover_url,
                ar.name artist, s.status, s.rating, s.review text, NULL comment_id
         FROM follows f JOIN users u ON u.id = f.followee_id AND u.profile_public = 1
         JOIN shelf s ON s.user_id = u.id
         JOIN albums a ON a.id = s.album_id JOIN artists ar ON ar.id = a.artist_id
         WHERE f.follower_id = ? AND (s.status IS NOT NULL OR s.rating IS NOT NULL OR s.review IS NOT NULL)
         UNION ALL
         SELECT 'comment', c.created_at, u.username, u.avatar, a.title, a.slug, a.cover_url,
                ar.name, NULL, NULL, c.body, c.id
         FROM follows f JOIN users u ON u.id = f.followee_id AND u.profile_public = 1
         JOIN comments c ON c.user_id = u.id
         JOIN albums a ON a.id = c.album_id JOIN artists ar ON ar.id = a.artist_id
         WHERE f.follower_id = ?
       ) ORDER BY at DESC LIMIT ?`,
    )
    .all(meId, meId, limit) as FeedItem[];
}

export function followsAnyone(meId: number) {
  return Boolean(db.prepare('SELECT 1 FROM follows WHERE follower_id = ?').get(meId));
}
