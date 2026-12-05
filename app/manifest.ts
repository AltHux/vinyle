import type { MetadataRoute } from 'next';

/** Manifest PWA: dzięki niemu Vinyle da się zainstalować na telefonie jak zwykłą aplikację. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Vinyle – baza płyt winylowych',
    short_name: 'Vinyle',
    description: 'Katalog płyt winylowych. Oznaczaj, co masz i co chcesz kupić.',
    lang: 'pl',
    start_url: '/?zrodlo=aplikacja',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a0d',
    theme_color: '#0a0a0d',
    categories: ['music', 'lifestyle', 'entertainment'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Skanuj płytę na półkę', short_name: 'Skanuj', url: '/polka/skanuj?auto=1', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Moja półka', url: '/polka', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Dodaj płytę', url: '/dodaj', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Katalog', url: '/plyty', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
