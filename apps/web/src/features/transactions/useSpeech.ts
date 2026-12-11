import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { useCallback, useRef, useState } from 'react';
import { isNative } from '../../lib/platform';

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
  const supported = isNative || (typeof window !== 'undefined' && !!getCtor());

  const startNative = useCallback(async () => {
    setError(null);
    try {
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== 'granted') { setError('Izin mikrofon ditolak'); return; }
      if (!(await SpeechRecognition.available()).available) { setError('Pengenalan suara tidak tersedia di perangkat ini'); return; }
      setListening(true);
      const r = await SpeechRecognition.start({ language: 'id-ID', maxResults: 1, partialResults: false, popup: false });
      const text = r.matches?.[0]?.trim();
      if (text) onText(text);
    } catch {
      setError('Suara tidak terbaca, coba lagi');
    } finally {
      setListening(false);
    }
  }, [onText]);

  const start = useCallback(() => {
    if (isNative) { void startNative(); return; }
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
  }, [onText, startNative]);
  const stop = useCallback(() => { if (isNative) void SpeechRecognition.stop().catch(() => {}); else rec.current?.stop(); }, []);
  return { supported, listening, error, start, stop };
}
