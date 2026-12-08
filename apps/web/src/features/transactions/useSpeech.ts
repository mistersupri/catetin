import { useCallback, useRef, useState } from 'react';

interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start(): void; stop(): void;
}
type Ctor = new () => Recognition;
const getCtor = (): Ctor | undefined => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Browser speech-to-text (Web Speech API, Indonesian). Unsupported browsers get `supported=false`. */
export function useSpeech(onText: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const supported = typeof window !== 'undefined' && !!getCtor();

  const start = useCallback(() => {
    const C = getCtor();
    if (!C) return;
    setError(null);
    const r = new C();
    r.lang = 'id-ID';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim());
    r.onerror = (e) => { setError(e.error === 'not-allowed' ? 'Izin mikrofon ditolak' : 'Suara tidak terbaca, coba lagi'); setListening(false); };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }, [onText]);
  const stop = useCallback(() => rec.current?.stop(), []);
  return { supported, listening, error, start, stop };
}
