import Link from 'next/link';

export const metadata = { title: 'Regulamin serwisu' };

/**
 * Dane usługodawcy do uzupełnienia przez właściciela serwisu przed publikacją
 * (imię i nazwisko albo firma, adres, ewentualnie NIP).
 */
const OPERATOR = '[imię i nazwisko lub nazwa firmy, adres – do uzupełnienia]';
const CONTACT = 'kontakt@mojevinyle.pl';
const UPDATED = '1 grudnia 2026';

export default function Page() {
  const mail = <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
  return (
    <div className="form-page legal">
      <h1>Regulamin serwisu Vinyle</h1>
      <p className="muted small">Obowiązuje od {UPDATED}.</p>

      <h2 id="ogolne">§ 1. Postanowienia ogólne</h2>
      <ol>
        <li>
          Regulamin określa zasady korzystania z serwisu internetowego Vinyle dostępnego pod adresem mojevinyle.pl (dalej: Serwis).
          Jest to regulamin świadczenia usług drogą elektroniczną w rozumieniu ustawy z dnia 18 lipca 2002 r. o świadczeniu usług
          drogą elektroniczną.
        </li>
        <li>Serwis prowadzi {OPERATOR} (dalej: Usługodawca).</li>
        <li>Kontakt z Usługodawcą: {mail}. Ten adres jest też punktem kontaktowym dla użytkowników i organów w rozumieniu aktu o usługach cyfrowych (DSA). Piszemy po polsku i po angielsku.</li>
        <li>Korzystanie z Serwisu jest bezpłatne.</li>
      </ol>

      <h2 id="definicje">§ 2. Definicje</h2>
      <ul>
        <li><b>Użytkownik</b> – osoba korzystająca z Serwisu, z kontem albo bez.</li>
        <li><b>Konto</b> – indywidualne konto Użytkownika w Serwisie, chronione hasłem.</li>
        <li><b>Katalog</b> – wspólna baza albumów, wydań, wykonawców i okładek.</li>
        <li><b>Półka</b> – lista płyt Użytkownika (mam, chcę kupić, słuchałem) z ocenami i opiniami.</li>
        <li><b>Treści</b> – wszystko, co Użytkownik dodaje do Serwisu: dane płyt, okładki, opinie, komentarze, opis i zdjęcie profilowe.</li>
        <li><b>Sklep</b> – Użytkownik prowadzący sklep z płytami, który po weryfikacji oferuje płyty w Serwisie.</li>
        <li><b>Kupujący</b> – Użytkownik składający zamówienie w Sklepie.</li>
      </ul>

      <h2 id="uslugi">§ 3. Usługi</h2>
      <ol>
        <li>
          W Serwisie można bez konta przeglądać Katalog, publiczne półki i sklepy. Po założeniu Konta można prowadzić Półkę,
          oceniać płyty, pisać opinie i komentarze, dodawać płyty i wydania do Katalogu, wyceniać kolekcję, składać zamówienia
          w Sklepach oraz założyć Sklep.
        </li>
        <li>
          Wycena kolekcji ma charakter wyłącznie orientacyjny. Opiera się na ofertach Sklepów i danych z serwisu Discogs
          i nie jest ofertą kupna ani gwarancją ceny.
        </li>
        <li>Umowa o świadczenie usług zostaje zawarta z chwilą założenia Konta i jest zawarta na czas nieokreślony.</li>
      </ol>

      <h2 id="wymagania">§ 4. Wymagania techniczne</h2>
      <ol>
        <li>Do korzystania z Serwisu potrzebne jest urządzenie z dostępem do internetu, aktualna przeglądarka z włączoną obsługą JavaScript i ciasteczek oraz, do założenia Konta, adres e-mail.</li>
        <li>Skaner kodów kreskowych wymaga przeglądarki z dostępem do aparatu.</li>
        <li>Korzystanie z internetu wiąże się z typowymi zagrożeniami (np. złośliwe oprogramowanie, próby przejęcia konta). Dbaj o aktualne oprogramowanie i nie używaj tego samego hasła w wielu serwisach.</li>
      </ol>

      <h2 id="konto">§ 5. Konto</h2>
      <ol>
        <li>Konto może założyć osoba, która ukończyła 16 lat. Datę urodzenia podajesz tylko do sprawdzenia wieku; nie pokazujemy jej innym.</li>
        <li>Konto działa po potwierdzeniu adresu e-mail linkiem z wiadomości, którą wysyłamy.</li>
        <li>Jedna osoba zakłada jedno Konto, nie udostępnia hasła innym i nie podszywa się pod inne osoby ani firmy.</li>
        <li>Jeśli podejrzewasz, że ktoś zna Twoje hasło, zmień je w profilu albo przez „Nie pamiętasz hasła?” i napisz do nas.</li>
        <li>Możesz w każdej chwili usunąć Konto, pisząc na {mail} z adresu przypisanego do Konta. Usuwamy je w ciągu 14 dni.</li>
      </ol>

      <h2 id="tresci">§ 6. Treści Użytkowników i zasady zachowania</h2>
      <ol>
        <li>
          Za Treści odpowiada Użytkownik, który je dodał. Dodając płyty, wydania, okładki i opinie, dbasz o rzetelność danych
          i nie naruszasz cudzych praw, w tym praw autorskich.
        </li>
        <li>
          Zabronione są Treści niezgodne z prawem, obraźliwe, wulgarne, nawołujące do nienawiści, naruszające dobra osobiste,
          spam i reklamy niezwiązane z płytami, dane osobowe innych osób bez ich zgody, linki do złośliwego oprogramowania
          oraz próby zakłócania działania Serwisu (w tym obchodzenie zabezpieczeń i masowe, automatyczne pobieranie danych).
        </li>
        <li>
          Dodając Treść, udzielasz Usługodawcy nieodpłatnej, niewyłącznej licencji na jej wyświetlanie i przechowywanie
          w Serwisie przez czas jej publikacji. Dane płyt dodane do Katalogu mogą zostać w Katalogu po usunięciu Konta,
          bez powiązania z Twoją nazwą.
        </li>
        <li>
          <b>Zgłaszanie treści.</b> Każdy może zgłosić Treść, która jego zdaniem jest nielegalna albo narusza Regulamin, pisząc
          na {mail}. Zgłoszenie powinno zawierać link do Treści, wyjaśnienie, dlaczego jest nielegalna lub niezgodna
          z Regulaminem, oraz imię i adres e-mail zgłaszającego (chyba że chodzi o treści związane z wykorzystywaniem dzieci).
          Potwierdzimy otrzymanie zgłoszenia i poinformujemy o decyzji.
        </li>
        <li>
          Możemy usunąć lub ukryć Treść, zablokować Konto albo zawiesić Sklep, jeśli naruszają prawo lub Regulamin.
          Poinformujemy o tym Użytkownika i podamy uzasadnienie. Od decyzji można się odwołać, pisząc na {mail} w ciągu
          6 miesięcy; odwołanie rozpatruje inna osoba niż ta, która podjęła decyzję, o ile to możliwe.
        </li>
        <li>Nie sprawdzamy wszystkich Treści przed publikacją, ale reagujemy na zgłoszenia.</li>
      </ol>

      <h2 id="sklepy">§ 7. Sklepy i zamówienia</h2>
      <ol>
        <li>Konto Sklepu może założyć osoba, która prowadzi sklep z płytami lub działa w jego imieniu. Każdy Sklep sprawdzamy przed publikacją i możemy odmówić publikacji albo zawiesić Sklep, który narusza zasady.</li>
        <li>Sprzedawcą jest Sklep. Vinyle pomaga złożyć zamówienie, ale nie jest stroną umowy sprzedaży, nie przyjmuje płatności i nie pobiera prowizji.</li>
        <li>Sklep odpowiada za ceny, opisy i stan płyt, realizację zamówień, zwroty i reklamacje oraz za podanie swoich danych zgodnie z prawem (w tym danych sprzedawcy wymaganych przy sprzedaży konsumentom). Przy sprzedaży na odległość (wysyłka) Kupującemu będącemu konsumentem przysługuje prawo odstąpienia od umowy w ciągu 14 dni.</li>
        <li>Złożenie zamówienia rezerwuje płyty. Kupujący płaci bezpośrednio Sklepowi: przy odbiorze albo przelewem po potwierdzeniu zamówienia. Kupujący może anulować zamówienie, dopóki Sklep go nie przyjął.</li>
        <li>Przed przelewem sprawdź, czy numer konta w wiadomości od Sklepu zgadza się z danymi Sklepu. Vinyle nigdy nie prosi o przelew na swoje konto ani o podanie hasła.</li>
        <li>Składając zamówienie, przekazujesz Sklepowi imię i nazwisko, e-mail, telefon i adres (przy wysyłce), żeby mógł je zrealizować. Sklep przetwarza te dane jako osobny administrator.</li>
      </ol>

      <h2 id="odpowiedzialnosc">§ 8. Odpowiedzialność</h2>
      <ol>
        <li>Dokładamy starań, żeby Serwis działał bez przerw i żeby dane w Katalogu były poprawne, ale Katalog tworzą też Użytkownicy i zewnętrzne źródła (np. Discogs), więc mogą się w nim zdarzyć błędy.</li>
        <li>Możemy czasowo wyłączyć Serwis na czas prac technicznych.</li>
        <li>Usługodawca nie odpowiada za umowy zawierane między Kupującymi a Sklepami ani za Treści Użytkowników, o których bezprawnym charakterze nie wiedział. Postanowienia tego punktu nie ograniczają praw konsumentów wynikających z bezwzględnie obowiązujących przepisów.</li>
      </ol>

      <h2 id="reklamacje">§ 9. Reklamacje dotyczące Serwisu</h2>
      <ol>
        <li>Reklamacje dotyczące działania Serwisu można składać na {mail}. Opisz problem i podaj nazwę Konta.</li>
        <li>Odpowiemy w ciągu 14 dni na adres, z którego przyszła reklamacja.</li>
        <li>Reklamacje dotyczące zamówionych płyt rozpatruje Sklep, który je sprzedał.</li>
        <li>Konsument może skorzystać z pozasądowych sposobów rozwiązywania sporów, np. pomocy miejskiego lub powiatowego rzecznika konsumentów.</li>
      </ol>

      <h2 id="dane">§ 10. Dane osobowe i ciasteczka</h2>
      <ol>
        <li>Administratorem danych osobowych Użytkowników jest Usługodawca (kontakt: {mail}).</li>
        <li>
          Przechowujemy nazwę użytkownika, adres e-mail, datę urodzenia, zdjęcie profilowe i opis, Półkę, oceny, opinie i komentarze,
          a w przypadku Sklepów także dane sklepu (adres, NIP, telefon, numer konta) i zamówienia. Przetwarzamy je, żeby świadczyć
          usługi z tego Regulaminu (art. 6 ust. 1 lit. b RODO), chronić Serwis przed nadużyciami i dochodzić roszczeń
          (art. 6 ust. 1 lit. f RODO) oraz wypełniać obowiązki prawne (art. 6 ust. 1 lit. c RODO).
        </li>
        <li>
          Przy logowaniu i zakładaniu Konta zapisujemy na krótko liczbę prób i adres IP, żeby blokować odgadywanie haseł
          i masowe zakładanie kont. Te wpisy usuwamy po dobie.
        </li>
        <li>
          Dane przechowują i przetwarzają w naszym imieniu dostawcy usług: hosting (Render), wysyłka e-maili (Resend),
          przekierowanie poczty (ImprovMX). Część z nich działa w USA na podstawie standardowych klauzul umownych lub
          programu EU-US Data Privacy Framework. Do wyznaczania położenia Sklepów wysyłamy ich adres do OpenStreetMap
          (Nominatim), a strona Sklepu wyświetla mapę Google.
        </li>
        <li>Dane Konta przechowujemy do jego usunięcia, a dane zamówień tak długo, jak wymagają tego przepisy lub możliwe roszczenia.</li>
        <li>
          Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przeniesienia, sprzeciwu
          oraz skargi do Prezesa Urzędu Ochrony Danych Osobowych.
        </li>
        <li>
          Serwis używa jednego niezbędnego ciasteczka sesji (utrzymuje zalogowanie, ważne do 30 dni). Nie używamy ciasteczek
          reklamowych ani analitycznych. Mapa Google na stronach Sklepów może zapisywać ciasteczka Google.
        </li>
      </ol>

      <h2 id="koncowe">§ 11. Zmiany Regulaminu i postanowienia końcowe</h2>
      <ol>
        <li>Możemy zmienić Regulamin z ważnych przyczyn, np. zmiany przepisów albo nowych funkcji Serwisu. O zmianach poinformujemy e-mailem co najmniej 14 dni wcześniej. Jeśli się nie zgadzasz, możesz w tym czasie usunąć Konto.</li>
        <li>W sprawach nieuregulowanych stosuje się prawo polskie, w szczególności Kodeks cywilny, ustawę o świadczeniu usług drogą elektroniczną, ustawę o prawach konsumenta, RODO i akt o usługach cyfrowych.</li>
        <li>Regulamin jest dostępny bezpłatnie pod adresem <Link href="/regulamin">mojevinyle.pl/regulamin</Link>; można go zapisać lub wydrukować z przeglądarki.</li>
      </ol>
    </div>
  );
}
