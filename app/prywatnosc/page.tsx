import Link from 'next/link';
import { OPERATOR, TERMS_DATE, op } from '@/lib/legal';

export const metadata = { title: 'Polityka prywatności' };

export default function Page() {
  const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
  return (
    <article className="form-page legal">
      <h1>Polityka prywatności</h1>
      <p className="muted small">Obowiązuje od {TERMS_DATE}. Zobacz też <Link href="/regulamin">regulamin serwisu</Link>.</p>

      <h2 id="administrator">1. Administrator danych</h2>
      <p>
        Administratorem Twoich danych osobowych jest {op(OPERATOR.name)}, adres: {op(OPERATOR.address)}
        {OPERATOR.nip && <>, NIP: {OPERATOR.nip}</>}, prowadzący serwis Vinyle ({OPERATOR.site}). We wszystkich sprawach dotyczących
        danych osobowych napisz na {mail}. Nie powołaliśmy inspektora ochrony danych.
      </p>

      <h2 id="dane">2. Jakie dane, w jakim celu i na jakiej podstawie</h2>
      <div className="table-scroll">
        <table className="legal-table">
          <thead>
            <tr><th>Dane</th><th>Cel</th><th>Podstawa (RODO)</th><th>Jak długo</th></tr>
          </thead>
          <tbody>
            <tr>
              <td data-l="Dane">Nazwa użytkownika, e-mail, hasło (zaszyfrowane, nie znamy go), data rejestracji</td>
              <td data-l="Cel">Założenie i prowadzenie konta, logowanie, potwierdzenie adresu, reset hasła</td>
              <td data-l="Podstawa">Wykonanie umowy, art. 6 ust. 1 lit. b</td>
              <td data-l="Jak długo">Do usunięcia konta</td>
            </tr>
            <tr>
              <td data-l="Dane">Data urodzenia</td>
              <td data-l="Cel">Sprawdzenie, czy masz co najmniej 16 lat. Nie pokazujemy jej innym.</td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b; obowiązek z art. 8 RODO, lit. c</td>
              <td data-l="Jak długo">Do usunięcia konta</td>
            </tr>
            <tr>
              <td data-l="Dane">Zdjęcie profilowe, opis, półka, oceny, opinie, komentarze, dodane płyty</td>
              <td data-l="Cel">
                Profil i funkcje społecznościowe Serwisu. Profil jest domyślnie publiczny; w ustawieniach profilu możesz go ukryć, wtedy inni widzą
                tylko nazwę i zdjęcie. Opinie i komentarze pod płytami są widoczne zawsze.
              </td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b</td>
              <td data-l="Jak długo">Do usunięcia przez Ciebie lub usunięcia konta (dane płyt w katalogu zostają bez autora)</td>
            </tr>
            <tr>
              <td data-l="Dane">Zdjęcia okładek, które wgrywasz, i informacja, kto je wgrał</td>
              <td data-l="Cel">
                Uzupełnianie okładek w katalogu, sprawdzenie zdjęcia przez administratora i podpis pod okładką (nazwa użytkownika albo sklepu).
                Przed zapisaniem usuwamy ze zdjęcia metadane, w tym lokalizację.
              </td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b</td>
              <td data-l="Jak długo">Odrzucone usuwamy od razu. Zatwierdzone do usunięcia zdjęcia z katalogu; po usunięciu konta zostają bez autora</td>
            </tr>
            <tr>
              <td data-l="Dane">Historia wyceny kolekcji (jedna kwota dziennie)</td>
              <td data-l="Cel">Wykres wartości kolekcji widoczny tylko dla Ciebie</td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b</td>
              <td data-l="Jak długo">Do usunięcia konta</td>
            </tr>
            <tr>
              <td data-l="Dane">Lista osób, które obserwujesz i które obserwują Ciebie</td>
              <td data-l="Cel">
                Obserwowanie innych kolekcjonerów i pokazywanie Ci nowości z ich półek. Przy publicznym profilu listy są widoczne dla innych;
                osoby z prywatnym profilem nie są na nich pokazywane. Nowości trafiają do obserwujących tylko z publicznych profili.
              </td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b</td>
              <td data-l="Jak długo">Do przestania obserwowania lub usunięcia konta</td>
            </tr>
            <tr>
              <td data-l="Dane">Dane sklepu i osoby, która go prowadzi: nazwa, adres, telefon, e-mail, NIP, rachunek bankowy, położenie na mapie</td>
              <td data-l="Cel">Weryfikacja sklepu, prezentacja sklepu kupującym, identyfikacja sprzedawcy (art. 30 DSA)</td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b; obowiązek prawny, lit. c</td>
              <td data-l="Jak długo">Do usunięcia sklepu, a dane identyfikacyjne do 6 miesięcy po zakończeniu współpracy</td>
            </tr>
            <tr>
              <td data-l="Dane">Dane zamówienia: imię i nazwisko, e-mail, telefon, adres dostawy, uwagi, zamówione płyty</td>
              <td data-l="Cel">Przekazanie zamówienia sklepowi i pokazanie jego statusu</td>
              <td data-l="Podstawa">Wykonanie umowy, lit. b</td>
              <td data-l="Jak długo">Do 3 lat od zamówienia (przedawnienie roszczeń), krócej, jeśli usuniesz konto (zostaje tylko u sklepu)</td>
            </tr>
            <tr>
              <td data-l="Dane">Korespondencja e-mail, zgłoszenia treści, reklamacje</td>
              <td data-l="Cel">Odpowiedź, rozpatrzenie zgłoszenia lub reklamacji</td>
              <td data-l="Podstawa">Prawnie uzasadniony interes, lit. f; obowiązki z DSA, lit. c</td>
              <td data-l="Jak długo">Do 3 lat od zakończenia sprawy</td>
            </tr>
            <tr>
              <td data-l="Dane">Adres IP, czas i adres żądania, typ przeglądarki (logi serwera)</td>
              <td data-l="Cel">Bezpieczeństwo, wykrywanie nadużyć i błędów</td>
              <td data-l="Podstawa">Prawnie uzasadniony interes, lit. f</td>
              <td data-l="Jak długo">Do 30 dni</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Podanie danych jest dobrowolne, ale bez adresu e-mail, daty urodzenia i hasła nie założysz konta, a bez danych kontaktowych nie złożysz zamówienia.
        Nie podejmujemy wobec Ciebie decyzji opartych wyłącznie na zautomatyzowanym przetwarzaniu i nie profilujemy Cię w celach marketingowych.
      </p>

      <h2 id="odbiorcy">3. Komu przekazujemy dane</h2>
      <ul>
        <li><strong>Sklepom</strong>, w których składasz zamówienie: dane zamówienia. Sklep jest odrębnym administratorem tych danych.</li>
        <li><strong>Render Services, Inc.</strong>: hosting Serwisu i bazy danych na serwerach we Frankfurcie (UE).</li>
        <li><strong>Resend (Plus Five Five, Inc.)</strong>: wysyłka maili z linkami do potwierdzenia konta i resetu hasła. Firma działa w USA.</li>
        <li><strong>ImprovMX</strong>: przekazywanie poczty kierowanej na adresy w domenie {OPERATOR.site}.</li>
        <li>Organom publicznym, jeśli wymaga tego prawo.</li>
      </ul>
      <p>
        Dostawcy usług przetwarzają dane w naszym imieniu na podstawie umów powierzenia. Jeśli dane trafiają poza Europejski Obszar Gospodarczy (np. do USA),
        odbywa się to na podstawie decyzji Komisji Europejskiej o odpowiednim stopniu ochrony (EU-US Data Privacy Framework) albo standardowych klauzul umownych.
        Kopię zabezpieczeń możesz otrzymać, pisząc na {mail}.
      </p>
      <p>
        Do serwisu Discogs wysyłamy identyfikatory płyt i kody kreskowe, żeby pobrać dane katalogowe, a przy imporcie kolekcji nazwę konta Discogs, którą podasz. Nie przekazujemy Discogs innych Twoich danych.
      </p>

      <h2 id="zewnetrzne">4. Treści z zewnętrznych serwisów</h2>
      <p>
        Niektóre strony wczytują elementy z innych serwisów, które przy tym poznają Twój adres IP i dane przeglądarki: okładki płyt z Cover Art Archive (serwery Internet Archive),
        mapę Google Maps na stronie sklepu (Google może przy tym zapisać własne pliki cookie, zob.{' '}
        <a href="https://policies.google.com/privacy?hl=pl" target="_blank" rel="noreferrer">politykę prywatności Google</a>)
        oraz mapę OpenStreetMap przy sklepach i w formularzu sklepu. Linki „Otwórz w Google Maps” i „Wyznacz trasę” prowadzą do serwisu Google.
      </p>

      <h2 id="cookies">5. Pliki cookie i pamięć przeglądarki</h2>
      <p>
        Używamy jednego pliku cookie, niezbędnego do działania Serwisu: <code>vinyle_session</code> z losowym identyfikatorem sesji, który utrzymuje Cię zalogowanym
        do 30 dni lub do wylogowania. Nie używamy cookie reklamowych ani analitycznych, więc nie pytamy o zgodę (art. 399 ust. 3 Prawa komunikacji elektronicznej).
        Aplikacja (PWA) zapisuje w pamięci przeglądarki kopie niektórych stron, żeby działały bez internetu. Możesz je usunąć w ustawieniach przeglądarki.
      </p>

      <h2 id="prawa">6. Twoje prawa</h2>
      <p>Masz prawo:</p>
      <ul>
        <li>dostępu do swoich danych i otrzymania ich kopii,</li>
        <li>sprostowania danych (większość zmienisz sama lub sam w <Link href="/profil">profilu</Link>),</li>
        <li>usunięcia danych i konta,</li>
        <li>ograniczenia przetwarzania,</li>
        <li>przeniesienia danych przetwarzanych na podstawie umowy,</li>
        <li>sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie,</li>
        <li>wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa, <a href="https://uodo.gov.pl" target="_blank" rel="noreferrer">uodo.gov.pl</a>).</li>
      </ul>
      <p>Żeby skorzystać z praw, napisz na {mail}. Odpowiemy w ciągu miesiąca.</p>

      <h2 id="bezpieczenstwo">7. Bezpieczeństwo</h2>
      <p>
        Połączenie z Serwisem jest szyfrowane (HTTPS). Hasła przechowujemy wyłącznie jako skróty kryptograficzne, a linki w mailach są jednorazowe i wygasają.
        Jeśli dojdzie do naruszenia ochrony danych, które może wiązać się z wysokim ryzykiem dla Ciebie, poinformujemy Cię o tym.
      </p>

      <h2 id="zmiany">8. Zmiany polityki</h2>
      <p>O istotnych zmianach polityki prywatności poinformujemy w Serwisie i e-mailem.</p>
    </article>
  );
}
