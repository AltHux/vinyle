import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { currentUser, isAdmin } from '@/lib/auth';
import { Avatar } from '@/components/Avatar';
import { TabBar } from '@/components/TabBar';
import { ServiceWorker } from '@/components/ServiceWorker';
import { logout } from './actions';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

// Czcionka pobierana przy buildzie i serwowana z naszej domeny (bez zapytań do Google u użytkownika)
const sans = Plus_Jakarta_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' });

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { themeColor: '#0a0a0d', viewportFit: 'cover' };

export const metadata: Metadata = {
  title: { default: 'Vinyle – baza płyt winylowych', template: '%s · Vinyle' },
  description: 'Katalog płyt winylowych, wydań i okładek. Oznaczaj, co masz i co chcesz kupić.',
  applicationName: 'Vinyle',
  // Po dodaniu do ekranu początkowego na iPhonie strona otwiera się na pełnym ekranie
  appleWebApp: { capable: true, title: 'Vinyle', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' }],
    apple: '/icons/apple-touch-icon.png',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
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
              <Link href="/plyty" className="nav-tab">Katalog</Link>
              <Link href="/gatunki">Gatunki</Link>
              {user ? (
                <>
                  <Link href="/polka" className="nav-tab">Moja półka</Link>
                  {isAdmin(user) && <Link href="/admin/import">Import</Link>}
                  <Link href="/dodaj" className="btn btn-small nav-tab">+ Dodaj płytę</Link>
                  <Link href="/profil" className="who nav-tab" title="Mój profil">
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
          Vinyle · baza płyt winylowych tworzona przez kolekcjonerów. Część danych i okładek pochodzi z{' '}
          <a href="https://www.discogs.com" target="_blank" rel="noreferrer">Discogs</a>. Vinyle używa Discogs API, ale nie jest
          powiązane z Discogs ani przez nie wspierane.
        </footer>
        <TabBar zalogowany={!!user} />
        <ServiceWorker />
      </body>
    </html>
  );
}
