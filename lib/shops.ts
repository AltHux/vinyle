import { db } from './db';

export type ShopStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export const SHOP_STATUS_LABEL: Record<ShopStatus, string> = {
  pending: 'czeka na weryfikację',
  approved: 'zweryfikowany',
  rejected: 'odrzucony',
  suspended: 'zawieszony',
};

export type Shop = {
  id: number;
  owner_id: number;
  name: string;
  slug: string;
  description: string | null;
  street: string;
  postal_code: string;
  city: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  hours: string | null;
  nip: string | null;
  bank_account: string | null;
  pickup: number;
  shipping: number;
  shipping_price: number | null;
  status: ShopStatus;
  status_note: string | null;
  created_at: string;
  approved_at: string | null;
  google_maps_url: string | null;
};

/** Stan płyty: nowa w folii albo używana w skali Goldmine (jak na Discogs). */
export const CONDITIONS = {
  nowa: 'Nowa (w folii)',
  M: 'Używana · Mint',
  NM: 'Używana · NM (jak nowa)',
  'VG+': 'Używana · VG+ (bardzo dobra)',
  VG: 'Używana · VG (dobra)',
  G: 'Używana · G (dostateczna)',
} as const;
export type Condition = keyof typeof CONDITIONS;
export const CONDITION_SHORT: Record<Condition, string> = { nowa: 'Nowa', M: 'M', NM: 'NM', 'VG+': 'VG+', VG: 'VG', G: 'G' };

export type OrderStatus = 'nowe' | 'przyjete' | 'gotowe' | 'wyslane' | 'zrealizowane' | 'anulowane';
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  nowe: 'Nowe',
  przyjete: 'Przyjęte',
  gotowe: 'Gotowe do odbioru',
  wyslane: 'Wysłane',
  zrealizowane: 'Zrealizowane',
  anulowane: 'Anulowane',
};
/** Opis statusu dla kupującego (w mailu i na liście zamówień). */
export const ORDER_STATUS_INFO: Record<OrderStatus, string> = {
  nowe: 'Sklep dostał zamówienie i wkrótce je potwierdzi.',
  przyjete: 'Sklep przyjął zamówienie i odłożył płyty dla Ciebie.',
  gotowe: 'Płyty czekają na Ciebie w sklepie.',
  wyslane: 'Paczka jest w drodze.',
  zrealizowane: 'Zamówienie zakończone. Miłego słuchania!',
  anulowane: 'Zamówienie anulowane.',
};
export const DELIVERY_LABEL = { odbior: 'Odbiór osobisty w sklepie', wysylka: 'Wysyłka' } as const;

/** Grosze → "49,99 zł". */
export function zl(grosze: number) {
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(grosze / 100);
}

/** "49,99" / "49.99" / "49" → 4999 groszy; null przy złej kwocie. */
export function parsePrice(raw: string) {
  const s = raw.replace(/\s|zł|pln/gi, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/** Grosze → wartość do pola formularza ("49,99"). */
export function priceInput(grosze: number | null | undefined) {
  return grosze == null ? '' : (grosze / 100).toFixed(2).replace('.', ',');
}

export function shopOf(userId: number) {
  return db.prepare('SELECT * FROM shops WHERE owner_id = ?').get(userId) as Shop | undefined;
}

export function cartCount(userId: number) {
  return (db.prepare('SELECT COALESCE(SUM(quantity), 0) n FROM cart WHERE user_id = ?').get(userId) as { n: number }).n;
}

export function pendingShops() {
  return (db.prepare("SELECT COUNT(*) n FROM shops WHERE status = 'pending'").get() as { n: number }).n;
}

/** Adres e-mail sklepu do powiadomień: podany w profilu sklepu albo mail właściciela. */
export function shopContactEmail(shop: Pick<Shop, 'email' | 'owner_id'>) {
  if (shop.email) return shop.email;
  return (db.prepare('SELECT email FROM users WHERE id = ? AND email_verified_at IS NOT NULL').get(shop.owner_id) as
    | { email: string }
    | undefined)?.email;
}

export function fullAddress(s: Pick<Shop, 'street' | 'postal_code' | 'city'>) {
  return `${s.street}, ${s.postal_code} ${s.city}`;
}

let lastGeocode = 0;

/**
 * Współrzędne adresu z Nominatim (OpenStreetMap), bez klucza API.
 * Zasady Nominatim: najwyżej 1 zapytanie na sekundę i własny User-Agent.
 */
export async function geocode(street: string, postalCode: string, city: string): Promise<{ lat: number; lng: number } | null> {
  const wait = lastGeocode + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeocode = Date.now();
  const tries = [
    new URLSearchParams({ street, postalcode: postalCode, city, country: 'Polska' }),
    new URLSearchParams({ q: `${street}, ${city}` }),
  ];
  for (const p of tries) {
    p.set('format', 'jsonv2');
    p.set('limit', '1');
    p.set('countrycodes', 'pl');
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${p}`, {
        headers: { 'User-Agent': 'Vinyle/1.0 (+https://mojevinyle.pl)', 'Accept-Language': 'pl' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const [hit] = (await res.json()) as { lat: string; lon: string }[];
      if (hit) return { lat: Number(hit.lat), lng: Number(hit.lon) };
    } catch {
      // brak sieci albo limit: adres można wskazać ręcznie na mapie
    }
  }
  return null;
}

/** Nazwy kont administratorów z ADMIN_USERS → ich potwierdzone adresy e-mail. */
export function adminEmails() {
  const names = (process.env.ADMIN_USERS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (names.length === 0) return [];
  return (
    db
      .prepare(`SELECT email FROM users WHERE username IN (${names.map(() => '?').join(',')}) AND email_verified_at IS NOT NULL`)
      .all(...names) as { email: string }[]
  ).map((r) => r.email);
}

// ---------- Google Maps (bez klucza API) ----------

type Place = Pick<Shop, 'name' | 'street' | 'postal_code' | 'city' | 'lat' | 'lng' | 'google_maps_url'>;

/** Strona miejsca w Google Maps: link podany przez sklep albo wyszukanie nazwy z adresem. */
export function googleMapsUrl(s: Place) {
  if (s.google_maps_url) return s.google_maps_url;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${fullAddress(s)}`)}`;
}

/** Wyznaczanie trasy do sklepu w Google Maps (na telefonie otwiera aplikację). */
export function googleDirectionsUrl(s: Place) {
  const dest = s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : fullAddress(s);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

/** Mapa Google do osadzenia w iframe (bez klucza). */
export function googleEmbedUrl(s: Place) {
  const q = s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : fullAddress(s);
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&hl=pl&output=embed`;
}

/** Tylko domeny Google, z których sklepy w Polsce kopiują linki (google.com, google.pl), a nie np. google.oszust.pl. */
const GOOGLE_DOMAIN = String.raw`google\.(?:com|pl)`;
const GOOGLE_HOST = new RegExp(String.raw`^(?:(?:www|maps)\.)?${GOOGLE_DOMAIN}$|^(?:maps\.app\.)?goo\.gl$`);
const GOOGLE_ANY = new RegExp(String.raw`(?:^|\.)${GOOGLE_DOMAIN}$`);

/** Współrzędne zapisane w adresie linku z Google Maps (pinezka ma pierwszeństwo przed środkiem widoku). */
export function coordsFromGoogleUrl(url: string): { lat: number; lng: number } | null {
  const u = decodeURIComponent(url);
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/];
  for (const re of pats) {
    const m = re.exec(u);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

/**
 * Sprawdza link z Google Maps wklejony przez sklep i wyciąga z niego współrzędne.
 * Krótkie linki z „Udostępnij” (maps.app.goo.gl) rozwijamy, idąc za przekierowaniami.
 */
export async function readGoogleMapsLink(raw: string): Promise<{ error: string } | { url: string; coords: { lat: number; lng: number } | null }> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { error: 'Wklej cały link z Google Maps (zaczyna się od https://).' };
  }
  if (url.protocol !== 'https:' || !GOOGLE_HOST.test(url.hostname)) return { error: 'To nie jest link z Google Maps.' };
  let current = url.toString();
  for (let i = 0; i < 4 && !coordsFromGoogleUrl(current); i++) {
    try {
      const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (Vinyle)' } });
      const next = res.headers.get('location');
      if (!next) break;
      const nu = new URL(next, current);
      if (nu.protocol !== 'https:' || (!GOOGLE_HOST.test(nu.hostname) && !GOOGLE_ANY.test(nu.hostname))) break;
      current = nu.toString();
    } catch {
      break;
    }
  }
  return { url: url.toString().slice(0, 500), coords: coordsFromGoogleUrl(current) };
}
