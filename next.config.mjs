/** Nagłówki bezpieczeństwa dla wszystkich stron. */
const securityHeaders = [
  // Przeglądarka zawsze łączy się przez HTTPS (rok, z subdomenami)
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  // Nie pozwalamy osadzać Vinyle w ramkach na obcych stronach (ochrona przed clickjackingiem)
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Kamera tylko dla skanera kodów na naszej stronie; reszta wyłączona
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  serverExternalPackages: ['better-sqlite3'],
  // Wgrywanie zdjęć profilowych (do 2 MB) i zdjęć okładek (do 5 MB) przez akcje serwerowe
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  // Nie zdradzamy, na czym stoi serwis
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // Dawna strona zasad, zastąpiona regulaminem
  async redirects() {
    return [{ source: '/zasady', destination: '/regulamin', permanent: true }];
  },
};
export default nextConfig;
