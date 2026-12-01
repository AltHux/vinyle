'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, uniqueSlug } from '@/lib/db';
import { currentUser, isAdmin, requireUser, type User } from '@/lib/auth';
import { EMAIL_RE } from '@/lib/account';
import { appUrl, textMail, trySendMail } from '@/lib/mail';
import {
  adminEmails,
  CONDITIONS,
  CONDITION_SHORT,
  DELIVERY_LABEL,
  fullAddress,
  geocode,
  googleMapsUrl,
  readGoogleMapsLink,
  ORDER_STATUS_INFO,
  ORDER_STATUS_LABEL,
  parsePrice,
  shopContactEmail,
  shopOf,
  zl,
  type Condition,
  type OrderStatus,
  type Shop,
} from '@/lib/shops';
import { checkWishAlerts } from '@/lib/wishlist';
import type { FormState } from './actions';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const optStr = (fd: FormData, k: string, max = 500) => str(fd, k).slice(0, max) || null;
const optInt = (fd: FormData, k: string) => {
  const n = parseInt(str(fd, k), 10);
  return Number.isFinite(n) ? n : null;
};
const optNum = (fd: FormData, k: string) => {
  const n = parseFloat(str(fd, k));
  return Number.isFinite(n) ? n : null;
};

// ---------- Konto sklepu ----------

type ShopFields = Omit<Shop, 'id' | 'owner_id' | 'slug' | 'status' | 'status_note' | 'created_at' | 'approved_at'>;

/** Wspólna walidacja formularza rejestracji i edycji sklepu. */
async function readShopForm(fd: FormData): Promise<{ error: string } | { shop: ShopFields }> {
  const name = str(fd, 'name');
  const street = str(fd, 'street');
  const postal = str(fd, 'postal_code');
  const city = str(fd, 'city');
  if (name.length < 2 || name.length > 80) return { error: 'Podaj nazwę sklepu (2–80 znaków).' };
  if (!street || !city) return { error: 'Podaj ulicę z numerem i miasto.' };
  if (!/^\d{2}-\d{3}$/.test(postal)) return { error: 'Kod pocztowy w formacie 00-000.' };
  const email = optStr(fd, 'email', 254)?.toLowerCase() ?? null;
  if (email && !EMAIL_RE.test(email)) return { error: 'Nieprawidłowy adres e-mail sklepu.' };
  let website = optStr(fd, 'website', 200);
  if (website && !/^https?:\/\//.test(website)) website = `https://${website}`;
  const nip = optStr(fd, 'nip', 20)?.replace(/[\s-]/g, '') ?? null;
  if (nip && !/^\d{10}$/.test(nip)) return { error: 'NIP to 10 cyfr.' };
  const pickup = fd.get('pickup') ? 1 : 0;
  const shipping = fd.get('shipping') ? 1 : 0;
  if (!pickup && !shipping) return { error: 'Zaznacz odbiór osobisty, wysyłkę albo oba.' };
  let shippingPrice: number | null = null;
  if (shipping) {
    shippingPrice = str(fd, 'shipping_price') ? parsePrice(str(fd, 'shipping_price')) : 0;
    if (shippingPrice === null) return { error: 'Nieprawidłowy koszt wysyłki.' };
  }
  let lat = optNum(fd, 'lat');
  let lng = optNum(fd, 'lng');
  // Link z Google Maps: wyznacza położenie, a kupujący dostają go jako „Otwórz w Google Maps”
  let googleUrl: string | null = null;
  let fromGoogle = false;
  if (str(fd, 'google_maps_url')) {
    const g = await readGoogleMapsLink(str(fd, 'google_maps_url'));
    if ('error' in g) return g;
    googleUrl = g.url;
    // Nowy link ustawia pinezkę; przy niezmienionym linku wygrywa pinezka przesunięta ręcznie
    if (g.coords && (str(fd, 'google_maps_before') !== googleUrl || !fd.get('pin_moved'))) {
      ({ lat, lng } = g.coords);
      fromGoogle = true;
    }
  }
  const addressChanged = str(fd, 'address_before') !== `${street}|${postal}|${city}`;
  // Link z Google Maps albo ręcznie przesunięta pinezka wygrywa; inaczej szukamy adresu w OpenStreetMap
  if (!fromGoogle && (lat == null || lng == null || (addressChanged && !fd.get('pin_moved')))) {
    const hit = await geocode(street, postal, city);
    if (hit) ({ lat, lng } = hit);
  }
  if (lat != null && (lat < 49 || lat > 55 || lng == null || lng < 14 || lng > 24.2)) {
    lat = null;
    lng = null;
  }
  return {
    shop: {
      name, street, postal_code: postal, city, lat, lng, email, website, nip,
      description: optStr(fd, 'description', 1500),
      phone: optStr(fd, 'phone', 30),
      hours: optStr(fd, 'hours', 400),
      bank_account: optStr(fd, 'bank_account', 60),
      pickup, shipping, shipping_price: shippingPrice,
      google_maps_url: googleUrl,
    },
  };
}

function verifiedEmail(userId: number) {
  return (db.prepare('SELECT email FROM users WHERE id = ? AND email_verified_at IS NOT NULL').get(userId) as
    | { email: string }
    | undefined)?.email;
}

async function notifyAdminsAboutShop(shopName: string, city: string, user: User, again = false) {
  const url = `${await appUrl()}/admin/sklepy`;
  for (const to of adminEmails()) {
    await trySendMail({
      to,
      subject: again ? `Sklep do ponownej weryfikacji: ${shopName}` : `Nowy sklep do weryfikacji: ${shopName}`,
      ...textMail(`${user.username} ${again ? 'poprawił dane sklepu' : 'zgłosił sklep'} „${shopName}” (${city}).`, {
        label: 'Sprawdź zgłoszenie', url,
      }),
    });
  }
}

export async function registerShop(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser('/sklep/zaloz');
  if (shopOf(user.id)) redirect('/sklep/panel');
  if (!verifiedEmail(user.id)) return { error: 'Najpierw dodaj i potwierdź adres e-mail w profilu: na niego przyjdą zamówienia.' };
  if (!fd.get('terms')) return { error: 'Zaakceptuj zasady dla sklepów.' };
  const r = await readShopForm(fd);
  if ('error' in r) return r;
  const s = r.shop;
  db.prepare(
    `INSERT INTO shops (owner_id, name, slug, description, street, postal_code, city, lat, lng, phone, email, website, hours, nip,
                        bank_account, pickup, shipping, shipping_price, google_maps_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(user.id, s.name, uniqueSlug('shops', s.name), s.description, s.street, s.postal_code, s.city, s.lat, s.lng, s.phone,
    s.email, s.website, s.hours, s.nip, s.bank_account, s.pickup, s.shipping, s.shipping_price, s.google_maps_url);
  await notifyAdminsAboutShop(s.name, s.city, user);
  revalidatePath('/', 'layout');
  redirect('/sklep/panel?tab=asortyment&nowy=1');
}

export async function updateShop(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser('/sklep/panel?tab=dane');
  const shop = shopOf(user.id);
  if (!shop) return { error: 'Nie masz jeszcze sklepu.' };
  const r = await readShopForm(fd);
  if ('error' in r) return r;
  const s = r.shop;
  // Odrzucony sklep po poprawkach wraca do kolejki weryfikacji
  const resubmit = shop.status === 'rejected';
  db.prepare(
    `UPDATE shops SET name = ?, description = ?, street = ?, postal_code = ?, city = ?, lat = ?, lng = ?, phone = ?, email = ?,
       website = ?, hours = ?, nip = ?, bank_account = ?, pickup = ?, shipping = ?, shipping_price = ?, google_maps_url = ?,
       status = CASE WHEN status = 'rejected' THEN 'pending' ELSE status END
     WHERE id = ?`,
  ).run(s.name, s.description, s.street, s.postal_code, s.city, s.lat, s.lng, s.phone, s.email, s.website, s.hours, s.nip,
    s.bank_account, s.pickup, s.shipping, s.shipping_price, s.google_maps_url, shop.id);
  if (resubmit) await notifyAdminsAboutShop(s.name, s.city, user, true);
  revalidatePath('/', 'layout');
  return {
    ok: s.lat == null
      ? 'Zapisano, ale nie znaleźliśmy adresu na mapie. Kliknij na mapie miejsce sklepu i zapisz jeszcze raz.'
      : resubmit ? 'Zapisano i wysłano do ponownej weryfikacji.' : 'Zapisano.',
  };
}

/** Podgląd adresu na mapie w formularzu (przycisk „Znajdź na mapie”). */
export async function locateAddress(street: string, postalCode: string, city: string) {
  if (!(await currentUser())) return null;
  if (!street.trim() || !city.trim()) return null;
  return geocode(street.trim().slice(0, 200), postalCode.trim().slice(0, 10), city.trim().slice(0, 100));
}

// ---------- Asortyment ----------

async function requireShop(next: string) {
  const user = await requireUser(next);
  const shop = shopOf(user.id);
  if (!shop) redirect('/sklep/zaloz');
  return { user, shop };
}

function readItem(fd: FormData) {
  const price = parsePrice(str(fd, 'price'));
  if (!price) return { error: 'Podaj cenę, np. 89,99.' } as const;
  const quantity = optInt(fd, 'quantity') ?? 1;
  if (quantity < 0 || quantity > 999) return { error: 'Liczba sztuk od 0 do 999.' } as const;
  const condition = str(fd, 'condition') as Condition;
  if (!(condition in CONDITIONS)) return { error: 'Wybierz stan płyty.' } as const;
  return { price, quantity, condition, note: optStr(fd, 'note', 300) } as const;
}

function revalidateShop(shop: Shop) {
  revalidatePath('/sklep/panel');
  revalidatePath(`/sklepy/${shop.slug}`);
}

export async function addItem(_: FormState, fd: FormData): Promise<FormState> {
  const { shop } = await requireShop('/sklep/panel?tab=asortyment');
  const albumId = optInt(fd, 'album_id');
  const album = albumId
    ? (db.prepare('SELECT id, slug FROM albums WHERE id = ?').get(albumId) as { id: number; slug: string } | undefined)
    : undefined;
  if (!album) return { error: 'Nie ma takiej płyty w katalogu.' };
  let releaseId = optInt(fd, 'release_id');
  if (releaseId && !db.prepare('SELECT 1 FROM releases WHERE id = ? AND album_id = ?').get(releaseId, album.id)) releaseId = null;
  const it = readItem(fd);
  if ('error' in it) return { error: it.error };
  const count = (db.prepare('SELECT COUNT(*) n FROM shop_items WHERE shop_id = ?').get(shop.id) as { n: number }).n;
  if (count >= 5000) return { error: 'Limit 5000 pozycji w asortymencie.' };
  db.prepare(
    'INSERT INTO shop_items (shop_id, album_id, release_id, price, quantity, condition, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(shop.id, album.id, releaseId, it.price, it.quantity, it.condition, it.note);
  revalidateShop(shop);
  revalidatePath(`/plyta/${album.slug}`);
  await checkWishAlerts([album.id]);
  return { ok: `Dodano do asortymentu za ${zl(it.price)}.` };
}

function ownItem(shop: Shop, id: number | null) {
  if (!id) return undefined;
  return db
    .prepare('SELECT i.id, i.album_id, a.slug FROM shop_items i JOIN albums a ON a.id = i.album_id WHERE i.id = ? AND i.shop_id = ?')
    .get(id, shop.id) as { id: number; album_id: number; slug: string } | undefined;
}

export async function updateItem(_: FormState, fd: FormData): Promise<FormState> {
  const { shop } = await requireShop('/sklep/panel?tab=asortyment');
  const item = ownItem(shop, optInt(fd, 'item_id'));
  if (!item) return { error: 'Nie ma takiej pozycji.' };
  const it = readItem(fd);
  if ('error' in it) return { error: it.error };
  db.prepare('UPDATE shop_items SET price = ?, quantity = ?, condition = ?, note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(it.price, it.quantity, it.condition, it.note, item.id);
  revalidateShop(shop);
  revalidatePath(`/plyta/${item.slug}`);
  await checkWishAlerts([item.album_id]);
  return { ok: 'Zapisano.' };
}

export async function deleteItem(fd: FormData) {
  const { shop } = await requireShop('/sklep/panel?tab=asortyment');
  const item = ownItem(shop, optInt(fd, 'item_id'));
  if (!item) return;
  db.prepare('DELETE FROM shop_items WHERE id = ?').run(item.id);
  revalidateShop(shop);
  revalidatePath(`/plyta/${item.slug}`);
  await checkWishAlerts([item.album_id]);
}

// ---------- Koszyk i zamówienia ----------

type BuyableItem = { id: number; quantity: number; shop_id: number; owner_id: number; slug: string };

function buyable(itemId: number | null) {
  if (!itemId) return undefined;
  return db
    .prepare(
      `SELECT i.id, i.quantity, i.shop_id, s.owner_id, a.slug FROM shop_items i
       JOIN shops s ON s.id = i.shop_id JOIN albums a ON a.id = i.album_id
       WHERE i.id = ? AND s.status = 'approved'`,
    )
    .get(itemId) as BuyableItem | undefined;
}

export async function addToCart(fd: FormData) {
  const item = buyable(optInt(fd, 'item_id'));
  const back = str(fd, 'back');
  if (!item) return;
  const user = await requireUser(back.startsWith('/') ? back : `/plyta/${item.slug}`);
  if (item.owner_id === user.id || item.quantity < 1) return;
  db.prepare(
    `INSERT INTO cart (user_id, item_id, quantity) VALUES (?, ?, 1)
     ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = MIN(quantity + 1, ?)`,
  ).run(user.id, item.id, item.quantity);
  revalidatePath('/', 'layout');
}

export async function updateCart(fd: FormData) {
  const user = await requireUser('/koszyk');
  const itemId = optInt(fd, 'item_id');
  const qty = optInt(fd, 'quantity') ?? 0;
  if (!itemId) return;
  if (qty <= 0) db.prepare('DELETE FROM cart WHERE user_id = ? AND item_id = ?').run(user.id, itemId);
  else
    db.prepare('UPDATE cart SET quantity = MIN(?, (SELECT quantity FROM shop_items WHERE id = ?)) WHERE user_id = ? AND item_id = ?')
      .run(Math.min(qty, 99), itemId, user.id, itemId);
  db.prepare('DELETE FROM cart WHERE user_id = ? AND quantity <= 0').run(user.id);
  revalidatePath('/', 'layout');
}

type CartLine = {
  item_id: number; quantity: number; stock: number; price: number; condition: Condition; album_id: number;
  title: string; artist: string; label: string | null; year: number | null;
};

export async function placeOrder(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser('/koszyk');
  const shopId = optInt(fd, 'shop_id');
  const shop = shopId
    ? (db.prepare("SELECT * FROM shops WHERE id = ? AND status = 'approved'").get(shopId) as Shop | undefined)
    : undefined;
  if (!shop) return { error: 'Ten sklep nie przyjmuje teraz zamówień.' };
  if (shop.owner_id === user.id) return { error: 'Nie możesz zamówić we własnym sklepie.' };

  const delivery = str(fd, 'delivery') as 'odbior' | 'wysylka';
  if (!(delivery === 'odbior' ? shop.pickup : delivery === 'wysylka' ? shop.shipping : 0))
    return { error: 'Wybierz sposób odbioru.' };
  const name = str(fd, 'buyer_name').slice(0, 100);
  const email = str(fd, 'buyer_email').toLowerCase();
  const phone = optStr(fd, 'buyer_phone', 30);
  const address = delivery === 'wysylka' ? optStr(fd, 'address', 300) : null;
  if (name.length < 3) return { error: 'Podaj imię i nazwisko.' };
  if (!EMAIL_RE.test(email)) return { error: 'Podaj prawidłowy adres e-mail.' };
  if (delivery === 'wysylka' && (!address || !phone)) return { error: 'Do wysyłki podaj adres i telefon.' };
  if (!fd.get('terms')) return { error: 'Potwierdź, że znasz zasady zamówień.' };

  const result = db.transaction(() => {
    const lines = db
      .prepare(
        `SELECT c.item_id, c.quantity, i.quantity stock, i.price, i.condition, a.id album_id, a.title, ar.name artist,
                r.label, r.year
         FROM cart c JOIN shop_items i ON i.id = c.item_id JOIN albums a ON a.id = i.album_id JOIN artists ar ON ar.id = a.artist_id
         LEFT JOIN releases r ON r.id = i.release_id
         WHERE c.user_id = ? AND i.shop_id = ?`,
      )
      .all(user.id, shop.id) as CartLine[];
    if (lines.length === 0) return { error: 'Koszyk dla tego sklepu jest pusty.' };
    const short = lines.find((l) => l.quantity > l.stock);
    if (short) {
      db.prepare('UPDATE cart SET quantity = ? WHERE user_id = ? AND item_id = ?').run(short.stock, user.id, short.item_id);
      db.prepare('DELETE FROM cart WHERE user_id = ? AND quantity <= 0').run(user.id);
      return { error: `„${short.title}”: w sklepie zostało ${short.stock} szt. Poprawiliśmy koszyk, sprawdź go i zamów ponownie.` };
    }
    const itemsTotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    const shipping = delivery === 'wysylka' ? shop.shipping_price ?? 0 : 0;
    const orderId = Number(
      db.prepare(
        `INSERT INTO orders (shop_id, buyer_id, delivery, buyer_name, buyer_email, buyer_phone, address, note, items_total, shipping_price)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(shop.id, user.id, delivery, name, email, phone, address, optStr(fd, 'note', 1000), itemsTotal, shipping).lastInsertRowid,
    );
    const ins = db.prepare(
      'INSERT INTO order_items (order_id, item_id, album_id, title, details, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const take = db.prepare('UPDATE shop_items SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    for (const l of lines) {
      const details = [CONDITION_SHORT[l.condition], l.label, l.year].filter(Boolean).join(' · ');
      ins.run(orderId, l.item_id, l.album_id, `${l.artist} – ${l.title}`, details, l.price, l.quantity);
      take.run(l.quantity, l.item_id);
    }
    db.prepare('DELETE FROM cart WHERE user_id = ? AND item_id IN (SELECT id FROM shop_items WHERE shop_id = ?)').run(user.id, shop.id);
    return { orderId, lines, total: itemsTotal + shipping };
  }).immediate();
  if ('error' in result) {
    revalidatePath('/koszyk');
    return { error: result.error };
  }
  await checkWishAlerts(result.lines.map((l) => l.album_id));

  const base = await appUrl();
  const list = result.lines.map((l) => `• ${l.artist} – ${l.title} (${CONDITION_SHORT[l.condition]}) × ${l.quantity}: ${zl(l.price * l.quantity)}`).join('\n');
  const summary = `${list}\n\nRazem: ${zl(result.total)} · ${DELIVERY_LABEL[delivery]}`;
  await trySendMail({
    to: shopContactEmail(shop),
    subject: `Nowe zamówienie nr ${result.orderId} w Vinyle`,
    ...textMail(
      `${name} zamawia w sklepie ${shop.name}:\n\n${summary}\n\nKontakt: ${email}${phone ? `, ${phone}` : ''}${address ? `\nAdres: ${address}` : ''}${optStr(fd, 'note') ? `\nUwagi: ${optStr(fd, 'note', 1000)}` : ''}\n\nPłyty są już zarezerwowane. Przyjmij albo anuluj zamówienie w panelu sklepu.`,
      { label: 'Otwórz zamówienie', url: `${base}/sklep/panel#z${result.orderId}` },
    ),
  });
  await trySendMail({
    to: email,
    subject: `Zamówienie nr ${result.orderId}: ${shop.name}`,
    ...textMail(
      `Dzięki! Twoje zamówienie trafiło do sklepu ${shop.name} (${fullAddress(shop)}).\n\n${summary}\n\nSklep potwierdzi je mailem. Płacisz bezpośrednio sklepowi: ${delivery === 'odbior' ? 'przy odbiorze' : 'przelewem według wskazówek sklepu'}.`,
      { label: 'Moje zamówienia', url: `${base}/zamowienia` },
    ),
  });
  revalidatePath('/', 'layout');
  redirect(`/zamowienia?nowe=${result.orderId}`);
}

const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  nowe: ['przyjete', 'anulowane'],
  przyjete: ['gotowe', 'wyslane', 'zrealizowane', 'anulowane'],
  gotowe: ['zrealizowane', 'anulowane'],
  wyslane: ['zrealizowane'],
  zrealizowane: [],
  anulowane: [],
};

function restock(orderId: number) {
  db.prepare(
    `UPDATE shop_items SET quantity = quantity + (SELECT SUM(quantity) FROM order_items oi WHERE oi.order_id = ? AND oi.item_id = shop_items.id)
     WHERE id IN (SELECT item_id FROM order_items WHERE order_id = ? AND item_id IS NOT NULL)`,
  ).run(orderId, orderId);
}

function orderAlbums(orderId: number) {
  return (db.prepare('SELECT album_id FROM order_items WHERE order_id = ? AND album_id IS NOT NULL').all(orderId) as { album_id: number }[]).map((r) => r.album_id);
}

type OrderRow = { id: number; shop_id: number; buyer_id: number | null; status: OrderStatus; buyer_email: string; delivery: 'odbior' | 'wysylka' };

export async function setOrderStatus(fd: FormData) {
  const { shop } = await requireShop('/sklep/panel');
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND shop_id = ?').get(optInt(fd, 'order_id'), shop.id) as OrderRow | undefined;
  const status = str(fd, 'status') as OrderStatus;
  if (!order || !NEXT_STATUS[order.status].includes(status)) return;
  const note = optStr(fd, 'shop_note', 1000);
  db.transaction(() => {
    db.prepare('UPDATE orders SET status = ?, shop_note = COALESCE(?, shop_note), updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(status, note, order.id);
    if (status === 'anulowane') restock(order.id);
  })();
  if (status === 'anulowane') await checkWishAlerts(orderAlbums(order.id));
  let body = `Zamówienie nr ${order.id} w sklepie ${shop.name}: ${ORDER_STATUS_LABEL[status].toLowerCase()}.\n\n${ORDER_STATUS_INFO[status]}`;
  if (note) body += `\n\nWiadomość od sklepu:\n${note}`;
  if (status === 'przyjete' && shop.bank_account && order.delivery === 'wysylka')
    body += `\n\nNumer konta sklepu do przelewu: ${shop.bank_account}\nW tytule wpisz: Vinyle ${order.id}`;
  if (status === 'gotowe')
    body += `\n\nAdres: ${fullAddress(shop)}${shop.hours ? `\nGodziny otwarcia: ${shop.hours}` : ''}\nGoogle Maps: ${googleMapsUrl(shop)}`;
  await trySendMail({
    to: order.buyer_email,
    subject: `Zamówienie nr ${order.id}: ${ORDER_STATUS_LABEL[status]}`,
    ...textMail(body, { label: 'Moje zamówienia', url: `${await appUrl()}/zamowienia#z${order.id}` }),
  });
  revalidatePath('/', 'layout');
}

/** Kupujący może sam anulować zamówienie, dopóki sklep go nie przyjął. */
export async function cancelOrder(fd: FormData) {
  const user = await requireUser('/zamowienia');
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND buyer_id = ?').get(optInt(fd, 'order_id'), user.id) as OrderRow | undefined;
  if (!order || order.status !== 'nowe') return;
  db.transaction(() => {
    db.prepare("UPDATE orders SET status = 'anulowane', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(order.id);
    restock(order.id);
  })();
  await checkWishAlerts(orderAlbums(order.id));
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(order.shop_id) as Shop;
  await trySendMail({
    to: shopContactEmail(shop),
    subject: `Zamówienie nr ${order.id} anulowane przez kupującego`,
    ...textMail(`Kupujący anulował zamówienie nr ${order.id}. Płyty wróciły do asortymentu.`, {
      label: 'Panel sklepu', url: `${await appUrl()}/sklep/panel`,
    }),
  });
  revalidatePath('/', 'layout');
}

// ---------- Weryfikacja sklepów (administratorzy) ----------

export async function reviewShop(fd: FormData) {
  const user = await currentUser();
  if (!isAdmin(user)) return;
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(optInt(fd, 'shop_id')) as Shop | undefined;
  const decision = str(fd, 'decision');
  if (!shop || !['approved', 'rejected', 'suspended'].includes(decision)) return;
  const note = optStr(fd, 'note', 1000);
  db.prepare(
    `UPDATE shops SET status = ?, status_note = ?, approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, CURRENT_TIMESTAMP) ELSE approved_at END
     WHERE id = ?`,
  ).run(decision, note, decision, shop.id);
  if (decision !== 'approved') db.prepare('DELETE FROM cart WHERE item_id IN (SELECT id FROM shop_items WHERE shop_id = ?)').run(shop.id);
  // Zatwierdzenie odsłania cały asortyment sklepu, zawieszenie go chowa: listy życzeń trzeba przeliczyć
  await checkWishAlerts((db.prepare('SELECT DISTINCT album_id FROM shop_items WHERE shop_id = ?').all(shop.id) as { album_id: number }[]).map((r) => r.album_id));
  const base = await appUrl();
  const texts: Record<string, [string, string]> = {
    approved: [`„${shop.name}” jest już widoczny w Vinyle`, `Zweryfikowaliśmy sklep „${shop.name}”. Jest już na mapie sklepów, a jego płyty widać na stronach albumów. Od teraz klienci mogą składać zamówienia.`],
    rejected: [`„${shop.name}”: potrzebne poprawki`, `Nie możemy jeszcze opublikować sklepu „${shop.name}”.`],
    suspended: [`„${shop.name}” został zawieszony`, `Sklep „${shop.name}” jest tymczasowo niewidoczny w Vinyle.`],
  };
  const [subject, intro] = texts[decision];
  await trySendMail({
    to: shopContactEmail(shop),
    subject,
    ...textMail(`${intro}${note ? `\n\nUwagi: ${note}` : ''}${decision === 'rejected' ? '\n\nPopraw dane w panelu sklepu, a zgłoszenie wróci do weryfikacji.' : ''}`, {
      label: 'Panel sklepu', url: `${base}/sklep/panel${decision === 'approved' ? '' : '?tab=dane'}`,
    }),
  });
  revalidatePath('/', 'layout');
}
