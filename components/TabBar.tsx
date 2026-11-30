'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ikony = {
  glowna: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  katalog: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  dodaj: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  polka: <><rect x="3" y="4" width="4" height="16" rx="1" /><rect x="9" y="4" width="4" height="16" rx="1" /><path d="m15.5 5.2 3.8-1 3 15.4-3.8 1z" /></>,
  profil: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

type Zakladka = { href: string; label: string; ikona: keyof typeof ikony; aktywna: (p: string) => boolean };

/** Dolny pasek zakładek na telefonie, jak w aplikacjach mobilnych. */
export function TabBar({ zalogowany }: { zalogowany: boolean }) {
  const p = usePathname() || '/';
  const zakladki: Zakladka[] = [
    { href: '/', label: 'Główna', ikona: 'glowna', aktywna: (x) => x === '/' },
    { href: '/plyty', label: 'Katalog', ikona: 'katalog', aktywna: (x) => /^\/(plyty|plyta|gatunki|artysta)/.test(x) },
    ...(zalogowany
      ? [
          { href: '/dodaj', label: 'Dodaj', ikona: 'dodaj', aktywna: (x: string) => x.startsWith('/dodaj') } as Zakladka,
          { href: '/polka', label: 'Półka', ikona: 'polka', aktywna: (x: string) => x.startsWith('/polka') } as Zakladka,
          { href: '/profil', label: 'Profil', ikona: 'profil', aktywna: (x: string) => x.startsWith('/profil') } as Zakladka,
        ]
      : [
          { href: '/logowanie', label: 'Zaloguj', ikona: 'profil', aktywna: (x: string) => /^\/(logowanie|rejestracja|haslo)/.test(x) } as Zakladka,
        ]),
  ];
  return (
    <nav className="tabbar" aria-label="Nawigacja">
      {zakladki.map((z) => {
        const on = z.aktywna(p);
        return (
          <Link key={z.href} href={z.href} className={on ? 'tab active' : 'tab'} aria-current={on ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {ikony[z.ikona]}
            </svg>
            <span>{z.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
