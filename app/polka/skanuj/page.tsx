import Link from 'next/link';
import { ScanAlbumHead } from '@/components/ScanAlbumHead';
import { ScanCoverPanel } from '@/components/ScanCoverPanel';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { releaseLabel } from '@/components/ItemFields';
import { addScanToShelf } from '@/app/actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { editionTags } from '@/lib/editions';
import { lookupBarcode } from '@/lib/scan';

export const metadata = { title: 'Skanuj płytę na półkę' };

export default async function Page({ searchParams }: { searchParams: Promise<{ kod?: string; auto?: string; dodano?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser(sp.kod ? `/polka/skanuj?kod=${encodeURIComponent(sp.kod)}` : '/polka/skanuj');

  if (!sp.kod) {
    return (
      <div className="scan-page">
        <Head username={user.username} />
        <p className="muted" style={{ marginTop: 0 }}>
          Zeskanuj kod kreskowy z okładki, a dodamy płytę do Twojej półki. Rozpoznajemy też konkretne wydanie.
        </p>
        <BarcodeScanner autoStart={sp.auto === '1'} target="/polka/skanuj" />
      </div>
    );
  }

  const { code, problem, fromDiscogs, album, releases, release } = await lookupBarcode(sp.kod, user.id);

  const shelf = album
    ? (db.prepare('SELECT status FROM shelf WHERE user_id = ? AND album_id = ?').get(user.id, album.id) as { status: string | null } | undefined)
    : undefined;
  const mine = album
    ? (db
        .prepare('SELECT ur.release_id, ur.status FROM user_releases ur JOIN releases r ON r.id = ur.release_id WHERE ur.user_id = ? AND r.album_id = ?')
        .all(user.id, album.id) as { release_id: number; status: 'mam' | 'chce' }[])
    : [];
  const thisOne = release ? mine.find((m) => m.release_id === release.id)?.status : undefined;
  const added = sp.dodano === 'mam' || sp.dodano === 'chce' ? sp.dodano : null;

  return (
    <div className="scan-page">
      <Head username={user.username} />
      {!album && (
        <section className="panel scan-miss">
          <p className="eyebrow">Kod {sp.kod}</p>
          <h2>{problem ? 'Coś poszło nie tak' : 'Nie znaleźliśmy tej płyty'}</h2>
          <p className="muted">
            {problem || 'Tego kodu nie ma ani w katalogu Vinyle, ani w Discogs. Możesz dodać płytę do katalogu ręcznie, a potem oznaczyć ją na półce.'}
          </p>
          <div className="scan-actions">
            <Link href="/polka/skanuj?auto=1" className="btn">Skanuj ponownie</Link>
            {!problem && <Link href="/dodaj" className="btn btn-ghost">Dodaj płytę ręcznie</Link>}
          </div>
        </section>
      )}
      {album && (
        <>
          <section className="panel scan-hit">
            <ScanAlbumHead album={album} release={release} code={code} fromDiscogs={fromDiscogs} />

            {added ? (
              <p className="ok scan-done" role="status">
                {added === 'mam' ? 'Dodane do Twojej półki ✓' : 'Dodane do listy życzeń ✓'}
              </p>
            ) : (
              (shelf?.status || thisOne) && (
                <div className="notice scan-mine">
                  {thisOne === 'mam'
                    ? 'To wydanie masz już na półce.'
                    : shelf?.status === 'mam'
                      ? 'Ten album masz już na półce (może w innym wydaniu).'
                      : shelf?.status === 'chce'
                        ? 'Ten album jest na Twojej liście życzeń.'
                        : 'Ten album jest na Twojej półce jako przesłuchany.'}
                </div>
              )
            )}

            <form action={addScanToShelf} className="scan-form">
              <input type="hidden" name="album_id" value={album.id} />
              <input type="hidden" name="kod" value={code ?? ''} />
              {releases.length > 0 && (
                <div className="field">
                  <label htmlFor="scan-release">Wydanie</label>
                  <select id="scan-release" name="release_id" defaultValue={release?.id ?? ''}>
                    <option value="">Nie wiem / dowolne wydanie</option>
                    {releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {[releaseLabel(r), ...editionTags(r).filter((t) => ['clear', 'splatter', 'color', 'picture'].includes(t.key)).map((t) => t.label.toLowerCase())].join(' · ')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="scan-buttons">
                <button className="btn" name="status" value="mam">Mam, dodaj na półkę</button>
                <button className="btn btn-ghost" name="status" value="chce">Chcę, na listę życzeń</button>
              </div>
            </form>
          </section>
          <ScanCoverPanel album={album} userId={user.id} />
          <div className="scan-actions">
            <Link href="/polka/skanuj?auto=1" className="btn">Skanuj następną płytę</Link>
            <Link href={`/plyta/${album.slug}`} className="btn btn-ghost">Oceń i dodaj opinię</Link>
          </div>
        </>
      )}
    </div>
  );
}

function Head({ username }: { username: string }) {
  return (
    <header className="scan-head">
      <div>
        <span className="eyebrow">Moja półka</span>
        <h1>Skanuj płytę</h1>
      </div>
      <Link href={`/u/${encodeURIComponent(username)}`} className="muted small">Półka →</Link>
    </header>
  );
}
