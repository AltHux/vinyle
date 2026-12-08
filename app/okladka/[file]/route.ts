import fs from 'node:fs/promises';
import path from 'node:path';
import { currentUser, isAdmin } from '@/lib/auth';
import { COVER_DIR, COVER_FILE_RE, COVER_TYPES } from '@/lib/cover-uploads';
import { db } from '@/lib/db';

/**
 * Serwuje wgrane zdjęcia okładek. Zatwierdzone widzi każdy (nazwa pliku jest losowa i niezmienna, więc długi cache),
 * czekające na sprawdzenie tylko autor i administrator, odrzucone nikt.
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const notFound = () => new Response('Not found', { status: 404 });
  if (!COVER_FILE_RE.test(file)) return notFound();
  const row = db.prepare('SELECT user_id, status FROM cover_uploads WHERE file = ?').get(file) as
    | { user_id: number | null; status: string }
    | undefined;
  if (!row || (row.status !== 'approved' && row.status !== 'pending')) return notFound();
  if (row.status === 'pending') {
    const user = await currentUser();
    if (!user || (user.id !== row.user_id && !isAdmin(user))) return notFound();
  }
  try {
    const buf = await fs.readFile(path.join(COVER_DIR, file));
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': COVER_TYPES[file.split('.').pop()!],
        'Cache-Control': row.status === 'approved' ? 'public, max-age=31536000, immutable' : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  } catch {
    return notFound();
  }
}
