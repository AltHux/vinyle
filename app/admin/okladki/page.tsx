/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { removeUploadedCover, reviewCover } from '@/app/cover-actions';
import { Cover } from '@/components/Cover';
import { currentUser, isAdmin } from '@/lib/auth';
import { COVER_STATUS_LABEL, REJECT_REASONS, type CoverStatus } from '@/lib/cover-uploads';
import { db } from '@/lib/db';
import { timeAgo } from '@/lib/time';

export const metadata = { title: 'Zdjęcia okładek do sprawdzenia' };

type Row = {
  id: number; file: string; width: number | null; height: number | null; status: CoverStatus; note: string | null;
  created_at: string; reviewed_at: string | null;
  album_id: number; slug: string; title: string; year: number | null; cover_url: string | null; artist: string;
  username: string | null; shop: string | null; shop_slug: string | null; uploads_ok: number; uploads_bad: number;
};

const TABS: CoverStatus[] = ['pending', 'approved', 'rejected', 'removed'];

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!isAdmin(await currentUser())) notFound();
  const { status = 'pending' } = await searchParams;
  const st = (TABS as string[]).includes(status) ? (status as CoverStatus) : 'pending';
  const counts = Object.fromEntries(
    (db.prepare('SELECT status, COUNT(*) n FROM cover_uploads GROUP BY status').all() as { status: string; n: number }[]).map((r) => [r.status, r.n]),
  );
  const rows = db
    .prepare(
      `SELECT c.id, c.file, c.width, c.height, c.status, c.note, c.created_at, c.reviewed_at,
              a.id album_id, a.slug, a.title, a.year, a.cover_url, ar.name artist,
              u.username, s.name shop, s.slug shop_slug,
              (SELECT COUNT(*) FROM cover_uploads x WHERE x.user_id = c.user_id AND x.status IN ('approved', 'replaced')) uploads_ok,
              (SELECT COUNT(*) FROM cover_uploads x WHERE x.user_id = c.user_id AND x.status IN ('rejected', 'removed')) uploads_bad
       FROM cover_uploads c JOIN albums a ON a.id = c.album_id JOIN artists ar ON ar.id = a.artist_id
       LEFT JOIN users u ON u.id = c.user_id LEFT JOIN shops s ON s.id = c.shop_id
       WHERE c.status = ? ORDER BY ${st === 'pending' ? 'c.id' : 'COALESCE(c.reviewed_at, c.created_at) DESC'} LIMIT 100`,
    )
    .all(st) as Row[];

  return (
    <div style={{ maxWidth: 900 }}>
      <h1>Zdjęcia okładek</h1>
      <p className="muted">
        Zatwierdzaj tylko zdjęcia przodu okładki zrobione samodzielnie: bez osób, bez cudzych znaków wodnych, nie zrzuty ze sklepów i serwisów.
        Przy odrzuceniu autor dostaje mail z powodem.
      </p>
      <nav className="tabs">
        {TABS.map((k) => (
          <Link key={k} href={`/admin/okladki?status=${k}`} className={k === st ? 'active' : ''}>
            {COVER_STATUS_LABEL[k]} <span>{counts[k] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {rows.length === 0 && <p className="muted">Nic tu nie ma.</p>}
      <div className="cover-queue">
        {rows.map((r) => (
          <article key={r.id} className="panel cover-card">
            <div className="pair">
              {r.status === 'pending' || r.status === 'approved' ? (
                <a href={`/okladka/${r.file}`} target="_blank" rel="noopener"><img src={`/okladka/${r.file}`} alt={`Zdjęcie: ${r.artist} – ${r.title}`} /></a>
              ) : (
                <Cover title={r.title} artist={r.artist} url={null} size="md" />
              )}
              {r.width && <span className="muted small">{r.width}×{r.height} px</span>}
            </div>
            <div>
              <h3 style={{ margin: 0 }}>
                <Link href={`/plyta/${r.slug}`} target="_blank">{r.artist} – {r.title}</Link>
                {r.year && <span className="muted"> ({r.year})</span>}
              </h3>
              <div className="muted small">
                {timeAgo(r.created_at)} od {r.username ? <Link href={`/u/${encodeURIComponent(r.username)}`}>{r.username}</Link> : 'usuniętego konta'}
                {r.shop && <> (sklep <Link href={`/sklepy/${r.shop_slug}`}>{r.shop}</Link>)</>}
                {r.username && <> · wcześniej {r.uploads_ok} zatwierdzonych, {r.uploads_bad} odrzuconych</>}
              </div>
              <p className="small" style={{ marginBottom: 0 }}>
                <a href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${r.artist} ${r.title} vinyl`)}`} target="_blank" rel="noreferrer">
                  Porównaj z okładką w Google Grafika
                </a>
              </p>
              {r.note && <p className="small muted">Powód: {r.note}</p>}
              {r.status === 'pending' && (
                <>
                  <form action={reviewCover}>
                    <input type="hidden" name="upload_id" value={r.id} />
                    <button name="decision" value="approve" className="btn btn-small">Zatwierdź{r.cover_url ? ' i zastąp obecną' : ''}</button>
                  </form>
                  <form action={reviewCover}>
                    <input type="hidden" name="upload_id" value={r.id} />
                    <select name="reason" defaultValue="jakosc" aria-label="Powód odrzucenia">
                      {Object.entries(REJECT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input name="note" maxLength={500} placeholder="Uwagi dla autora (opcjonalnie)" />
                    <button name="decision" value="reject" className="btn btn-small btn-ghost">Odrzuć</button>
                  </form>
                </>
              )}
              {r.status === 'approved' && (
                <form action={removeUploadedCover}>
                  <input type="hidden" name="upload_id" value={r.id} />
                  <input name="note" maxLength={500} placeholder="Powód (np. zgłoszenie naruszenia)" />
                  <button className="btn btn-small btn-ghost">Zdejmij ze strony</button>
                </form>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
