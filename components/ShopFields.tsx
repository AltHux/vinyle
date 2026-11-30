import { LocationPicker } from './LocationPicker';
import { priceInput, type Shop } from '@/lib/shops';

/** Pola formularza sklepu (rejestracja i edycja w panelu). */
export function ShopFields({ shop }: { shop?: Shop }) {
  return (
    <>
      <fieldset className="fieldset">
        <legend>Sklep</legend>
        <div className="field">
          <label htmlFor="name">Nazwa sklepu</label>
          <input id="name" name="name" required maxLength={80} defaultValue={shop?.name} placeholder="np. Płytoteka na Piotrkowskiej" />
        </div>
        <div className="field">
          <label htmlFor="description">O sklepie</label>
          <textarea id="description" name="description" maxLength={1500} rows={4} defaultValue={shop?.description ?? ''}
            placeholder="Czym się specjalizujecie: jazz, polskie wydania, używki z Japonii, sprzęt…" />
        </div>
        <div className="field">
          <label htmlFor="hours">Godziny otwarcia</label>
          <textarea id="hours" name="hours" maxLength={400} rows={3} defaultValue={shop?.hours ?? ''}
            placeholder={'pn–pt 11–19\nsob 10–15\nnd nieczynne'} style={{ minHeight: 0 }} />
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend>Adres</legend>
        <input type="hidden" name="address_before" value={shop ? `${shop.street}|${shop.postal_code}|${shop.city}` : ''} />
        <div className="field">
          <label htmlFor="street">Ulica i numer</label>
          <input id="street" name="street" required maxLength={200} defaultValue={shop?.street} placeholder="np. ul. Piotrkowska 120" autoComplete="street-address" />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="postal_code">Kod pocztowy</label>
            <input id="postal_code" name="postal_code" required pattern="\d{2}-\d{3}" placeholder="00-000" defaultValue={shop?.postal_code} autoComplete="postal-code" />
          </div>
          <div className="field">
            <label htmlFor="city">Miasto</label>
            <input id="city" name="city" required maxLength={100} defaultValue={shop?.city} autoComplete="address-level2" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="google_maps_url">Link do sklepu w Google Maps (zalecany)</label>
          <input type="hidden" name="google_maps_before" value={shop?.google_maps_url ?? ''} />
          <input id="google_maps_url" name="google_maps_url" type="url" maxLength={500} defaultValue={shop?.google_maps_url ?? ''}
            placeholder="https://maps.app.goo.gl/…" />
          <span className="hint">
            Znajdź sklep w Google Maps, kliknij „Udostępnij” i wklej link. Ustawi pinezkę dokładnie tam, gdzie w Google, a klienci
            dostaną przycisk „Otwórz w Google Maps” z opiniami i godzinami z Twojej wizytówki.
          </span>
        </div>
        <LocationPicker lat={shop?.lat ?? null} lng={shop?.lng ?? null} />
      </fieldset>

      <fieldset className="fieldset">
        <legend>Kontakt</legend>
        <div className="row">
          <div className="field">
            <label htmlFor="phone">Telefon</label>
            <input id="phone" name="phone" type="tel" maxLength={30} defaultValue={shop?.phone ?? ''} />
          </div>
          <div className="field">
            <label htmlFor="shop_email">E-mail na zamówienia</label>
            <input id="shop_email" name="email" type="email" maxLength={254} defaultValue={shop?.email ?? ''} placeholder="domyślnie Twój mail z konta" />
          </div>
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="website">Strona lub profil</label>
            <input id="website" name="website" maxLength={200} defaultValue={shop?.website ?? ''} placeholder="np. facebook.com/twojsklep" />
          </div>
          <div className="field">
            <label htmlFor="nip">NIP (opcjonalnie)</label>
            <input id="nip" name="nip" inputMode="numeric" maxLength={20} defaultValue={shop?.nip ?? ''} />
            <span className="hint">Ułatwia weryfikację. Nie pokazujemy go publicznie.</span>
          </div>
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend>Sprzedaż</legend>
        <div className="checks" style={{ marginBottom: 14 }}>
          <label><input type="checkbox" name="pickup" defaultChecked={shop ? Boolean(shop.pickup) : true} /> Odbiór osobisty w sklepie</label>
          <label><input type="checkbox" name="shipping" defaultChecked={Boolean(shop?.shipping)} /> Wysyłka</label>
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="shipping_price">Koszt wysyłki (zł)</label>
            <input id="shipping_price" name="shipping_price" inputMode="decimal" defaultValue={priceInput(shop?.shipping_price)} placeholder="np. 16,99" />
          </div>
          <div className="field">
            <label htmlFor="bank_account">Numer konta do przelewów</label>
            <input id="bank_account" name="bank_account" maxLength={60} defaultValue={shop?.bank_account ?? ''} placeholder="PL00 0000 …" />
            <span className="hint">Wysyłamy go kupującemu dopiero po przyjęciu zamówienia z wysyłką.</span>
          </div>
        </div>
        <p className="hint" style={{ marginTop: 0 }}>
          Kupujący płaci bezpośrednio Tobie: przy odbiorze albo przelewem. Vinyle nie pobiera prowizji.
        </p>
      </fieldset>
    </>
  );
}
