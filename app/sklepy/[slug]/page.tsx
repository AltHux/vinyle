import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Cover } from '@/components/Cover';
import { releaseLabel } from '@/components/ItemFields';
import { CartButton } from '@/components/CartButton';
import { currentUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { plural } from '@/lib/plural';
import { CONDITION_SHORT, CONDITIONS, fullAddress, googleDirectionsUrl, googleEmbedUrl, googleMapsUrl, zl, type Condition, type Shop } from '@/lib/shops';

function getShop(slug: string) {
  return db.prepare('SELECT * FROM shops WHERE slug = ?').get(slug) as Shop | undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = getShop((await params).slug);
  return { title: s ? `${s.name} – sklep płytowy, ${s.city}` : 'Nie znaleziono' };
}

type Item = {
  id: number; price: number; quantity: number; condition: Condition; note: string | null; title: string; slug: string;
  cover_url: string | null; artist: string; release_id: number | null; label: string | null; catalog_no: string | null;
  year: number | null; country: string | null; format: string | null; in_cart: number | null;
};

const SORTS = { wykonawca: 'ar.name, a.title', tanie: 'i.price', drogie: 'i.price DESC', nowe: 'i.created_at DESC' } as const;

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; stan?: string; sort?: string }> }) {
  const { slug } = await params;
  const { q = '', stan = '', sort = 'wykonawca' } = await searchParams;
  const shop = getShop(slug);
  const user = await currentUser();
  const own = user?.id === shop?.owner_id;
  if (!shop || (shop.status !== 'approved' && !own && !isAdmin(user))) notFound();
  const sortKey = (sort in SORTS ? sort : 'wykonawca') as keyof typeof SORTS;

  const where = ['i.shop_id = ?', 'i.quantity > 0'];
  const args: (string | number)[] = [user?.id ?? 0, shop.id];
  if (q) {
    where.push('(a.title LIKE ? OR ar.name LIKE ?)');
    args.push(`%${q}%`, `%${q}%`);
  }
  if (stan === 'nowe') where.push("i.condition = 'nowa'");
  if (stan === 'uzywane') where.push("i.condition != 'nowa'");
  const items = db
    .prepare(
      `SELECT i.id, i.price, i.quantity, i.condition, i.note, a.title, a.slug, a.cover_url, ar.name artist,
              r.id release_id, r.label, r.catalog_no, r.year, r.country, r.format,
              (SELECT quantity FROM cart c WHERE c.item_id = i.id AND c.user_id = ?) in_cart
       FROM shop_items i JOIN albums a ON a.id = i.album_id JOIN artists ar ON ar.id = a.artist_id
       LEFT JOIN releases r ON r.id = i.release_id
       WHERE ${where.join(' AND ')} ORDER BY ${SORTS[sortKey]} LIMIT 500`,
    )
    .all(...args) as Item[];
  const total = (db.prepare('SELECT COUNT(*) n FROM shop_items WHERE shop_id = ? AND quantity > 0').get(shop.id) as { n: number }).n;
  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ q, stan, sort, ...patch });
    for (const [k, v] of [...p]) if (!v || (k === 'sort' && v === 'wykonawca')) p.delete(k);
    return `/sklepy/${shop.slug}${p.size ? `?${p}` : ''}`;
  };
  const back = `/sklepy/${shop.slug}`;

  return (
    <>
      {shop.status !== 'approved' && (
        <p className="notice">Podgląd: sklep nie jest jeszcze publiczny ({shop.status === 'pending' ? 'czeka na weryfikację' : 'niewidoczny'}).</p>
      )}
      <header className="shop-hero">
        <div>
          <span className="eyebrow">Sklep płytowy · {shop.city}</span>
          <h1>{shop.name}</h1>
          {shop.description && <p className="bio">{shop.description}</p>}
          <dl className="shop-facts">
            <div><dt>Adres</dt><dd>{fullAddress(shop)}</dd></div>
            {shop.hours && <div><dt>Godziny</dt><dd style={{ whiteSpace: 'pre-line' }}>{shop.hours}</dd></div>}
            {(shop.phone || shop.email || shop.website) && (
              <div><dt>Kontakt</dt><dd>
                {[shop.phone && <a key="p" href={`tel:${shop.phone}`}>{shop.phone}</a>,
                  shop.email && <a key="e" href={`mailto:${shop.email}`}>{shop.email}</a>,
                  shop.website && <a key="w" href={shop.website} target="_blank" rel="noreferrer nofollow">{shop.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>,
                ].filter(Boolean).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ' · ', el] : [el]), [])}
              </dd></div>
            )}
            <div><dt>Odbiór</dt><dd>{[shop.pickup ? 'w sklepie' : null, shop.shipping ? `wysyłka ${shop.shipping_price ? zl(shop.shipping_price) : 'gratis'}` : null].filter(Boolean).join(' · ')}</dd></div>
          </dl>
          <div className="shop-actions">
            <a href={googleDirectionsUrl(shop)} target="_blank" rel="noreferrer" className="btn btn-small">Wyznacz trasę</a>
            <a href={googleMapsUrl(shop)} target="_blank" rel="noreferrer" className="btn btn-small btn-ghost">Otwórz w Google Maps</a>
            {own && <Link href="/sklep/panel" className="btn btn-ghost btn-small">Panel sklepu</Link>}
          </div>
        </div>
        <iframe
          className="map gmap"
          src={googleEmbedUrl(shop)}
          title={`${shop.name} na mapie Google`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </header>

      <div className="section-head">
        <h2 style={{ margin: 0 }}>W ofercie <span className="count">{total}</span></h2>
      </div>
      <div className="toolbar">
        <form className="inline-search" action={back}>
          <input name="q" type="search" defaultValue={q} placeholder="Szukaj w tym sklepie" aria-label="Szukaj w tym sklepie" />
          {stan && <input type="hidden" name="stan" value={stan} />}
        </form>
        <div className="chips">
          <Link href={link({ stan: '' })} className={`chip ${stan ? '' : 'active'}`}>Wszystkie</Link>
          <Link href={link({ stan: 'nowe' })} className={`chip ${stan === 'nowe' ? 'active' : ''}`}>Nowe</Link>
          <Link href={link({ stan: 'uzywane' })} className={`chip ${stan === 'uzywane' ? 'active' : ''}`}>Używane</Link>
          <span className="chip-sep" />
          {(['wykonawca', 'tanie', 'drogie', 'nowe'] as const).map((s) => (
            <Link key={s} href={link({ sort: s })} className={`chip ${sortKey === s ? 'active' : ''}`}>
              {{ wykonawca: 'A–Z', tanie: 'Najtańsze', drogie: 'Najdroższe', nowe: 'Ostatnio dodane' }[s]}
            </Link>
          ))}
        </div>
      </div>

      {items.length === 0 && <p className="muted">{q || stan ? 'Nic nie pasuje do wyszukiwania.' : 'Sklep nie dodał jeszcze płyt.'}</p>}
      <ul className="offer-grid">
        {items.map((i) => (
          <li key={i.id} className="offer">
            <Link href={`/plyta/${i.slug}`} className="offer-cover"><Cover title={i.title} artist={i.artist} url={i.cover_url} /></Link>
            <div className="offer-body">
              <Link href={`/plyta/${i.slug}`} className="card-title">{i.title}</Link>
              <div className="muted small">{i.artist}</div>
              <div className="offer-meta small">
                <span className={`tag ${i.condition === 'nowa' ? 'tag-new' : 'tag-cond'}`} title={CONDITIONS[i.condition]}>{CONDITION_SHORT[i.condition]}</span>
                {i.release_id && <span className="muted"> {releaseLabel({ id: i.release_id, label: i.label, catalog_no: i.catalog_no, year: i.year, country: i.country, format: i.format })}</span>}
              </div>
              {i.note && <div className="muted small">{i.note}</div>}
              <div className="offer-foot">
                <b className="price">{zl(i.price)}</b>
                <CartButton itemId={i.id} inCart={i.in_cart} stock={i.quantity} own={own} back={back} logged={Boolean(user)} />
              </div>
              {i.quantity <= 2 && <div className="small low-stock">{i.quantity === 1 ? 'Ostatnia sztuka' : `Ostatnie ${i.quantity} szt.`}</div>}
            </div>
          </li>
        ))}
      </ul>
      {items.length === 500 && <p className="muted small">Pokazujemy pierwsze 500 płyt. Użyj wyszukiwarki, żeby zawęzić listę.</p>}
      <p className="muted small" style={{ marginTop: 28 }}>
        Sprzedawcą jest {shop.name}. Vinyle pomaga złożyć zamówienie, a płacisz bezpośrednio sklepowi. {total} {plural(total, 'pozycja', 'pozycje', 'pozycji')} dostępnych.
      </p>
    </>
  );
}
