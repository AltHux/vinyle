import Link from 'next/link';
import { ScanAlbumHead } from '@/components/ScanAlbumHead';
import { ScanCoverPanel } from '@/components/ScanCoverPanel';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/ActionForm';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { ItemFields } from '@/components/ItemFields';
import { addItem } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { lookupBarcode } from '@/lib/scan';
import { CONDITION_SHORT, shopOf, zl, type Condition } from '@/lib/shops';

export const metadata = { title: 'Skanuj płytę' };

export default async function Page({ searchParams }: { searchParams: Promise<{ kod?: string; auto?: string }> }) {
  const user = await requireUser('/sklep/skanuj');
  const shop = shopOf(user.id);
  if (!shop) redirect('/sklep/zaloz');
  const sp = await searchParams;

  if (!sp.kod) {
    return (
      <div className="scan-page">
        <Head />
        <BarcodeScanner autoStart={sp.auto === '1'} target="/sklep/skanuj" />
      </div>
    );
  }

  const { code, problem, fromDiscogs, album, releases, release } = await lookupBarcode(sp.kod, user.id);
  const mine = album
    ? (db
        .prepare('SELECT id, price, quantity, condition, release_id FROM shop_items WHERE shop_id = ? AND album_id = ? ORDER BY price')
        .all(shop.id, album.id) as { id: number; price: number; quantity: number; condition: Condition; release_id: number | null }[])
    : [];

  return (
    <div className="scan-page">
      <Head />
      {!album && (
        <section className="panel scan-miss">
          <p className="eyebrow">Kod {sp.kod}</p>
          <h2>{problem ? 'Coś poszło nie tak' : 'Nie znaleźliśmy tej płyty'}</h2>
          <p className="muted">
            {problem || 'Tego kodu nie ma ani w katalogu Vinyle, ani w Discogs. Możesz dodać płytę do katalogu ręcznie i potem do sklepu.'}
          </p>
          <div className="scan-actions">
            <Link href="/sklep/skanuj?auto=1" className="btn">Skanuj ponownie</Link>
            {!problem && <Link href="/dodaj" className="btn btn-ghost">Dodaj płytę ręcznie</Link>}
          </div>
        </section>
      )}
      {album && (
        <>
          <section className="panel scan-hit">
            <ScanAlbumHead album={album} release={release} code={code} fromDiscogs={fromDiscogs} />
            {mine.length > 0 && (
              <div className="notice scan-mine">
                Masz już w sklepie:{' '}
                {mine.map((m, n) => (
                  <span key={m.id}>
                    {n > 0 && ', '}
                    {m.quantity} szt. {CONDITION_SHORT[m.condition]} za {zl(m.price)}
                  </span>
                ))}
                . <Link href={`/sklep/panel?tab=asortyment&f=${encodeURIComponent(album.title)}`}>Zmień w asortymencie</Link>
              </div>
            )}
            <ActionForm action={addItem} submit="Dodaj do asortymentu" className="scan-form">
              <input type="hidden" name="album_id" value={album.id} />
              <ItemFields releases={releases} releaseId={release?.id} idPrefix="scan" />
            </ActionForm>
          </section>
          <ScanCoverPanel album={album} userId={user.id} />
          <div className="scan-actions">
            <Link href="/sklep/skanuj?auto=1" className="btn btn-ghost">Skanuj następną płytę</Link>
          </div>
        </>
      )}
    </div>
  );
}

function Head() {
  return (
    <header className="scan-head">
      <div>
        <span className="eyebrow">Panel sklepu</span>
        <h1>Skanuj płytę</h1>
      </div>
      <Link href="/sklep/panel?tab=asortyment" className="muted small">Asortyment →</Link>
    </header>
  );
}
