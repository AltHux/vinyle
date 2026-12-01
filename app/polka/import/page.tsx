import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { userImports, type UserImport } from '@/lib/discogs-collection';
import { plural } from '@/lib/plural';
import { ActionForm } from '@/components/ActionForm';
import { AutoRefresh } from '@/components/AutoRefresh';
import { startCollectionImport, stopCollectionImport } from '@/app/discogs-import-actions';

export const metadata = { title: 'Import z Discogs' };

const STATUS: Record<UserImport['status'], string> = {
  running: 'Trwa',
  done: 'Gotowe',
  failed: 'Przerwany przez błąd',
  stopped: 'Zatrzymany',
};
const LISTS: Record<string, string> = { collection: 'kolekcja', wantlist: 'lista życzeń' };

const albums = (n: number) => `${n} ${plural(n, 'płyta', 'płyty', 'płyt')}`;

function Progress({ job }: { job: UserImport }) {
  if (job.phase === 'lista') {
    return (
      <div className="import-progress">
        <span>Dodaję płyty na półkę: {job.done} z {job.total}</span>
        <progress value={job.done} max={Math.max(job.total, 1)} />
      </div>
    );
  }
  return (
    <div className="import-progress">
      <span>
        Płyty są już na półce. Uzupełniam katalog o tracklisty i wydania: {job.enrich_done} z {job.enrich_total}
      </span>
      <progress value={job.enrich_done} max={Math.max(job.enrich_total, 1)} />
      {job.enrich_total - job.enrich_done > 20 && (
        <span className="small muted" style={{ fontWeight: 400 }}>
          Zostało ok. {Math.ceil(((job.enrich_total - job.enrich_done) * 2.2) / 60)} min. Możesz zamknąć tę stronę.
        </span>
      )}
    </div>
  );
}

function Job({ job, username }: { job: UserImport; username: string }) {
  return (
    <div className="panel">
      <h3 style={{ marginBottom: 4 }}>
        {STATUS[job.status]} · Discogs: {job.discogs_user}
      </h3>
      <p className="small muted" style={{ margin: 0 }}>
        {job.lists.split(',').map((l) => LISTS[l] ?? l).join(' i ')} · start {job.created_at.slice(0, 16)} UTC
      </p>
      {job.status === 'running' && <Progress job={job} />}
      <div className="import-stats">
        {job.lists.includes('collection') && <span>Z kolekcji (Mam): <b>{albums(job.owned)}</b></span>}
        {job.lists.includes('wantlist') && <span>Z listy życzeń (Chcę kupić): <b>{albums(job.wanted)}</b></span>}
        <span>Nowe w katalogu Vinyle: <b>{job.new_albums}</b></span>
        {job.not_vinyl > 0 && <span>Pominięte (CD, kasety i inne): <b>{job.not_vinyl}</b></span>}
      </div>
      {job.error && <p className="error">{job.error}</p>}
      {job.status === 'running' ? (
        <form action={stopCollectionImport}>
          <button className="btn btn-small btn-ghost">Zatrzymaj</button>
        </form>
      ) : (
        job.owned + job.wanted > 0 && (
          <Link href={`/u/${encodeURIComponent(username)}`} className="btn btn-small">Zobacz półkę</Link>
        )
      )}
    </div>
  );
}

export default async function ImportCollectionPage() {
  const user = await requireUser('/polka/import');
  const jobs = userImports(user.id);
  const running = jobs.find((j) => j.status === 'running');

  return (
    <div className="form-page" style={{ maxWidth: 720 }}>
      {running && <AutoRefresh />}
      <h1>Import kolekcji z Discogs</h1>
      <p className="muted">
        Przenieś na swoją półkę płyty, które masz w kolekcji na Discogs (jako „Mam”) i te z listy życzeń (jako „Chcę kupić”),
        razem z konkretnymi wydaniami i Twoimi ocenami. Płyt, których brakuje w katalogu Vinyle, dopiszemy. Importujemy tylko winyle.
      </p>

      {!running && (
        <div className="panel">
          <ActionForm action={startCollectionImport} submit="Importuj">
            <div className="field">
              <label htmlFor="discogs_user">Nazwa użytkownika na Discogs</label>
              <input
                id="discogs_user"
                name="discogs_user"
                required
                defaultValue={jobs[0]?.discogs_user ?? ''}
                placeholder="np. jan_kowalski albo link do profilu"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <label className="check"><input type="checkbox" name="collection" defaultChecked /> Kolekcja (na półce jako „Mam”)</label>
            <label className="check"><input type="checkbox" name="wantlist" defaultChecked /> Lista życzeń (jako „Chcę kupić”)</label>
            <p className="small muted">
              Kolekcja na Discogs musi być publiczna (Settings → Privacy). Nie potrzebujemy Twojego hasła ani tokena. Import możesz
              powtórzyć w każdej chwili: dopisze tylko nowe płyty i niczego nie usunie z półki.
            </p>
          </ActionForm>
        </div>
      )}

      {jobs.map((j) => <Job key={j.id} job={j} username={user.username} />)}
    </div>
  );
}
