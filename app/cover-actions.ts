'use server';

import { revalidatePath } from 'next/cache';
import { currentUser, isAdmin, requireUser } from '@/lib/auth';
import { shownCover } from '@/lib/cover-url';
import {
  COVER_DAILY_MAX,
  COVER_PENDING_MAX,
  coverPath,
  deleteCoverFile,
  REJECT_REASONS,
  saveCoverFile,
  uploadedFile,
} from '@/lib/cover-uploads';
import { db } from '@/lib/db';
import { appUrl, textMail, trySendMail } from '@/lib/mail';
import { hit, hits } from '@/lib/ratelimit';
import { shopOf } from '@/lib/shops';
import type { FormState } from './actions';

type AlbumRow = { id: number; slug: string; title: string; cover_url: string | null; artist: string };

const album = (id: number) =>
  db.prepare('SELECT a.id, a.slug, a.title, a.cover_url, ar.name artist FROM albums a JOIN artists ar ON ar.id = a.artist_id WHERE a.id = ?').get(id) as
    | AlbumRow
    | undefined;

/** Ustawia zdjęcie jako okładkę płyty; poprzednie wgrane zdjęcie tej płyty przechodzi do archiwum, a plik znika. */
function applyCover(uploadId: number, albumId: number, file: string, adminId: number) {
  db.transaction(() => {
    const prev = db
      .prepare("SELECT id, file FROM cover_uploads WHERE album_id = ? AND status = 'approved' AND id != ?")
      .all(albumId, uploadId) as { id: number; file: string }[];
    for (const p of prev) {
      db.prepare("UPDATE cover_uploads SET status = 'replaced', reviewed_at = CURRENT_TIMESTAMP WHERE id = ?").run(p.id);
      deleteCoverFile(p.file);
    }
    db.prepare("UPDATE cover_uploads SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ? WHERE id = ?").run(adminId, uploadId);
    // Sprawdzanie Cover Art Archive zostawia okładki spoza Discogs, więc nasze zdjęcie nie zostanie nadpisane
    db.prepare('UPDATE albums SET cover_url = ?, cover_checked_at = COALESCE(cover_checked_at, CURRENT_TIMESTAMP) WHERE id = ?').run(
      coverPath(file),
      albumId,
    );
  })();
}

/** Wgranie zdjęcia okładki przez użytkownika albo sklep. Od administratora od razu na stronie, od innych do sprawdzenia. */
export async function uploadCover(_: FormState, fd: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) return { error: 'Zaloguj się, aby dodać zdjęcie okładki.' };
  const a = album(Number(fd.get('album_id')));
  if (!a) return { error: 'Nie ma takiej płyty.' };
  const admin = isAdmin(user);
  if (shownCover(a.cover_url) && !admin) return { error: 'Ta płyta ma już okładkę.' };
  if (!fd.get('rights')) return { error: 'Potwierdź, że zdjęcie jest Twoje i możesz je udostępnić.' };

  if (!admin) {
    const key = `cover-upload:user:${user.id}`;
    if (hits(key, 24 * 60) >= COVER_DAILY_MAX) return { error: 'Na dziś to już dużo zdjęć. Spróbuj jutro.' };
    const { n } = db.prepare("SELECT COUNT(*) n FROM cover_uploads WHERE user_id = ? AND status = 'pending'").get(user.id) as { n: number };
    if (n >= COVER_PENDING_MAX) return { error: `Masz już ${n} zdjęć czekających na sprawdzenie. Poczekaj, aż je przejrzymy.` };
    hit(key);
  }

  const saved = await saveCoverFile(user.id, fd.get('cover') as File | null);
  if ('error' in saved) return saved;

  const shop = shopOf(user.id);
  const shopId = shop?.status === 'approved' ? shop.id : null;
  const id = Number(
    db
      .prepare('INSERT INTO cover_uploads (album_id, user_id, shop_id, file, width, height) VALUES (?, ?, ?, ?, ?, ?)')
      .run(a.id, user.id, shopId, saved.file, saved.width, saved.height).lastInsertRowid,
  );
  // Wcześniejsze niesprawdzone zdjęcie tej osoby do tej płyty zastępujemy nowym
  const older = db
    .prepare("SELECT id, file FROM cover_uploads WHERE user_id = ? AND album_id = ? AND status = 'pending' AND id != ?")
    .all(user.id, a.id, id) as { id: number; file: string }[];
  for (const o of older) {
    db.prepare('DELETE FROM cover_uploads WHERE id = ?').run(o.id);
    deleteCoverFile(o.file);
  }

  if (admin) {
    applyCover(id, a.id, saved.file, user.id);
    revalidatePath('/', 'layout');
    return { ok: 'Okładka zapisana.' };
  }
  revalidatePath(`/plyta/${a.slug}`);
  revalidatePath('/admin/okladki');
  return { ok: 'Dziękujemy! Zdjęcie pojawi się na stronie płyty, gdy je sprawdzimy (zwykle w ciągu doby).' };
}

/** Autor wycofuje swoje zdjęcie, zanim zostanie sprawdzone. */
export async function withdrawCover(fd: FormData) {
  const user = await requireUser('/');
  const row = db
    .prepare("SELECT c.id, c.file, a.slug FROM cover_uploads c JOIN albums a ON a.id = c.album_id WHERE c.id = ? AND c.user_id = ? AND c.status = 'pending'")
    .get(Number(fd.get('upload_id')), user.id) as { id: number; file: string; slug: string } | undefined;
  if (!row) return;
  db.prepare('DELETE FROM cover_uploads WHERE id = ?').run(row.id);
  deleteCoverFile(row.file);
  revalidatePath(`/plyta/${row.slug}`);
}


/** Decyzja administratora: zatwierdzenie albo odrzucenie (z powodem w mailu do autora, zgodnie z regulaminem i DSA). */
export async function reviewCover(fd: FormData) {
  const user = await currentUser();
  if (!isAdmin(user) || !user) return;
  const row = db
    .prepare(
      `SELECT c.id, c.album_id, c.file, c.status, a.slug, a.title, ar.name artist, u.email, u.email_verified_at
       FROM cover_uploads c JOIN albums a ON a.id = c.album_id JOIN artists ar ON ar.id = a.artist_id
       LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
    )
    .get(Number(fd.get('upload_id'))) as
    | { id: number; album_id: number; file: string; status: string; slug: string; title: string; artist: string; email: string | null; email_verified_at: string | null }
    | undefined;
  if (!row || row.status !== 'pending') return;
  const to = row.email_verified_at ? row.email : null;
  const link = `${await appUrl()}/plyta/${row.slug}`;
  const what = `${row.artist} – ${row.title}`;

  if (fd.get('decision') === 'approve') {
    applyCover(row.id, row.album_id, row.file, user.id);
    await trySendMail({
      to,
      subject: `Twoje zdjęcie okładki jest już w Vinyle`,
      ...textMail(`Dziękujemy! Twoje zdjęcie okładki płyty ${what} jest już widoczne na jej stronie.`, { label: 'Zobacz płytę', url: link }),
    });
  } else if (fd.get('decision') === 'reject') {
    const reason = REJECT_REASONS[String(fd.get('reason'))] ?? REJECT_REASONS.jakosc;
    const note = String(fd.get('note') ?? '').trim().slice(0, 500);
    db.prepare("UPDATE cover_uploads SET status = 'rejected', note = ?, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ? WHERE id = ?").run(
      [reason, note].filter(Boolean).join('. '),
      user.id,
      row.id,
    );
    deleteCoverFile(row.file);
    await trySendMail({
      to,
      subject: `Zdjęcie okładki nie zostało dodane`,
      ...textMail(
        `Nie dodaliśmy Twojego zdjęcia okładki płyty ${what}, bo ${reason}.${note ? `\n\nUwagi: ${note}` : ''}\n\n` +
          `Możesz wgrać nowe zdjęcie na stronie płyty. Jeśli nie zgadzasz się z decyzją, odpisz na kacper@mojevinyle.pl w ciągu 6 miesięcy.`,
        { label: 'Strona płyty', url: link },
      ),
    });
  }
  revalidatePath('/', 'layout');
}

/** Administrator zdejmuje zatwierdzone zdjęcie (np. po zgłoszeniu naruszenia); płyta wraca do generowanej okładki. */
export async function removeUploadedCover(fd: FormData) {
  const user = await currentUser();
  if (!isAdmin(user) || !user) return;
  const row = db
    .prepare("SELECT c.id, c.album_id, c.file, a.cover_url FROM cover_uploads c JOIN albums a ON a.id = c.album_id WHERE c.id = ? AND c.status = 'approved'")
    .get(Number(fd.get('upload_id'))) as { id: number; album_id: number; file: string; cover_url: string | null } | undefined;
  if (!row) return;
  const note = String(fd.get('note') ?? '').trim().slice(0, 500) || null;
  db.prepare("UPDATE cover_uploads SET status = 'removed', note = ?, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ? WHERE id = ?").run(note, user.id, row.id);
  if (uploadedFile(row.cover_url) === row.file) db.prepare('UPDATE albums SET cover_url = NULL WHERE id = ?').run(row.album_id);
  deleteCoverFile(row.file);
  revalidatePath('/', 'layout');
}
