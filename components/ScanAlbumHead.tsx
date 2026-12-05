import Link from 'next/link';
import { Cover } from '@/components/Cover';
import { EditionTags, VinylDisc } from '@/components/EditionTags';
import { releaseLabel } from '@/components/ItemFields';
import { shownCover } from '@/lib/cover-url';
import { editionTags } from '@/lib/editions';
import type { ScanAlbum, ScanRelease } from '@/lib/scan';

/**
 * Nagłówek wyniku skanu: okładka konkretnego wydania (Cover Art Archive), a gdy jej nie ma, okładka albumu.
 * Kolorowy albo przezroczysty winyl widać na rysunku płyty i na plakietkach z opisu wydania.
 */
export function ScanAlbumHead({ album, release, code, fromDiscogs }: { album: ScanAlbum; release?: ScanRelease; code: string | null; fromDiscogs: boolean }) {
  const releaseCover = shownCover(release?.cover_url);
  const tags = release ? editionTags(release) : [];
  const href = release ? `/plyta/${album.slug}?wydanie=${release.id}#wydanie-${release.id}` : `/plyta/${album.slug}`;
  return (
    <div className="scan-album">
      <Link href={href} className={`scan-art${tags.some((t) => ['clear', 'splatter', 'color', 'picture'].includes(t.key)) ? ' has-disc' : ''}`}>
        {release && <VinylDisc release={release} />}
        <Cover title={album.title} artist={album.artist} url={releaseCover ?? album.cover_url} size="md" />
        {release && (
          <span className="scan-art-note">{releaseCover ? 'Zdjęcie tego wydania' : 'Okładka albumu'}</span>
        )}
      </Link>
      <div>
        <span className="eyebrow">{fromDiscogs ? 'Znalezione w Discogs, dodane do katalogu' : 'Znalezione w katalogu'}</span>
        <h2><Link href={`/plyta/${album.slug}`}>{album.title}</Link></h2>
        <p className="muted" style={{ margin: 0 }}>{album.artist}{album.year && `, ${album.year}`}</p>
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {release ? releaseLabel(release) : 'Nie rozpoznaliśmy konkretnego wydania, wybierz je poniżej.'}
          <span className="catno"> · {code}</span>
        </p>
        {release && tags.length > 0 && (
          <div className="scan-edition">
            <EditionTags tags={tags} />
            {(release.vinyl_color || release.mb_note) && (
              <p className="small muted">Winyl: {[release.vinyl_color, release.mb_note].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
