import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { collectionStats, type Bucket, type Tally } from '@/lib/stats';
import { valuation, valueHistory } from '@/lib/valuation';
import { zl } from '@/lib/shops';
import { plural } from '@/lib/plural';
import { ValueChart } from '@/components/ValueChart';

export const metadata = { title: 'Statystyki kolekcji' };

const plyt = (n: number) => `${n} ${plural(n, 'płyta', 'płyty', 'płyt')}`;

function Bars({ title, t: { buckets: data, rest, unknown }, note }: { title: string; t: Tally; note?: string }) {
  const max = Math.max(...data.map((b) => b.count), 1);
  return (
    <section className="stat-card">
      <h2>{title}</h2>
      {data.length === 0 ? (
        <p className="small muted">Brak danych.</p>
      ) : (
        <ul className="bars">
          {data.map((b) => (
            <li key={b.label} title={`${b.label}: ${plyt(b.count)}`}>
              <span className="bar-label">{b.href ? <Link href={b.href}>{b.label}</Link> : b.label}</span>
              <span className="bar-track"><span className="bar-fill" style={{ width: `${(b.count / max) * 100}%` }} /></span>
              <span className="bar-value">{b.count}</span>
            </li>
          ))}
        </ul>
      )}
      {(unknown > 0 || note || rest) && (
        <p className="small muted stat-note">
          {rest && <>Poza listą: jeszcze {rest.kinds} {plural(rest.kinds, 'pozycja', 'pozycje', 'pozycji')}, razem {plyt(rest.count)}. </>}
          {unknown > 0 && <>Bez danych: {plyt(unknown)}. </>}
          {note}
        </p>
      )}
    </section>
  );
}

function Decades({ data, unknown }: { data: Bucket[]; unknown: number }) {
  const max = Math.max(...data.map((b) => b.count), 1);
  return (
    <section className="stat-card stat-wide">
      <h2>Dekady</h2>
      {data.length === 0 ? (
        <p className="small muted">Płyty na półce nie mają podanego roku.</p>
      ) : (
        <div className="columns" role="list">
          {data.map((b) => (
            <div key={b.label} className="column" role="listitem" title={`Lata ${b.label}–${Number(b.label) + 9}: ${plyt(b.count)}`}>
              <span className="column-value">{b.count || ''}</span>
              <span className="column-bar" style={{ height: `${(b.count / max) * 100}%` }} />
              <span className="column-label">{b.label.slice(0, 2) === '19' ? `'${b.label.slice(2)}` : b.label}</span>
            </div>
          ))}
        </div>
      )}
      <p className="small muted stat-note">
        Według roku pierwszego wydania albumu (a gdy go brak, roku Twojego pressingu).
        {unknown > 0 && <> Bez roku: {plyt(unknown)}.</>}
      </p>
    </section>
  );
}

export default async function StatsPage() {
  const user = await requireUser('/statystyki');
  const stats = collectionStats(user.id);
  const v = stats ? valuation(user.id) : null;
  const history = stats ? valueHistory(user.id) : [];
  const first = history[0];
  const last = history[history.length - 1];
  const change = first && last && history.length > 1 ? last.total - first.total : null;

  if (!stats) {
    return (
      <div className="coll-stats">
        <div className="user-head stats-head">
          <span className="eyebrow">Statystyki kolekcji</span>
          <h1 style={{ margin: '4px 0 0' }}>Tu zobaczysz swoją kolekcję w liczbach</h1>
        </div>
        <p className="empty">
          Na półce „Mam” nie ma jeszcze płyt. <Link href="/plyty" style={{ color: 'var(--accent)' }}>Przeglądaj katalog</Link> i oznaczaj, co masz.
        </p>
      </div>
    );
  }

  return (
    <div className="coll-stats">
      <div className="user-head stats-head">
        <span className="eyebrow">Statystyki kolekcji</span>
        <div className="stat-tiles">
          <div className="stat-tile">
            <span className="stat-num">{stats.items}</span>
            <span className="small muted">{plural(stats.items, 'płyta', 'płyty', 'płyt')} na półce „Mam”</span>
          </div>
          <div className="stat-tile">
            <span className="stat-num">{stats.artistCount}</span>
            <span className="small muted">{plural(stats.artistCount, 'artysta', 'artystów', 'artystów')}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-num">{stats.genreCount}</span>
            <span className="small muted">{plural(stats.genreCount, 'gatunek', 'gatunki', 'gatunków')}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-num">{v?.priced ? zl(v.total) : last ? zl(last.total) : '—'}</span>
            <span className="small muted">
              wartość kolekcji
              {change != null && change !== 0 && (
                <> · <span className={change > 0 ? 'up' : 'down'}>{change > 0 ? '▲' : '▼'} {zl(Math.abs(change))}</span> od {new Date(`${first.day}T12:00:00`).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}</>
              )}
            </span>
          </div>
          {stats.avgRating != null && (
            <div className="stat-tile">
              <span className="stat-num">{stats.avgRating.toFixed(1).replace('.', ',')}<small>/10</small></span>
              <span className="small muted">średnia Twoich ocen ({stats.rated})</span>
            </div>
          )}
        </div>
      </div>

      <section className="stat-card stat-wide">
        <div className="stat-card-head">
          <h2>Wartość kolekcji w czasie</h2>
          <Link href="/wycena" className="btn btn-small btn-ghost">Szczegóły wyceny</Link>
        </div>
        {history.length >= 2 ? (
          <>
            <ValueChart points={history} />
            <p className="small muted stat-note">
              Linia to szacunek, jasne pasmo to przedział od najniższej do najwyższej ceny. Zapisujemy jedną wartość dziennie, przy każdym
              przeliczeniu wyceny. Zmiana wynika zarówno z cen, jak i z płyt dodanych lub zdjętych z półki.
            </p>
          </>
        ) : (
          <p className="small muted">
            {history.length === 1
              ? `Pierwsza wartość zapisana ${new Date(`${history[0].day}T12:00:00`).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}: ${zl(history[0].total)}. `
              : 'Kolekcja nie ma jeszcze wyceny. '}
            Wykres pojawi się, gdy zbierzemy wartości z co najmniej dwóch dni. Zapisujemy je, gdy otwierasz wycenę albo swoją półkę.
          </p>
        )}
      </section>

      <Decades data={stats.decades.buckets} unknown={stats.decades.unknown} />

      <div className="stat-grid">
        <Bars title="Gatunki" t={stats.genres} note="Płyta może mieć kilka gatunków." />
        <Bars title="Artyści" t={stats.artists} />
        <Bars
          title="Kraje wydania"
          t={stats.countries}
          note="Kraj Twojego pressingu, a gdy go nie wskazano, kraj artysty."
        />
        <Bars
          title="Wytwórnie"
          t={stats.labels}
          note={stats.labels.unknown > 0 ? 'Wytwórnię znamy tylko dla płyt ze wskazanym wydaniem.' : undefined}
        />
      </div>
    </div>
  );
}
