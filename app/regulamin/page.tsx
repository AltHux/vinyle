import Link from 'next/link';
import { MIN_AGE } from '@/lib/account';
import { OPERATOR, TERMS_DATE, op } from '@/lib/legal';

export const metadata = { title: 'Regulamin serwisu' };

export default function Page() {
  const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
  return (
    <article className="form-page legal">
      <h1>Regulamin serwisu Vinyle</h1>
      <p className="muted small">Obowiązuje od {TERMS_DATE}. Zobacz też <Link href="/prywatnosc">politykę prywatności</Link>.</p>

      <nav className="legal-toc small" aria-label="Spis treści">
        <a href="#postanowienia">1. Postanowienia ogólne</a>
        <a href="#uslugi">2. Usługi i wymagania techniczne</a>
        <a href="#konto">3. Konto</a>
        <a href="#tresci">4. Treści użytkowników</a>
        <a href="#zgloszenia">5. Zgłaszanie treści i moderacja</a>
        <a href="#sklepy">6. Sklepy i zamówienia</a>
        <a href="#wycena">7. Wycena kolekcji</a>
        <a href="#odpowiedzialnosc">8. Odpowiedzialność</a>
        <a href="#reklamacje">9. Reklamacje</a>
        <a href="#koniec">10. Usunięcie konta</a>
        <a href="#zmiany">11. Zmiany regulaminu i postanowienia końcowe</a>
      </nav>

      <h2 id="postanowienia">1. Postanowienia ogólne</h2>
      <ol>
        <li>
          Regulamin określa zasady korzystania z serwisu Vinyle dostępnego pod adresem {OPERATOR.site} (dalej: „Serwis”).
          Jest to regulamin świadczenia usług drogą elektroniczną w rozumieniu ustawy z 18 lipca 2002 r. o świadczeniu usług drogą elektroniczną.
        </li>
        <li>
          Serwis prowadzi {op(OPERATOR.name)}, adres: {op(OPERATOR.address)}, NIP: {op(OPERATOR.nip)}
          {OPERATOR.regon && <>, REGON: {OPERATOR.regon}</>} (dalej: „Operator”).
        </li>
        <li>
          Kontakt z Operatorem: e-mail {mail}. Ten adres jest też punktem kontaktowym dla użytkowników i organów
          w rozumieniu art. 11 i 12 aktu o usługach cyfrowych (DSA). Korespondencję prowadzimy po polsku.
        </li>
        <li>Korzystanie z Serwisu jest bezpłatne. Operator nie pobiera opłat ani prowizji od użytkowników ani sklepów.</li>
        <li>Przed założeniem konta należy przeczytać i zaakceptować regulamin. Regulamin jest dostępny bezpłatnie na tej stronie, można go wydrukować lub zapisać.</li>
      </ol>

      <h2 id="uslugi">2. Usługi i wymagania techniczne</h2>
      <ol>
        <li>
          Operator świadczy w Serwisie usługi:
          <ul>
            <li>przeglądania katalogu płyt winylowych, wykonawców, wydań i gatunków (bez konta),</li>
            <li>konta użytkownika z profilem, zdjęciem i opisem (publicznym albo prywatnym) oraz obserwowania innych kolekcjonerów,</li>
            <li>półki kolekcjonera: oznaczania płyt jako posiadane, chciane lub przesłuchane, ocen i opinii,</li>
            <li>dodawania płyt i wydań do wspólnego katalogu oraz komentarzy pod płytami,</li>
            <li>wyceny kolekcji na podstawie ofert sklepów w Serwisie,</li>
            <li>konta sklepu z płytami (asortyment, zamówienia, skaner kodów kreskowych),</li>
            <li>koszyka i składania zamówień w sklepach prezentowanych w Serwisie.</li>
          </ul>
        </li>
        <li>
          Do korzystania z Serwisu potrzebne jest urządzenie z dostępem do internetu, aktualna przeglądarka (np. Chrome, Firefox, Safari, Edge)
          z włączoną obsługą JavaScript i plików cookie, a do założenia konta aktywny adres e-mail. Skaner kodów kreskowych wymaga aparatu i zgody na jego użycie w przeglądarce.
        </li>
        <li>Umowa o świadczenie usług bez konta zawierana jest na czas korzystania z Serwisu. Umowa o prowadzenie konta zawierana jest na czas nieokreślony z chwilą potwierdzenia adresu e-mail.</li>
        <li>Operator może czasowo wyłączyć Serwis z powodu prac technicznych, aktualizacji lub awarii. Postaramy się, żeby przerwy były krótkie.</li>
        <li>Zabronione jest dostarczanie przez użytkownika treści o charakterze bezprawnym.</li>
      </ol>

      <h2 id="konto">3. Konto</h2>
      <ol>
        <li>Konto może założyć osoba, która ukończyła {MIN_AGE} lat. Przy rejestracji podajesz nazwę użytkownika, adres e-mail, datę urodzenia (wyłącznie do sprawdzenia wieku, nie jest pokazywana innym) i hasło.</li>
        <li>Konto zaczyna działać po kliknięciu linku potwierdzającego wysłanego na podany adres e-mail.</li>
        <li>Jedna osoba zakłada jedno konto. Nie udostępniasz hasła innym i dbasz o jego poufność. Jeśli podejrzewasz, że ktoś zna Twoje hasło, zmień je w profilu i napisz do nas.</li>
        <li>
          Nazwa użytkownika, zdjęcie profilowe, opinie i komentarze są widoczne publicznie przy płytach. Opis, półka, oceny oraz lista obserwujących
          i obserwowanych są widoczne na Twoim profilu, chyba że ustawisz go jako prywatny.
        </li>
        <li>Możesz obserwować publiczne profile innych użytkowników i widzieć nowości z ich półek. Obserwowanie można w każdej chwili zakończyć.</li>
        <li>Nazwa użytkownika nie może wprowadzać w błąd (np. podszywać się pod inną osobę, sklep lub Operatora) ani być obraźliwa.</li>
      </ol>

      <h2 id="tresci">4. Treści użytkowników</h2>
      <ol>
        <li>Treściami użytkowników są m.in. dodane płyty i wydania, okładki, opisy, opinie, oceny, komentarze, zdjęcia profilowe i opisy sklepów.</li>
        <li>
          Zabronione jest publikowanie treści:
          <ul>
            <li>niezgodnych z prawem, w tym naruszających prawa autorskie, dobra osobiste lub prawa do znaków towarowych,</li>
            <li>obraźliwych, wulgarnych, nawołujących do nienawiści lub przemocy, pornograficznych,</li>
            <li>reklamowych i spamu, poza ofertą sklepu w jego asortymencie,</li>
            <li>celowo nieprawdziwych, np. fałszywych danych płyty albo opinii wystawionych w zamian za korzyść,</li>
            <li>zawierających cudze dane osobowe bez zgody tej osoby.</li>
          </ul>
        </li>
        <li>Dbasz o rzetelność danych w katalogu. Katalog jest wspólny i inni użytkownicy mogą go uzupełniać.</li>
        <li>
          Publikując treść, udzielasz Operatorowi nieodpłatnej, niewyłącznej licencji bez ograniczeń terytorialnych na jej przechowywanie,
          wyświetlanie i zwielokrotnianie w Serwisie w zakresie potrzebnym do jego działania. Licencja trwa, dopóki treść jest w Serwisie.
          Dane płyt dodane do wspólnego katalogu (tytuły, wydania, listy utworów) mogą w nim zostać po usunięciu konta, bez wskazania autora.
        </li>
        <li>Część danych w katalogu pochodzi z serwisu Discogs i z katalogu Biblioteki Narodowej, a okładki z Cover Art Archive (MusicBrainz i Internet Archive). Vinyle korzysta z API Discogs, ale nie jest z Discogs powiązane ani przez nie wspierane.</li>
      </ol>

      <h3 id="okladki">Zdjęcia okładek</h3>
      <ol>
        <li>Zalogowany użytkownik, także prowadzący sklep, może wgrać zdjęcie przodu okładki płyty, która w katalogu nie ma jeszcze okładki.</li>
        <li>
          Wgrywając zdjęcie, oświadczasz, że:
          <ul>
            <li>zrobiłeś je samodzielnie, fotografując egzemplarz płyty, który masz (nie jest skopiowane z internetu, sklepu, Discogs ani serwisu muzycznego),</li>
            <li>nie widać na nim osób, ich wizerunku ani danych osobowych,</li>
            <li>możesz udzielić licencji opisanej niżej.</li>
          </ul>
        </li>
        <li>
          Udzielasz Operatorowi nieodpłatnej, niewyłącznej licencji bez ograniczeń terytorialnych i czasowych na przechowywanie, zwielokrotnianie, przycięcie,
          zmianę rozmiaru i wyświetlanie zdjęcia w Serwisie, także w podglądach stron Serwisu udostępnianych w innych serwisach. Zdjęcie może zostać w katalogu
          po usunięciu Twojego konta, bez wskazania autora. Pod okładką pokazujemy nazwę użytkownika albo sklepu, który ją wgrał.
        </li>
        <li>
          Każde zdjęcie przed publikacją sprawdza administrator. Może je odrzucić, np. gdy jest nieczytelne, przedstawia inną płytę albo narusza regulamin.
          O decyzji informujemy e-mailem z uzasadnieniem; odwołać się można jak w pkt 5. Odrzucone zdjęcia usuwamy.
        </li>
        <li>
          Przed zapisaniem usuwamy ze zdjęcia metadane (np. EXIF z lokalizacją i modelem telefonu). Grafika okładki jest chroniona prawem autorskim jej twórców
          i wydawcy; pokazujemy ją wyłącznie po to, żeby można było rozpoznać płytę w katalogu. Uprawniony może zgłosić zdjęcie do usunięcia zgodnie z pkt 5.
        </li>
      </ol>

      <h2 id="zgloszenia">5. Zgłaszanie treści i moderacja</h2>
      <ol>
        <li>
          Każdy może zgłosić treść, którą uważa za nielegalną lub sprzeczną z regulaminem, pisząc na {mail}. Zgłoszenie powinno zawierać
          link do treści, wyjaśnienie, dlaczego jest nielegalna lub niezgodna z regulaminem, imię i nazwisko lub nazwę oraz e-mail
          zgłaszającego (poza zgłoszeniami dotyczącymi niektórych przestępstw wobec dzieci) i oświadczenie, że zgłoszenie jest zgodne z prawdą.
        </li>
        <li>Potwierdzamy otrzymanie zgłoszenia i rozpatrujemy je bez zbędnej zwłoki, nie później niż w ciągu 14 dni. Informujemy zgłaszającego o decyzji.</li>
        <li>
          Operator może usunąć treść, ograniczyć jej widoczność, zawiesić lub usunąć konto albo sklep, jeśli narusza prawo lub regulamin.
          Autor treści dostaje uzasadnienie decyzji e-mailem (chyba że prawo tego zabrania) i może się od niej odwołać na {mail} w ciągu 6 miesięcy.
          Odwołanie rozpatruje osoba, która nie podjęła pierwotnej decyzji, jeśli to możliwe.
        </li>
        <li>Autor może sam usunąć swój komentarz lub opinię. Administrator może usunąć każdy komentarz naruszający regulamin.</li>
        <li>Operator nie stosuje zautomatyzowanego podejmowania decyzji o moderacji. Treści przeglądają ludzie.</li>
        <li>Spory można też zgłosić do certyfikowanego pozasądowego organu rozstrzygania sporów (art. 21 DSA) albo do sądu.</li>
      </ol>

      <h2 id="sklepy">6. Sklepy i zamówienia</h2>
      <ol>
        <li>
          Konto sklepu może założyć osoba prowadząca sklep z płytami albo upoważniona do działania w jego imieniu. Zakładając sklep, podajesz
          dane identyfikujące sprzedawcę (nazwa, adres, kontakt, NIP, numer rachunku do przelewów) i oświadczasz, że są prawdziwe.
          Operator sprawdza każdy sklep przed publikacją i może odmówić publikacji, poprosić o dodatkowe informacje albo zawiesić sklep,
          który narusza prawo lub regulamin.
        </li>
        <li>
          Sprzedawcą jest sklep. Operator udostępnia narzędzie do składania zamówień, ale nie jest stroną umowy sprzedaży, nie przyjmuje płatności,
          nie pośredniczy w przekazywaniu pieniędzy i nie pobiera prowizji. Umowa sprzedaży zawierana jest między kupującym a sklepem.
        </li>
        <li>
          Sklep odpowiada za ceny, opisy i stan płyt, dostępność, realizację zamówień, wydanie dokumentu sprzedaży, zwroty i reklamacje,
          a także za przestrzeganie przepisów o prawach konsumenta. Sklep przekazuje kupującemu informacje wymagane przy umowach zawieranych
          na odległość, w tym o prawie odstąpienia od umowy.
        </li>
        <li>
          Złożenie zamówienia rezerwuje płyty w sklepie. Kupujący płaci bezpośrednio sklepowi: przy odbiorze osobistym albo przelewem
          na rachunek sklepu po potwierdzeniu zamówienia. Kupujący może anulować zamówienie, dopóki sklep go nie przyjął.
        </li>
        <li>
          Kupujący będący konsumentem (oraz przedsiębiorca na prawach konsumenta) może odstąpić od umowy zawartej na odległość z wysyłką
          w ciągu 14 dni od otrzymania płyt, bez podawania przyczyny, składając oświadczenie sklepowi. Prawo to nie dotyczy nagrań
          dźwiękowych w zapieczętowanym opakowaniu, jeśli opakowanie zostało otwarte po dostarczeniu. Przy odbiorze osobistym w sklepie
          umowa nie jest zawierana na odległość i prawo odstąpienia nie przysługuje z mocy ustawy (sklep może je przyznać sam).
        </li>
        <li>Reklamacje płyt (rękojmia, niezgodność towaru z umową) kupujący składa sklepowi.</li>
        <li>
          Składając zamówienie, przekazujesz sklepowi imię i nazwisko, e-mail, telefon i adres dostawy (przy wysyłce), żeby mógł
          zrealizować zamówienie. Sklep przetwarza te dane jako odrębny administrator.
        </li>
        <li>Kolejność ofert przy płycie zależy od ceny, a lista sklepów od miasta i nazwy. Sklepy nie płacą za lepsze miejsce na liście.</li>
      </ol>

      <h2 id="wycena">7. Wycena kolekcji</h2>
      <ol>
        <li>Wycena pokazuje orientacyjną wartość płyt z Twojej półki na podstawie ofert zweryfikowanych sklepów w Serwisie.</li>
        <li>Wycena ma charakter wyłącznie informacyjny. Nie jest ofertą kupna ani ekspertyzą rzeczoznawcy i nie uwzględnia stanu konkretnego egzemplarza. Operator nie gwarantuje, że płytę da się sprzedać za podaną kwotę.</li>
        <li>Serwis zapisuje raz dziennie szacowaną wartość Twojej kolekcji, żeby pokazać jej zmiany na wykresie w statystykach. Historię wyceny i statystyki widzisz tylko Ty.</li>
      </ol>

      <h2 id="odpowiedzialnosc">8. Odpowiedzialność</h2>
      <ol>
        <li>Operator dokłada starań, żeby Serwis działał poprawnie, ale nie gwarantuje, że dane w katalogu, ceny i wyceny są pełne i bezbłędne.</li>
        <li>Operator nie odpowiada za treści użytkowników i sklepów, o których bezprawnym charakterze nie wie. Po otrzymaniu wiarygodnej wiadomości o bezprawnej treści niezwłocznie uniemożliwia do niej dostęp.</li>
        <li>Operator nie odpowiada za wykonanie umów sprzedaży między kupującymi a sklepami, w tym za jakość płyt, płatności i dostawy.</li>
        <li>Wyłączenia odpowiedzialności nie ograniczają praw konsumentów wynikających z bezwzględnie obowiązujących przepisów.</li>
      </ol>

      <h2 id="reklamacje">9. Reklamacje dotyczące Serwisu</h2>
      <ol>
        <li>Reklamację dotyczącą działania Serwisu (np. błąd, brak dostępu do konta) można złożyć na {mail}. Prosimy o opis problemu i nazwę użytkownika.</li>
        <li>Odpowiadamy w ciągu 14 dni od otrzymania reklamacji, e-mailem na adres, z którego przyszła.</li>
        <li>
          Konsument może skorzystać z pozasądowych sposobów rozwiązywania sporów, np. pomocy miejskiego lub powiatowego rzecznika konsumentów
          albo wojewódzkiego inspektoratu Inspekcji Handlowej. Informacje są na stronie{' '}
          <a href="https://polubowne.uokik.gov.pl" target="_blank" rel="noreferrer">polubowne.uokik.gov.pl</a>.
        </li>
      </ol>

      <h2 id="koniec">10. Usunięcie konta</h2>
      <ol>
        <li>Możesz w każdej chwili, bez podania przyczyny, wypowiedzieć umowę o prowadzenie konta, pisząc z adresu przypisanego do konta na {mail}. Usuniemy konto w ciągu 14 dni.</li>
        <li>Po usunięciu konta usuwamy profil, półkę, opinie, komentarze, zdjęcie profilowe i koszyk. Zamówienia złożone w sklepach zostają u sklepów, które przechowują je na własnych zasadach.</li>
        <li>Operator może wypowiedzieć umowę o prowadzenie konta z zachowaniem 14-dniowego terminu, a w przypadku rażącego naruszenia prawa lub regulaminu ze skutkiem natychmiastowym, podając uzasadnienie.</li>
      </ol>

      <h2 id="zmiany">11. Zmiany regulaminu i postanowienia końcowe</h2>
      <ol>
        <li>Operator może zmienić regulamin z ważnych powodów, np. zmiany przepisów, nowych funkcji Serwisu lub względów bezpieczeństwa. O zmianie informujemy e-mailem i w Serwisie co najmniej 14 dni przed jej wejściem w życie. Jeśli nie akceptujesz zmian, możesz usunąć konto przed tym terminem.</li>
        <li>Zasady przetwarzania danych osobowych opisuje <Link href="/prywatnosc">polityka prywatności</Link>.</li>
        <li>W sprawach nieuregulowanych stosuje się prawo polskie. Wybór prawa nie pozbawia konsumenta ochrony, jaką dają mu bezwzględnie obowiązujące przepisy państwa jego zwykłego pobytu.</li>
        <li>Spory z konsumentami rozstrzyga sąd właściwy według przepisów ogólnych.</li>
      </ol>
    </article>
  );
}
