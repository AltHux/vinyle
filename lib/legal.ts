/**
 * Dane operatora serwisu do regulaminu i polityki prywatności.
 * UZUPEŁNIJ przed startem: puste pola są widoczne na stronach jako „[do uzupełnienia]”.
 */
export const OPERATOR = {
  /** Imię i nazwisko albo nazwa firmy (np. „Jan Kowalski prowadzący działalność gospodarczą pod firmą …”) */
  name: '',
  /** Adres do doręczeń: ulica, kod, miasto */
  address: '',
  /** NIP (jeśli jest działalność gospodarcza) */
  nip: '',
  /** REGON (opcjonalnie) */
  regon: '',
  email: 'kacper@mojevinyle.pl',
  site: 'mojevinyle.pl',
};

/** Data wejścia w życie obecnej wersji dokumentów */
export const TERMS_DATE = '8 grudnia 2026';

export const missing = '[do uzupełnienia]';
export const op = (v: string) => v.trim() || missing;
