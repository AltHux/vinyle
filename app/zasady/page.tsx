export const metadata = { title: 'Zasady serwisu' };

export default function Page() {
  return (
    <div className="form-page">
      <h1>Zasady serwisu</h1>
      <ol>
        <li>Konto w Vinyle może założyć osoba, która ukończyła 16 lat.</li>
        <li>Jedna osoba zakłada jedno konto i nie udostępnia hasła innym.</li>
        <li>Dodając płyty, wydania, okładki i opinie, dbasz o rzetelność danych i nie naruszasz cudzych praw, w tym praw autorskich.</li>
        <li>Zdjęcie profilowe i opis nie mogą zawierać treści obraźliwych, wulgarnych ani niezgodnych z prawem. Takie treści usuwamy.</li>
        <li>Przechowujemy nazwę użytkownika, adres e-mail, datę urodzenia (tylko do sprawdzenia wieku, nie jest pokazywana innym), zdjęcie profilowe oraz Twoją półkę i opinie. Adres e-mail służy do potwierdzenia konta i odzyskiwania hasła.</li>
        <li>Możesz w każdej chwili poprosić o usunięcie konta i danych.</li>
      </ol>

      <h2 id="sklepy">Sklepy i zamówienia</h2>
      <ol>
        <li>Konto sklepu może założyć osoba, która prowadzi sklep z płytami lub działa w jego imieniu. Każdy sklep sprawdzamy przed publikacją i możemy odmówić publikacji albo zawiesić sklep, który narusza zasady.</li>
        <li>Sprzedawcą jest sklep. Vinyle pomaga złożyć zamówienie, ale nie jest stroną umowy sprzedaży, nie przyjmuje płatności i nie pobiera prowizji.</li>
        <li>Sklep odpowiada za ceny, opisy i stan płyt, realizację zamówień, zwroty i reklamacje. Przy sprzedaży na odległość (wysyłka) kupującemu będącemu konsumentem przysługuje prawo odstąpienia od umowy w ciągu 14 dni.</li>
        <li>Złożenie zamówienia rezerwuje płyty. Kupujący płaci bezpośrednio sklepowi: przy odbiorze albo przelewem po potwierdzeniu zamówienia. Kupujący może anulować zamówienie, dopóki sklep go nie przyjął.</li>
        <li>Składając zamówienie, przekazujesz sklepowi imię i nazwisko, e-mail, telefon i adres (przy wysyłce), żeby mógł je zrealizować. Sklep przetwarza te dane jako osobny administrator.</li>
      </ol>
    </div>
  );
}
