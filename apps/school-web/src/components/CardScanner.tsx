import { Camera, CameraOff, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type CardScan, parseCardScan } from '../domain/idcard';
import { Button, Input } from './ui';

// BarcodeDetector is not in TypeScript's DOM types yet; it exists in Chrome/Edge (Android, desktop) but not
// in Firefox or iOS Safari, where the typed / handheld-scanner input below still works.
interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
type DetectorCtor = new (options: { formats: string[] }) => Detector;
const BarcodeDetectorCtor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

/**
 * Reads Nurtura cards: a handheld scanner (it types the code and presses Enter), the code typed by hand,
 * or the device camera where the browser supports it. Calls `onScan` once per distinct card.
 */
export function CardScanner({ onScan, label = 'Scan or type a card ID' }: { onScan: (scan: CardScan, raw: string) => void; label?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = (raw: string) => {
    const scan = parseCardScan(raw);
    if (!scan) {
      setError('That is not a Nurtura card. Try again, or type the student ID (e.g. BPS-7KQ2M9X).');
      return;
    }
    setError(null);
    onScan(scan, raw);
  };

  return (
    <div className="space-y-2">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) accept(text);
          setText('');
          inputRef.current?.focus();
        }}
      >
        <label className="sr-only" htmlFor="card-scan">{label}</label>
        <div className="relative min-w-52 flex-1">
          <ScanLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input ref={inputRef} id="card-scan" value={text} onChange={(event) => setText(event.target.value)} placeholder={label} autoComplete="off" className="pl-9" />
        </div>
        <Button type="submit" variant="secondary" disabled={!text.trim()}>Check</Button>
        {BarcodeDetectorCtor && (
          <Button type="button" variant="secondary" onClick={() => setCamera((previous) => !previous)} aria-pressed={camera}>
            {camera ? <CameraOff className="size-4" aria-hidden /> : <Camera className="size-4" aria-hidden />} {camera ? 'Stop camera' : 'Use camera'}
          </Button>
        )}
      </form>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {camera && BarcodeDetectorCtor && <CameraReader Detector={BarcodeDetectorCtor} onRead={accept} onError={(message) => { setError(message); setCamera(false); }} />}
    </div>
  );
}

function CameraReader({ Detector, onRead, onError }: { Detector: DetectorCtor; onRead: (raw: string) => void; onError: (message: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Latest callbacks without restarting the camera on every render.
  const ref = useRef({ onRead, onError });
  ref.current = { onRead, onError };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let last = '';
    let lastAt = 0;
    const detector = new Detector({ formats: ['qr_code'] });
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((mediaStream) => {
        stream = mediaStream;
        const videoElement = videoRef.current;
        if (!videoElement) return;
        videoElement.srcObject = mediaStream;
        void videoElement.play();
        timer = setInterval(async () => {
          if (videoElement.readyState < 2) return;
          const found = (await detector.detect(videoElement).catch(() => []))[0]?.rawValue;
          // The same card stays in view for a while: report it once, then again only after 3 seconds.
          if (found && (found !== last || Date.now() - lastAt > 3000)) {
            last = found;
            lastAt = Date.now();
            ref.current.onRead(found);
          }
        }, 300);
      })
      .catch(() => ref.current.onError('The camera could not be opened. Check the browser’s camera permission, or use a handheld scanner.'));
    if (!navigator.mediaDevices) ref.current.onError('This browser cannot use the camera here. Use a handheld scanner or type the ID.');
    return () => {
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [Detector]);

  return <video ref={videoRef} muted playsInline className="aspect-video w-full max-w-sm rounded-lg bg-black" aria-label="Camera view for scanning cards" />;
}
