import type { Metadata } from 'next';
import Link from 'next/link';
import { currentUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { Avatar } from '@/components/Avatar';
import { cartCount, pendingShops, shopOf } from '@/lib/shops';
import { logout } from './actions';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

// Czcionka pobierana przy buildzie i serwowana z naszej domeny (bez zapytań do Google u użytkownika)
const sans = Plus_Jakarta_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' });

export const dynamic = 'force-dynamic';

export const viewport = { themeColor: '#0a0a0d' };

export const metadata: Metadata = {
  title: { default: 'Vinyle – baza płyt winylowych', template: '%s · Vinyle' },
  description: 'Katalog płyt winylowych, wydań i okładek. Oznaczaj, co masz i co chcesz kupić.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const admin = isAdmin(user);
  const shop = user ? shopOf(user.id) : undefined;
  const cart = user ? cartCount(user.id) : 0;
  const pending = admin ? pendingShops() : 0;
  const freshOrders = shop
    ? (db.prepare("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND status = 'nowe'").get(shop.id) as { n: number }).n
    : 0;
  return (
    <html lang="pl" className={sans.variable}>
      <body>
        <header className="topbar">
          <div className="wrap topbar-inner">
            <Link href="/" className="logo">
              <span className="logo-disc" aria-hidden /> Vinyle
            </Link>
            <form action="/plyty" className="search">
              <input name="q" type="search" placeholder="Szukaj płyty lub wykonawcy…" aria-label="Szukaj" />
            </form>
            <nav className="nav">
              <Link href="/plyty">Katalog</Link>
              <Link href="/gatunki">Gatunki</Link>
              <Link href="/sklepy">Sklepy</Link>
              {user ? (
                <>
                  <Link href="/polka">Moja półka</Link>
                  {shop && (
                    <Link href="/sklep/panel">Mój sklep{freshOrders > 0 && <span className="badge" title="Nowe zamówienia">{freshOrders}</span>}</Link>
                  )}
                  {admin && <Link href="/admin/import">Import</Link>}
                  {admin && pending > 0 && (
                    <Link href="/admin/sklepy">Weryfikacja<span className="badge">{pending}</span></Link>
                  )}
                  {cart > 0 && (
                    <Link href="/koszyk" className="cart-link" title="Koszyk">Koszyk<span className="badge">{cart}</span></Link>
                  )}
                  <Link href="/dodaj" className="btn btn-small">+ Dodaj płytę</Link>
                  <Link href="/profil" className="who" title="Mój profil">
                    <Avatar username={user.username} avatar={user.avatar} size={30} />
                  </Link>
                  <form action={logout}>
                    <button className="linkish" title={`Zalogowany jako ${user.username}`}>Wyloguj</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/logowanie">Zaloguj</Link>
                  <Link href="/rejestracja" className="btn btn-small">Załóż konto</Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer className="wrap footer">
          Vinyle · baza płyt winylowych tworzona przez kolekcjonerów. Część danych i okładek pochodzi z{' '}
          <a href="https://www.discogs.com" target="_blank" rel="noreferrer">Discogs</a>. Vinyle używa Discogs API, ale nie jest
          powiązane z Discogs ani przez nie wspierane.
        </footer>
      </body>
    </html>
  );
}
