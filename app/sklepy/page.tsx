import Link from 'next/link';
import { ShopMap } from '@/components/ShopMap';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { plural } from '@/lib/plural';
import { fullAddress, shopOf } from '@/lib/shops';

export const metadata = { title: 'Sklepy płytowe', description: 'Mapa sklepów z płytami winylowymi i ich oferta.' };

type Row = { id: number; name: string; slug: string; street: string; postal_code: string; city: string; lat: number | null; lng: number | null; description: string | null; items: number; units: number };

export default async function Page({ searchParams }: { searchParams: Promise<{ miasto?: string }> }) {
  const { miasto = '' } = await searchParams;
  const user = await currentUser();
  const mine = user ? shopOf(user.id) : undefined;
  const all = db
    .prepare(
      `SELECT s.id, s.name, s.slug, s.street, s.postal_code, s.city, s.lat, s.lng, s.description,
              (SELECT COUNT(*) FROM shop_items i WHERE i.shop_id = s.id AND i.quantity > 0) items,
              (SELECT COALESCE(SUM(quantity), 0) FROM shop_items i WHERE i.shop_id = s.id) units
       FROM shops s WHERE s.status = 'approved' ORDER BY s.city, s.name`,
    )
    .all() as Row[];
  const cities = [...new Map(all.map((s) => [s.city.toLowerCase(), s.city])).values()];
  const shops = miasto ? all.filter((s) => s.city.toLowerCase() === miasto.toLowerCase()) : all;
  const onMap = shops.filter((s) => s.lat != null && s.lng != null);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">Kup na winylu</span>
          <h1 style={{ marginBottom: 6 }}>Sklepy płytowe</h1>
          <p className="muted" style={{ margin: 0 }}>
            {all.length > 0
              ? `${all.length} ${plural(all.length, 'sklep', 'sklepy', 'sklepów')} w ${cities.length} ${plural(cities.length, 'mieście', 'miastach', 'miastach')}. Zarezerwuj płytę online i odbierz ją w sklepie.`
              : 'Tu pojawią się sklepy z płytami winylowymi z całej Polski.'}
          </p>
        </div>
        {mine ? (
          <Link href="/sklep/panel" className="btn btn-ghost">Panel mojego sklepu</Link>
        ) : (
          <Link href="/sklep/zaloz" className="btn">Masz sklep? Dodaj go</Link>
        )}
      </div>

      {cities.length > 1 && (
        <div className="chips" style={{ margin: '18px 0' }}>
          <Link href="/sklepy" className={`chip ${miasto ? '' : 'active'}`}>Wszystkie</Link>
          {cities.map((c) => (
            <Link key={c} href={`/sklepy?miasto=${encodeURIComponent(c)}`} className={`chip ${c.toLowerCase() === miasto.toLowerCase() ? 'active' : ''}`}>{c}</Link>
          ))}
        </div>
      )}

      <div className="shops-layout">
        <ShopMap shops={onMap.map((s) => ({ slug: s.slug, name: s.name, lat: s.lat!, lng: s.lng!, address: fullAddress(s), items: s.items }))} height={520} />
        <ul className="shop-list">
          {shops.map((s) => (
            <li key={s.id}>
              <Link href={`/sklepy/${s.slug}`} className="shop-card">
                <span className="shop-badge" aria-hidden>{s.name.slice(0, 1)}</span>
                <span>
                  <b>{s.name}</b>
                  <span className="muted small">{fullAddress(s)}</span>
                  <span className="small">{s.items} {plural(s.items, 'płyta', 'płyty', 'płyt')} w ofercie</span>
                </span>
              </Link>
            </li>
          ))}
          {shops.length === 0 && (
            <li className="empty">
              <p><b>Jeszcze nie ma tu sklepów.</b></p>
              <p className="muted small">Prowadzisz sklep z płytami? <Link href="/sklep/zaloz" style={{ color: 'var(--accent)' }}>Załóż konto sklepu</Link>, to bezpłatne.</p>
            </li>
          )}
        </ul>
      </div>
    </>
  );
}
