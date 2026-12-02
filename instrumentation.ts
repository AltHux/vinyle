// Po starcie serwera wznawiamy sprawdzanie okładek w Cover Art Archive (albumy niesprawdzone, np. po restarcie)
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.COVERART_AUTOSTART === '0') return;
  const { startCoverWorker } = await import('./lib/coverart');
  // Chwila zwłoki, żeby nie spowalniać pierwszych odpowiedzi po wdrożeniu
  setTimeout(startCoverWorker, 30_000);
}
