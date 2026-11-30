import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/ActionForm';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { Cover } from '@/components/Cover';
import { ItemFields, releaseLabel } from '@/components/ItemFields';
import { addItem } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { findByBarcode, normalizeBarcode, type BarcodeHit } from '@/lib/discogs';
import { CONDITION_SHORT, shopOf, zl, type Condition } from '@/lib/shops';

export const metadata = { title: 'Skanuj płytę' };

type Release = { id: number; label: string | null; catalog_no: string | null; year: number | null; country: string | null; format: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<{ kod?: string; auto?: string }> }) {
  const user = await requireUser('/sklep/skanuj');
  const shop = shopOf(user.id);
  if (!shop) redirect('/sklep/zaloz');
  const sp = await searchParams;

  if (!sp.kod) {
    return (
      <div className="scan-page">
        <Head />
        <BarcodeScanner autoStart={sp.auto === '1'} />
      </div>
    );
  }

  const code = normalizeBarcode(sp.kod);
  let hit: BarcodeHit | null = null;
  let problem = '';
  if (!code) problem = 'To nie wygląda na kod kreskowy płyty (8, 12 albo 13 cyfr).';
  else {
    try {
      hit = await findByBarcode(code, user.id);
    } catch (e) {
      problem = /token/i.test((e as Error).message)
        ? 'Wyszukiwanie w Discogs jest chwilowo niedostępne (brak klucza API na serwerze).'
        : 'Nie udało się połączyć z Discogs. Spróbuj ponownie za chwilę.';
    }
  }

  const album = hit
    ? (db
        .prepare('SELECT a.id, a.title, a.slug, a.year, a.cover_url, ar.name artist FROM albums a JOIN artists ar ON ar.id = a.artist_id WHERE a.id = ?')
        .get(hit.albumId) as { id: number; title: string; slug: string; year: number | null; cover_url: string | null; artist: string } | undefined)
    : undefined;
  const releases = album
    ? (db.prepare('SELECT id, label, catalog_no, year, country, format FROM releases WHERE album_id = ? ORDER BY year').all(album.id) as Release[])
    : [];
  const release = hit?.releaseId ? releases.find((r) => r.id === hit.releaseId) : undefined;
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
            <div className="scan-album">
              <Link href={`/plyta/${album.slug}`}><Cover title={album.title} artist={album.artist} url={album.cover_url} size="md" /></Link>
              <div>
                <span className="eyebrow">{hit?.fromDiscogs ? 'Znalezione w Discogs, dodane do katalogu' : 'Znalezione w katalogu'}</span>
                <h2><Link href={`/plyta/${album.slug}`}>{album.title}</Link></h2>
                <p className="muted" style={{ margin: 0 }}>{album.artist}{album.year && `, ${album.year}`}</p>
                <p className="small muted" style={{ margin: '6px 0 0' }}>
                  {release ? releaseLabel(release) : 'Nie rozpoznaliśmy konkretnego wydania, wybierz je poniżej.'}
                  <span className="catno"> · {code}</span>
                </p>
              </div>
            </div>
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
