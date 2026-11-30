import Link from 'next/link';
import { addToCart } from '@/app/shop-actions';

/** "Do koszyka" dla oferty sklepu (też na stronie płyty). */
export function CartButton({ itemId, inCart, stock, own, back, logged }: { itemId: number; inCart: number | null; stock: number; own: boolean; back: string; logged: boolean }) {
  if (own) return <span className="muted small">Twoja oferta</span>;
  if (!logged) return <Link href={`/logowanie?next=${encodeURIComponent(back)}`} className="btn btn-small btn-ghost" title="Zaloguj się, żeby kupić">Do koszyka</Link>;
  if (inCart && inCart >= stock) return <Link href="/koszyk" className="btn btn-small btn-ghost">✓ W koszyku</Link>;
  return (
    <form action={addToCart}>
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="back" value={back} />
      <button className="btn btn-small">{inCart ? `+1 (masz ${inCart})` : 'Do koszyka'}</button>
    </form>
  );
}
