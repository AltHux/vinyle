import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { seed } from './seed';

export const DB_PATH = process.env.VINYLE_DB ?? path.join(process.cwd(), 'data', 'vinyle.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS genres (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS artists (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  slug TEXT NOT NULL UNIQUE,
  country TEXT
);
CREATE TABLE IF NOT EXISTS albums (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  year INTEGER,
  description TEXT,
  cover_url TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS album_genres (
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (album_id, genre_id)
);
CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY,
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  position TEXT,
  title TEXT NOT NULL,
  sort INTEGER NOT NULL
);
-- Wydania (pressingi) danego albumu
CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY,
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  label TEXT,
  catalog_no TEXT,
  country TEXT,
  year INTEGER,
  format TEXT,
  vinyl_color TEXT,
  notes TEXT,
  cover_url TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Półka użytkownika na poziomie albumu: status, ocena, opinia
CREATE TABLE IF NOT EXISTS shelf (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  status TEXT CHECK (status IN ('mam', 'chce', 'sluchalem')),
  rating INTEGER CHECK (rating BETWEEN 1 AND 10),
  review TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, album_id)
);
-- Konkretne wydania, które użytkownik ma lub chce kupić
CREATE TABLE IF NOT EXISTS user_releases (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('mam', 'chce')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, release_id)
);
CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist_id);
CREATE INDEX IF NOT EXISTS idx_releases_album ON releases(album_id);
CREATE INDEX IF NOT EXISTS idx_shelf_album ON shelf(album_id);
`;

// Kolumny dodane po pierwszym wdrożeniu; CREATE TABLE IF NOT EXISTS ich nie doda do istniejącej bazy
function migrate(db: Database.Database) {
  const has = (table: string, col: string) =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);
  if (!has('albums', 'discogs_master_id')) db.exec('ALTER TABLE albums ADD COLUMN discogs_master_id INTEGER');
  if (!has('releases', 'discogs_release_id')) db.exec('ALTER TABLE releases ADD COLUMN discogs_release_id INTEGER');
  // Konto: mail (potwierdzany linkiem), data urodzenia, profil. Starsze konta nie mają maila i logują się jak dotąd.
  for (const [col, type] of [
    ['email', 'TEXT COLLATE NOCASE'],
    ['email_verified_at', 'TEXT'],
    ['birth_date', 'TEXT'],
    ['avatar', 'TEXT'],
    ['bio', 'TEXT'],
    // Profil publiczny (półka, opinie, obserwowanie) albo prywatny; domyślnie publiczny, zmiana w /profil
    ['profile_public', 'INTEGER NOT NULL DEFAULT 1'],
  ] as const) {
    if (!has('users', col)) db.exec(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
  }
  // Link do sklepu w Google Maps (kolumna dodana po pierwszym wdrożeniu sklepów)
  const hasShops = (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'shops'").get() as unknown) != null;
  if (hasShops && !has('shops', 'google_maps_url')) db.exec('ALTER TABLE shops ADD COLUMN google_maps_url TEXT');
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_albums_discogs ON albums(discogs_master_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_releases_discogs ON releases(discogs_release_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
    -- Jednorazowe linki z maili (potwierdzenie adresu, reset hasła); w bazie tylko hash tokenu
    CREATE TABLE IF NOT EXISTS email_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
      email TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, purpose);
    CREATE TABLE IF NOT EXISTS import_jobs (
      id INTEGER PRIMARY KEY,
      params TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'done', 'failed', 'stopped')),
      total INTEGER NOT NULL DEFAULT 0,
      imported INTEGER NOT NULL DEFAULT 0,
      skipped INTEGER NOT NULL DEFAULT 0,
      log TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT
    );
    -- Komentarze pod płytą w katalogu (dyskusja; wielu na użytkownika, w odróżnieniu od jednej opinii z półki)
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_comments_album ON comments(album_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_comments_user ON comments(user_id, created_at);
    -- Obserwowanie innych kolekcjonerów (feed nowości z ich półek i komentarzy)
    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (follower_id, followee_id),
      CHECK (follower_id != followee_id)
    );
    CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee_id);
    CREATE INDEX IF NOT EXISTS idx_shelf_user_updated ON shelf(user_id, updated_at);
    -- Sklepy płytowe: konto sklepu przypięte do konta użytkownika (jeden sklep na osobę), widoczne po weryfikacji przez admina
    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      street TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      city TEXT NOT NULL,
      lat REAL,
      lng REAL,
      phone TEXT,
      email TEXT,
      website TEXT,
      hours TEXT,
      nip TEXT,
      bank_account TEXT,
      pickup INTEGER NOT NULL DEFAULT 1,
      shipping INTEGER NOT NULL DEFAULT 0,
      shipping_price INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
      status_note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      approved_at TEXT,
      google_maps_url TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_shops_status ON shops(status, city);
    -- Asortyment: płyta z katalogu (opcjonalnie konkretne wydanie), cena w groszach, liczba sztuk, stan
    CREATE TABLE IF NOT EXISTS shop_items (
      id INTEGER PRIMARY KEY,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      release_id INTEGER REFERENCES releases(id) ON DELETE SET NULL,
      price INTEGER NOT NULL CHECK (price > 0),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
      condition TEXT NOT NULL DEFAULT 'nowa',
      note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_shop_items_shop ON shop_items(shop_id);
    CREATE INDEX IF NOT EXISTS idx_shop_items_album ON shop_items(album_id);
    CREATE TABLE IF NOT EXISTS cart (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES shop_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
      added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, item_id)
    );
    -- Zamówienia: płatność poza Vinyle (przy odbiorze albo przelewem na konto sklepu); sztuki rezerwowane przy złożeniu
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      buyer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'nowe' CHECK (status IN ('nowe', 'przyjete', 'gotowe', 'wyslane', 'zrealizowane', 'anulowane')),
      delivery TEXT NOT NULL CHECK (delivery IN ('odbior', 'wysylka')),
      buyer_name TEXT NOT NULL,
      buyer_email TEXT NOT NULL,
      buyer_phone TEXT,
      address TEXT,
      note TEXT,
      items_total INTEGER NOT NULL,
      shipping_price INTEGER NOT NULL DEFAULT 0,
      shop_note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_orders_shop ON orders(shop_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id, created_at);
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES shop_items(id) ON DELETE SET NULL,
      album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      details TEXT,
      price INTEGER NOT NULL,
      quantity INTEGER NOT NULL
    );
    -- Pamięć podręczna danych z zewnętrznych źródeł (dawniej ceny Discogs i kurs NBP do wyceny)
    CREATE TABLE IF NOT EXISTS price_cache (
      key TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    -- Ceny z Discogs to wg regulaminu API dane bez prawa do użytku komercyjnego: nie pobieramy ich i nie trzymamy
    DELETE FROM price_cache WHERE key LIKE 'discogs:%';
    -- Import kolekcji i listy życzeń użytkownika z jego konta Discogs na półkę
    CREATE TABLE IF NOT EXISTS discogs_user_imports (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      discogs_user TEXT NOT NULL,
      lists TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'done', 'failed', 'stopped')),
      phase TEXT NOT NULL DEFAULT 'lista' CHECK (phase IN ('lista', 'katalog')),
      total INTEGER NOT NULL DEFAULT 0,
      done INTEGER NOT NULL DEFAULT 0,
      owned INTEGER NOT NULL DEFAULT 0,
      wanted INTEGER NOT NULL DEFAULT 0,
      new_albums INTEGER NOT NULL DEFAULT 0,
      not_vinyl INTEGER NOT NULL DEFAULT 0,
      enrich_total INTEGER NOT NULL DEFAULT 0,
      enrich_done INTEGER NOT NULL DEFAULT 0,
      stop_requested INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_discogs_user_imports_user ON discogs_user_imports(user_id, id);

    -- Migawki wartości kolekcji (jedna na użytkownika i dzień, nadpisywana przy każdym przeliczeniu wyceny tego dnia)
    CREATE TABLE IF NOT EXISTS value_snapshots (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      total INTEGER NOT NULL,
      low INTEGER NOT NULL,
      high INTEGER NOT NULL,
      priced INTEGER NOT NULL,
      items INTEGER NOT NULL,
      PRIMARY KEY (user_id, day)
    );
    -- Import przerwany restartem serwera nie wznowi się sam
    UPDATE import_jobs SET status = 'stopped', finished_at = CURRENT_TIMESTAMP WHERE status = 'running';
    UPDATE discogs_user_imports SET status = 'stopped', finished_at = CURRENT_TIMESTAMP WHERE status = 'running';
  `);
  // Kod kreskowy wydania (EAN-13, same cyfry), uzupełniany przy skanowaniu w aplikacji sklepu
  if (!has('releases', 'bn_id')) db.exec('ALTER TABLE releases ADD COLUMN bn_id INTEGER');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_releases_bn ON releases(bn_id)');
  if (!has('releases', 'barcode')) db.exec('ALTER TABLE releases ADD COLUMN barcode TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_releases_barcode ON releases(barcode)');
  // Okładki z Cover Art Archive (MusicBrainz): grupa wydań z MusicBrainz i data sprawdzenia
  if (!has('albums', 'mb_release_group')) db.exec('ALTER TABLE albums ADD COLUMN mb_release_group TEXT');
  if (!has('albums', 'cover_checked_at')) db.exec('ALTER TABLE albums ADD COLUMN cover_checked_at TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_albums_cover_checked ON albums(cover_checked_at)');
  // Wydania połączone z MusicBrainz: okładka konkretnego wydania z CAA i opis wydania (np. „red vinyl”)
  if (!has('albums', 'releases_checked_at')) db.exec('ALTER TABLE albums ADD COLUMN releases_checked_at TEXT');
  if (!has('releases', 'mb_release')) db.exec('ALTER TABLE releases ADD COLUMN mb_release TEXT');
  if (!has('releases', 'mb_note')) db.exec('ALTER TABLE releases ADD COLUMN mb_note TEXT');
  // Ile razy sprawdzanie albumu w MusicBrainz skończyło się błędem (po 3 razach album uznajemy za sprawdzony)
  // Wydanie rozpoznane skanerem: kiedy dociągnęliśmy jego kolor winylu (Discogs) i zdjęcie (CAA po kodzie kreskowym)
  if (!has('releases', 'details_checked_at')) db.exec('ALTER TABLE releases ADD COLUMN details_checked_at TEXT');
  // Zdjęcia okładek wgrane przez użytkowników i sklepy; na stronie dopiero po zatwierdzeniu przez administratora
  db.exec(`
    CREATE TABLE IF NOT EXISTS cover_uploads (
      id INTEGER PRIMARY KEY,
      album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
      file TEXT NOT NULL UNIQUE,
      width INTEGER,
      height INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'replaced', 'removed')),
      note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cover_uploads_status ON cover_uploads(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_cover_uploads_album ON cover_uploads(album_id, status);
    CREATE INDEX IF NOT EXISTS idx_cover_uploads_user ON cover_uploads(user_id, status);
  `);
  if (!has('albums', 'cover_attempts')) db.exec('ALTER TABLE albums ADD COLUMN cover_attempts INTEGER NOT NULL DEFAULT 0');
  // Mastery z Discogs bez okładki w Cover Art Archive: import „tylko z okładką” pomija je bez ponownego sprawdzania
  const hadSkips = (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'import_skips'").get() as unknown) != null;
  db.exec(`CREATE TABLE IF NOT EXISTS import_skips (
    discogs_master_id INTEGER PRIMARY KEY,
    reason TEXT NOT NULL DEFAULT 'no_cover',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  if (!hadSkips) seedSkipsFromBackups(db);
}

/**
 * Płyty usunięte przyciskiem „Usuń płyty bez okładki” nie mają okładki w CAA. Bierzemy ich mastery z kopii bazy
 * zrobionej przed usunięciem, żeby import nie pobierał i nie sprawdzał ich od nowa.
 */
function seedSkipsFromBackups(db: Database.Database) {
  const dir = path.dirname(DB_PATH);
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^vinyle-przed-usunieciem-.*\.db$/.test(f));
  } catch {
    return;
  }
  const ins = db.prepare(
    'INSERT OR IGNORE INTO import_skips (discogs_master_id) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM albums WHERE discogs_master_id = ?)',
  );
  for (const f of files) {
    // Kopię czytamy osobnym połączeniem tylko do odczytu (ATTACH nie działa wewnątrz transakcji migracji)
    let kopia: Database.Database | null = null;
    try {
      kopia = new Database(path.join(dir, f), { readonly: true, fileMustExist: true });
      const rows = kopia
        .prepare('SELECT DISTINCT discogs_master_id m FROM albums WHERE discogs_master_id IS NOT NULL AND cover_checked_at IS NOT NULL AND cover_url IS NULL')
        .all() as { m: number }[];
      for (const r of rows) ins.run(r.m, r.m);
    } catch (e) {
      console.error(`Nie udało się odczytać kopii ${f}:`, (e as Error).message);
    } finally {
      kopia?.close();
    }
  }
}

/** Ponawia operację, gdy inny proces trzyma blokadę bazy (SQLITE_BUSY mimo busy_timeout, np. przy zmianie trybu WAL). */
function retryBusy<T>(fn: () => T): T {
  for (let attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (e) {
      if ((e as { code?: string }).code !== 'SQLITE_BUSY' || attempt >= 30) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200 + Math.random() * 300);
    }
  }
}

function open() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('busy_timeout = 5000');
  retryBusy(() => db.pragma('journal_mode = WAL'));
  db.pragma('foreign_keys = ON');
  // Kilka procesów (np. workery buildu) może startować równocześnie na tej samej bazie,
  // więc schemat, migracje i dane startowe idą w jednej transakcji z blokadą zapisu
  retryBusy(() =>
    db.transaction(() => {
      db.exec(SCHEMA);
      migrate(db);
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM genres').get() as { n: number };
      if (n === 0) seed(db);
    }).immediate(),
  );
  return db;
}

// Jedno połączenie na proces (także przy hot-reloadzie w trybie dev)
const g = globalThis as unknown as { __vinyleDb?: Database.Database };
export const db = g.__vinyleDb ?? (g.__vinyleDb = open());

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'x';
}

export function uniqueSlug(table: 'albums' | 'artists' | 'shops', base: string) {
  let slug = slugify(base);
  const exists = db.prepare(`SELECT 1 FROM ${table} WHERE slug = ?`);
  for (let i = 2; exists.get(slug); i++) slug = `${slugify(base)}-${i}`;
  return slug;
}

/** Najdłuższy dozwolony komentarz pod płytą (znaki). */
export const COMMENT_MAX = 2000;

export type Status = 'mam' | 'chce' | 'sluchalem';
export const STATUS_LABEL: Record<Status, string> = {
  mam: 'Mam',
  chce: 'Chcę kupić',
  sluchalem: 'Słuchałem',
};

export type AlbumCard = {
  id: number;
  title: string;
  slug: string;
  year: number | null;
  cover_url: string | null;
  artist: string;
  artist_slug: string;
  avg_rating: number | null;
  ratings: number;
  owners: number;
};

export const ALBUM_CARD_SQL = `
  SELECT a.id, a.title, a.slug, a.year, a.cover_url, a.created_at,
         ar.name AS artist, ar.slug AS artist_slug,
         (SELECT ROUND(AVG(rating), 1) FROM shelf s WHERE s.album_id = a.id AND rating IS NOT NULL) AS avg_rating,
         (SELECT COUNT(rating) FROM shelf s WHERE s.album_id = a.id) AS ratings,
         (SELECT COUNT(*) FROM shelf s WHERE s.album_id = a.id AND status = 'mam') AS owners
  FROM albums a JOIN artists ar ON ar.id = a.artist_id
`;
