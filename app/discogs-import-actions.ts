'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { parseDiscogsUser, startUserImport, stopUserImport, type DiscogsList } from '@/lib/discogs-collection';
import type { FormState } from '@/app/actions';

// ---------- Import własnej kolekcji z Discogs na półkę ----------

export async function startCollectionImport(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser('/polka/import');
  const discogsUser = parseDiscogsUser(String(fd.get('discogs_user') ?? ''));
  if (!discogsUser) return { error: 'Podaj nazwę użytkownika Discogs albo link do swojego profilu lub kolekcji.' };
  const lists = (['collection', 'wantlist'] as const).filter((l) => fd.get(l)) as DiscogsList[];
  if (lists.length === 0) return { error: 'Zaznacz kolekcję, listę życzeń albo obie.' };
  try {
    await startUserImport(user.id, discogsUser, lists);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath('/polka/import');
  return undefined;
}

export async function stopCollectionImport() {
  const user = await requireUser('/polka/import');
  stopUserImport(user.id);
  revalidatePath('/polka/import');
}
