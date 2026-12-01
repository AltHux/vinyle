import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { searchLinks, startValuation, valuation, valuationJob } from '@/lib/valuation';
import { zl } from '@/lib/shops';
import { plural } from '@/lib/plural';
import { timeAgo } from '@/lib/time';
import { Cover } from '@/components/Cover';
import { AutoRefresh } from '@/components/AutoRefresh';
import { refreshValuation } from '@/app/actions';

export const metadata = { title: 'Wycena kolekcji' };

export default async function ValuationPage() {
  const user = await requireUser('/wycena');
  let v = valuation(user.id);
  // Przy pierwszym wejściu (albo po dodaniu płyt) od razu dociągamy brakujące ceny
  let job = valuationJob(user.id);
  if (v.missing > 0 && (!job || (job.finished && !job.error && Date.now() - job.finished > 60_000))) {
    job = startValuation(user.id);
    v = valuation(user.id);
  }
  const running = job && !job.finished;
  const n = v.items.length;

  return (
    <div className="valuation">
      {running && <AutoRefresh ms={3000} />}
      <div className="valuation-head user-head">
        <div>
          <span className="eyebrow">Wycena kolekcji</span>
          <div className="valuation-total">{v.priced ? zl(v.total) : '—'}</div>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {n} {plural(n, 'płyta', 'płyty', 'płyt')} na półce „Mam”, z ceną {v.priced}.
            {v.priced > 0 && v.low !== v.high && <> Przedział: {zl(v.low)} – {zl(v.high)}.</>}
          </p>
        </div>
        <div className="valuation-actions">
          {running ? (
            <div className="valuation-progress" role="status">
              <span>Pobieram ceny z Discogs: {job.done} z {job.total}</span>
              <progress max={job.total || 1} value={job.done} />
            </div>
          ) : (
            <form action={refreshValuation}>
              <input type="hidden" name="force" value="1" />
              <button className="btn btn-ghost btn-small">Odśwież ceny</button>
            </form>
          )}
          {v.lastFetched && <span className="small muted">Ceny z Discogs: {timeAgo(v.lastFetched)}</span>}
          <Link href="/statystyki" className="small" style={{ color: 'var(--accent)' }}>Statystyki i wartość w czasie →</Link>
        </div>
      </div>
      {job?.error && <p className="error">{job.error}</p>}

      <p className="small muted">
        Szacunek to sugerowana cena Discogs dla stanu VG+ (z historii sprzedaży), a gdy jej nie ma, mediana ofert sklepów w Vinyle,
        a na końcu najtańsza oferta na Discogs. Discogs podaje ceny w euro, przeliczamy je średnim kursem NBP. Gdy wskażesz na stronie
        płyty swoje wydanie, wycena dotyczy dokładnie tego pressingu. Wycenę widzisz tylko Ty.
      </p>

      {n === 0 ? (
        <p className="empty">
          Na półce „Mam” nie ma jeszcze płyt. <Link href="/plyty" style={{ color: 'var(--accent)' }}>Przeglądaj katalog</Link> i oznaczaj, co masz.
        </p>
      ) : (
        <ul className="valuation-list">
          {v.items.map((it) => (
            <li key={`${it.album_id}-${it.release_id ?? 'a'}`} className="valuation-item">
              <Link href={`/plyta/${it.slug}`} className="valuation-cover">
                <Cover title={it.title} artist={it.artist} url={it.cover_url} size="sm" />
              </Link>
              <div className="valuation-main">
                <Link href={`/plyta/${it.slug}`} className="card-title">{it.title}</Link>
                <span className="card-artist">{it.artist}</span>
                <span className="small muted">
                  {it.release ?? (
                    <>Wydanie nieokreślone · <Link href={`/plyta/${it.slug}#wydania`} style={{ color: 'var(--accent)' }}>wskaż swoje</Link></>
                  )}
                </span>
                {it.sources.length > 0 && (
                  <ul className="valuation-sources">
                    {it.sources.map((s) => (
                      <li key={s.name}>
                        {s.url ? (
                          <a href={s.url} {...(s.url.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {})}>{s.name}</a>
                        ) : s.name}
                        : <b>{zl(s.value)}</b> <span className="muted">({s.detail})</span>
                      </li>
                    ))}
                  </ul>
                )}
                <span className="valuation-links small muted">
                  Sprawdź też:{' '}
                  {searchLinks(it.artist, it.title).map((l, i) => (
                    <span key={l.name}>{i > 0 && ' · '}<a href={l.url} target="_blank" rel="noopener">{l.name}</a></span>
                  ))}
                </span>
              </div>
              <div className="valuation-price">
                {it.estimate != null ? (
                  <span className="price">{zl(it.estimate)}</span>
                ) : (
                  <span className="small muted">{it.missing && running ? 'pobieram…' : 'brak cen'}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
