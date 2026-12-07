'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { SEARCH_TYPES } from '@/lib/search-types';

const PLACEHOLDER: Record<string, string> = {
  wszystko: 'Szukaj zespołu, albumu lub piosenki…',
  zespol: 'Nazwa zespołu lub wykonawcy…',
  album: 'Tytuł albumu…',
  piosenka: 'Tytuł piosenki…',
};

/** Wyszukiwarka w nagłówku z wyborem, czego szukamy. Na stronie wyników pamięta frazę i rodzaj. */
export function SearchBox() {
  const onResults = usePathname() === '/plyty';
  const sp = useSearchParams();
  const q = onResults ? sp.get('q') ?? '' : '';
  const typ = onResults && sp.get('typ') && sp.get('typ')! in SEARCH_TYPES ? sp.get('typ')! : 'wszystko';
  return (
    <form action="/plyty" className="search" role="search" key={`${q}|${typ}`}>
      <input name="q" type="search" defaultValue={q} placeholder={PLACEHOLDER[typ]} aria-label="Szukaj" />
      <select
        name="typ"
        defaultValue={typ}
        className="search-typ"
        aria-label="Czego szukasz"
        onChange={(e) => {
          const input = e.currentTarget.form?.elements.namedItem('q') as HTMLInputElement | null;
          if (input) input.placeholder = PLACEHOLDER[e.currentTarget.value];
          if (input?.value.trim()) e.currentTarget.form?.requestSubmit();
          else input?.focus();
        }}
      >
        {Object.entries(SEARCH_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </form>
  );
}
