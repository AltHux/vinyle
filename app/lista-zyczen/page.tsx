import Link from 'next/link';
import { Cover } from '@/components/Cover';
import { setWishMail } from '@/app/wish-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { plural } from '@/lib/plural';
import { zl } from '@/lib/shops';
import { lowestOffer, wishSettings } from '@/lib/wishlist';

export const metadata = { title: 'Lista życzeń' };

export default async function Page() {
  const user = await requireUser('/lista-zyczen');
  const settings = wishSettings(user.id);
  const verified = Boolean(
    (db.prepare('SELECT email_verified_at FROM users WHERE id = ?').get(user.id) as { email_verified_at: string | null }).email_verified_at,
  );
  const wishes = (
    db
      .prepare(
        `SELECT a.id, a.title, a.slug, a.year, a.cover_url, ar.name artist, w.max_price
         FROM shelf s JOIN albums a ON a.id = s.album_id JOIN artists ar ON ar.id = a.artist_id
         LEFT JOIN wish_alerts w ON w.user_id = s.user_id AND w.album_id = s.album_id
         WHERE s.user_id = ? AND s.status = 'chce' ORDER BY s.updated_at DESC`,
      )
      .all(user.id) as { id: number; title: string; slug: string; year: number | null; cover_url: string | null; artist: string; max_price: number | null }[]
  ).map((w) => ({ ...w, offer: lowestOffer(w.id) }));
  const available = wishes.filter((w) => w.offer).length;

  return (
    <div className="form-page">
      <h1>Lista życzeń</h1>
      <p className="muted">
        Płyty oznaczone jako „Chcę kupić”. Piszemy do Ciebie, gdy któraś pojawi się w sklepie w Vinyle albo stanieje.
        {wishes.length > 0 && <> Teraz w sklepach: {available} z {wishes.length}.</>}
      </p>

      <section className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ marginBottom: 4 }}>Maile o nowych ofertach i obniżkach</h3>
          <span className="small muted">
            {!verified
              ? <>Najpierw <Link href="/profil" style={{ color: 'var(--accent)' }}>potwierdź adres e-mail</Link>, inaczej maile nie wyjdą.</>
              : settings.mail ? 'Włączone.' : 'Wyłączone.'}
          </span>
        </div>
        <form action={setWishMail}>
          <input type="hidden" name="mail" value={settings.mail ? '0' : '1'} />
          <button className={`btn btn-small ${settings.mail ? 'btn-ghost' : ''}`}>{settings.mail ? 'Wyłącz maile' : 'Włącz maile'}</button>
        </form>
      </section>

      {wishes.length === 0 ? (
        <p className="panel">
          Lista jest pusta. Na stronie płyty wybierz „Chcę kupić”, a dodamy ją tutaj.{' '}
          <Link href="/plyty" style={{ color: 'var(--accent)' }}>Przeglądaj katalog</Link>
        </p>
      ) : (
        <ul className="stock-list" style={{ marginTop: 20 }}>
          {wishes.map((w) => (
            <li key={w.id}>
              <Link href={`/plyta/${w.slug}`}><Cover title={w.title} artist={w.artist} url={w.cover_url} size="sm" /></Link>
              <div className="stock-main">
                <Link href={`/plyta/${w.slug}`}><b>{w.title}</b></Link>
                <span className="small muted">{w.artist}{w.year ? ` · ${w.year}` : ''}</span>
                <span className="small muted">{w.max_price ? `Alert przy cenie do ${zl(w.max_price)}` : 'Alert przy każdej ofercie i obniżce'}</span>
              </div>
              <div className="stock-price">
                {w.offer ? (
                  <>
                    <b>{zl(w.offer.price)}</b>
                    <span className="small muted">{w.offer.shop}, {w.offer.city}</span>
                    {w.offer.offers > 1 && <span className="small muted">{w.offer.offers} {plural(w.offer.offers, 'oferta', 'oferty', 'ofert')}</span>}
                    <Link href={`/plyta/${w.slug}#sklepy`} className="small" style={{ color: 'var(--accent)' }}>Kup</Link>
                  </>
                ) : (
                  <span className="small muted">Brak w sklepach</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
