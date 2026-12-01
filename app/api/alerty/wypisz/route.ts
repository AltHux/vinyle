import { unsubscribeByToken } from '@/lib/wishlist';

/** Wypisanie jednym kliknięciem z poziomu programu pocztowego (RFC 8058, nagłówek List-Unsubscribe-Post). */
export async function POST(req: Request) {
  const ok = unsubscribeByToken(new URL(req.url).searchParams.get('t') ?? '') !== null;
  return new Response(ok ? 'Wypisano.' : 'Nieznany link.', { status: ok ? 200 : 400 });
}
