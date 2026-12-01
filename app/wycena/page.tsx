import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { searchLinks, valuation } from '@/lib/valuation';
import { zl } from '@/lib/shops';
import { plural } from '@/lib/plural';
import { Cover } from '@/components/Cover';

export const metadata = { title: 'Wycena kolekcji' };

export default async function ValuationPage() {
  const user = await requireUser('/wycena');
  const v = valuation(user.id);
  const n = v.items.length;

  return (
    <div className="valuation">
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
          <Link href="/statystyki" className="small" style={{ color: 'var(--accent)' }}>Statystyki i wartość w czasie →</Link>
        </div>
      </div>

      <p className="small muted">
        Szacunek to mediana cen tej płyty w zweryfikowanych sklepach w Vinyle, a przedział to najtańsza i najdroższa oferta.
        Gdy wskażesz na stronie płyty swoje wydanie, wycena dotyczy dokładnie tego pressingu, jeśli sklepy je mają.
        Ceny na innych serwisach sprawdzisz linkami przy każdej płycie. Wycenę widzisz tylko Ty.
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
                  <span className="small muted">brak ofert w sklepach</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
