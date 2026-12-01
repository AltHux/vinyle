# Vinyle

Baza płyt winylowych w stylu lubimyczytac.pl: katalog albumów z gatunkami, wydaniami (pressingami) i okładkami,
a każdy użytkownik prowadzi własną półkę („Mam”, „Chcę kupić”, „Słuchałem”), ocenia płyty w skali 1–10 i pisze opinie.

## Uruchomienie

Wymagany Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:3000
```

Przy pierwszym starcie tworzy się baza `data/vinyle.db` z przykładowymi danymi (32 albumy, ~45 wydań, 11 gatunków)
i kontem demo **demo / demo1234**. `npm run db:reset` usuwa bazę, a kolejny start tworzy ją od nowa.

Produkcyjnie: `npm run build && npm start`.

## Co jest w środku

| Strona | Co robi |
| --- | --- |
| `/` | statystyki, gatunki, najpopularniejsze i ostatnio dodane płyty |
| `/plyty` | katalog z wyszukiwarką, filtrem gatunku i dekady oraz sortowaniem |
| `/gatunki` | lista gatunków z miniaturami okładek |
| `/plyta/[slug]` | album: okładka, średnia ocen, lista utworów, tabela wydań, półka użytkownika, opinie, dodawanie wydań i okładki |
| `/artysta/[slug]` | dyskografia wykonawcy |
| `/u/[nazwa]` | publiczna półka użytkownika z zakładkami Mam / Chcę kupić / Słuchałem / Ocenione |
| `/polka` | skrót do własnej półki |
| `/dodaj` | dodanie nowego albumu (wykonawca, gatunki, okładka, utwory) |
| `/logowanie`, `/rejestracja` | konta (hasła hashowane scryptem, sesja w ciasteczku httpOnly); rejestracja z mailem, datą urodzenia (min. 16 lat) i linkiem potwierdzającym |
| `/haslo` | reset hasła linkiem z maila |
| `/profil` | zdjęcie profilowe, opis „O mnie”, zmiana maila i hasła |
| `/sklepy` | mapa i lista zweryfikowanych sklepów płytowych (Leaflet + OpenStreetMap), filtr miasta |
| `/sklepy/[slug]` | strona sklepu: adres, godziny, mapa, oferta z wyszukiwarką, filtrem stanu i sortowaniem |
| `/sklep/zaloz` | zgłoszenie sklepu (konto użytkownika z potwierdzonym mailem; jeden sklep na konto) |
| `/sklep/panel` | panel sklepu: zamówienia ze zmianą statusu, asortyment (płyty z katalogu z ceną, liczbą sztuk i stanem), dane sklepu |
| `/koszyk`, `/zamowienia` | koszyk podzielony na sklepy, zamówienie z odbiorem lub wysyłką, lista zamówień kupującego |
| `/lista-zyczen` | płyty „Chcę kupić” z najtańszą ofertą w sklepach Vinyle; mail, gdy płyta pojawi się w zweryfikowanym sklepie albo stanieje (opcjonalny próg ceny na stronie płyty), wypisanie linkiem z maila (`/alerty/wypisz`) |
| `/wycena` | wycena kolekcji (płyty „Mam”): oferty sklepów w Vinyle i rynek Discogs (najtańsza oferta, sugerowana cena VG+), euro przeliczane kursem NBP, ceny w `price_cache` odświeżane w tle; widoczna tylko dla właściciela |
| `/admin/sklepy` | weryfikacja sklepów przez administratorów (ADMIN_USERS) |

Model danych (`lib/db.ts`):

- `albums` – album („master”), należy do `artists`, ma wiele `genres` (przez `album_genres`) i `tracks`
- `releases` – konkretne wydania albumu: wytwórnia, nr katalogowy, kraj, rok, format, kolor winylu, uwagi, własna okładka
- `shelf` – półka użytkownika na poziomie albumu: status, ocena, opinia
- `shops`, `shop_items` – sklepy (adres ze współrzędnymi, status weryfikacji) i ich asortyment (cena w groszach, sztuki, stan płyty)
- `cart`, `orders`, `order_items` – koszyk i zamówienia; złożenie zamówienia rezerwuje sztuki, anulowanie je zwraca. Płatność poza Vinyle (przy odbiorze lub przelewem)
- `user_releases` – które konkretne wydania użytkownik ma lub chce kupić (oznaczenie wydania jako „Mam” ustawia też album jako posiadany)

Stack: Next.js 15 (App Router, Server Components, Server Actions), React 19, SQLite przez better-sqlite3. Bez zewnętrznych usług.

Okładki: można wkleić adres obrazka przy albumie lub wydaniu. Płyty bez okładki dostają generowaną okładkę w kolorach wyliczanych z tytułu.

## Plan dalszych kroków

1. **Import z Discogs** – skrypt pobierający mastery i wydania (z okładkami) przez Discogs API po gatunku lub liście ID. Wymaga darmowego tokena Discogs; alternatywnie MusicBrainz + Cover Art Archive bez klucza.
2. **Upload okładek** zamiast samych adresów URL (dysk lub S3/R2).
3. **Moderacja** – historia zmian, zgłaszanie błędów, rola administratora do łączenia duplikatów.
4. **Społeczność** – obserwowanie znajomych, aktywność, listy tematyczne („Najlepszy polski jazz”), wyzwania roczne.
5. **Kolekcja** – stan płyty i okładki (Mint, VG+…), cena zakupu, wartość kolekcji, eksport do CSV.
6. **Wdrożenie** – np. VPS/Fly.io z trwałym wolumenem na SQLite albo migracja na Postgres (Prisma/Drizzle) przy większym ruchu.

Dane przykładowe służą do demonstracji; numery katalogowe są wpisane tylko tam, gdzie były pewne.

## Wdrożenie

Aplikacja buduje się do obrazu Dockera (`Dockerfile`, tryb `standalone`). Baza SQLite leży w `/data/vinyle.db`,
więc hosting musi zapewnić trwały dysk zamontowany w `/data`.

- **Fly.io** (`fly.toml`): `fly launch --copy-config --no-deploy`, `fly volumes create vinyle_data --size 1 --region waw`, `fly deploy`.
- **Render** (`render.yaml`): New → Blueprint i wskazanie repozytorium. Trwały dysk wymaga płatnego planu Starter.

## Import z Discogs

Panel `/admin/import` (widoczny tylko dla użytkowników z `ADMIN_USERS`) importuje albumy (mastery) z Discogs razem z
wydaniami winylowymi, okładką, gatunkami i listą utworów. Można wybrać gatunek (lub wszystkie po kolei), styl, kraj i lata (bierze najpopularniejsze
płyty, których jeszcze nie ma w bazie) albo wkleić linki `discogs.com/master/…`. Płyty już obecne w bazie są uzupełniane, a nie dublowane.

Zmienne środowiskowe:

- `DISCOGS_TOKEN` – osobisty token z https://www.discogs.com/settings/developers
- `ADMIN_USERS` – nazwy użytkowników z dostępem do panelu, po przecinku

Import działa w tle w procesie serwera (ok. 60 zapytań na minutę, 2 na płytę). Restart serwera, np. nowe wdrożenie, przerywa trwający import.

## Konta i maile

Rejestracja wymaga maila i daty urodzenia (minimum 16 lat, `MIN_AGE` w `lib/account.ts`). Konto działa po kliknięciu
linku z maila. Konta założone przed tą zmianą nie mają maila i logują się jak dotąd; mail mogą dodać w `/profil`.

Maile wychodzą przez [Resend](https://resend.com). Zmienne środowiskowe:

- `RESEND_API_KEY` – klucz API z Resend (bez niego treść maili z linkami trafia tylko do logów serwera)
- `MAIL_FROM` – nadawca, np. `Vinyle <konto@mojevinyle.pl>`; domena musi być zweryfikowana w Resend
- `APP_URL` – adres strony w linkach, np. `https://mojevinyle.pl` (domyślnie adres, pod którym przyszło żądanie)

Zdjęcia profilowe (JPG/PNG/WebP/GIF do 2 MB) leżą na trwałym dysku obok bazy, w `/data/avatars`.
