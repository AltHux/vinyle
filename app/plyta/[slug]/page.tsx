import { isCaaImage, shownCover } from '@/lib/cover-url';
import { editionTags, vinylColorFrom } from '@/lib/editions';
import { EditionTags } from '@/components/EditionTags';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COMMENT_MAX, db, STATUS_LABEL, type Status } from '@/lib/db';
import { currentUser, isAdmin } from '@/lib/auth';
import { fullDate, timeAgo } from '@/lib/time';
import { CommentForm } from '@/components/CommentForm';
import { Cover, coverHues } from '@/components/Cover';
import { CoverUpload } from '@/components/CoverUpload';
import { withdrawCover } from '@/app/cover-actions';
import { coverCredit, myPendingCover } from '@/lib/cover-uploads';
import { Avatar } from '@/components/Avatar';
import { ActionForm } from '@/components/ActionForm';
import { addRelease, deleteComment, saveShelf, setCover, toggleRelease } from '@/app/actions';
import { setWishPrice } from '@/app/wish-actions';
import { plural } from '@/lib/plural';
import { addItem } from '@/app/shop-actions';
import { CartButton } from '@/components/CartButton';
import { ItemFields, releaseLabel } from '@/components/ItemFields';
import { CONDITION_SHORT, CONDITIONS, priceInput, shopOf, zl, type Condition } from '@/lib/shops';
import { abs, JsonLd, labelName, labelSlug, metaText } from '@/lib/seo';

type Album = {
  id: number; title: string; slug: string; year: number | null; description: string | null; cover_url: string | null;
  artist: string; artist_slug: string; country: string | null;
};
type Release = {
  id: number; label: string | null; catalog_no: string | null; country: string | null; year: number | null;
  format: string | null; vinyl_color: string | null; notes: string | null; cover_url: string | null; owners: number;
  mb_release: string | null; mb_note: string | null;
};

function getAlbum(slug: string) {
  return db
    .prepare(`SELECT a.*, ar.name artist, ar.slug artist_slug, ar.country FROM albums a JOIN artists ar ON ar.id = a.artist_id WHERE a.slug = ?`)
    .get(slug) as (Album & { discogs_master_id: number | null; mb_release_group: string | null }) | undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = getAlbum((await params).slug);
  if (!a) return { title: 'Nie znaleziono' };
  const labels = [
    ...new Set(
      (db.prepare("SELECT label FROM releases WHERE album_id = ? AND label IS NOT NULL AND TRIM(label) <> ''").all(a.id) as { label: string }[])
        .map((r) => labelName(r.label)),
    ),
  ];
  const description = metaText(
    `${a.artist} – ${a.title}${a.year ? ` (${a.year})` : ''} na winylu` +
      (labels.length ? `, wydania: ${labels.slice(0, 3).join(', ')}` : '') +
      '. ' + (a.description ?? 'Lista utworów, wydania z numerami katalogowymi, oceny i ceny w sklepach.'),
  );
  const title = `${a.artist} – ${a.title}${a.year ? ` (${a.year})` : ''} – winyl`;
  return {
    title,
    description,
    alternates: { canonical: `/plyta/${a.slug}` },
    openGraph: {
      title: `${a.artist} – ${a.title}`,
      description,
      url: `/plyta/${a.slug}`,
      type: 'music.album',
      ...(shownCover(a.cover_url) ? { images: [shownCover(a.cover_url)!] } : {}),
    },
  };
}

export default async function AlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ wydania?: string; wydanie?: string }>;
}) {
  const album = getAlbum((await params).slug);
  const sp = await searchParams;
  const onlyCollector = sp.wydania === 'kolekcjonerskie';
  // Wydanie otwarte ze skanera: podświetlamy jego wiersz
  const picked = Number(sp.wydanie) || null;
  if (!album) notFound();
  const user = await currentUser();

  const genres = db
    .prepare('SELECT g.name, g.slug FROM album_genres ag JOIN genres g ON g.id = ag.genre_id WHERE ag.album_id = ? ORDER BY g.name')
    .all(album.id) as { name: string; slug: string }[];
  const tracks = db.prepare('SELECT position, title FROM tracks WHERE album_id = ? ORDER BY sort').all(album.id) as {
    position: string | null; title: string;
  }[];
  const releases = db
    .prepare(
      `SELECT r.*, (SELECT COUNT(*) FROM user_releases ur WHERE ur.release_id = r.id AND ur.status = 'mam') owners
       FROM releases r WHERE r.album_id = ? ORDER BY r.year IS NULL, r.year, r.id`,
    )
    .all(album.id) as Release[];
  const tagsById = new Map(releases.map((r) => [r.id, editionTags(r)]));
  const collectorCount = releases.filter((r) => tagsById.get(r.id)!.length > 0).length;
  const shownReleases = onlyCollector ? releases.filter((r) => tagsById.get(r.id)!.length > 0) : releases;
  const stats = db
    .prepare(
      `SELECT ROUND(AVG(rating), 1) avg, COUNT(rating) ratings,
              SUM(status = 'mam') mam, SUM(status = 'chce') chce, SUM(status = 'sluchalem') sluchalem
       FROM shelf WHERE album_id = ?`,
    )
    .get(album.id) as { avg: number | null; ratings: number; mam: number | null; chce: number | null; sluchalem: number | null };
  const reviews = db
    .prepare(
      `SELECT u.username, u.avatar, s.rating, s.review, s.status, s.updated_at FROM shelf s JOIN users u ON u.id = s.user_id
       WHERE s.album_id = ? AND s.review IS NOT NULL ORDER BY s.updated_at DESC`,
    )
    .all(album.id) as { username: string; avatar: string | null; rating: number | null; review: string; status: Status | null; updated_at: string }[];

  const comments = db
    .prepare(
      `SELECT c.id, c.user_id, c.body, c.created_at, u.username, u.avatar,
              (SELECT status FROM shelf s WHERE s.user_id = c.user_id AND s.album_id = c.album_id) status
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.album_id = ? ORDER BY c.created_at DESC, c.id DESC`,
    )
    .all(album.id) as {
      id: number; user_id: number; body: string; created_at: string; username: string; avatar: string | null; status: Status | null;
    }[];
  const admin = isAdmin(user);

  const mine = user
    ? (db.prepare('SELECT status, rating, review FROM shelf WHERE user_id = ? AND album_id = ?').get(user.id, album.id) as
        | { status: Status | null; rating: number | null; review: string | null }
        | undefined)
    : undefined;
  const myReleases = new Map(
    user
      ? (db
          .prepare('SELECT ur.release_id, ur.status FROM user_releases ur JOIN releases r ON r.id = ur.release_id WHERE ur.user_id = ? AND r.album_id = ?')
          .all(user.id, album.id) as { release_id: number; status: string }[]).map((r) => [r.release_id, r.status])
      : [],
  );
  const loginHref = `/logowanie?next=/plyta/${album.slug}`;

  // Oferty zweryfikowanych sklepów, od najtańszej
  const offers = db
    .prepare(
      `SELECT i.id, i.price, i.quantity, i.condition, i.note, i.release_id, s.owner_id, s.name shop, s.slug shop_slug, s.city,
              s.pickup, s.shipping, (SELECT quantity FROM cart c WHERE c.item_id = i.id AND c.user_id = ?) in_cart
       FROM shop_items i JOIN shops s ON s.id = i.shop_id
       WHERE i.album_id = ? AND i.quantity > 0 AND s.status = 'approved' ORDER BY i.price`,
    )
    .all(user?.id ?? 0, album.id) as {
      id: number; price: number; quantity: number; condition: Condition; note: string | null; release_id: number | null; owner_id: number;
      shop: string; shop_slug: string; city: string; pickup: number; shipping: number; in_cart: number | null;
    }[];
  const myShop = user ? shopOf(user.id) : undefined;
  const myOffers = myShop
    ? (db.prepare('SELECT price, quantity, condition FROM shop_items WHERE shop_id = ? AND album_id = ? ORDER BY price').all(myShop.id, album.id) as {
        price: number; quantity: number; condition: Condition;
      }[])
    : [];
  const releaseById = new Map(releases.map((r) => [r.id, r]));
  // Alert ceny dla płyty z listy życzeń
  const wish =
    user && mine?.status === 'chce'
      ? (db.prepare('SELECT max_price FROM wish_alerts WHERE user_id = ? AND album_id = ?').get(user.id, album.id) as { max_price: number | null } | undefined)
      : undefined;

  const cover = shownCover(album.cover_url);
  const credit = coverCredit(album.id, cover);
  const myCover = user && !cover ? myPendingCover(user.id, album.id) : undefined;
  const { hue, hue2 } = coverHues(album.title, album.artist);
  const heroStyle = {
    ['--h1' as string]: hue,
    ['--h2' as string]: hue2,
    ['--backdrop' as string]: cover ? `url(${JSON.stringify(cover)})` : undefined,
  };

  const albumLd = {
    '@context': 'https://schema.org',
    '@type': 'MusicAlbum',
    name: album.title,
    url: abs(`/plyta/${album.slug}`),
    byArtist: { '@type': 'MusicGroup', name: album.artist, url: abs(`/artysta/${album.artist_slug}`) },
    ...(album.year ? { datePublished: String(album.year) } : {}),
    ...(cover ? { image: cover.startsWith("/") ? abs(cover) : cover } : {}),
    ...(album.description ? { description: album.description } : {}),
    ...(genres.length ? { genre: genres.map((g) => g.name) } : {}),
    ...(tracks.length
      ? { numTracks: tracks.length, track: tracks.map((t, i) => ({ '@type': 'MusicRecording', name: t.title, position: i + 1 })) }
      : {}),
    ...(stats.avg != null && stats.ratings > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: stats.avg, ratingCount: stats.ratings, bestRating: 10, worstRating: 1 } }
      : {}),
    albumRelease: releases.map((r) => ({
      '@type': 'MusicRelease',
      name: album.title,
      musicReleaseFormat: 'https://schema.org/VinylFormat',
      ...(r.label ? { recordLabel: { '@type': 'Organization', name: labelName(r.label), url: abs(`/wytwornia/${labelSlug(r.label)}`) } } : {}),
      ...(r.catalog_no ? { catalogNumber: r.catalog_no } : {}),
      ...(r.year ? { datePublished: String(r.year) } : {}),
      ...(shownCover(r.cover_url) ? { image: shownCover(r.cover_url)! } : {}),
    })),
  };

  return (
    <>
      <JsonLd data={albumLd} />
      <header className="album-hero" style={heroStyle}>
        <div>
          <Cover title={album.title} artist={album.artist} url={cover} size="lg" />
          {cover && isCaaImage(cover) && album.mb_release_group && (
            <p className="small muted" style={{ marginTop: 6 }}>
              Okładka:{' '}
              <a href={`https://musicbrainz.org/release-group/${album.mb_release_group}`} target="_blank" rel="noopener">Cover Art Archive</a>
            </p>
          )}
          {credit && (credit.shop || credit.username) && (
            <p className="small muted" style={{ marginTop: 6 }}>
              Zdjęcie okładki:{' '}
              {credit.shop && credit.shop_status === 'approved' ? (
                <Link href={`/sklepy/${credit.shop_slug}`}>{credit.shop}</Link>
              ) : credit.username && credit.profile_public ? (
                <Link href={`/u/${encodeURIComponent(credit.username)}`}>{credit.username}</Link>
              ) : (
                credit.username
              )}
            </p>
          )}
          {user && myCover && (
            <div className="cover-pending small">
              <img src={`/okladka/${myCover.file}`} alt="Twoje zdjęcie okładki" />
              <span className="muted">Twoje zdjęcie czeka na sprawdzenie.</span>
              <form action={withdrawCover}>
                <input type="hidden" name="upload_id" value={myCover.id} />
                <button className="linkish">Wycofaj</button>
              </form>
            </div>
          )}
          {user && !cover && !myCover && !admin && (
            <details style={{ marginTop: 10 }} className="small">
              <summary>Dodaj zdjęcie okładki</summary>
              <CoverUpload albumId={album.id} />
            </details>
          )}
          {admin && (
            <details style={{ marginTop: 10 }} className="small">
              <summary>{cover ? 'Zmień okładkę' : 'Dodaj okładkę'}</summary>
              <CoverUpload albumId={album.id} admin />
              <p className="muted" style={{ margin: '10px 0 4px' }}>albo adres obrazka:</p>
              <form action={setCover} style={{ display: 'flex', gap: 8 }}>
                <input type="hidden" name="album_id" value={album.id} />
                <input name="cover_url" type="url" placeholder="https://…/okladka.jpg" defaultValue={cover && /^https?:/.test(cover) ? cover : ''} />
                <button className="btn btn-small">Zapisz</button>
              </form>
            </details>
          )}
        </div>
        <div>
          <span className="eyebrow">Album</span>
          <h1>{album.title}</h1>
          <div className="album-artist">
            <Link href={`/artysta/${album.artist_slug}`}>{album.artist}</Link>
            {album.year && <> · {album.year}</>}
          </div>
          <div className="big-rating">
            {stats.avg != null ? (
              <><b>{stats.avg.toFixed(1)}</b><span className="muted">/ 10 · {stats.ratings} {plural(stats.ratings, 'ocena', 'oceny', 'ocen')}</span></>
            ) : (
              <span className="muted">Brak ocen</span>
            )}
          </div>
          <div className="chips">
            {genres.map((g) => <Link key={g.slug} href={`/plyty?g=${g.slug}`} className="chip">{g.name}</Link>)}
          </div>
        </div>
      </header>

      <div className="album">
        <div className="album-side">
          <div className="panel">
            <h3>Na mojej półce</h3>
            {user ? (
              <form action={saveShelf}>
                <input type="hidden" name="album_id" value={album.id} />
                <div className="status-row">
                  {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                    <label key={s}>
                      <input type="radio" name="status" value={s} defaultChecked={mine?.status === s} />
                      <span>{STATUS_LABEL[s]}</span>
                    </label>
                  ))}
                  <label>
                    <input type="radio" name="status" value="" defaultChecked={!mine?.status} />
                    <span>Brak</span>
                  </label>
                </div>
                <div className="field">
                  <label htmlFor="rating">Moja ocena</label>
                  <select id="rating" name="rating" defaultValue={mine?.rating ?? ''}>
                    <option value="">— bez oceny —</option>
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{'★'.repeat(Math.ceil(n / 2))} {n}/10</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="review">Opinia (widoczna dla innych)</label>
                  <textarea id="review" name="review" defaultValue={mine?.review ?? ''} placeholder="Jak brzmi, które wydanie polecasz…" />
                </div>
                <button className="btn">Zapisz</button>
              </form>
            ) : (
              <p className="small">
                <Link href={loginHref} style={{ color: 'var(--accent)' }}>Zaloguj się</Link>, aby oznaczyć płytę jako
                posiadaną, dodać ją do listy zakupów i ocenić.
              </p>
            )}
          </div>
          {mine?.status === 'chce' && (
            <div className="panel">
              <h3>Alert ceny</h3>
              <p className="small muted" style={{ marginTop: 0 }}>
                {offers.length > 0 ? <>Teraz od {zl(offers[0].price)}. Napiszemy, gdy stanieje.</> : <>Nie ma jej teraz w sklepach. Napiszemy, gdy się pojawi.</>}
              </p>
              <ActionForm action={setWishPrice} submit="Zapisz próg">
                <input type="hidden" name="album_id" value={album.id} />
                <div className="field">
                  <label htmlFor="max_price">Tylko gdy cena do (zł)</label>
                  <input id="max_price" name="max_price" inputMode="decimal" placeholder="dowolna" defaultValue={wish?.max_price ? priceInput(wish.max_price) : ''} />
                  <span className="hint">Zostaw puste, żeby dostać maila przy każdej nowej ofercie i obniżce.</span>
                </div>
              </ActionForm>
              <p className="small" style={{ marginBottom: 0 }}><Link href="/lista-zyczen" style={{ color: 'var(--accent)' }}>Cała lista życzeń</Link></p>
            </div>
          )}
          {myShop && (
            <div className="panel">
              <h3>Mój sklep: {myShop.name}</h3>
              {myOffers.length > 0 && (
                <p className="small muted" style={{ marginTop: 0 }}>
                  Masz już: {myOffers.map((o) => `${CONDITION_SHORT[o.condition]} ${zl(o.price)} (${o.quantity} szt.)`).join(', ')}.{' '}
                  <Link href={`/sklep/panel?tab=asortyment&f=${encodeURIComponent(album.title)}`} style={{ color: 'var(--accent)' }}>Edytuj</Link>
                </p>
              )}
              <details open={myOffers.length === 0}>
                <summary className="small">Dodaj do mojego sklepu</summary>
                <ActionForm action={addItem} submit="Dodaj do asortymentu">
                  <input type="hidden" name="album_id" value={album.id} />
                  <ItemFields releases={releases} idPrefix="shop" />
                </ActionForm>
              </details>
            </div>
          )}
        </div>

        <div>
          <dl className="facts">
            <div><dt>Mają</dt><dd>{stats.mam ?? 0}</dd></div>
            <div><dt>Chcą kupić</dt><dd>{stats.chce ?? 0}</dd></div>
            <div><dt>Słuchali</dt><dd>{stats.sluchalem ?? 0}</dd></div>
            <div><dt>Wydania</dt><dd>{releases.length}</dd></div>
            {collectorCount > 0 && (
              <div><dt>Kolekcjonerskie</dt><dd><a href="?wydania=kolekcjonerskie#wydania">{collectorCount}</a></dd></div>
            )}
            <div><dt>Komentarze</dt><dd><a href="#komentarze">{comments.length}</a></dd></div>
          </dl>
          {album.description && <p className="description">{album.description}</p>}
          {album.discogs_master_id && (
            <p className="small muted">
              <a href={`https://www.discogs.com/master/${album.discogs_master_id}`} target="_blank" rel="noopener">Dane z Discogs</a>
            </p>
          )}

          {offers.length > 0 && (
            <section className="offers" id="sklepy">
              <h2 style={{ marginTop: 8 }}>
                Kup w sklepie <span className="count">{offers.length}</span>
                <span className="muted small" style={{ fontWeight: 600, letterSpacing: 0, marginLeft: 10 }}>od {zl(offers[0].price)}</span>
              </h2>
              <ul className="offer-list">
                {offers.map((o) => {
                  const r = o.release_id ? releaseById.get(o.release_id) : undefined;
                  return (
                    <li key={o.id}>
                      <span className="shop-badge" aria-hidden>{o.shop.slice(0, 1)}</span>
                      <div className="offer-list-main">
                        <div><Link href={`/sklepy/${o.shop_slug}`}><b>{o.shop}</b></Link> <span className="muted small">· {o.city}</span></div>
                        <div className="small muted">
                          <span className={`tag ${o.condition === 'nowa' ? 'tag-new' : 'tag-cond'}`} title={CONDITIONS[o.condition]}>{CONDITION_SHORT[o.condition]}</span>{' '}
                          {r ? releaseLabel(r) : null}
                          {o.note && <> · {o.note}</>}
                          {' · '}{[o.pickup ? 'odbiór' : null, o.shipping ? 'wysyłka' : null].filter(Boolean).join(', ')}
                          {o.quantity <= 2 && <span className="low-stock"> · {o.quantity === 1 ? 'ostatnia sztuka' : `ostatnie ${o.quantity} szt.`}</span>}
                        </div>
                      </div>
                      <b className="price">{zl(o.price)}</b>
                      <CartButton itemId={o.id} inCart={o.in_cart} stock={o.quantity} own={o.owner_id === user?.id} back={`/plyta/${album.slug}#sklepy`} logged={Boolean(user)} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {tracks.length > 0 && (
            <>
              <h2>Lista utworów</h2>
              <ol className="tracklist">
                {tracks.map((t, i) => (
                  <li key={i}><span className="pos">{t.position}</span>{t.title}</li>
                ))}
              </ol>
            </>
          )}

          <h2 id="wydania">Wydania</h2>
          {collectorCount > 0 && (
            <div className="chips" style={{ marginBottom: 12 }}>
              <Link href={`/plyta/${album.slug}#wydania`} className={`chip ${onlyCollector ? '' : 'active'}`} scroll={false}>
                Wszystkie <span className="muted">{releases.length}</span>
              </Link>
              <Link href={`/plyta/${album.slug}?wydania=kolekcjonerskie#wydania`} className={`chip ${onlyCollector ? 'active' : ''}`} scroll={false}>
                Kolekcjonerskie <span className="muted">{collectorCount}</span>
              </Link>
            </div>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th></th><th>Rok</th><th>Wytwórnia</th><th>Nr kat.</th><th>Kraj</th><th>Format</th><th>Winyl</th><th></th></tr>
              </thead>
              <tbody>
                {shownReleases.map((r) => {
                  const st = myReleases.get(r.id);
                  const rCover = shownCover(r.cover_url);
                  const tags = tagsById.get(r.id)!;
                  return (
                    <tr key={r.id} id={`wydanie-${r.id}`} className={[tags.length ? 'release-collector' : '', r.id === picked ? 'release-picked' : ''].join(' ').trim() || undefined}>
                      <td className="release-cover">
                        {rCover && (
                          <a href={rCover.replace(/-500(\.jpg)?$/, '-1200$1')} target="_blank" rel="noopener" title="Okładka tego wydania (Cover Art Archive)">
                            <img src={rCover} alt={`Okładka wydania ${r.catalog_no ?? ''}`.trim()} loading="lazy" width={44} height={44} />
                          </a>
                        )}
                      </td>
                      <td>{r.year ?? '—'}</td>
                      <td>
                        {r.label && labelSlug(r.label) !== 'x' ? (
                          <Link href={`/wytwornia/${labelSlug(r.label)}`}>{labelName(r.label)}</Link>
                        ) : (r.label ?? '—')}
                        {r.notes && <div className="muted small">{r.notes}</div>}
                        {r.mb_note && r.mb_note !== r.notes && <div className="muted small">{r.mb_note}</div>}
                        <EditionTags tags={tags} className="edition-tags-inline" title={r.vinyl_color ?? undefined} />
                      </td>
                      <td className="catno">{r.catalog_no ?? '—'}</td>
                      <td>{r.country ?? '—'}</td>
                      <td>{r.format ?? '—'}</td>
                      <td>
                        {tags.length > 0 ? (
                          <>
                            <EditionTags tags={tags} title={r.vinyl_color ?? undefined} />
                            {r.vinyl_color && r.vinyl_color !== vinylColorFrom(r.vinyl_color) && <div className="muted small release-vinyl-text">{r.vinyl_color}</div>}
                          </>
                        ) : (r.vinyl_color ?? '—')}
                      </td>
                      <td className="actions">
                        {user ? (
                          <>
                            <form action={toggleRelease}>
                              <input type="hidden" name="release_id" value={r.id} />
                              <button name="status" value="mam" className={`toggle ${st === 'mam' ? 'on-mam' : ''}`}
                                title={st === 'mam' ? 'Kliknij, aby usunąć' : 'Mam to wydanie'}>
                                {st === 'mam' ? '✓ Mam' : 'Mam'}
                              </button>
                              <button name="status" value="chce" className={`toggle ${st === 'chce' ? 'on-chce' : ''}`}
                                title={st === 'chce' ? 'Kliknij, aby usunąć' : 'Chcę kupić to wydanie'}>
                                {st === 'chce' ? '✓ Chcę' : 'Chcę'}
                              </button>
                            </form>
                          </>
                        ) : (
                          r.owners > 0 && <span className="muted small">{r.owners} ma</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {releases.length === 0 && (
                  <tr><td colSpan={8} className="muted">Brak wydań. Dodaj pierwsze poniżej.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {user ? (
            <details className="panel">
              <summary>+ Dodaj wydanie</summary>
              <ActionForm action={addRelease} submit="Dodaj wydanie">
                <input type="hidden" name="album_id" value={album.id} />
                <div className="row">
                  <div className="field"><label>Wytwórnia</label><input name="label" placeholder="np. Polskie Nagrania Muza" /></div>
                  <div className="field"><label>Numer katalogowy</label><input name="catalog_no" placeholder="np. XL 0298" /></div>
                </div>
                <div className="row">
                  <div className="field"><label>Rok</label><input name="year" type="number" min="1948" max="2100" /></div>
                  <div className="field"><label>Kraj</label><input name="country" placeholder="np. Polska" /></div>
                </div>
                <div className="row">
                  <div className="field"><label>Format</label><input name="format" placeholder="np. LP, 180 g, gatefold" /></div>
                  <div className="field"><label>Kolor winylu</label><input name="vinyl_color" placeholder="np. czarny, przezroczysty" /></div>
                </div>
                <div className="field"><label>Uwagi</label><input name="notes" placeholder="np. limitowane do 500 szt., z plakatem" /></div>
                {admin && <div className="field"><label>Okładka wydania (URL, opcjonalnie)</label><input name="cover_url" type="url" /></div>}
              </ActionForm>
            </details>
          ) : (
            <p className="small muted" style={{ marginTop: 12 }}>
              Brakuje wydania? <Link href={loginHref} style={{ color: 'var(--accent)' }}>Zaloguj się</Link>, aby je dodać.
            </p>
          )}

          <h2>Opinie</h2>
          {reviews.length === 0 && <p className="muted">Nikt jeszcze nie napisał opinii.</p>}
          {reviews.map((r) => (
            <div key={r.username} className="review">
              <div className="review-head">
                <Link href={`/u/${r.username}`} className="who">
                  <Avatar username={r.username} avatar={r.avatar} size={28} /> <strong>{r.username}</strong>
                </Link>
                {r.rating && <span className="rating">★ {r.rating}/10</span>}
                {r.status && <span className={`tag tag-${r.status}`}>{STATUS_LABEL[r.status]}</span>}
                <span className="muted small">{r.updated_at.slice(0, 10)}</span>
              </div>
              <p>{r.review}</p>
            </div>
          ))}

          <h2 id="komentarze">
            Komentarze {comments.length > 0 && <span className="count">{comments.length}</span>}
          </h2>
          {user ? (
            <CommentForm albumId={album.id} username={user.username} avatar={user.avatar} max={COMMENT_MAX} />
          ) : (
            <p className="comment-login">
              <Link href={`${loginHref}%23komentarze`} className="btn btn-small">Zaloguj się</Link>
              <span className="muted">i dołącz do rozmowy o tej płycie.</span>
            </p>
          )}
          {comments.length === 0 ? (
            <p className="muted">Nikt jeszcze nie skomentował tej płyty. Bądź pierwszy!</p>
          ) : (
            <ul className="comments">
              {comments.map((c) => (
                <li key={c.id} id={`k${c.id}`} className="comment">
                  <Link href={`/u/${c.username}`} aria-label={c.username}>
                    <Avatar username={c.username} avatar={c.avatar} size={36} />
                  </Link>
                  <div className="comment-main">
                    <div className="comment-head">
                      <Link href={`/u/${c.username}`} className="comment-author">{c.username}</Link>
                      {c.status && <span className={`tag tag-${c.status}`}>{STATUS_LABEL[c.status]}</span>}
                      <a href={`#k${c.id}`} className="comment-time" title={fullDate(c.created_at)}>
                        <time dateTime={c.created_at.replace(' ', 'T') + 'Z'}>{timeAgo(c.created_at)}</time>
                      </a>
                      {user && (user.id === c.user_id || admin) && (
                        <form action={deleteComment} className="comment-delete">
                          <input type="hidden" name="comment_id" value={c.id} />
                          <button className="linkish" title={user.id === c.user_id ? 'Usuń mój komentarz' : 'Usuń jako administrator'}>
                            Usuń
                          </button>
                        </form>
                      )}
                    </div>
                    <p>{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
