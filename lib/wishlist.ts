import crypto from 'node:crypto';
import { after } from 'next/server';
import { db } from './db';
import { appUrl, textMail, trySendMail } from './mail';
import { zl } from './shops';

/**
 * Lista życzeń = płyty ze statusem „Chcę kupić” na półce.
 * Gdy płyta pojawi się w ofercie zweryfikowanego sklepu albo jej najniższa cena spadnie
 * (opcjonalnie: do progu ustawionego przez użytkownika), wysyłamy maila.
 *
 * wish_alerts.notified_price to najniższa cena, którą użytkownik już zna (z maila albo z chwili
 * oznaczenia płyty). NULL = płyty nie ma w sklepach, więc jej pojawienie się to nowość.
 */
db.transaction(() => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wish_alerts (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      max_price INTEGER CHECK (max_price > 0),
      notified_price INTEGER,
      notified_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, album_id)
    );
    CREATE INDEX IF NOT EXISTS idx_wish_alerts_album ON wish_alerts(album_id);
    -- Zgoda na maile o liście życzeń (domyślnie tak) i token do wypisania się bez logowania
    CREATE TABLE IF NOT EXISTS wish_settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mail INTEGER NOT NULL DEFAULT 1,
      token TEXT NOT NULL UNIQUE
    );
  `);
  // Płyty oznaczone „Chcę” przed wdrożeniem alertów: obecna cena to punkt wyjścia, bez maila na start
  db.exec(`
    INSERT OR IGNORE INTO wish_alerts (user_id, album_id, notified_price)
    SELECT s.user_id, s.album_id, ${LOWEST_SQL('s.album_id')} FROM shelf s WHERE s.status = 'chce'
  `);
}).immediate();

function LOWEST_SQL(albumExpr: string) {
  return `(SELECT MIN(i.price) FROM shop_items i JOIN shops sh ON sh.id = i.shop_id
           WHERE i.album_id = ${albumExpr} AND i.quantity > 0 AND sh.status = 'approved')`;
}

export type Offer = { price: number; shop: string; shop_slug: string; city: string; offers: number };

/** Najtańsza dostępna oferta płyty w zweryfikowanych sklepach. */
export function lowestOffer(albumId: number): Offer | undefined {
  return db
    .prepare(
      `SELECT i.price, s.name shop, s.slug shop_slug, s.city,
              (SELECT COUNT(*) FROM shop_items i2 JOIN shops s2 ON s2.id = i2.shop_id
               WHERE i2.album_id = i.album_id AND i2.quantity > 0 AND s2.status = 'approved') offers
       FROM shop_items i JOIN shops s ON s.id = i.shop_id
       WHERE i.album_id = ? AND i.quantity > 0 AND s.status = 'approved'
       ORDER BY i.price, i.updated_at LIMIT 1`,
    )
    .get(albumId) as Offer | undefined;
}

/**
 * Po każdej zmianie półki: płyta „Chcę” dostaje wpis z obecną ceną jako punktem wyjścia
 * (o ofertach, które użytkownik właśnie widzi, nie piszemy), inne statusy tracą alert.
 */
export function syncWish(userId: number, albumId: number) {
  const status = (db.prepare('SELECT status FROM shelf WHERE user_id = ? AND album_id = ?').get(userId, albumId) as
    | { status: string | null }
    | undefined)?.status;
  if (status === 'chce') {
    db.prepare('INSERT OR IGNORE INTO wish_alerts (user_id, album_id, notified_price) VALUES (?, ?, ?)')
      .run(userId, albumId, lowestOffer(albumId)?.price ?? null);
  } else {
    db.prepare('DELETE FROM wish_alerts WHERE user_id = ? AND album_id = ?').run(userId, albumId);
  }
}

/** Ustawienia maili użytkownika; token tworzony przy pierwszym użyciu. */
export function wishSettings(userId: number): { mail: boolean; token: string } {
  db.prepare('INSERT OR IGNORE INTO wish_settings (user_id, token) VALUES (?, ?)').run(userId, crypto.randomBytes(24).toString('base64url'));
  const r = db.prepare('SELECT mail, token FROM wish_settings WHERE user_id = ?').get(userId) as { mail: number; token: string };
  return { mail: r.mail === 1, token: r.token };
}

type Hit = { title: string; artist: string; slug: string; offer: Offer; previous: number | null };

/**
 * Sprawdza listy życzeń dla podanych płyt po zmianie w ofertach sklepów i wysyła maile
 * (jeden na osobę, nawet gdy dotyczy kilku płyt). Maile idą po odpowiedzi serwera, żeby nie spowalniać sklepu.
 */
export async function checkWishAlerts(albumIds: Iterable<number>) {
  const ids = [...new Set(albumIds)];
  if (ids.length === 0) return;
  const byUser = new Map<number, { email: string | null; hits: Hit[] }>();

  const rows = db.prepare(
    `SELECT s.user_id, w.album_id IS NOT NULL has_row, w.max_price, w.notified_price,
            u.email, u.email_verified_at, a.title, a.slug, ar.name artist
     FROM shelf s JOIN users u ON u.id = s.user_id JOIN albums a ON a.id = s.album_id JOIN artists ar ON ar.id = a.artist_id
     LEFT JOIN wish_alerts w ON w.user_id = s.user_id AND w.album_id = s.album_id
     WHERE s.album_id = ? AND s.status = 'chce'`,
  );
  const insert = db.prepare('INSERT OR IGNORE INTO wish_alerts (user_id, album_id, notified_price) VALUES (?, ?, ?)');
  const setPrice = db.prepare('UPDATE wish_alerts SET notified_price = ? WHERE user_id = ? AND album_id = ?');
  const notify = db.prepare('UPDATE wish_alerts SET notified_price = ?, notified_at = CURRENT_TIMESTAMP WHERE user_id = ? AND album_id = ?');
  const mailOn = db.prepare('SELECT mail FROM wish_settings WHERE user_id = ?');

  db.transaction(() => {
    for (const albumId of ids) {
      const offer = lowestOffer(albumId);
      for (const r of rows.all(albumId) as {
        user_id: number; has_row: number; max_price: number | null; notified_price: number | null;
        email: string | null; email_verified_at: string | null; title: string; slug: string; artist: string;
      }[]) {
        // Płyta oznaczona z pominięciem akcji półki (np. import): obecny stan jako punkt wyjścia
        if (!r.has_row) {
          insert.run(r.user_id, albumId, offer?.price ?? null);
          continue;
        }
        if (!offer) {
          if (r.notified_price != null) setPrice.run(null, r.user_id, albumId);
          continue;
        }
        if (r.notified_price != null && offer.price >= r.notified_price) {
          // Podwyżka: zapamiętujemy nową cenę, żeby kolejna obniżka znów dała alert
          if (offer.price > r.notified_price) setPrice.run(offer.price, r.user_id, albumId);
          continue;
        }
        if (r.max_price != null && offer.price > r.max_price) continue;
        notify.run(offer.price, r.user_id, albumId);
        const settings = mailOn.get(r.user_id) as { mail: number } | undefined;
        if (settings?.mail === 0 || !r.email || !r.email_verified_at) continue;
        const u = byUser.get(r.user_id) ?? { email: r.email, hits: [] };
        u.hits.push({ title: r.title, artist: r.artist, slug: r.slug, offer, previous: r.notified_price });
        byUser.set(r.user_id, u);
      }
    }
  })();

  if (byUser.size === 0) return;
  const base = await appUrl();
  after(async () => {
    for (const [userId, u] of byUser) {
      await sendWishMail(base, userId, u.email!, u.hits);
      await new Promise((r) => setTimeout(r, 600)); // limit Resend: 2 zapytania na sekundę
    }
  });
}

function hitLine(h: Hit) {
  const where = `${h.offer.shop} (${h.offer.city})`;
  return h.previous != null
    ? `• ${h.artist} – ${h.title}: taniej, ${zl(h.offer.price)} zamiast ${zl(h.previous)} w sklepie ${where}`
    : `• ${h.artist} – ${h.title}: jest w sklepie ${where} za ${zl(h.offer.price)}`;
}

export async function sendWishMail(base: string, userId: number, email: string, hits: Hit[]) {
  const { token } = wishSettings(userId);
  const unsubscribe = `${base}/alerty/wypisz?t=${token}`;
  const one = hits.length === 1 ? hits[0] : null;
  const subject = one
    ? one.previous != null
      ? `Taniej: ${one.artist} – ${one.title} za ${zl(one.offer.price)}`
      : `Dostępna: ${one.artist} – ${one.title} za ${zl(one.offer.price)}`
    : `${hits.length} płyty z Twojej listy życzeń w sklepach`;
  const body =
    `Płyty z Twojej listy życzeń są w sklepach Vinyle:\n\n${hits.map(hitLine).join('\n')}\n\n` +
    `Sztuk bywa niewiele, więc warto się pospieszyć.\n\n` +
    `Nie chcesz takich maili? Wypisz się: ${unsubscribe}`;
  await trySendMail({
    to: email,
    subject,
    ...textMail(body, { label: one ? 'Zobacz płytę' : 'Moja lista życzeń', url: one ? `${base}/plyta/${one.slug}#sklepy` : `${base}/lista-zyczen` }),
    headers: {
      'List-Unsubscribe': `<${base}/api/alerty/wypisz?t=${token}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

/** Wyłącza maile o liście życzeń po tokenie z maila. Zwraca nazwę użytkownika albo null przy złym tokenie. */
export function unsubscribeByToken(token: string) {
  if (!token || token.length > 64) return null;
  const row = db.prepare('SELECT w.user_id, u.username FROM wish_settings w JOIN users u ON u.id = w.user_id WHERE w.token = ?').get(token) as
    | { user_id: number; username: string }
    | undefined;
  if (!row) return null;
  db.prepare('UPDATE wish_settings SET mail = 0 WHERE user_id = ?').run(row.user_id);
  return row.username;
}
