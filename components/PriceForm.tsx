'use client';

import { useActionState } from 'react';
import { saveUserPrice } from '@/app/actions';

/** Cena płyty wpisana przez właściciela, np. z oferty na Allegro lub OLX, z linkiem do tej oferty. */
export function PriceForm({
  albumId,
  releaseId,
  price,
  url,
}: {
  albumId: number;
  releaseId: number | null;
  price: string | null;
  url: string | null;
}) {
  const [state, action, pending] = useActionState(saveUserPrice, undefined);
  return (
    <form action={action} className="price-form">
      <input type="hidden" name="album_id" value={albumId} />
      {releaseId != null && <input type="hidden" name="release_id" value={releaseId} />}
      <div className="price-form-row">
        <input name="price" className="price-form-price" inputMode="decimal" placeholder="Cena, zł" defaultValue={price ?? ''} required aria-label="Cena w złotych" />
        <input name="url" type="url" placeholder="Link do oferty na Allegro lub OLX (opcjonalnie)" defaultValue={url ?? ''} aria-label="Link do oferty" />
        <button className="btn btn-small" disabled={pending}>{pending ? 'Zapisuję…' : 'Zapisz'}</button>
        {price != null && (
          <button className="btn btn-small btn-ghost" name="remove" value="1" formNoValidate disabled={pending}>Usuń</button>
        )}
      </div>
      {state?.error && <p className="error small">{state.error}</p>}
    </form>
  );
}
