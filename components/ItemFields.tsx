import { CONDITIONS, priceInput } from '@/lib/shops';

type Release = { id: number; label: string | null; catalog_no: string | null; year: number | null; country: string | null; format: string | null };

export function releaseLabel(r: Release) {
  return [r.year, r.label, r.catalog_no, r.country, r.format].filter(Boolean).join(' · ') || `Wydanie #${r.id}`;
}

/** Cena, liczba sztuk, stan i opis pozycji w asortymencie. */
export function ItemFields({
  releases,
  item,
  releaseId,
  idPrefix = 'it',
}: {
  releases?: Release[];
  releaseId?: number | null;
  item?: { price: number; quantity: number; condition: string; note: string | null };
  idPrefix?: string;
}) {
  const id = (s: string) => `${idPrefix}-${s}`;
  return (
    <>
      {releases && releases.length > 0 && (
        <div className="field">
          <label htmlFor={id('release')}>Wydanie</label>
          <select id={id('release')} name="release_id" defaultValue={releaseId ?? ''}>
            <option value="">— nie podaję konkretnego wydania —</option>
            {releases.map((r) => <option key={r.id} value={r.id}>{releaseLabel(r)}</option>)}
          </select>
        </div>
      )}
      <div className="row item-row">
        <div className="field">
          <label htmlFor={id('price')}>Cena (zł)</label>
          <input id={id('price')} name="price" inputMode="decimal" required placeholder="np. 129,99" defaultValue={priceInput(item?.price)} />
        </div>
        <div className="field">
          <label htmlFor={id('qty')}>Sztuk</label>
          <input id={id('qty')} name="quantity" type="number" min={0} max={999} defaultValue={item?.quantity ?? 1} />
        </div>
        <div className="field">
          <label htmlFor={id('cond')}>Stan</label>
          <select id={id('cond')} name="condition" defaultValue={item?.condition ?? 'nowa'}>
            {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={id('note')}>Opis (opcjonalnie)</label>
        <input id={id('note')} name="note" maxLength={300} defaultValue={item?.note ?? ''} placeholder="np. 180 g, z insertem, lekko przetarta okładka" />
      </div>
    </>
  );
}
