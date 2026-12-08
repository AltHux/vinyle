'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { uploadCover } from '@/app/cover-actions';

const OUT_SIDE = 1200;

/**
 * Przycina zdjęcie do kwadratu ze środka, zmniejsza do 1200 px i zapisuje jako JPEG.
 * Przeglądarka przy tym obraca zdjęcie zgodnie z EXIF i gubi metadane (miejsce, model telefonu).
 */
async function toSquareJpeg(file: File): Promise<File | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const side = Math.min(bmp.width, bmp.height);
    const out = Math.min(side, OUT_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    return blob ? new File([blob], 'okladka.jpg', { type: 'image/jpeg' }) : null;
  } catch {
    return null;
  }
}

/** Formularz wgrania zdjęcia okładki: podgląd przyciętego kadru, zgoda na licencję, wysyłka do moderacji. */
export function CoverUpload({ albumId, admin = false, compact = false }: { albumId: number; admin?: boolean; compact?: boolean }) {
  const [state, action, pending] = useActionState(uploadCover, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return setPreview(null);
    setBusy(true);
    const sq = await toSquareJpeg(f);
    setBusy(false);
    if (sq && input.current) {
      // Podmieniamy plik w polu na przycięty JPEG; bez tej obsługi (stara przeglądarka) idzie oryginał i serwer go sprawdzi
      const dt = new DataTransfer();
      dt.items.add(sq);
      input.current.files = dt.files;
      setPreview(URL.createObjectURL(sq));
    } else {
      setPreview(URL.createObjectURL(f));
    }
  }

  // Wysyłamy ręcznie, bo akcja w atrybucie action czyści formularz, a po błędzie zdjęcie i zgoda mają zostać
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  }

  if (state?.ok) return <p className="ok" role="status">{state.ok}</p>;

  return (
    <form action={action} onSubmit={onSubmit} className={`cover-upload${compact ? ' cover-upload-compact' : ''}`}>
      <input type="hidden" name="album_id" value={albumId} />
      <label className="cover-upload-pick">
        {preview ? <img src={preview} alt="Podgląd okładki" /> : <span>📷<br />Zrób zdjęcie albo wybierz z galerii</span>}
        <input ref={input} name="cover" type="file" accept="image/*" required onChange={onPick} />
      </label>
      <div className="cover-upload-side">
        <p className="small muted" style={{ marginTop: 0 }}>
          Sfotografuj przód okładki na wprost, przy dobrym świetle, bez odbić i bez tła. Przytniemy zdjęcie do kwadratu.
          {!admin && ' Pojawi się na stronie płyty po sprawdzeniu.'}
        </p>
        <label className="check small">
          <input type="checkbox" name="rights" required />
          <span>
            To moje zdjęcie mojego egzemplarza (nie z internetu), nie widać na nim osób i udzielam Vinyle licencji na jego pokazywanie
            zgodnie z <Link href="/regulamin#okladki" target="_blank">regulaminem</Link>.
          </span>
        </label>
        {state?.error && <p className="error">{state.error}</p>}
        <button className="btn btn-small" disabled={pending || busy}>{pending ? 'Wysyłanie…' : busy ? 'Przygotowanie…' : 'Wyślij zdjęcie'}</button>
      </div>
    </form>
  );
}
