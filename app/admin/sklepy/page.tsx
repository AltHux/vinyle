import Link from 'next/link';
import { notFound } from 'next/navigation';
import { reviewShop } from '@/app/shop-actions';
import { currentUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { fullAddress, SHOP_STATUS_LABEL, type Shop, type ShopStatus } from '@/lib/shops';
import { timeAgo } from '@/lib/time';

export const metadata = { title: 'Sklepy do weryfikacji' };

type Row = Shop & { owner: string; owner_email: string | null; items: number; orders: number };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!isAdmin(await currentUser())) notFound();
  const { status = 'pending' } = await searchParams;
  const st = (status in SHOP_STATUS_LABEL ? status : 'pending') as ShopStatus;
  const counts = Object.fromEntries(
    (db.prepare('SELECT status, COUNT(*) n FROM shops GROUP BY status').all() as { status: string; n: number }[]).map((r) => [r.status, r.n]),
  );
  const shops = db
    .prepare(
      `SELECT s.*, u.username owner, u.email owner_email,
              (SELECT COUNT(*) FROM shop_items i WHERE i.shop_id = s.id) items,
              (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id) orders
       FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.status = ? ORDER BY s.created_at`,
    )
    .all(st) as Row[];

  return (
    <div style={{ maxWidth: 900 }}>
      <h1>Sklepy</h1>
      <nav className="tabs">
        {(Object.keys(SHOP_STATUS_LABEL) as ShopStatus[]).map((k) => (
          <Link key={k} href={`/admin/sklepy?status=${k}`} className={k === st ? 'active' : ''}>
            {SHOP_STATUS_LABEL[k]} <span>{counts[k] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {shops.length === 0 && <p className="muted">Brak sklepów w tej grupie.</p>}
      {shops.map((s) => (
        <article key={s.id} className="panel">
          <div className="order-head">
            <div>
              <h3 style={{ margin: 0 }}><Link href={`/sklepy/${s.slug}`}>{s.name}</Link></h3>
              <div className="muted small">zgłoszony {timeAgo(s.created_at)} przez <Link href={`/u/${s.owner}`}>{s.owner}</Link> ({s.owner_email ?? 'bez maila'})</div>
            </div>
            <span className="muted small">{s.items} płyt · {s.orders} zamówień</span>
          </div>
          <dl className="order-buyer">
            <div><dt>Adres</dt><dd>{fullAddress(s)} {s.lat == null ? <span className="tag tag-chce">brak na mapie</span> : <a href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=18/${s.lat}/${s.lng}`} target="_blank" rel="noreferrer">sprawdź na mapie</a>}</dd></div>
            {s.nip && <div><dt>NIP</dt><dd>{s.nip} · <a href={`https://wyszukiwarkaregon.stat.gov.pl/appBIR/index.aspx`} target="_blank" rel="noreferrer">REGON</a></dd></div>}
            <div><dt>Kontakt</dt><dd>{[s.phone, s.email, s.website].filter(Boolean).join(' · ') || '—'}</dd></div>
            {s.description && <div><dt>Opis</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{s.description}</dd></div>}
            {s.status_note && <div><dt>Notatka</dt><dd>{s.status_note}</dd></div>}
          </dl>
          <form action={reviewShop} className="order-actions">
            <input type="hidden" name="shop_id" value={s.id} />
            <input name="note" maxLength={1000} placeholder="Uwagi dla sklepu (przy odrzuceniu lub zawieszeniu trafią w mailu)" />
            <div className="order-buttons">
              {s.status !== 'approved' && <button name="decision" value="approved" className="btn btn-small">Zatwierdź</button>}
              {s.status === 'pending' && <button name="decision" value="rejected" className="btn btn-small btn-ghost">Odrzuć</button>}
              {s.status === 'approved' && <button name="decision" value="suspended" className="btn btn-small btn-ghost">Zawieś</button>}
            </div>
          </form>
        </article>
      ))}
    </div>
  );
}
