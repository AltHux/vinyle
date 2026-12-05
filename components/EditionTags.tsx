import { editionTags, type EditionTag } from '@/lib/editions';

/** Plakietki wydania kolekcjonerskiego (przezroczysty, kolor, limitowane…). */
export function EditionTags({ tags, className = '', title }: { tags: EditionTag[]; className?: string; title?: string }) {
  if (!tags.length) return null;
  return (
    <span className={`edition-tags ${className}`.trim()} title={title}>
      {tags.map((t) => (
        <span key={t.key + t.label} className={`edition-tag edition-${t.key}`}>
          {t.color && <i style={{ background: t.color }} />}
          {t.label}
        </span>
      ))}
    </span>
  );
}

type DiscRelease = Parameters<typeof editionTags>[0];

/** Rysunek płyty w kolorze wydania (wysuwa się zza okładki). Dla zwykłego czarnego winylu nic nie rysuje. */
export function VinylDisc({ release }: { release: DiscRelease }) {
  const tags = editionTags(release);
  const look = tags.filter((t) => ['clear', 'splatter', 'color', 'picture'].includes(t.key));
  if (!look.length) return null;
  const colors = look.filter((t) => t.color).map((t) => t.color!);
  const kind = look.some((t) => t.key === 'picture') ? 'picture' : look.some((t) => t.key === 'clear') ? 'clear' : 'solid';
  const splatter = look.some((t) => t.key === 'splatter');
  return (
    <span
      className={`vinyl-disc disc-${kind}${splatter ? ' disc-splatter' : ''}`}
      style={{ ['--disc' as string]: colors[0] ?? '#d0d0d8', ['--disc2' as string]: colors[1] ?? '#1a1a1f' }}
      aria-hidden
    />
  );
}
