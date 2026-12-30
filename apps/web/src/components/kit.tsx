import { Calculator as CalcIcon, ChevronLeft, ChevronRight, Eye, EyeOff, X, type LucideIcon } from 'lucide-react';
import { evalAmount } from '@catetin/core';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Sheet as SheetRoot, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { formatRupiah } from '../lib/format';
import { widgetChanged } from '../lib/homeWidget';

export { Button } from '@/components/ui/button';
export { Card } from '@/components/ui/card';
export { Input } from '@/components/ui/input';
export { Select };
export { cn as cx };

export function PageHeader({ title, subtitle, action, back }: { title: string; subtitle?: string; action?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-5">
      {back}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Rupiah input: shows thousands separators, reports an integer. `large` = the big "Rp0" amount style. */
const KEYS: Array<{ k: string; label: string; aria?: string; tone?: 'op' | 'ok' }> = [
  { k: 'C', label: 'C', aria: 'Hapus semua' }, { k: '÷', label: '÷', aria: 'Bagi', tone: 'op' }, { k: '×', label: '×', aria: 'Kali', tone: 'op' }, { k: '⌫', label: '⌫', aria: 'Hapus satu' },
  { k: '7', label: '7' }, { k: '8', label: '8' }, { k: '9', label: '9' }, { k: '−', label: '−', aria: 'Kurang', tone: 'op' },
  { k: '4', label: '4' }, { k: '5', label: '5' }, { k: '6', label: '6' }, { k: '+', label: '+', aria: 'Tambah', tone: 'op' },
  { k: '1', label: '1' }, { k: '2', label: '2' }, { k: '3', label: '3' }, { k: '=', label: '=', aria: 'Hitung', tone: 'op' },
  { k: '0', label: '0' }, { k: '00', label: '00' }, { k: '000', label: '000' }, { k: 'OK', label: 'OK', tone: 'ok' },
];

/** On-screen calculator for amounts: + − × ÷, quick zeros, and OK to use the result. */
function Keypad({ value, onDone }: { value: number; onDone(n: number | null): void }) {
  const [expr, setExpr] = useState(value ? String(value) : '');
  const result = evalAmount(expr);
  const press = (k: string) => {
    if (k === 'C') setExpr('');
    else if (k === '⌫') setExpr((e) => e.slice(0, -1));
    else if (k === '=') { if (result !== null) setExpr(String(result)); }
    else if (k === 'OK') onDone(result ?? (expr === '' ? 0 : null));
    else if ('+−×÷'.includes(k)) setExpr((e) => (e === '' ? e : /[+−×÷]$/.test(e) ? e.slice(0, -1) + k : e + k));
    else setExpr((e) => (e === '0' ? k.replace(/^0+/, '') : e + k));
  };
  const shown = expr.replace(/\d+/g, (n) => new Intl.NumberFormat('id-ID').format(Number(n)));
  return (
    <div className="mt-3 rounded-2xl bg-muted p-2.5" role="group" aria-label="Papan angka">
      <p className="num mb-2 min-h-6 truncate px-1.5 text-right text-sm text-muted-foreground" aria-live="polite" data-testid="calc-expression">{shown || 'Ketik angka'}{result !== null && /[+−×÷]/.test(expr) ? ` = ${new Intl.NumberFormat('id-ID').format(result)}` : ''}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {KEYS.map((x) => (
          <button
            key={x.k} type="button" aria-label={x.aria ?? x.label} onClick={() => press(x.k)}
            className={cn('min-h-11 rounded-xl text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-95', x.tone === 'ok' ? 'bg-primary text-primary-foreground' : x.tone === 'op' ? 'bg-secondary text-primary' : 'bg-background')}
          >{x.label}</button>
        ))}
      </div>
    </div>
  );
}

export function MoneyInput({ value, onChange, id, large, ...rest }: {
  value: number; onChange(n: number): void; id?: string; large?: boolean;
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange'>) {
  const text = value ? new Intl.NumberFormat('id-ID').format(value) : '';
  const parse = (s: string) => Number(s.replace(/\D/g, '')) || 0;
  const [pad, setPad] = useState(false);
  if (large) {
    return (
      <div>
        <div className="flex items-baseline gap-2 border-b border-input pb-2 focus-within:border-primary">
          <span className={cn('text-4xl font-extrabold', value ? 'text-foreground' : 'text-muted-foreground/50')} aria-hidden>Rp</span>
          <input
            {...rest} id={id} inputMode="none" autoComplete="off" value={text} placeholder="0"
            onChange={(e) => onChange(parse(e.target.value))} onFocus={(e) => { setPad(true); rest.onFocus?.(e); }} onClick={(e) => { setPad(true); rest.onClick?.(e); }}
            className="num w-full min-w-0 bg-transparent text-4xl font-extrabold outline-none placeholder:text-muted-foreground/50"
          />
          <button type="button" onClick={() => setPad((p) => !p)} aria-expanded={pad} aria-label="Kalkulator" className="grid size-9 shrink-0 place-items-center self-center rounded-full text-muted-foreground hover:bg-muted"><CalcIcon size={20} aria-hidden /></button>
        </div>
        {pad && <Keypad key={value} value={value} onDone={(n) => { if (n !== null) { onChange(n); setPad(false); } }} />}
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground" aria-hidden>Rp</span>
        <Input {...rest} id={id} inputMode="none" autoComplete="off" value={text} placeholder="0" onChange={(e) => onChange(parse(e.target.value))} onFocus={(e) => { setPad(true); rest.onFocus?.(e); }} onClick={(e) => { setPad(true); rest.onClick?.(e); }} className="num pl-10" />
      </div>
      {pad && <Keypad key={value} value={value} onDone={(n) => { if (n !== null) { onChange(n); setPad(false); } }} />}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: {
  value: T; options: Array<{ value: T; label: string }>; onChange(v: T): void; label: string; className?: string;
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as T)} className={className}>
      <TabsList aria-label={label}>
        {options.map((o) => <TabsTrigger key={o.value} value={o.value}>{o.label}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  return (
    <SheetRoot open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent title={title}>{children}</SheetContent>
    </SheetRoot>
  );
}

/** `marker` (0..1) draws a tick, e.g. where spending "should" be by today. */
export function ProgressBar({ ratio, level = 'ok', label, marker }: { ratio: number; level?: 'ok' | 'warning' | 'over'; label: string; marker?: number }) {
  const pct = Math.round(Math.min(100, Math.max(0, ratio * 100)));
  const bar = (
    <Progress
      value={pct} aria-label={label}
      indicatorClassName={cn(level === 'warning' && 'bg-amber-500', level === 'over' && 'bg-expense')}
    />
  );
  if (marker === undefined) return bar;
  return (
    <div className="relative" data-testid="pace-marker-wrap">
      {bar}
      <span aria-hidden data-testid="pace-marker" className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-foreground/70" style={{ left: `calc(${Math.min(100, Math.max(0, marker * 100))}% - 1px)` }} />
    </div>
  );
}

/** Circular progress with content in the middle (goal cards). */
export function Ring({ ratio, size = 76, stroke = 8, children, label }: { ratio: number; size?: number; stroke?: number; children?: ReactNode; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, Math.max(0, ratio));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" className="stroke-primary" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Lucide icon in a tinted rounded tile, the app's one icon treatment. */
export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-primary', className)} aria-hidden>
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-9 text-center">
      <IconTile icon={Icon} className="mb-3 size-16 rounded-2xl [&_svg]:size-7" />
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Loading placeholder shaped like the content it stands in for. */
export function Spinner({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">{error instanceof Error ? error.message : 'Terjadi kesalahan'}</p>;
}

export const Money = ({ value, tone, className }: { value: number; tone?: 'income' | 'expense' | 'auto'; className?: string }) => (
  <span className={cn('num', tone === 'income' && 'text-income', tone === 'expense' && 'text-expense', tone === 'auto' && (value >= 0 ? 'text-income' : 'text-expense'), className)}>
    {formatRupiah(value)}
  </span>
);

export function MonthNav({ label, onPrev, onNext, nextDisabled }: { label: string; onPrev(): void; onNext(): void; nextDisabled?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-muted p-1">
      <Button variant="ghost" size="icon" className="size-10 text-foreground" aria-label="Bulan sebelumnya" onClick={onPrev}><ChevronLeft /></Button>
      <span className="text-sm font-bold capitalize" aria-live="polite">{label}</span>
      <Button variant="ghost" size="icon" className="size-10 text-foreground" aria-label="Bulan berikutnya" disabled={nextDisabled} onClick={onNext}><ChevronRight /></Button>
    </div>
  );
}

/** Hide/show amounts, persisted: a privacy toggle for the hero number. */
export function usePrivacy() {
  const [hidden, setHidden] = useState(() => localStorage.getItem('catetin.hide') === '1');
  const toggle = () => setHidden((h) => { localStorage.setItem('catetin.hide', h ? '0' : '1'); queueMicrotask(widgetChanged); return !h; });
  return { hidden, toggle, Icon: hidden ? EyeOff : Eye };
}

/**
 * Names as tags: type a name and press Enter or comma and it becomes a chip; Backspace on an empty box removes the last one;
 * pasting "Andi, Budi" adds both. Text still being typed counts too (see `draft`), so nothing is lost when the form is submitted.
 */
export function TagInput({ id, tags, onTags, draft, onDraft, placeholder, max = 20 }: {
  id?: string; tags: string[]; onTags(t: string[]): void; draft: string; onDraft(v: string): void; placeholder?: string; max?: number;
}) {
  const box = useRef<HTMLInputElement>(null);
  const add = (raw: string[]) => {
    const next = [...tags];
    for (const r of raw.map((x) => x.trim().slice(0, 30)).filter(Boolean)) {
      if (next.length >= max) break;
      if (!next.some((t) => t.toLowerCase() === r.toLowerCase())) next.push(r);
    }
    onTags(next);
  };
  const change = (v: string) => {
    if (!/[,;\n]/.test(v)) { onDraft(v); return; }
    const parts = v.split(/[,;\n]/);
    const rest = parts.pop() ?? '';
    add(parts);
    onDraft(rest.trimStart());
  };
  const keydown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === 'Tab') && draft.trim()) { e.preventDefault(); add([draft]); onDraft(''); }
    else if (e.key === 'Enter') e.preventDefault(); // an empty Enter must not submit the form by accident
    else if (e.key === 'Backspace' && !draft && tags.length) onTags(tags.slice(0, -1));
  };
  return (
    <div
      onClick={() => box.current?.focus()}
      className="flex min-h-11 w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-input bg-background px-2.5 py-1.5 transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25"
      data-testid="tag-input"
    >
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3 pr-1 text-sm font-semibold text-secondary-foreground" data-testid="tag">
          {t}
          <button type="button" aria-label={`Hapus ${t}`} onClick={(e) => { e.stopPropagation(); onTags(tags.filter((x) => x !== t)); }} className="grid size-5 place-items-center rounded-full hover:bg-foreground/10"><X className="size-3.5" aria-hidden /></button>
        </span>
      ))}
      <input
        ref={box} id={id} value={draft} placeholder={tags.length ? '' : placeholder} maxLength={60}
        onChange={(e) => change(e.target.value)} onKeyDown={keydown}
        onBlur={() => { if (draft.trim()) { add([draft]); onDraft(''); } }}
        className="min-w-24 flex-1 bg-transparent py-1 text-[15px] outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}
