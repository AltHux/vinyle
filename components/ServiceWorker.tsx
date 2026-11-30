'use client';

import { useEffect } from 'react';

/** Rejestruje service worker (tylko w produkcji, żeby nie przeszkadzał przy `next dev`). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);
  return null;
}
