/*
 * Service worker Vinyle.
 * - Strony zawsze z sieci (są spersonalizowane), a bez internetu pokazujemy /offline.html.
 * - Pliki statyczne Next.js (mają hash w nazwie) i ikony trzymamy w pamięci podręcznej.
 * Zmień WERSJA, gdy zmienia się offline.html albo ikony.
 */
const WERSJA = 'vinyle-v1';
const NA_START = ['/offline.html', '/icons/icon-192.png', '/icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(WERSJA).then((c) => c.addAll(NA_START)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((klucze) => Promise.all(klucze.filter((k) => k !== WERSJA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(
      caches.match(req).then((z) => z || fetch(req).then((res) => {
        if (res.ok) {
          const kopia = res.clone();
          caches.open(WERSJA).then((c) => c.put(req, kopia));
        }
        return res;
      })),
    );
  }
});
