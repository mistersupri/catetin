import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ChevronDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CURRENCIES, convertCurrency } from '@catetin/core';
import { Input, PageHeader, Sheet, Spinner, cx } from '../components/kit';
import { formatRate } from '../features/fx/RateTicker';
import { api } from '../lib/api';

const POPULAR = ['USD', 'SAR', 'EUR', 'SGD', 'MYR', 'JPY'];
const fmt = (n: number, code: string) => {
  const dec = CURRENCIES.find((c) => c.code === code)?.decimals ?? 2;
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
};
/** "1.5" and "1,5" both mean one and a half; extra dots are thousands separators. */
function parseAmount(s: string): number {
  const t = s.replace(/[^\d.,]/g, '');
  const lastComma = t.lastIndexOf(','), lastDot = t.lastIndexOf('.');
  const sep = Math.max(lastComma, lastDot);
  if (sep < 0) return Number(t) || 0;
  const whole = t.slice(0, sep).replace(/[.,]/g, ''), frac = t.slice(sep + 1);
  // "1.234" with three digits after one dot reads as a thousand
  if (t.split(/[.,]/).length === 2 && frac.length === 3 && lastDot === sep) return Number(whole + frac) || 0;
  return Number(`${whole}.${frac}`) || 0;
}

/** Shrinks a big number so it always fits on one line instead of being cut off. */
const fitSize = (text: string) => (text.length > 20 ? 'text-[22px]' : text.length > 17 ? 'text-[26px]' : text.length > 14 ? 'text-[31px]' : text.length > 11 ? 'text-[36px]' : 'text-[44px]');

const Flag = ({ code, dark }: { code: string; dark?: boolean }) => (
  <span aria-hidden className={cx('grid size-10 shrink-0 place-items-center rounded-full text-[11px] font-extrabold tracking-tight ring-2', dark ? 'bg-white/15 text-white ring-white/20' : 'bg-[#dbe8ff] text-[#0b2a6f] ring-white/80')}>{code}</span>
);

function CurrencyPicker({ open, onClose, value, onPick }: { open: boolean; onClose(): void; value: string; onPick(c: string): void }) {
  const [q, setQ] = useState('');
  const list = CURRENCIES.filter((c) => `${c.code} ${c.name}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Sheet open={open} onClose={() => { setQ(''); onClose(); }} title="Pilih mata uang">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Cari mata uang" placeholder="Cari, mis. SAR atau riyal" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
      </div>
      <ul role="listbox" aria-label="Mata uang" className="divide-y divide-border">
        {list.map((c) => (
          <li key={c.code} role="option" aria-selected={c.code === value}>
            <button onClick={() => { onPick(c.code); setQ(''); onClose(); }} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40', c.code === value && 'bg-secondary')}>
              <Flag code={c.code} />
              <span className="min-w-0 flex-1"><span className="block font-bold">{c.code}</span><span className="block truncate text-sm text-muted-foreground">{c.name}</span></span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Tidak ada yang cocok.</li>}
      </ul>
    </Sheet>
  );
}

/** Currency converter on mid-market rates. It converts numbers; it does not move money between wallets. */
export function ConverterPage() {
  const [params] = useSearchParams();
  const initial = (params.get('dari') ?? 'USD').toUpperCase();
  const [from, setFrom] = useState(CURRENCIES.some((c) => c.code === initial) ? initial : 'USD');
  const [to, setTo] = useState('IDR');
  const [text, setText] = useState('100');
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const q = useQuery({ queryKey: ['fx'], queryFn: api.fxRates, staleTime: 5 * 60_000 });
  const rates = q.data?.rates ?? null;
  const amount = parseAmount(text);
  const result = rates ? convertCurrency(amount, from, to, rates) : null;
  const unit = rates ? convertCurrency(1, from, to, rates) : null;
  const swap = () => { setFrom(to); setTo(from); if (result !== null) setText(String(Number(result.toFixed(CURRENCIES.find((c) => c.code === to)?.decimals ?? 2)))); };
  const updated = useMemo(() => (rates ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(rates.asOf)) : ''), [rates]);

  if (q.isLoading) return <Spinner />;
  if (!rates) {
    return (
      <div className="space-y-4">
        <PageHeader title="Konversi mata uang" />
        <div role="alert" className="rounded-3xl bg-warning/10 p-5 text-sm" data-testid="fx-unavailable">
          <p className="font-bold">Kurs belum bisa diambil</p>
          <p className="mt-1 text-muted-foreground">Server tidak bisa menjangkau sumber kurs saat ini. Tidak ada angka karangan yang ditampilkan. Coba lagi sebentar.</p>
          <button onClick={() => void q.refetch()} className="mt-3 rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground">Coba lagi</button>
        </div>
      </div>
    );
  }

  const chip = (code: string, dark: boolean, side: 'from' | 'to') => (
    <button onClick={() => setPicking(side)} aria-label={`${side === 'from' ? 'Mata uang asal' : 'Mata uang tujuan'}: ${code}. Ganti`} className={cx('flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-lg font-extrabold outline-none focus-visible:ring-3 focus-visible:ring-ring/50', dark ? 'text-white' : 'text-[#0b2a6f]')}>
      <Flag code={code} dark={dark} />{code}<ChevronDown className="size-4 opacity-70" aria-hidden />
    </button>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Konversi mata uang" subtitle="Hitung cepat dengan kurs terkini" />
      <section aria-label="Konversi" className="relative space-y-1">
        <div className="rounded-[2rem] bg-gradient-to-br from-[#cfe3ff] to-[#a9cbff] p-5 pb-9 text-[#0b2a6f] shadow-[0_12px_30px_-16px_rgba(21,86,216,.6)]">
          <p className="text-sm font-semibold opacity-70">Kamu punya</p>
          <div className="my-3 border-t border-dashed border-[#0b2a6f]/25" />
          {chip(from, false, 'from')}
          <div className="mt-3 flex items-baseline justify-end gap-2">
            <span className="text-2xl font-extrabold opacity-60">{from}</span>
            <input
              aria-label="Jumlah yang dikonversi" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-testid="fx-amount"
              className={cx('num w-full min-w-0 bg-transparent text-right font-extrabold leading-none tracking-tight outline-none placeholder:opacity-40', fitSize(text))}
              placeholder="0"
            />
          </div>
        </div>
        <button onClick={swap} aria-label="Tukar mata uang" data-testid="fx-swap" className="absolute left-1/2 top-1/2 z-10 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-background text-primary shadow-lg ring-8 ring-background outline-none transition active:rotate-180 focus-visible:ring-primary/40">
          <ArrowDownUp className="size-6" aria-hidden />
        </button>
        <div className="rounded-[2rem] bg-gradient-to-br from-[#0b1f4d] to-[#12347f] p-5 pt-9 text-white shadow-[0_12px_30px_-16px_rgba(11,31,77,.8)]">
          <p className="text-sm font-semibold text-white/60">Kamu terima</p>
          <div className="my-3 border-t border-dashed border-white/20" />
          {chip(to, true, 'to')}
          {(() => {
            const shown = result === null ? '–' : `${to === 'IDR' ? 'Rp ' : `${to} `}${fmt(result, to)}`;
            return <p className={cx('num mt-3 break-words text-right font-extrabold leading-tight tracking-tight', fitSize(shown))} data-testid="fx-result" aria-live="polite">{shown}</p>;
          })()}
        </div>
      </section>

      <dl className="divide-y divide-border rounded-3xl bg-card px-5 shadow-sm ring-1 ring-border" data-testid="fx-info">
        <div className="flex items-center justify-between gap-3 py-3.5"><dt className="text-muted-foreground">Kurs</dt><dd className="num text-right font-bold" data-testid="fx-rate">{unit === null ? '–' : `1 ${from} = ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: unit >= 100 ? 2 : 6 }).format(unit)} ${to}`}</dd></div>
        <div className="flex items-center justify-between gap-3 py-3.5"><dt className="text-muted-foreground">Diperbarui</dt><dd className="text-right font-semibold">{updated}</dd></div>
        <div className="flex items-center justify-between gap-3 py-3.5"><dt className="text-muted-foreground">Sumber</dt><dd className="text-right font-semibold" data-testid="fx-source">{rates.source === 'live' ? 'open.er-api.com' : 'Data simulasi, bukan kurs sebenarnya'}</dd></div>
      </dl>
      <p className="text-xs text-muted-foreground">Ini kurs tengah pasar. Bank dan money changer memakai kurs jual dan beli yang berbeda, jadi hasil nyata bisa sedikit lain.</p>

      <section aria-label="Kurs hari ini">
        <h2 className="mb-2 text-base font-bold">Kurs hari ini</h2>
        <ul className="grid grid-cols-2 gap-2.5">
          {POPULAR.filter((c) => rates.idrPer[c]).map((c) => (
            <li key={c}>
              <button onClick={() => { setFrom(c); setTo('IDR'); }} className="flex w-full items-center gap-2.5 rounded-2xl bg-card p-3 text-left shadow-sm ring-1 ring-border outline-none transition active:scale-[.98] focus-visible:ring-2 focus-visible:ring-ring" data-testid="fx-popular">
                <Flag code={c} />
                <span className="min-w-0"><span className="block text-sm font-bold">{c}</span><span className="num block truncate text-xs text-muted-foreground">Rp {formatRate(rates.idrPer[c]!)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <CurrencyPicker open={picking !== null} onClose={() => setPicking(null)} value={picking === 'to' ? to : from} onPick={(c) => (picking === 'to' ? setTo(c) : setFrom(c))} />
    </div>
  );
}
