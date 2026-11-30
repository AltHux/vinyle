import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/ActionForm';
import { Cover } from '@/components/Cover';
import { ItemFields, releaseLabel } from '@/components/ItemFields';
import { ShopFields } from '@/components/ShopFields';
import { addItem, deleteItem, setOrderStatus, updateItem, updateShop } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { plural } from '@/lib/plural';
import {
  CONDITION_SHORT,
  DELIVERY_LABEL,
  ORDER_STATUS_LABEL,
  SHOP_STATUS_LABEL,
  shopOf,
  zl,
  type Condition,
  type OrderStatus,
} from '@/lib/shops';
import { fullDate, timeAgo } from '@/lib/time';

export const metadata = { title: 'Panel sklepu' };

type Tab = 'zamowienia' | 'asortyment' | 'dane';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; f?: string; nowy?: string; pokaz?: string }>;
}) {
  const user = await requireUser('/sklep/panel');
  const shop = shopOf(user.id);
  if (!shop) redirect('/sklep/zaloz');
  const sp = await searchParams;
  const tab: Tab = sp.tab === 'asortyment' || sp.tab === 'dane' ? sp.tab : 'zamowienia';

  const counts = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM orders WHERE shop_id = ? AND status IN ('nowe', 'przyjete', 'gotowe', 'wyslane')) active,
              (SELECT COUNT(*) FROM orders WHERE shop_id = ? AND status = 'nowe') fresh,
              (SELECT COUNT(*) FROM shop_items WHERE shop_id = ?) items,
              (SELECT COALESCE(SUM(quantity), 0) FROM shop_items WHERE shop_id = ?) units`,
    )
    .get(shop.id, shop.id, shop.id, shop.id) as { active: number; fresh: number; items: number; units: number };

  return (
    <>
      <header className="shop-head">
        <div>
          <span className="eyebrow">Panel sklepu</span>
          <h1>{shop.name}</h1>
          <p className="muted" style={{ margin: 0 }}>
            <span className={`tag tag-shop-${shop.status}`}>{SHOP_STATUS_LABEL[shop.status]}</span>{' '}
            {counts.items} {plural(counts.items, 'pozycja', 'pozycje', 'pozycji')} w asortymencie · {counts.units} szt.
          </p>
        </div>
        {shop.status === 'approved' && <Link href={`/sklepy/${shop.slug}`} className="btn btn-ghost">Zobacz stronę sklepu</Link>}
      </header>

      {sp.nowy && (
        <p className="ok">
          Sklep zgłoszony! Sprawdzimy go i damy znać mailem. W międzyczasie dodaj płyty do asortymentu: wyszukaj je poniżej albo kliknij
          „Dodaj do mojego sklepu” na stronie dowolnej płyty w katalogu.
        </p>
      )}
      {shop.status === 'pending' && !sp.nowy && (
        <p className="notice">Sklep czeka na weryfikację. Asortyment możesz już przygotować, kupujący zobaczą go po publikacji.</p>
      )}
      {shop.status === 'rejected' && (
        <p className="error">
          Nie mogliśmy jeszcze opublikować sklepu{shop.status_note ? `: ${shop.status_note}` : '.'} Popraw dane w zakładce „Dane sklepu”, a zgłoszenie wróci do weryfikacji.
        </p>
      )}
      {shop.status === 'suspended' && (
        <p className="error">Sklep jest zawieszony{shop.status_note ? `: ${shop.status_note}` : '.'} Napisz do nas, jeśli to pomyłka.</p>
      )}

      <nav className="tabs">
        <Link href="/sklep/panel" className={tab === 'zamowienia' ? 'active' : ''}>
          Zamówienia {counts.fresh > 0 ? <span className="badge" title="Nowe zamówienia">{counts.fresh}</span> : <span>{counts.active}</span>}
        </Link>
        <Link href="/sklep/panel?tab=asortyment" className={tab === 'asortyment' ? 'active' : ''}>
          Asortyment <span>{counts.items}</span>
        </Link>
        <Link href="/sklep/panel?tab=dane" className={tab === 'dane' ? 'active' : ''}>Dane sklepu</Link>
      </nav>

      {tab === 'zamowienia' && <Orders shopId={shop.id} all={sp.pokaz === 'wszystkie'} />}
      {tab === 'asortyment' && <Stock shopId={shop.id} q={sp.q ?? ''} f={sp.f ?? ''} />}
      {tab === 'dane' && (
        <div className="form-page">
          <ActionForm action={updateShop} submit="Zapisz dane sklepu" className="panel" key={shop.id}>
            <ShopFields shop={shop} />
          </ActionForm>
        </div>
      )}
    </>
  );
}

// ---------- Zamówienia ----------

type Order = {
  id: number; status: OrderStatus; delivery: 'odbior' | 'wysylka'; buyer_name: string; buyer_email: string; buyer_phone: string | null;
  address: string | null; note: string | null; items_total: number; shipping_price: number; shop_note: string | null; created_at: string;
  buyer: string | null;
};
type OrderItem = { order_id: number; title: string; details: string | null; price: number; quantity: number; slug: string | null };

const ACTIONS: Record<OrderStatus, { to: OrderStatus; label: string; ghost?: boolean; only?: 'odbior' | 'wysylka' }[]> = {
  nowe: [{ to: 'przyjete', label: 'Przyjmij zamówienie' }, { to: 'anulowane', label: 'Odrzuć', ghost: true }],
  przyjete: [
    { to: 'gotowe', label: 'Gotowe do odbioru', only: 'odbior' },
    { to: 'wyslane', label: 'Wysłane', only: 'wysylka' },
    { to: 'zrealizowane', label: 'Zrealizowane', ghost: true },
    { to: 'anulowane', label: 'Anuluj', ghost: true },
  ],
  gotowe: [{ to: 'zrealizowane', label: 'Odebrane' }, { to: 'anulowane', label: 'Anuluj (nie odebrano)', ghost: true }],
  wyslane: [{ to: 'zrealizowane', label: 'Doręczone' }],
  zrealizowane: [],
  anulowane: [],
};

function Orders({ shopId, all }: { shopId: number; all: boolean }) {
  const orders = db
    .prepare(
      `SELECT o.*, u.username buyer FROM orders o LEFT JOIN users u ON u.id = o.buyer_id
       WHERE o.shop_id = ? ${all ? '' : "AND o.status IN ('nowe', 'przyjete', 'gotowe', 'wyslane')"}
       ORDER BY o.status != 'nowe', o.created_at DESC LIMIT 200`,
    )
    .all(shopId) as Order[];
  const items = db
    .prepare(
      `SELECT oi.order_id, oi.title, oi.details, oi.price, oi.quantity, a.slug FROM order_items oi
       LEFT JOIN albums a ON a.id = oi.album_id WHERE oi.order_id IN (SELECT id FROM orders WHERE shop_id = ?)`,
    )
    .all(shopId) as OrderItem[];

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          <Link href="/sklep/panel" className={`chip ${all ? '' : 'active'}`}>Do realizacji</Link>
          <Link href="/sklep/panel?pokaz=wszystkie" className={`chip ${all ? 'active' : ''}`}>Wszystkie</Link>
        </div>
      </div>
      {orders.length === 0 && (
        <div className="empty">
          <p><b>{all ? 'Nie było jeszcze zamówień.' : 'Brak zamówień do realizacji.'}</b></p>
          <p className="muted small">Gdy ktoś zamówi płytę, dostaniesz maila, a zamówienie pojawi się tutaj. Płyty są wtedy od razu zarezerwowane.</p>
        </div>
      )}
      <div className="orders">
        {orders.map((o) => (
          <article key={o.id} id={`z${o.id}`} className={`order order-${o.status}`}>
            <header className="order-head">
              <div>
                <b>Zamówienie nr {o.id}</b> <span className={`tag tag-order-${o.status}`}>{ORDER_STATUS_LABEL[o.status]}</span>
                <div className="muted small" title={fullDate(o.created_at)}>{timeAgo(o.created_at)} · {DELIVERY_LABEL[o.delivery]}</div>
              </div>
              <div className="order-total">{zl(o.items_total + o.shipping_price)}</div>
            </header>
            <ul className="order-items">
              {items.filter((i) => i.order_id === o.id).map((i, n) => (
                <li key={n}>
                  <span>
                    {i.slug ? <Link href={`/plyta/${i.slug}`}>{i.title}</Link> : i.title}
                    {i.details && <span className="muted small"> · {i.details}</span>}
                  </span>
                  <span className="muted">{i.quantity} × {zl(i.price)}</span>
                </li>
              ))}
              {o.shipping_price > 0 && <li><span className="muted">Wysyłka</span><span className="muted">{zl(o.shipping_price)}</span></li>}
            </ul>
            <dl className="order-buyer">
              <div><dt>Kupujący</dt><dd>{o.buyer_name}{o.buyer && <span className="muted"> ({o.buyer})</span>}</dd></div>
              <div><dt>Kontakt</dt><dd><a href={`mailto:${o.buyer_email}`}>{o.buyer_email}</a>{o.buyer_phone && <> · <a href={`tel:${o.buyer_phone}`}>{o.buyer_phone}</a></>}</dd></div>
              {o.address && <div><dt>Adres</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{o.address}</dd></div>}
              {o.note && <div><dt>Uwagi</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{o.note}</dd></div>}
              {o.shop_note && <div><dt>Twoja wiadomość</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{o.shop_note}</dd></div>}
            </dl>
            {ACTIONS[o.status].length > 0 && (
              <form action={setOrderStatus} className="order-actions">
                <input type="hidden" name="order_id" value={o.id} />
                <textarea name="shop_note" rows={2} maxLength={1000} style={{ minHeight: 0 }}
                  placeholder={o.status === 'przyjete' && o.delivery === 'wysylka' ? 'Wiadomość do kupującego, np. numer przesyłki' : 'Wiadomość do kupującego (opcjonalnie, trafi w mailu)'} />
                <div className="order-buttons">
                  {ACTIONS[o.status].filter((a) => !a.only || a.only === o.delivery).map((a) => (
                    <button key={a.to} name="status" value={a.to} className={`btn btn-small ${a.ghost ? 'btn-ghost' : ''}`}>{a.label}</button>
                  ))}
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

// ---------- Asortyment ----------

type StockItem = {
  id: number; price: number; quantity: number; condition: Condition; note: string | null; title: string; slug: string;
  cover_url: string | null; artist: string; release_id: number | null; label: string | null; catalog_no: string | null;
  year: number | null; country: string | null; format: string | null; reserved: number;
};

function Stock({ shopId, q, f }: { shopId: number; q: string; f: string }) {
  const found = q
    ? (db
        .prepare(
          `SELECT a.id, a.title, a.slug, a.year, a.cover_url, ar.name artist FROM albums a JOIN artists ar ON ar.id = a.artist_id
           WHERE a.title LIKE ? OR ar.name LIKE ? OR (ar.name || ' ' || a.title) LIKE ?
           ORDER BY (SELECT COUNT(*) FROM shelf s WHERE s.album_id = a.id) DESC, a.title LIMIT 12`,
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`) as { id: number; title: string; slug: string; year: number | null; cover_url: string | null; artist: string }[])
    : [];
  const releases = found.length
    ? (db
        .prepare(`SELECT id, album_id, label, catalog_no, year, country, format FROM releases WHERE album_id IN (${found.map(() => '?').join(',')}) ORDER BY year`)
        .all(...found.map((a) => a.id)) as { id: number; album_id: number; label: string | null; catalog_no: string | null; year: number | null; country: string | null; format: string | null }[])
    : [];

  const items = db
    .prepare(
      `SELECT i.id, i.price, i.quantity, i.condition, i.note, a.title, a.slug, a.cover_url, ar.name artist,
              r.id release_id, r.label, r.catalog_no, r.year, r.country, r.format,
              (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
               WHERE oi.item_id = i.id AND o.status IN ('nowe', 'przyjete', 'gotowe')) reserved
       FROM shop_items i JOIN albums a ON a.id = i.album_id JOIN artists ar ON ar.id = a.artist_id
       LEFT JOIN releases r ON r.id = i.release_id
       WHERE i.shop_id = ? ${f ? 'AND (a.title LIKE ? OR ar.name LIKE ?)' : ''}
       ORDER BY ar.name, a.title, i.price`,
    )
    .all(...(f ? [shopId, `%${f}%`, `%${f}%`] : [shopId])) as StockItem[];

  return (
    <div className="stock">
      <section className="panel" style={{ marginTop: 0 }}>
        <div className="stock-add-head">
          <h3>Dodaj płytę z katalogu</h3>
          <Link href="/sklep/skanuj?auto=1" className="btn btn-small">Skanuj kod kreskowy</Link>
        </div>
        <form className="inline-search">
          <input type="hidden" name="tab" value="asortyment" />
          <input name="q" type="search" defaultValue={q} placeholder="Wykonawca lub tytuł, np. Komeda Astigmatic" aria-label="Szukaj w katalogu" />
          <button className="btn">Szukaj</button>
        </form>
        {q && found.length === 0 && (
          <p className="muted small">
            Nie ma tego w katalogu. <Link href="/dodaj" style={{ color: 'var(--accent)' }}>Dodaj płytę do katalogu</Link>, a potem do sklepu.
          </p>
        )}
        <ul className="found">
          {found.map((a) => (
            <li key={a.id}>
              <details>
                <summary>
                  <Cover title={a.title} artist={a.artist} url={a.cover_url} size="sm" />
                  <span><b>{a.title}</b><span className="muted small"> · {a.artist}{a.year && `, ${a.year}`}</span></span>
                </summary>
                <ActionForm action={addItem} submit="Dodaj do asortymentu">
                  <input type="hidden" name="album_id" value={a.id} />
                  <ItemFields releases={releases.filter((r) => r.album_id === a.id)} idPrefix={`new${a.id}`} />
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
        {!q && <p className="muted small" style={{ marginBottom: 0 }}>Możesz też dodawać płyty prosto ze strony płyty w katalogu.</p>}
      </section>

      <div className="section-head" style={{ marginTop: 32 }}>
        <h2 style={{ margin: 0 }}>Twoje płyty</h2>
        <form className="inline-search small-search">
          <input type="hidden" name="tab" value="asortyment" />
          <input name="f" type="search" defaultValue={f} placeholder="Filtruj asortyment" aria-label="Filtruj asortyment" />
        </form>
      </div>
      {items.length === 0 && <p className="muted">{f ? 'Nic nie pasuje do filtra.' : 'Asortyment jest pusty. Wyszukaj płytę powyżej i dodaj ją z ceną.'}</p>}
      <ul className="stock-list">
        {items.map((i) => (
          <li key={i.id} className={i.quantity === 0 ? 'sold-out' : ''}>
            <Link href={`/plyta/${i.slug}`}><Cover title={i.title} artist={i.artist} url={i.cover_url} size="sm" /></Link>
            <div className="stock-main">
              <div><Link href={`/plyta/${i.slug}`}><b>{i.title}</b></Link> <span className="muted">· {i.artist}</span></div>
              <div className="muted small">
                <span className="tag tag-cond">{CONDITION_SHORT[i.condition]}</span>{' '}
                {i.release_id ? releaseLabel({ id: i.release_id, label: i.label, catalog_no: i.catalog_no, year: i.year, country: i.country, format: i.format }) : 'wydanie nieokreślone'}
                {i.note && <> · {i.note}</>}
              </div>
              <details className="stock-edit">
                <summary className="small">Edytuj</summary>
                <ActionForm action={updateItem} submit="Zapisz">
                  <input type="hidden" name="item_id" value={i.id} />
                  <ItemFields item={i} idPrefix={`e${i.id}`} />
                </ActionForm>
                <form action={deleteItem} style={{ marginTop: 8 }}>
                  <input type="hidden" name="item_id" value={i.id} />
                  <button className="linkish small muted">Usuń z asortymentu</button>
                </form>
              </details>
            </div>
            <div className="stock-price">
              <b>{zl(i.price)}</b>
              <span className={`small ${i.quantity === 0 ? 'sold' : 'muted'}`}>
                {i.quantity === 0 ? 'wyprzedane' : `${i.quantity} szt.`}
                {i.reserved > 0 && ` · ${i.reserved} w zamówieniach`}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
