import { db, uniqueSlug } from './db';
import { api, cleanArtist, fetchAndSaveMaster, genreIds } from './discogs';

// Import kolekcji i listy życzeń użytkownika z jego publicznego konta Discogs na półkę w Vinyle.
// Najpierw szybko (100 pozycji na zapytanie) zapisuje płyty na półce, a brakujące albumy dopisuje do katalogu
// z danych z listy. Potem w tle uzupełnia te albumy o tracklisty i pozostałe wydania winylowe (2 zapytania na album).

export type DiscogsList = 'collection' | 'wantlist';

export type UserImport = {
  id: number;
  discogs_user: string;
  lists: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  phase: 'lista' | 'katalog';
  total: number;
  done: number;
  owned: number;
  wanted: number;
  new_albums: number;
  not_vinyl: number;
  enrich_total: number;
  enrich_done: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};

type BasicInfo = {
  id: number;
  master_id?: number;
  title: string;
  year?: number;
  cover_image?: string;
  artists?: { name: string }[];
  labels?: { name: string; catno?: string }[];
  formats?: { name: string; qty?: string; descriptions?: string[]; text?: string }[];
  genres?: string[];
  styles?: string[];
};
type Item = { id: number; rating?: number; basic_information: BasicInfo };
type Page = { pagination: { page: number; pages: number; items: number }; releases?: Item[]; wants?: Item[] };

const PER_PAGE = 100;
/** Więcej pozycji na listę nie importujemy (to 100 zapytań samych list). */
const MAX_ITEMS = 10_000;

/** Nazwa użytkownika Discogs z wpisanego tekstu albo linku (discogs.com/user/NAZWA/collection). */
export function parseDiscogsUser(raw: string): string | null {
  const text = raw.trim();
  const fromUrl = text.match(/discogs\.com\/(?:[a-z]{2}\/)?(?:user|wantlist|collection)\/?(?:\?user=)?([A-Za-z0-9._-]+)/i)?.[1]
    ?? text.match(/[?&]user=([A-Za-z0-9._-]+)/i)?.[1];
  const name = fromUrl ?? text.replace(/^@/, '');
  return /^[A-Za-z0-9._-]{1,64}$/.test(name) ? name : null;
}

const listPath = (user: string, list: DiscogsList, page: number) =>
  list === 'collection'
    ? `/users/${encodeURIComponent(user)}/collection/folders/0/releases?per_page=${PER_PAGE}&page=${page}&sort=added&sort_order=asc`
    : `/users/${encodeURIComponent(user)}/wants?per_page=${PER_PAGE}&page=${page}`;

function friendlyError(e: unknown, user: string, list: DiscogsList) {
  const status = (e as { status?: number }).status;
  const what = list === 'collection' ? 'Kolekcja' : 'Lista życzeń (wantlist)';
  if (status === 404) return `Nie ma na Discogs użytkownika „${user}”. Sprawdź pisownię nazwy.`;
  if (status === 401 || status === 403)
    return `${what} użytkownika „${user}” jest prywatna. Ustaw ją jako publiczną w ustawieniach Discogs (Settings → Privacy) i spróbuj ponownie.`;
  return (e as Error).message;
}

const isVinyl = (b: BasicInfo) => (b.formats ?? []).some((f) => f.name === 'Vinyl');
const formatText = (b: BasicInfo) =>
  (b.formats ?? []).flatMap((f) => [f.qty && f.qty !== '1' ? `${f.qty}×${f.name}` : f.name, ...(f.descriptions ?? []), ...(f.text ? [f.text] : [])]).join(', ') || null;
// Discogs zwraca „spacer.gif”, gdy płyta nie ma zdjęcia
const coverOf = (b: BasicInfo) => (b.cover_image && !/spacer\.gif/.test(b.cover_image) ? b.cover_image : null);

/** Zapisuje jedną pozycję z listy Discogs w katalogu (jeśli trzeba) i na półce. Zwraca, czy powstał nowy album. */
function saveItem(item: Item, list: DiscogsList, userId: number): { albumId: number; createdAlbum: boolean } {
  const b = item.basic_information;
  return db.transaction(() => {
    const byRelease = db.prepare('SELECT id, album_id FROM releases WHERE discogs_release_id = ?').get(b.id) as
      | { id: number; album_id: number }
      | undefined;
    let albumId = byRelease?.album_id;
    let releaseId = byRelease?.id;
    let createdAlbum = false;

    if (!albumId) {
      const artistName = cleanArtist(b.artists?.[0]?.name ?? 'Nieznany wykonawca');
      const artist = db.prepare('SELECT id FROM artists WHERE name = ?').get(artistName) as { id: number } | undefined;
      const artistId =
        artist?.id ??
        Number(db.prepare('INSERT INTO artists (name, slug) VALUES (?, ?)').run(artistName, uniqueSlug('artists', artistName)).lastInsertRowid);
      const masterId = b.master_id || null;
      const album = db
        .prepare('SELECT id FROM albums WHERE (? IS NOT NULL AND discogs_master_id = ?) OR (artist_id = ? AND title = ? COLLATE NOCASE) ORDER BY discogs_master_id IS NULL LIMIT 1')
        .get(masterId, masterId, artistId, b.title) as { id: number } | undefined;
      if (album) {
        albumId = album.id;
        db.prepare('UPDATE albums SET discogs_master_id = COALESCE(discogs_master_id, ?), cover_url = COALESCE(cover_url, ?) WHERE id = ?')
          .run(masterId && !db.prepare('SELECT 1 FROM albums WHERE discogs_master_id = ?').get(masterId) ? masterId : null, coverOf(b), album.id);
      } else {
        albumId = Number(
          db.prepare('INSERT INTO albums (title, slug, artist_id, year, cover_url, discogs_master_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run(b.title, uniqueSlug('albums', `${artistName} ${b.title}`), artistId, b.year || null, coverOf(b), masterId, userId)
            .lastInsertRowid,
        );
        createdAlbum = true;
        const insAG = db.prepare('INSERT OR IGNORE INTO album_genres (album_id, genre_id) VALUES (?, ?)');
        for (const g of genreIds({ id: masterId, title: b.title, genres: b.genres, styles: b.styles })) insAG.run(albumId, g);
      }

      // Wydanie: to samo, wpisane wcześniej ręcznie (ten sam numer katalogowy), dostaje numer z Discogs zamiast duplikatu
      const label = b.labels?.[0];
      const catno = label?.catno && label.catno.toLowerCase() !== 'none' ? label.catno : null;
      const same = catno
        ? (db
            .prepare("SELECT id FROM releases WHERE album_id = ? AND replace(lower(catalog_no), ' ', '') = ? AND discogs_release_id IS NULL")
            .get(albumId, catno.replace(/\s/g, '').toLowerCase()) as { id: number } | undefined)
        : undefined;
      if (same) {
        db.prepare('UPDATE releases SET discogs_release_id = ? WHERE id = ?').run(b.id, same.id);
        releaseId = same.id;
      } else {
        releaseId = Number(
          db.prepare(
            `INSERT INTO releases (album_id, label, catalog_no, year, format, discogs_release_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          ).run(albumId, label?.name ?? null, catno, b.year || null, formatText(b), b.id, userId).lastInsertRowid,
        );
      }
    }

    // Półka: kolekcja => „mam” (z oceną z Discogs, jeśli nie ma własnej); lista życzeń => „chcę”, o ile nie ma innego statusu
    const rating = item.rating && item.rating >= 1 && item.rating <= 5 ? item.rating * 2 : null;
    if (list === 'collection') {
      db.prepare(
        `INSERT INTO shelf (user_id, album_id, status, rating) VALUES (?, ?, 'mam', ?)
         ON CONFLICT (user_id, album_id) DO UPDATE SET
           status = 'mam', rating = COALESCE(shelf.rating, excluded.rating), updated_at = CURRENT_TIMESTAMP`,
      ).run(userId, albumId, rating);
      db.prepare(
        `INSERT INTO user_releases (user_id, release_id, status) VALUES (?, ?, 'mam')
         ON CONFLICT (user_id, release_id) DO UPDATE SET status = 'mam', updated_at = CURRENT_TIMESTAMP`,
      ).run(userId, releaseId);
    } else {
      db.prepare(
        `INSERT INTO shelf (user_id, album_id, status) VALUES (?, ?, 'chce')
         ON CONFLICT (user_id, album_id) DO UPDATE SET status = COALESCE(shelf.status, 'chce')`,
      ).run(userId, albumId);
      db.prepare("INSERT OR IGNORE INTO user_releases (user_id, release_id, status) VALUES (?, ?, 'chce')").run(userId, releaseId);
    }
    return { albumId: albumId!, createdAlbum };
  })();
}

const update = (id: number, sql: string, ...args: unknown[]) => db.prepare(`UPDATE discogs_user_imports SET ${sql} WHERE id = ?`).run(...args, id);
const stopRequested = (id: number) =>
  Boolean((db.prepare('SELECT stop_requested FROM discogs_user_imports WHERE id = ?').get(id) as { stop_requested: number } | undefined)?.stop_requested);

export function runningImport(userId: number) {
  return db.prepare("SELECT id FROM discogs_user_imports WHERE user_id = ? AND status = 'running'").get(userId) as { id: number } | undefined;
}

export function stopUserImport(userId: number) {
  db.prepare("UPDATE discogs_user_imports SET stop_requested = 1 WHERE user_id = ? AND status = 'running'").run(userId);
}

export function userImports(userId: number, limit = 5) {
  return db.prepare('SELECT * FROM discogs_user_imports WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit) as UserImport[];
}

/**
 * Sprawdza, czy listy są dostępne (pierwsza strona każdej), i uruchamia import w tle.
 * Błąd od razu (np. prywatna kolekcja, zła nazwa) wraca do formularza.
 */
export async function startUserImport(userId: number, discogsUser: string, lists: DiscogsList[]) {
  if (!process.env.DISCOGS_TOKEN) throw new Error('Import z Discogs jest chwilowo niedostępny (brak konfiguracji serwera).');
  if (runningImport(userId)) throw new Error('Twój poprzedni import jeszcze trwa.');

  const first = new Map<DiscogsList, Page>();
  for (const list of lists) {
    try {
      first.set(list, await api<Page>(listPath(discogsUser, list, 1)));
    } catch (e) {
      throw new Error(friendlyError(e, discogsUser, list));
    }
  }
  const total = [...first.values()].reduce((n, p) => n + Math.min(p.pagination.items, MAX_ITEMS), 0);
  if (total === 0) {
    throw new Error(lists.length > 1 ? 'Kolekcja i lista życzeń na tym koncie Discogs są puste.' : 'Ta lista na Discogs jest pusta.');
  }
  // Drugi raz sprawdzamy tuż przed zapisem, bo sprawdzanie list trwało kilka sekund
  if (runningImport(userId)) throw new Error('Twój poprzedni import jeszcze trwa.');
  const id = Number(
    db.prepare('INSERT INTO discogs_user_imports (user_id, discogs_user, lists, total) VALUES (?, ?, ?, ?)')
      .run(userId, discogsUser, lists.join(','), total).lastInsertRowid,
  );

  void (async () => {
    // Albumy z tej kolekcji, które w katalogu nie mają jeszcze tracklisty (nowe albo niedokończone wcześniej)
    const toEnrich = new Set<number>();
    const needsTracks = db.prepare(
      'SELECT discogs_master_id AS m FROM albums a WHERE a.id = ? AND discogs_master_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tracks t WHERE t.album_id = a.id)',
    );
    const finish = (status: UserImport['status'], error: string | null = null) =>
      update(id, "status = ?, error = ?, finished_at = CURRENT_TIMESTAMP", status, error);
    try {
      for (const list of lists) {
        let page = first.get(list)!;
        let seen = 0;
        for (let p = 1; ; p++) {
          if (p > 1) page = await api<Page>(listPath(discogsUser, list, p), 0, true);
          for (const item of page.releases ?? page.wants ?? []) {
            if (seen++ >= MAX_ITEMS) break;
            if (!isVinyl(item.basic_information)) {
              update(id, 'done = done + 1, not_vinyl = not_vinyl + 1');
              continue;
            }
            const { albumId, createdAlbum } = saveItem(item, list, userId);
            const m = needsTracks.get(albumId) as { m: number } | undefined;
            if (m) toEnrich.add(m.m);
            update(id, `done = done + 1, ${list === 'collection' ? 'owned = owned + 1' : 'wanted = wanted + 1'}, new_albums = new_albums + ?`, createdAlbum ? 1 : 0);
          }
          if (stopRequested(id)) return finish('stopped');
          if (p >= page.pagination.pages || seen >= MAX_ITEMS) break;
        }
      }

      update(id, "phase = 'katalog', enrich_total = ?", toEnrich.size);
      for (const masterId of toEnrich) {
        if (stopRequested(id)) return finish('stopped');
        try {
          await fetchAndSaveMaster(masterId, userId);
        } catch (e) {
          if (/token|DISCOGS_TOKEN/.test((e as Error).message)) throw e;
          // Pojedynczy album bez tracklisty nie przerywa importu; zostanie uzupełniony przy następnym
        }
        update(id, 'enrich_done = enrich_done + 1');
      }
      finish('done');
    } catch (e) {
      finish('failed', (e as Error).message.slice(0, 500));
    }
  })();
  return id;
}
