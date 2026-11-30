'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { locateAddress } from '@/app/shop-actions';
import { pin } from './ShopMap';

/**
 * Pinezka sklepu w formularzu: „Znajdź na mapie” szuka adresu z pól formularza w OpenStreetMap,
 * a pinezkę można przeciągnąć albo kliknąć w inne miejsce mapy.
 */
export function LocationPicker({ lat, lng }: { lat: number | null; lng: number | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const [pos, setPos] = useState(lat != null && lng != null ? { lat, lng } : null);
  const [moved, setMoved] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function place(p: { lat: number; lng: number }, zoom?: number) {
    const L = (await import('leaflet')).default;
    if (!map.current) return;
    if (!marker.current) {
      marker.current = L.marker([p.lat, p.lng], { icon: await pin(), draggable: true }).addTo(map.current);
      marker.current.on('dragend', () => {
        const ll = marker.current!.getLatLng();
        setPos({ lat: ll.lat, lng: ll.lng });
        setMoved(true);
      });
    } else marker.current.setLatLng([p.lat, p.lng]);
    if (zoom) map.current.setView([p.lat, p.lng], zoom);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      map.current = L.map(el.current, { scrollWheelZoom: false }).setView(pos ? [pos.lat, pos.lng] : [52.07, 19.48], pos ? 16 : 6);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map.current);
      if (pos) await place(pos);
      map.current.on('click', (e) => {
        setPos({ lat: e.latlng.lat, lng: e.latlng.lng });
        setMoved(true);
        place({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function find() {
    const form = el.current?.closest('form');
    if (!form) return;
    const v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value ?? '';
    setBusy(true);
    setMsg('');
    const hit = await locateAddress(v('street'), v('postal_code'), v('city'));
    setBusy(false);
    if (!hit) {
      setMsg('Nie znaleźliśmy tego adresu. Kliknij na mapie miejsce sklepu.');
      return;
    }
    setPos(hit);
    setMoved(true);
    await place(hit, 17);
  }

  return (
    <div className="field">
      <div className="picker-head">
        <label>Miejsce na mapie</label>
        <button type="button" className="btn btn-ghost btn-small" onClick={find} disabled={busy}>
          {busy ? 'Szukam…' : 'Znajdź adres na mapie'}
        </button>
      </div>
      <div ref={el} className="map" style={{ height: 300 }} />
      <input type="hidden" name="lat" value={pos?.lat ?? ''} />
      <input type="hidden" name="lng" value={pos?.lng ?? ''} />
      {moved && <input type="hidden" name="pin_moved" value="1" />}
      <span className="hint">
        {msg || (pos ? 'Pinezkę możesz przeciągnąć albo kliknąć w inne miejsce mapy.' : 'Po zapisaniu znajdziemy adres sam. Możesz też kliknąć miejsce sklepu na mapie.')}
      </span>
    </div>
  );
}
