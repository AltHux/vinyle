import Link from 'next/link';
import { cancelOrder } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { DELIVERY_LABEL, fullAddress, googleDirectionsUrl, ORDER_STATUS_INFO, ORDER_STATUS_LABEL, zl, type OrderStatus } from '@/lib/shops';
import { fullDate, timeAgo } from '@/lib/time';

export const metadata = { title: 'Moje zamówienia' };

type Order = {
  id: number; status: OrderStatus; delivery: 'odbior' | 'wysylka'; items_total: number; shipping_price: number; shop_note: string | null;
  created_at: string; name: string; slug: string; street: string; postal_code: string; city: string; phone: string | null;
  email: string | null; hours: string | null; bank_account: string | null;
  lat: number | null; lng: number | null; google_maps_url: string | null;
};

export default async function Page({ searchParams }: { searchParams: Promise<{ nowe?: string }> }) {
  const user = await requireUser('/zamowienia');
  const { nowe } = await searchParams;
  const orders = db
    .prepare(
      `SELECT o.id, o.status, o.delivery, o.items_total, o.shipping_price, o.shop_note, o.created_at,
              s.name, s.slug, s.street, s.postal_code, s.city, s.phone, s.email, s.hours, s.bank_account, s.lat, s.lng, s.google_maps_url
       FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.buyer_id = ? ORDER BY o.created_at DESC, o.id DESC`,
    )
    .all(user.id) as Order[];
  const items = db
    .prepare(
      `SELECT oi.order_id, oi.title, oi.details, oi.price, oi.quantity, a.slug FROM order_items oi
       LEFT JOIN albums a ON a.id = oi.album_id WHERE oi.order_id IN (SELECT id FROM orders WHERE buyer_id = ?)`,
    )
    .all(user.id) as { order_id: number; title: string; details: string | null; price: number; quantity: number; slug: string | null }[];

  return (
    <div style={{ maxWidth: 860 }}>
      <h1>Moje zamówienia</h1>
      {nowe && <p className="ok">Zamówienie nr {nowe} wysłane do sklepu. Płyty są zarezerwowane, a potwierdzenie przyjdzie mailem.</p>}
      {orders.length === 0 && <p className="muted">Nie masz jeszcze zamówień. Zajrzyj do <Link href="/sklepy" style={{ color: 'var(--accent)' }}>sklepów płytowych</Link>.</p>}
      <div className="orders">
        {orders.map((o) => (
          <article key={o.id} id={`z${o.id}`} className={`order order-${o.status}`}>
            <header className="order-head">
              <div>
                <b>Nr {o.id} · <Link href={`/sklepy/${o.slug}`}>{o.name}</Link></b>{' '}
                <span className={`tag tag-order-${o.status}`}>{ORDER_STATUS_LABEL[o.status]}</span>
                <div className="muted small" title={fullDate(o.created_at)}>{timeAgo(o.created_at)} · {DELIVERY_LABEL[o.delivery]}</div>
              </div>
              <div className="order-total">{zl(o.items_total + o.shipping_price)}</div>
            </header>
            <p className="small" style={{ margin: '0 0 10px' }}>{ORDER_STATUS_INFO[o.status]}</p>
            <ul className="order-items">
              {items.filter((i) => i.order_id === o.id).map((i, n) => (
                <li key={n}>
                  <span>{i.slug ? <Link href={`/plyta/${i.slug}`}>{i.title}</Link> : i.title}{i.details && <span className="muted small"> · {i.details}</span>}</span>
                  <span className="muted">{i.quantity} × {zl(i.price)}</span>
                </li>
              ))}
              {o.shipping_price > 0 && <li><span className="muted">Wysyłka</span><span className="muted">{zl(o.shipping_price)}</span></li>}
            </ul>
            <dl className="order-buyer">
              {o.shop_note && <div><dt>Od sklepu</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{o.shop_note}</dd></div>}
              {o.delivery === 'odbior' && <div><dt>Odbiór</dt><dd>{fullAddress(o)} · <a href={googleDirectionsUrl(o)} target="_blank" rel="noreferrer">trasa w Google Maps</a>{o.hours && <span className="muted"> · {o.hours.replace(/\n/g, ', ')}</span>}</dd></div>}
              {o.delivery === 'wysylka' && o.bank_account && ['przyjete', 'wyslane'].includes(o.status) && (
                <div><dt>Przelew</dt><dd>{o.bank_account}, tytuł: Vinyle {o.id}</dd></div>
              )}
              <div><dt>Kontakt</dt><dd>{[o.phone, o.email].filter(Boolean).join(' · ') || '—'}</dd></div>
            </dl>
            {o.status === 'nowe' && (
              <form action={cancelOrder} style={{ marginTop: 10 }}>
                <input type="hidden" name="order_id" value={o.id} />
                <button className="btn btn-ghost btn-small">Anuluj zamówienie</button>
              </form>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
