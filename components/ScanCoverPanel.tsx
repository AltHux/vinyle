/* eslint-disable @next/next/no-img-element */
import { CoverUpload } from '@/components/CoverUpload';
import { shownCover } from '@/lib/cover-url';
import { myPendingCover } from '@/lib/cover-uploads';

/** Po skanie płyty bez okładki: prośba o zdjęcie egzemplarza, który ktoś właśnie trzyma w ręku. */
export function ScanCoverPanel({ album, userId }: { album: { id: number; cover_url: string | null }; userId: number }) {
  if (shownCover(album.cover_url)) return null;
  const mine = myPendingCover(userId, album.id);
  return (
    <section className="panel scan-cover">
      <h3 style={{ marginTop: 0 }}>Ta płyta nie ma jeszcze okładki</h3>
      {mine ? (
        <div className="cover-pending small">
          <img src={`/okladka/${mine.file}`} alt="Twoje zdjęcie okładki" />
          <span className="muted">Dzięki! Twoje zdjęcie czeka na sprawdzenie.</span>
        </div>
      ) : (
        <>
          <p className="muted small">Masz ją w ręku? Zrób zdjęcie przodu okładki, a pomożesz innym rozpoznać tę płytę w katalogu.</p>
          <CoverUpload albumId={album.id} compact />
        </>
      )}
    </section>
  );
}
