import Link from 'next/link';
import { ActionForm } from '@/components/ActionForm';
import { unsubscribeWish } from '@/app/wish-actions';

export const metadata = { title: 'Wypisz się z alertów', robots: { index: false } };

/** Link z maila prowadzi tutaj; wypisanie wymaga kliknięcia, żeby skanery linków w poczcie nie robiły tego same. */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = '' } = await searchParams;
  return (
    <div className="auth panel">
      <h1>Maile o liście życzeń</h1>
      <p>Wysyłamy je, gdy płyta, którą oznaczyłeś jako „Chcę kupić”, pojawi się w sklepie albo stanieje.</p>
      <ActionForm action={unsubscribeWish} submit="Wypisz mnie">
        <input type="hidden" name="t" value={t} />
      </ActionForm>
      <p className="small muted" style={{ marginTop: 16 }}>
        Lista życzeń zostaje bez zmian. Maile włączysz z powrotem na stronie <Link href="/lista-zyczen" style={{ color: 'var(--accent)' }}>listy życzeń</Link>.
      </p>
    </div>
  );
}
