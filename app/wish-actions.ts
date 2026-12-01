'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { parsePrice, zl } from '@/lib/shops';
import { syncWish, unsubscribeByToken, wishSettings } from '@/lib/wishlist';
import type { FormState } from './actions';

/** Próg ceny dla płyty z listy życzeń (puste pole = każda obniżka). */
export async function setWishPrice(_: FormState, fd: FormData): Promise<FormState> {
  const albumId = parseInt(String(fd.get('album_id') ?? ''), 10);
  const album = Number.isFinite(albumId)
    ? (db.prepare('SELECT id, slug FROM albums WHERE id = ?').get(albumId) as { id: number; slug: string } | undefined)
    : undefined;
  if (!album) return { error: 'Nie ma takiej płyty.' };
  const user = await requireUser(`/plyta/${album.slug}`);
  syncWish(user.id, album.id);
  if (!db.prepare('SELECT 1 FROM wish_alerts WHERE user_id = ? AND album_id = ?').get(user.id, album.id))
    return { error: 'Najpierw oznacz płytę jako „Chcę kupić”.' };
  const raw = String(fd.get('max_price') ?? '').trim();
  const max = raw ? parsePrice(raw) : null;
  if (raw && !max) return { error: 'Podaj kwotę, np. 120 albo 99,99.' };
  db.prepare('UPDATE wish_alerts SET max_price = ? WHERE user_id = ? AND album_id = ?').run(max, user.id, album.id);
  revalidatePath(`/plyta/${album.slug}`);
  revalidatePath('/lista-zyczen');
  return { ok: max ? `Napiszemy, gdy będzie za ${zl(max)} lub taniej.` : 'Napiszemy przy każdej nowej ofercie i obniżce.' };
}

/** Włącza lub wyłącza maile o liście życzeń. */
export async function setWishMail(fd: FormData) {
  const user = await requireUser('/lista-zyczen');
  wishSettings(user.id);
  db.prepare('UPDATE wish_settings SET mail = ? WHERE user_id = ?').run(fd.get('mail') === '1' ? 1 : 0, user.id);
  revalidatePath('/lista-zyczen');
}

/** Wypisanie się z linku w mailu, bez logowania. */
export async function unsubscribeWish(_: FormState, fd: FormData): Promise<FormState> {
  const name = unsubscribeByToken(String(fd.get('t') ?? ''));
  if (!name) return { error: 'Ten link jest nieaktualny. Zaloguj się i wyłącz maile na stronie listy życzeń.' };
  return { ok: 'Gotowe, nie będziemy już pisać o płytach z listy życzeń. Możesz to zmienić na stronie listy życzeń.' };
}
