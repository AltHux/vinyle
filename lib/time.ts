/** "przed chwilą", "5 min temu", "3 godz. temu", "wczoraj", potem data. Czas z SQLite jest w UTC. */
export function timeAgo(sqlite: string, now = Date.now()) {
  const t = Date.parse(sqlite.replace(' ', 'T') + 'Z');
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'przed chwilą';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min temu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} godz. temu`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'wczoraj';
  if (d < 7) return `${d} dni temu`;
  return new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' });
}

export function fullDate(sqlite: string) {
  return new Date(Date.parse(sqlite.replace(' ', 'T') + 'Z')).toLocaleString('pl-PL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Warsaw',
  });
}
