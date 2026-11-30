import Link from 'next/link';
import { notFound } from 'next/navigation';
import { importBnEdition } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { currentUser, isAdmin } from '@/lib/auth';
import { previewBn } from '@/lib/bn';

export const metadata = { title: 'Import z Biblioteki Narodowej' };

export default async function BnImportPage({ searchParams }: {
  searchParams: Promise<{ title?: string | string[]; sinceId?: string | string[] }>;
}) {
  if (!isAdmin(await currentUser())) notFound();
  const params = await searchParams;
  const title = typeof params.title === 'string' ? params.title.trim().slice(0, 120) : '';
  const sinceId = typeof params.sinceId === 'string' && /^\d{1,16}$/.test(params.sinceId) ? params.sinceId : undefined;
  let preview: Awaited<ReturnType<typeof previewBn>> | undefined;
  if (title) {
    try {
      preview = await previewBn(title, sinceId);
    } catch (error) {
      console.error('Podgląd BN:', error);
    }
  }

  return (
    <div className="form-page" style={{ maxWidth: 820 }}>
      <Link href="/admin/import">← Import katalogu</Link>
      <h1>Import z Biblioteki Narodowej</h1>
      <p className="muted">Wyszukaj tytuł, porównaj wydania i wybierz rekord do dodania. Wyszukiwanie nie zapisuje zmian.</p>
      <form action="/admin/import/bn" method="get" className="panel">
        <div className="field">
          <label htmlFor="title">Tytuł albumu</label>
          <input id="title" name="title" required maxLength={120} defaultValue={title} placeholder="np. Astigmatic" />
        </div>
        <button className="btn">Pokaż wydania</button>
      </form>
      {title && !preview && <p className="error">Nie udało się pobrać danych z BN. Spróbuj ponownie.</p>}
      {preview?.editions.length === 0 && <p>Brak obsługiwanych polskich wydań winylowych na tej stronie wyników.</p>}
      {preview?.editions.map((edition) => (
        <div key={edition.id} className="panel">
          <h2>{edition.artist} – {edition.title}</h2>
          <p>{[edition.label, edition.catalogNumbers.join(" / "), edition.year, edition.format].filter(Boolean).join(' · ')}</p>
          <p className="muted">Rekord BN {edition.id}</p>
          {edition.status === 'imported' && <p>Już zaimportowano.</p>}
          {edition.status === 'review' && <p>Do ręcznego sprawdzenia. Możliwe dopasowanie w katalogu lub brak numeru katalogowego.</p>}
          {edition.status === 'ready' && (
            <ActionForm action={importBnEdition} submit="Dodaj wydanie">
              <input type="hidden" name="bn_id" value={edition.id} />
              <p>{edition.albumId ? 'Dodaj do istniejącego albumu.' : 'Utwórz album i dodaj wydanie.'}</p>
            </ActionForm>
          )}
        </div>
      ))}
      {preview?.next && preview.next !== sinceId && (
        <Link href={{ pathname: '/admin/import/bn', query: { title, sinceId: preview.next } }}>Następna strona wyników</Link>
      )}
    </div>
  );
}
