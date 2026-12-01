import { headers } from 'next/headers';
import { db } from './db';

/**
 * Proste limity prób zapisywane w bazie (przetrwają restart serwera).
 * Klucz to np. "login:user:kacper" albo "register:ip:1.2.3.4".
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT NOT NULL,
    at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_rate_limits ON rate_limits(key, at);
`);

/**
 * Adres IP klienta. Render stoi za Cloudflare, który sam ustawia CF-Connecting-IP (klient go nie podrobi).
 * Pierwszy wpis X-Forwarded-For to rezerwa: da się go podrobić, ale wtedy nadal działa limit na konto.
 */
export async function clientIp() {
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('true-client-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (ip || 'unknown').slice(0, 64);
}

/** Ile razy zapisano ten klucz w ostatnich `minutes` minutach. */
export function hits(key: string, minutes: number) {
  return (
    db.prepare("SELECT COUNT(*) n FROM rate_limits WHERE key = ? AND at > datetime('now', ?)").get(key, `-${minutes} minutes`) as {
      n: number;
    }
  ).n;
}

export function hit(key: string) {
  db.prepare('INSERT INTO rate_limits (key) VALUES (?)').run(key);
  // Sprzątanie starych wpisów (najdłuższe okno to doba)
  if (Math.random() < 0.02) db.prepare("DELETE FROM rate_limits WHERE at < datetime('now', '-1 day')").run();
}

export function clearHits(key: string) {
  db.prepare('DELETE FROM rate_limits WHERE key = ?').run(key);
}
