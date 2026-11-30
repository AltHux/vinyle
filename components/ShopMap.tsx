'use client';

import { useEffect, useRef } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapShop = { slug: string; name: string; lat: number; lng: number; address: string; items?: number };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Pinezka w kolorach Vinyle (bez obrazków Leafleta, które psują się przy bundlowaniu). */
export async function pin() {
  const L = (await import('leaflet')).default;
  return L.divIcon({ className: 'map-pin', html: '<span></span>', iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
}

/** Mapa sklepów (OpenStreetMap). Jeden sklep: przybliżenie na niego; wiele: dopasowanie do wszystkich. */
export function ShopMap({ shops, height = 420, link = true }: { shops: MapShop[]; height?: number; link?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(shops);

  useEffect(() => {
    let map: LeafletMap | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false }).setView([52.07, 19.48], 6);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const icon = await pin();
      const markers = shops.map((s) => {
        const title = link ? `<a href="/sklepy/${esc(s.slug)}">${esc(s.name)}</a>` : `<b>${esc(s.name)}</b>`;
        const items = s.items != null ? `<br><span class="map-pop-meta">${s.items} ${s.items === 1 ? 'płyta' : 'płyt'} w ofercie</span>` : '';
        return L.marker([s.lat, s.lng], { icon, title: s.name })
          .addTo(map!)
          .bindPopup(`<div class="map-pop">${title}<br>${esc(s.address)}${items}</div>`);
      });
      if (shops.length === 1) map.setView([shops[0].lat, shops[0].lng], 15);
      else if (shops.length > 1) map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [40, 40], maxZoom: 13 });
      map.on('click', () => map?.scrollWheelZoom.enable());
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, link]);

  return <div ref={el} className="map" style={{ height }} role="region" aria-label="Mapa sklepów" />;
}
