'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

type Stop = () => void;
type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const CAMERA: MediaStreamConstraints = {
  video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  audio: false,
};

/** Kod z czytnika → cyfry, jeśli wygląda na EAN/UPC płyty. */
function clean(raw: string) {
  const d = raw.replace(/\D/g, '');
  return [8, 12, 13].includes(d.length) ? d : null;
}

/**
 * Skaner kodów kreskowych z aparatu telefonu.
 * Chrome na Androidzie ma wbudowany BarcodeDetector; Safari na iPhonie i reszta używa biblioteki ZXing (ładowanej dopiero wtedy).
 */
export function BarcodeScanner({ autoStart = false, target }: { autoStart?: boolean; target: '/sklep/skanuj' | '/polka/skanuj' }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<Stop | null>(null);
  const [state, setState] = useState<'idle' | 'starting' | 'scanning' | 'found' | 'error'>('idle');
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
  }, []);

  const found = useCallback(
    (code: string) => {
      stop();
      setState('found');
      navigator.vibrate?.(80);
      router.push(`${target}?kod=${code}`);
    },
    [router, stop, target],
  );

  const start = useCallback(async () => {
    const el = video.current;
    if (!el) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setError('Ta przeglądarka nie daje dostępu do aparatu. Wpisz kod ręcznie poniżej.');
      return;
    }
    setState('starting');
    setError('');
    try {
      const Native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
      const supported = Native?.getSupportedFormats ? await Native.getSupportedFormats() : [];
      if (Native && FORMATS.some((f) => supported.includes(f))) {
        const detector = new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
        const stream = await navigator.mediaDevices.getUserMedia(CAMERA);
        el.srcObject = stream;
        await el.play();
        let alive = true;
        const tick = async () => {
          if (!alive) return;
          try {
            for (const b of await detector.detect(el)) {
              const code = clean(b.rawValue);
              if (code) return found(code);
            }
          } catch {
            // klatka jeszcze niegotowa
          }
          setTimeout(tick, 150);
        };
        stopRef.current = () => {
          alive = false;
          stream.getTracks().forEach((t) => t.stop());
          el.srcObject = null;
        };
        void tick();
      } else {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        const controls = await reader.decodeFromConstraints(CAMERA, el, (result) => {
          const code = result && clean(result.getText());
          if (code) found(code);
        });
        stopRef.current = () => controls.stop();
      }
      setState('scanning');
    } catch (e) {
      stop();
      setState('error');
      const name = (e as { name?: string }).name;
      setError(
        name === 'NotAllowedError'
          ? 'Brak zgody na aparat. Zezwól na dostęp do aparatu w ustawieniach przeglądarki albo wpisz kod ręcznie.'
          : name === 'NotFoundError'
            ? 'Nie znaleziono aparatu. Wpisz kod ręcznie poniżej.'
            : 'Nie udało się włączyć aparatu. Wpisz kod ręcznie poniżej.',
      );
    }
  }, [found, stop]);

  useEffect(() => {
    if (autoStart) void start();
    return stop;
  }, [autoStart, start, stop]);

  const live = state === 'starting' || state === 'scanning';
  return (
    <div className="scanner">
      <div className={`scanner-view ${live ? 'live' : ''}`}>
        <video ref={video} muted playsInline aria-label="Podgląd z aparatu" />
        {live && <span className="scanner-frame" aria-hidden />}
        {!live && (
          <button type="button" className="scanner-start" onClick={() => void start()} disabled={state === 'found'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8" />
            </svg>
            <span>{state === 'found' ? 'Szukam płyty…' : 'Włącz aparat i skanuj'}</span>
          </button>
        )}
      </div>
      <p className="muted small scanner-hint">
        {state === 'scanning' ? 'Nakieruj aparat na kod kreskowy z tyłu okładki.' : 'Kod kreskowy jest zwykle na tylnej okładce albo na naklejce na folii.'}
      </p>
      {error && <p className="error">{error}</p>}
      <form
        className="inline-search"
        onSubmit={(e) => {
          e.preventDefault();
          const code = clean(manual);
          if (code) found(code);
          else setError('Kod kreskowy płyty ma 8, 12 albo 13 cyfr.');
        }}
      >
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          placeholder="albo wpisz kod, np. 5099902987613"
          aria-label="Kod kreskowy"
        />
        <button className="btn btn-ghost">Szukaj</button>
      </form>
    </div>
  );
}
