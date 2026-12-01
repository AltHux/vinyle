import type { MetadataRoute } from 'next';
import { abs } from '@/lib/seo';

/** Wyszukiwarki indeksują katalog; strony kont, koszyka i paneli pomijają. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/polka', '/profil', '/koszyk', '/zamowienia', '/sklep/', '/admin', '/dodaj', '/wycena', '/obserwowani',
        '/logowanie', '/rejestracja', '/haslo', '/potwierdz', '/plyty?q=',
      ],
    },
    sitemap: abs('/sitemap.xml'),
  };
}
