import Link from 'next/link';
import { ActionForm } from '@/components/ActionForm';
import { Cover } from '@/components/Cover';
import { placeOrder, updateCart } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { CONDITION_SHORT, fullAddress, zl, type Condition, type Shop } from '@/lib/shops';

export const metadata = { title: 'Koszyk' };

type Line = {
  item_id: number; quantity: number; stock: number; price: number; condition: Condition; title: string; slug: string;
  cover_url: string | null; artist: string; shop_id: number;
};

export default async function Page() {
  const user = await requireUser('/koszyk');
  const lines = db
    .prepare(
      `SELECT c.item_id, c.quantity, i.quantity stock, i.price, i.condition, a.title, a.slug, a.cover_url, ar.name artist, i.shop_id
       FROM cart c JOIN shop_items i ON i.id = c.item_id JOIN albums a ON a.id = i.album_id JOIN artists ar ON ar.id = a.artist_id
       JOIN shops s ON s.id = i.shop_id AND s.status = 'approved'
       WHERE c.user_id = ? ORDER BY c.added_at`,
    )
    .all(user.id) as Line[];
  const shopIds = [...new Set(lines.map((l) => l.shop_id))];
  const shops = shopIds.length
    ? (db.prepare(`SELECT * FROM shops WHERE id IN (${shopIds.map(() => '?').join(',')})`).all(...shopIds) as Shop[])
    : [];
  const me = db.prepare('SELECT email FROM users WHERE id = ?').get(user.id) as { email: string | null };
  const last = db
    .prepare('SELECT buyer_name, buyer_phone, address FROM orders WHERE buyer_id = ? ORDER BY id DESC LIMIT 1')
    .get(user.id) as { buyer_name: string; buyer_phone: string | null; address: string | null } | undefined;

  return (
    <>
      <div className="page-head">
        <h1 style={{ margin: 0 }}>Koszyk</h1>
        <Link href="/zamowienia" className="btn btn-ghost btn-small">Moje zamówienia</Link>
      </div>
      {lines.length === 0 && (
        <div className="empty">
          <p><b>Koszyk jest pusty.</b></p>
          <p className="muted small">Płyty dostępne w sklepach znajdziesz na stronach płyt i w <Link href="/sklepy" style={{ color: 'var(--accent)' }}>sklepach płytowych</Link>.</p>
        </div>
      )}
      {shops.length > 1 && <p className="muted">Płyty są z {shops.length} sklepów, więc składasz osobne zamówienie w każdym z nich.</p>}

      {shops.map((shop) => {
        const mine = lines.filter((l) => l.shop_id === shop.id);
        const sum = mine.reduce((s, l) => s + l.price * l.quantity, 0);
        return (
          <section key={shop.id} className="cart-shop">
            <div className="cart-items">
              <h2 style={{ marginTop: 0 }}>
                <Link href={`/sklepy/${shop.slug}`}>{shop.name}</Link>
                <span className="muted small" style={{ fontWeight: 500, display: 'block', marginTop: 4, letterSpacing: 0 }}>{fullAddress(shop)}</span>
              </h2>
              <ul className="stock-list">
                {mine.map((l) => (
                  <li key={l.item_id}>
                    <Link href={`/plyta/${l.slug}`}><Cover title={l.title} artist={l.artist} url={l.cover_url} size="sm" /></Link>
                    <div className="stock-main">
                      <div><Link href={`/plyta/${l.slug}`}><b>{l.title}</b></Link> <span className="muted">· {l.artist}</span></div>
                      <div className="small muted"><span className="tag tag-cond">{CONDITION_SHORT[l.condition]}</span> {zl(l.price)} / szt.</div>
                      <form action={updateCart} className="qty">
                        <input type="hidden" name="item_id" value={l.item_id} />
                        <button name="quantity" value={l.quantity - 1} className="toggle" aria-label="Mniej">−</button>
                        <span>{l.quantity}</span>
                        <button name="quantity" value={l.quantity + 1} className="toggle" aria-label="Więcej" disabled={l.quantity >= l.stock}>+</button>
                        <button name="quantity" value={0} className="linkish small muted" style={{ marginLeft: 10 }}>Usuń</button>
                      </form>
                    </div>
                    <div className="stock-price"><b>{zl(l.price * l.quantity)}</b></div>
                  </li>
                ))}
              </ul>
            </div>
            <ActionForm action={placeOrder} submit="Zamawiam i rezerwuję" className="panel checkout">
              <input type="hidden" name="shop_id" value={shop.id} />
              <h3>Zamówienie: {shop.name}</h3>
              <div className="field">
                <span className="label">Odbiór</span>
                <div className="status-row" style={{ marginBottom: 0 }}>
                  {shop.pickup ? <label><input type="radio" name="delivery" value="odbior" defaultChecked /><span>W sklepie</span></label> : null}
                  {shop.shipping ? (
                    <label><input type="radio" name="delivery" value="wysylka" defaultChecked={!shop.pickup} /><span>Wysyłka +{zl(shop.shipping_price ?? 0)}</span></label>
                  ) : null}
                </div>
              </div>
              <div className="field"><label htmlFor={`n${shop.id}`}>Imię i nazwisko</label><input id={`n${shop.id}`} name="buyer_name" required autoComplete="name" defaultValue={last?.buyer_name} /></div>
              <div className="row">
                <div className="field"><label htmlFor={`e${shop.id}`}>E-mail</label><input id={`e${shop.id}`} name="buyer_email" type="email" required autoComplete="email" defaultValue={me.email ?? ''} /></div>
                <div className="field"><label htmlFor={`p${shop.id}`}>Telefon</label><input id={`p${shop.id}`} name="buyer_phone" type="tel" autoComplete="tel" defaultValue={last?.buyer_phone ?? ''} /></div>
              </div>
              {shop.shipping ? (
                <div className="field ship-only">
                  <label htmlFor={`a${shop.id}`}>Adres do wysyłki</label>
                  <textarea id={`a${shop.id}`} name="address" rows={2} style={{ minHeight: 0 }} autoComplete="street-address" defaultValue={last?.address ?? ''} placeholder="Ulica, kod, miasto albo paczkomat" />
                </div>
              ) : null}
              <div className="field"><label htmlFor={`u${shop.id}`}>Uwagi dla sklepu</label><input id={`u${shop.id}`} name="note" maxLength={1000} placeholder="np. odbiorę w sobotę" /></div>
              <div className="checkout-sum">
                <span>Płyty</span><b>{zl(sum)}</b>
              </div>
              <p className="hint">
                Płacisz bezpośrednio sklepowi: przy odbiorze albo przelewem po potwierdzeniu zamówienia. Płyty rezerwujemy od razu.
                {shop.shipping ? ' Koszt wysyłki doliczamy przy wyborze wysyłki.' : ''}
              </p>
              <label className="check" style={{ marginBottom: 10 }}>
                <input type="checkbox" name="terms" required />
                <span>Zamawiam u sklepu {shop.name}, który jest sprzedawcą. Przekażemy mu moje dane do realizacji zamówienia (<Link href="/regulamin#sklepy" target="_blank">regulamin</Link>).</span>
              </label>
            </ActionForm>
          </section>
        );
      })}
    </>
  );
}
