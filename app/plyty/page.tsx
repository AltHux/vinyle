import Link from 'next/link';
import { ALBUM_CARD_SQL, db, type AlbumCard } from '@/lib/db';
import { AlbumGrid } from '@/components/AlbumGrid';
import { plural } from '@/lib/plural';
import { Cover } from '@/components/Cover';
import { ArtistList } from '@/components/ArtistList';
import { fold, searchAlbums, searchArtists, searchTracks, searchType, SEARCH_TYPES, type SearchType, type TrackHit } from '@/lib/search';

export const metadata = { title: 'Katalog płyt' };

const SORTS = {
  popularne: 'owners DESC, ratings DESC, a.title',
  ocena: 'avg_rating IS NULL, avg_rating DESC, ratings DESC',
  rok_desc: 'a.year IS NULL, a.year DESC',
  rok_asc: 'a.year IS NULL, a.year ASC',
  tytul: 'a.title COLLATE NOCASE',
  nowe: 'a.created_at DESC, a.id DESC',
} as const;
const SORT_LABEL: Record<keyof typeof SORTS, string> = {
  popularne: 'Najpopularniejsze',
  ocena: 'Najwyżej oceniane',
  rok_desc: 'Najnowsze wydawniczo',
  rok_asc: 'Najstarsze wydawniczo',
  tytul: 'Tytuł A–Z',
  nowe: 'Ostatnio dodane',
};

type SP = Promise<{ q?: string; g?: string; sort?: string; dekada?: string; typ?: string; strona?: string }>;

/** Płyt na stronie katalogu: wczytywanie całego katalogu naraz trwało przy 27 tys. płyt kilka sekund. */
const PAGE = 48;

export default async function Catalog({ searchParams }: { searchParams: SP }) {
  const { q: rawQ = '', g = '', sort = 'popularne', dekada = '', typ: rawTyp, strona = '1' } = await searchParams;
  const q = rawQ.trim().slice(0, 100);
  const typ: SearchType = q ? searchType(rawTyp) : 'wszystko';
  const sortKey = (sort in SORTS ? sort : 'popularne') as keyof typeof SORTS;

  let where: string[] = [];
  let params: (string | number)[] = [];
  if (q) ({ where, params } = searchAlbums(q, typ !== 'album'));
  if (g) {
    where.push('a.id IN (SELECT album_id FROM album_genres ag JOIN genres gg ON gg.id = ag.genre_id WHERE gg.slug = ?)');
    params.push(g);
  }
  const dec = parseInt(dekada, 10);
  if (dec) {
    where.push('a.year BETWEEN ? AND ?');
    params.push(dec, dec + 9);
  }
  const showAlbums = !q || typ === 'wszystko' || typ === 'album';
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const albumTotal = showAlbums
    ? (db.prepare(`SELECT COUNT(*) n FROM albums a JOIN artists ar ON ar.id = a.artist_id ${whereSql}`).get(...params) as { n: number }).n
    : 0;
  const pages = Math.max(1, Math.ceil(albumTotal / PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(strona, 10) || 1));
  const albums = showAlbums
    ? (db
        .prepare(`SELECT * FROM (${ALBUM_CARD_SQL} ${whereSql}) a ORDER BY ${SORTS[sortKey].replace(/a\./g, '')}, id LIMIT ? OFFSET ?`)
        .all(...params, PAGE, (page - 1) * PAGE) as AlbumCard[])
    : [];
  const artists = q && typ !== 'album' && typ !== 'piosenka' ? searchArtists(q, typ === 'zespol' ? 200 : 6) : [];
  const artistTotal = artists[0]?.total ?? 0;
  const tracks: TrackHit[] = q && (typ === 'wszystko' || typ === 'piosenka') ? searchTracks(q, typ === 'piosenka' ? 200 : 6) : [];
  const trackTotal = tracks[0]?.total ?? 0;
  // Dokładnie wpisana nazwa zespołu: od razu duża karta z dyskografią
  const exact = typ === 'wszystko' && artists[0] && fold(artists[0].name) === fold(q) ? artists[0] : null;

  const genres = db
    .prepare('SELECT g.name, g.slug, COUNT(ag.album_id) n FROM genres g LEFT JOIN album_genres ag ON ag.genre_id = g.id GROUP BY g.id ORDER BY g.name')
    .all() as { name: string; slug: string; n: number }[];
  const decades = db
    .prepare('SELECT (year / 10) * 10 AS d, COUNT(*) n FROM albums WHERE year IS NOT NULL GROUP BY d ORDER BY d')
    .all() as { d: number; n: number }[];

  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ q, g, sort, dekada, typ: typ === 'wszystko' ? '' : typ, ...patch });
    for (const [k, v] of [...p]) if (!v || (k === 'sort' && v === 'popularne') || (k === 'typ' && v === 'wszystko')) p.delete(k);
    const s = p.toString();
    return `/plyty${s ? '?' + s : ''}`;
  };
  const genreName = genres.find((x) => x.slug === g)?.name;

  return (
    <div className={q ? "catalog catalog-search" : "catalog"}>
      <aside className="sidebar">
        <h3 style={{ marginTop: 0 }}>Gatunek</h3>
        <ul>
          <li><Link href={link({ g: '' })} className={!g ? 'active' : ''}>Wszystkie</Link></li>
          {genres.map((x) => (
            <li key={x.slug}>
              <Link href={link({ g: x.slug })} className={g === x.slug ? 'active' : ''}>
                {x.name} <span className="muted">{x.n}</span>
              </Link>
            </li>
          ))}
        </ul>
        <h3>Dekada</h3>
        <ul>
          <li><Link href={link({ dekada: '' })} className={!dec ? 'active' : ''}>Wszystkie</Link></li>
          {decades.map((d) => (
            <li key={d.d}>
              <Link href={link({ dekada: String(d.d) })} className={dec === d.d ? 'active' : ''}>
                {d.d}s <span className="muted">{d.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
      <section>
        <h1>{genreName ?? (q ? `Wyniki dla „${q}”` : 'Katalog płyt')}</h1>
        {q && (
          <nav className="chips search-tabs" aria-label="Czego szukasz">
            {(Object.keys(SEARCH_TYPES) as SearchType[]).map((k) => (
              <Link key={k} href={link({ typ: k })} className={typ === k ? 'chip active' : 'chip'} aria-current={typ === k ? 'page' : undefined}>
                {SEARCH_TYPES[k]}
              </Link>
            ))}
          </nav>
        )}

        {exact && (
          <Link href={`/artysta/${exact.slug}`} className="artist-hero">
            <div className="artist-hero-cover"><Cover title={exact.cover_title ?? exact.name} artist={exact.name} url={exact.cover_url} /></div>
            <div>
              <span className="eyebrow">Zespół / wykonawca</span>
              <strong className="artist-hero-name">{exact.name}</strong>
              <span className="muted">{exact.albums} {plural(exact.albums, 'płyta', 'płyty', 'płyt')}{exact.first_year ? ` · ${exact.first_year}${exact.last_year && exact.last_year !== exact.first_year ? `–${exact.last_year}` : ''}` : ''}</span>
              <span className="btn btn-small" style={{ marginTop: 12, alignSelf: 'flex-start' }}>Zobacz dyskografię</span>
            </div>
          </Link>
        )}

        {(typ === 'zespol' || (typ === 'wszystko' && artists.length > (exact ? 1 : 0))) && (
          <>
            {typ === 'wszystko' && (
              <div className="section-head">
                <h2>Zespoły i wykonawcy</h2>
                {artistTotal > artists.length && <Link href={link({ typ: 'zespol' })} className="small" style={{ color: 'var(--accent)' }}>Wszystkie ({artistTotal})</Link>}
              </div>
            )}
            {typ === 'zespol' && <p className="muted">{artists.length} {plural(artists.length, 'wykonawca', 'wykonawcy', 'wykonawców')}</p>}
            <ArtistList artists={exact ? artists.slice(1) : artists} />
            {typ === 'zespol' && artists.length === 0 && <p className="muted">Nie znaleźliśmy zespołu o takiej nazwie. Spróbuj krótszej frazy.</p>}
          </>
        )}

        {(typ === 'piosenka' || (typ === 'wszystko' && tracks.length > 0)) && (
          <>
            {typ === 'wszystko' && (
              <div className="section-head">
                <h2>Piosenki</h2>
                {trackTotal > tracks.length && <Link href={link({ typ: 'piosenka' })} className="small" style={{ color: 'var(--accent)' }}>Wszystkie ({trackTotal})</Link>}
              </div>
            )}
            {typ === 'piosenka' && (
              <p className="muted">
                {trackTotal} {plural(trackTotal, 'piosenka', 'piosenki', 'piosenek')}
                {trackTotal > tracks.length && ` (pokazujemy ${tracks.length})`}
              </p>
            )}
            <TrackList tracks={tracks} />
            {typ === 'piosenka' && tracks.length === 0 && (
              <p className="muted">Nie znaleźliśmy takiej piosenki. Szukamy w listach utworów płyt z katalogu, a nie każda płyta ma jeszcze listę utworów.</p>
            )}
          </>
        )}

        {(!q || typ === 'album' || (typ === 'wszystko' && (albumTotal > 0 || (artists.length === 0 && tracks.length === 0)))) && (
          <>
            {q && typ === 'wszystko' && (artists.length > 0 || tracks.length > 0) && <h2>Albumy</h2>}
            <div className="toolbar">
              <span className="muted">
                {albumTotal.toLocaleString('pl-PL')} {plural(albumTotal, 'płyta', 'płyty', 'płyt')}
                {pages > 1 && ` · strona ${page} z ${pages.toLocaleString('pl-PL')}`}
              </span>
              <form>
                {q && <input type="hidden" name="q" value={q} />}
                {q && typ !== 'wszystko' && <input type="hidden" name="typ" value={typ} />}
                {g && <input type="hidden" name="g" value={g} />}
                {dekada && <input type="hidden" name="dekada" value={dekada} />}
                <label htmlFor="sort" className="muted small">Sortuj</label>
                <select id="sort" name="sort" defaultValue={sortKey}>
                  {Object.entries(SORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button className="btn btn-small btn-ghost">OK</button>
              </form>
            </div>
            <AlbumGrid albums={albums} />
            {pages > 1 && <Pager page={page} pages={pages} href={(n) => link({ strona: n > 1 ? String(n) : '' })} />}
            {albums.length === 0 && (
              <p>Nie ma tej płyty w bazie? <Link href="/dodaj" style={{ color: 'var(--accent)' }}>Dodaj ją</Link>.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function TrackList({ tracks }: { tracks: TrackHit[] }) {
  if (tracks.length === 0) return null;
  return (
    <ul className="track-hits">
      {tracks.map((t, i) => (
        <li key={i}>
          <Link href={`/plyta/${t.album_slug}`} className="track-hit-cover" tabIndex={-1} aria-hidden>
            <Cover title={t.album_title} artist={t.artist} url={t.cover_url} size="sm" />
          </Link>
          <div className="track-hit-text">
            <Link href={`/plyta/${t.album_slug}`} className="track-hit-title">{t.title}</Link>
            <span className="muted small">
              <Link href={`/artysta/${t.artist_slug}`}>{t.artist}</Link>
              {' · '}
              <Link href={`/plyta/${t.album_slug}`}>{t.album_title}</Link>
              {t.year ? ` (${t.year})` : ''}
              {t.position ? ` · ${t.position}` : ''}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Numery stron: pierwsza, ostatnia i dwie wokół bieżącej, reszta jako „…”. */
function Pager({ page, pages, href }: { page: number; pages: number; href: (n: number) => string }) {
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Strony katalogu">
      {page > 1 ? <Link href={href(page - 1)} className="chip" rel="prev">‹ Poprzednia</Link> : <span className="chip disabled">‹ Poprzednia</span>}
      <span className="pager-nums">
        {nums.map((n, i) => (
          <span key={n} style={{ display: 'contents' }}>
            {i > 0 && n - nums[i - 1] > 1 && <span className="muted">…</span>}
            {n === page ? <span className="chip active" aria-current="page">{n}</span> : <Link href={href(n)} className="chip">{n}</Link>}
          </span>
        ))}
      </span>
      {page < pages ? <Link href={href(page + 1)} className="chip" rel="next">Następna ›</Link> : <span className="chip disabled">Następna ›</span>}
    </nav>
  );
}
