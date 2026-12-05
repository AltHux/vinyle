import { db } from './db';
import { api, type FullRelease } from './discogs';
import { caaReleaseFront, mbReleaseByBarcode } from './coverart';
import { isCaaImage, shownCover } from './cover-url';

// Szczegóły wydania rozpoznanego skanerem, których nie dają listy wersji mastera z Discogs:
// - kolor winylu z pola „text” formatu w Discogs (np. „Clear w/ Bone White And Black Splatter”; opisy formatów to dane CC0),
// - zdjęcie okładki tego konkretnego wydania z Cover Art Archive (wydanie MusicBrainz po kodzie kreskowym).
// Zdjęć z Discogs nie używamy (Restricted Data).

type Row = {
  id: number; discogs_release_id: number | null; vinyl_color: string | null; cover_url: string | null;
  mb_release: string | null; details_checked_at: string | null;
};

const inFlight = new Map<number, Promise<void>>();

/** Dociąga kolor winylu i zdjęcie wydania (raz na wydanie; przy błędzie spróbuje przy następnym skanie). */
export function enrichRelease(releaseId: number, barcode: string) {
  let p = inFlight.get(releaseId);
  if (!p) {
    p = run(releaseId, barcode).finally(() => inFlight.delete(releaseId));
    inFlight.set(releaseId, p);
  }
  return p;
}

/** Jak enrichRelease, ale czeka najwyżej `ms`; reszta kończy się w tle i będzie widoczna przy następnym otwarciu. */
export async function enrichReleaseWithin(releaseId: number, barcode: string, ms: number) {
  const work = enrichRelease(releaseId, barcode).catch((e) => console.error('[skaner] szczegóły wydania', releaseId, (e as Error).message));
  await Promise.race([work, new Promise((r) => setTimeout(r, ms))]);
}

/** Kolor winylu z formatów Discogs: pole „text” przy winylu (np. „Clear”, „Red Marbled”). */
export function vinylTextFrom(formats: FullRelease['formats']) {
  const texts = (formats ?? []).filter((f) => f.name === 'Vinyl' && f.text?.trim()).map((f) => f.text!.trim());
  return texts.length ? [...new Set(texts)].join('; ') : null;
}

async function run(releaseId: number, barcode: string) {
  const r = db
    .prepare('SELECT id, discogs_release_id, vinyl_color, cover_url, mb_release, details_checked_at FROM releases WHERE id = ?')
    .get(releaseId) as Row | undefined;
  if (!r || r.details_checked_at) return;
  let ok = true;

  if (r.discogs_release_id && !r.vinyl_color) {
    try {
      const full = await api<FullRelease>(`/releases/${r.discogs_release_id}`);
      const text = vinylTextFrom(full.formats);
      if (text) db.prepare('UPDATE releases SET vinyl_color = COALESCE(vinyl_color, ?) WHERE id = ?').run(text, r.id);
    } catch (e) {
      ok = false;
      console.error('[skaner] Discogs', r.discogs_release_id, (e as Error).message);
    }
  }

  // Okładka wpisana ręcznie albo już z CAA zostaje
  if (!isCaaImage(r.cover_url) && !shownCover(r.cover_url)) {
    try {
      const mb = await mbReleaseByBarcode(barcode, r.discogs_release_id);
      if (mb) {
        db.prepare(
          `UPDATE releases SET mb_release = COALESCE(mb_release, ?), mb_note = COALESCE(mb_note, ?),
             cover_url = COALESCE(?, cover_url) WHERE id = ?`,
        ).run(mb.id, mb.note, mb.front ? caaReleaseFront(mb.id) : null, r.id);
      }
    } catch (e) {
      ok = false;
      console.error('[skaner] MusicBrainz', barcode, (e as Error).message);
    }
  }

  if (ok) db.prepare('UPDATE releases SET details_checked_at = CURRENT_TIMESTAMP WHERE id = ?').run(r.id);
}
