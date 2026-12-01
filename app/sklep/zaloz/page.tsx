import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/ActionForm';
import { ShopFields } from '@/components/ShopFields';
import { registerShop } from '@/app/shop-actions';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { shopOf } from '@/lib/shops';

export const metadata = { title: 'Załóż konto sklepu' };

export default async function Page() {
  const user = await requireUser('/sklep/zaloz');
  if (shopOf(user.id)) redirect('/sklep/panel');
  const verified = db.prepare('SELECT 1 FROM users WHERE id = ? AND email_verified_at IS NOT NULL').get(user.id);

  return (
    <div className="form-page">
      <span className="eyebrow">Dla sklepów płytowych</span>
      <h1>Pokaż swój sklep kolekcjonerom</h1>
      <ol className="steps">
        <li><b>Zgłoś sklep</b> z adresem. Pokażemy go na mapie sklepów.</li>
        <li><b>Dodaj płyty</b> z katalogu Vinyle z ceną, liczbą sztuk i stanem.</li>
        <li><b>Przyjmuj zamówienia.</b> Klient rezerwuje płyty do odbioru albo wysyłki i płaci bezpośrednio Tobie.</li>
      </ol>
      <p className="muted small">
        Każdy sklep sprawdzamy przed publikacją, zwykle w ciągu doby. Asortyment możesz dodawać od razu, a kupujący zobaczą go po weryfikacji.
      </p>
      {!verified && (
        <p className="error">
          Zamówienia przychodzą mailem, więc najpierw <Link href="/profil" style={{ textDecoration: 'underline' }}>dodaj i potwierdź adres e-mail w profilu</Link>.
        </p>
      )}
      <ActionForm action={registerShop} submit="Zgłoś sklep do weryfikacji" className="panel">
        <ShopFields />
        <label className="check">
          <input type="checkbox" name="terms" required />
          <span>
            Prowadzę ten sklep i akceptuję <Link href="/regulamin#sklepy" target="_blank">regulamin dla sklepów</Link>: jako sprzedawca
            odpowiadam za ceny, opisy, realizację zamówień, zwroty i reklamacje.
          </span>
        </label>
      </ActionForm>
    </div>
  );
}
