// Polska odmiana liczebników: 1 płyta, 2–4 płyty (poza 12–14), 5+ płyt.
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10, dd = n % 100;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return few;
  return many;
}
