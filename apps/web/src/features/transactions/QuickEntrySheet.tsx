import { useQuery } from '@tanstack/react-query';
import { Mic } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { parseQuickEntry, type QuickEntry } from '@catetin/core';
import { Button, Sheet, cx } from '../../components/ui';
import { api } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useSession } from '../../lib/session';
import { useSpeech } from './useSpeech';

const TYPE_LABEL = { expense: 'Pengeluaran', income: 'Pemasukan', transfer: 'Transfer' } as const;

/** Free-text / voice entry: "makan siang 45rb gofood" -> prefilled transaction form. */
export function QuickEntrySheet({ open, voice, onClose, onParsed }: {
  open: boolean; voice: boolean; onClose(): void; onParsed(e: QuickEntry): void;
}) {
  const { space } = useSession();
  const [text, setText] = useState('');
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id), enabled: open });
  const speech = useSpeech(setText);
  useEffect(() => { if (open) { setText(''); if (voice && speech.supported) speech.start(); } /* eslint-disable-next-line */ }, [open, voice]);

  const parsed = useMemo(() => parseQuickEntry(text, cats.data?.categories ?? []), [text, cats.data]);
  const cat = cats.data?.categories.find((c) => c.id === parsed.categoryId);

  return (
    <Sheet open={open} onClose={() => { speech.stop(); onClose(); }} title={voice ? 'Bicara' : 'Ketik'}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (parsed.amount > 0) { speech.stop(); onParsed(parsed); } }}>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Ceritakan transaksimu</span>
          <textarea
            autoFocus={!voice} rows={3} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Mis. makan siang gofood 45rb · gaji 8jt · bensin 50.000"
            className="w-full rounded-xl border border-line px-3.5 py-3 text-[15px] outline-none focus:border-brand-600 focus:ring-3 focus:ring-brand-100"
          />
        </label>
        {voice && (
          speech.supported ? (
            <Button type="button" variant={speech.listening ? 'danger' : 'soft'} className="w-full" onClick={speech.listening ? speech.stop : speech.start}>
              <Mic size={18} aria-hidden /> {speech.listening ? 'Mendengarkan… ketuk untuk berhenti' : 'Ketuk lalu bicara'}
            </Button>
          ) : <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">Browser ini belum mendukung input suara. Ketik saja, atau coba Chrome/Edge.</p>
        )}
        {speech.error && <p role="alert" className="text-sm font-medium text-red-700">{speech.error}</p>}

        <div aria-label="Hasil baca" className={cx('rounded-2xl p-4', parsed.amount ? 'bg-brand-50' : 'bg-canvas')}>
          {parsed.amount ? (
            <>
              <p className="text-xs font-semibold text-muted">Terbaca sebagai</p>
              <p className="num text-2xl font-extrabold" data-testid="parsed-amount">{formatRupiah(parsed.amount)}</p>
              <p className="mt-1 text-sm font-semibold" data-testid="parsed-meta">{TYPE_LABEL[parsed.type]} · {cat ? `${cat.icon} ${cat.name}` : 'Kategori belum terbaca (pilih nanti)'}</p>
            </>
          ) : <p className="text-sm text-muted">Sebutkan nominalnya, mis. “25rb”, “2,5jt”, atau “50.000”.</p>}
        </div>
        <Button type="submit" className="w-full" disabled={parsed.amount <= 0}>Lanjut</Button>
      </form>
    </Sheet>
  );
}
