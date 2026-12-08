import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { detectImage } from './avatars';
import { db, DB_PATH } from './db';

// Zdjęcia okładek od użytkowników i sklepów. Plik trafia na trwały dysk (na Render /data/covers),
// ale na stronie płyty pojawia się dopiero, gdy administrator go zatwierdzi.

export const COVER_DIR = process.env.COVER_DIR ?? path.join(path.dirname(DB_PATH), 'covers');
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
/** Krótszy bok zdjęcia w pikselach; mniejsze są zbyt rozmyte na stronie płyty. */
export const COVER_MIN_SIDE = 300;
export const COVER_FILE_RE = /^\d+-[a-f0-9]{16}\.(jpg|png)$/;
export const COVER_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png' };
/** Ile zdjęć jedna osoba może mieć naraz w kolejce do sprawdzenia i ile wgrać w ciągu doby. */
export const COVER_PENDING_MAX = 10;
export const COVER_DAILY_MAX = 30;

export type CoverStatus = 'pending' | 'approved' | 'rejected' | 'replaced' | 'removed';
export const COVER_STATUS_LABEL: Record<CoverStatus, string> = {
  pending: 'Do sprawdzenia',
  approved: 'Zatwierdzone',
  rejected: 'Odrzucone',
  replaced: 'Zastąpione',
  removed: 'Usunięte',
};

/** Powody odrzucenia zdjęcia; trafiają do maila do autora (uzasadnienie decyzji moderacyjnej). */
export const REJECT_REASONS: Record<string, string> = {
  jakosc: 'zdjęcie jest nieostre, za ciemne albo okładka jest nieczytelna',
  kadr: 'na zdjęciu jest za dużo tła albo okładka jest ucięta',
  inna_plyta: 'zdjęcie przedstawia inną płytę',
  osoby: 'na zdjęciu widać osoby albo dane osobowe',
  prawa: 'zdjęcie wygląda na skopiowane z innej strony, a nie zrobione samodzielnie',
  regulamin: 'zdjęcie narusza regulamin serwisu',
};

/** Adres, pod którym serwujemy wgrane zdjęcie (zapisywany w albums.cover_url po zatwierdzeniu). */
export const coverPath = (file: string) => `/okladka/${file}`;

/** Nazwa pliku z adresu okładki, jeśli to zdjęcie wgrane do Vinyle. */
export function uploadedFile(url: string | null | undefined) {
  const m = url?.match(/^\/okladka\/([^/?#]+)$/);
  return m && COVER_FILE_RE.test(m[1]) ? m[1] : null;
}

/** Wymiary obrazka z nagłówka JPEG (znacznik SOF) albo PNG (IHDR). */
export function imageSize(buf: Buffer, ext: 'jpg' | 'png'): { width: number; height: number } | null {
  if (ext === 'png') return buf.length >= 24 ? { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) } : null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) { i++; continue; }
    const len = buf.readUInt16BE(i + 2);
    // SOF0–SOF15 bez DHT (C4), JPG (C8) i DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * Usuwa metadane, które mogą zdradzić coś o autorze zdjęcia: w JPEG segmenty APP1–APP15 (EXIF z miejscem i modelem telefonu,
 * XMP, IPTC) i komentarze, w PNG fragmenty eXIf i tekstowe. Profil kolorów (APP2/ICC, iCCP) zostaje.
 */
export function stripMetadata(buf: Buffer, ext: 'jpg' | 'png'): Buffer | null {
  const parts: Buffer[] = [];
  if (ext === 'png') {
    parts.push(buf.subarray(0, 8));
    let i = 8;
    while (i + 12 <= buf.length) {
      const len = buf.readUInt32BE(i);
      const type = buf.toString('ascii', i + 4, i + 8);
      const end = i + 12 + len;
      if (end > buf.length) return null;
      if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type)) parts.push(buf.subarray(i, end));
      i = end;
      if (type === 'IEND') return Buffer.concat(parts);
    }
    return null;
  }
  parts.push(buf.subarray(0, 2));
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xda) {
      // Początek danych obrazu: reszta pliku idzie bez zmian
      parts.push(buf.subarray(i));
      return Buffer.concat(parts);
    }
    const len = buf.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (end > buf.length) return null;
    const app = marker >= 0xe1 && marker <= 0xef && marker !== 0xe2;
    if (!app && marker !== 0xfe) parts.push(buf.subarray(i, end));
    i = end;
  }
  return null;
}

export type SavedCover = { file: string; width: number; height: number };

/** Sprawdza i zapisuje zdjęcie na dysku. Format rozpoznajemy po zawartości pliku, nie po nazwie. */
export async function saveCoverFile(userId: number, file: File | null): Promise<SavedCover | { error: string }> {
  if (!file || typeof file === 'string' || file.size === 0) return { error: 'Wybierz zdjęcie okładki.' };
  if (file.size > COVER_MAX_BYTES) return { error: 'Zdjęcie może mieć najwyżej 5 MB.' };
  const raw = Buffer.from(await file.arrayBuffer());
  const ext = detectImage(raw);
  if (ext !== 'jpg' && ext !== 'png') return { error: 'Obsługiwane formaty: JPG i PNG.' };
  const size = imageSize(raw, ext);
  if (!size || size.width < 1 || size.height < 1) return { error: 'Nie udało się odczytać zdjęcia. Spróbuj inny plik.' };
  if (Math.min(size.width, size.height) < COVER_MIN_SIDE)
    return { error: `Zdjęcie jest za małe (${size.width}×${size.height}). Krótszy bok musi mieć co najmniej ${COVER_MIN_SIDE} px.` };
  const ratio = size.width / size.height;
  if (ratio < 0.6 || ratio > 1.67) return { error: 'Okładka powinna być mniej więcej kwadratowa. Przytnij zdjęcie do samej okładki.' };
  const clean = stripMetadata(raw, ext);
  if (!clean) return { error: 'Plik zdjęcia jest uszkodzony.' };
  fs.mkdirSync(COVER_DIR, { recursive: true });
  const name = `${userId}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(COVER_DIR, name), clean);
  return { file: name, ...size };
}

export function deleteCoverFile(name: string | null | undefined) {
  if (!name || !COVER_FILE_RE.test(name)) return;
  fs.rmSync(path.join(COVER_DIR, name), { force: true });
}

export function pendingCoverCount() {
  return (db.prepare("SELECT COUNT(*) n FROM cover_uploads WHERE status = 'pending'").get() as { n: number }).n;
}

/** Zdjęcie tej osoby dla tej płyty czekające na sprawdzenie (pokazujemy jej, że już je wysłała). */
export function myPendingCover(userId: number, albumId: number) {
  return db
    .prepare("SELECT id, file, created_at FROM cover_uploads WHERE user_id = ? AND album_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1")
    .get(userId, albumId) as { id: number; file: string; created_at: string } | undefined;
}

/** Kto zrobił zdjęcie okładki pokazanej na stronie płyty (podpis pod okładką). */
export function coverCredit(albumId: number, url: string | null | undefined) {
  const file = uploadedFile(url);
  if (!file) return null;
  return db
    .prepare(
      `SELECT u.username, u.profile_public, s.name shop, s.slug shop_slug, s.status shop_status
       FROM cover_uploads c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN shops s ON s.id = c.shop_id
       WHERE c.album_id = ? AND c.file = ?`,
    )
    .get(albumId, file) as
    | { username: string | null; profile_public: number | null; shop: string | null; shop_slug: string | null; shop_status: string | null }
    | undefined;
}
