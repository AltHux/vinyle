import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { SearchBox } from '@/components/SearchBox';
import { currentUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { Avatar } from '@/components/Avatar';
import { TabBar } from '@/components/TabBar';
import { pendingCoverCount } from '@/lib/cover-uploads';
import { ServiceWorker } from '@/components/ServiceWorker';
import { cartCount, pendingShops, shopOf } from '@/lib/shops';
import { logout } from './actions';
import { SITE_URL } from '@/lib/seo';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

// Czcionka pobierana przy buildzie i serwowana z naszej domeny (bez zapytań do Google u użytkownika)
const sans = Plus_Jakarta_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' });

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { themeColor: '#0a0a0d', viewportFit: 'cover' };

export const metadata: Metadata = {
  // Względne adresy w canonical i Open Graph zamieniane na pełne
  metadataBase: new URL(SITE_URL),
  title: { default: 'Vinyle – baza płyt winylowych', template: '%s · Vinyle' },
  description: 'Katalog płyt winylowych, wydań i okładek. Oznaczaj, co masz i co chcesz kupić.',
  applicationName: 'Vinyle',
  openGraph: { siteName: 'Vinyle', locale: 'pl_PL', type: 'website' },
  // Po dodaniu do ekranu początkowego na iPhonie strona otwiera się na pełnym ekranie
  appleWebApp: { capable: true, title: 'Vinyle', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' }],
    apple: '/icons/apple-touch-icon.png',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const admin = isAdmin(user);
  const shop = user ? shopOf(user.id) : undefined;
  const cart = user ? cartCount(user.id) : 0;
  const pending = admin ? pendingShops() : 0;
  const pendingCovers = admin ? pendingCoverCount() : 0;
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
            <Suspense fallback={<form action="/plyty" className="search"><input name="q" type="search" placeholder="Szukaj zespołu, albumu lub piosenki…" aria-label="Szukaj" /></form>}>
              <SearchBox />
            </Suspense>
            <nav className="nav">
              <Link href="/plyty" className="nav-tab">Katalog</Link>
              <Link href="/gatunki">Gatunki</Link>
              <Link href="/sklepy">Sklepy</Link>
              {user ? (
                <>
                  <Link href="/polka" className="nav-tab">Moja półka</Link>
                  <Link href="/obserwowani">Obserwowani</Link>
                  {shop && (
                    <Link href="/sklep/panel" className="nav-tab">Mój sklep{freshOrders > 0 && <span className="badge" title="Nowe zamówienia">{freshOrders}</span>}</Link>
                  )}
                  {admin && <Link href="/admin/import">Import</Link>}
                  {admin && pending > 0 && (
                    <Link href="/admin/sklepy">Weryfikacja<span className="badge">{pending}</span></Link>
                  )}
                  {admin && pendingCovers > 0 && (
                    <Link href="/admin/okladki">Okładki<span className="badge">{pendingCovers}</span></Link>
                  )}
                  {cart > 0 && (
                    <Link href="/koszyk" className="cart-link" title="Koszyk">Koszyk<span className="badge">{cart}</span></Link>
                  )}
                  <Link href="/dodaj" className="btn btn-small nav-tab">+ Dodaj płytę</Link>
                  <Link href="/profil" className={shop ? 'who' : 'who nav-tab'} title="Mój profil">
                    <Avatar username={user.username} avatar={user.avatar} size={30} />
                  </Link>
                  <form action={logout}>
                    <button className="linkish" title={`Zalogowany jako ${user.username}`}>Wyloguj</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/logowanie" className="nav-tab">Zaloguj</Link>
                  <Link href="/rejestracja" className="btn btn-small">Załóż konto</Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer className="wrap footer">
          Vinyle · baza płyt winylowych tworzona przez kolekcjonerów. Część danych pochodzi z{' '}
          <a href="https://www.discogs.com" target="_blank" rel="noopener">Discogs</a>, okładki z{' '}
          <a href="https://coverartarchive.org" target="_blank" rel="noopener">Cover Art Archive</a>. This application uses Discogs’ API but is not
          affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.
          <nav className="footer-links" aria-label="Informacje">
            <Link href="/regulamin">Regulamin</Link>
            <Link href="/prywatnosc">Polityka prywatności</Link>
            <a href="mailto:kacper@mojevinyle.pl">Kontakt</a>
          </nav>
        </footer>
        <TabBar zalogowany={!!user} sklep={!!shop} />
        <ServiceWorker />
      </body>
    </html>
  );
}
