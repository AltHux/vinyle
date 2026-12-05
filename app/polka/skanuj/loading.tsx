export default function Loading() {
  return (
    <div className="scan-page">
      <div className="scan-loading" role="status">
        <span className="spin-disc" aria-hidden />
        <b>Szukam płyty…</b>
        <span className="muted small">Jeśli płyty nie ma jeszcze w katalogu, pobieramy ją z Discogs. To może potrwać kilka sekund.</span>
      </div>
    </div>
  );
}
