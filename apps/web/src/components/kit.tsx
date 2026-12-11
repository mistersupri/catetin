import { ChevronLeft, ChevronRight, Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Progress } from '@/components/ui/progress';
import { Sheet as SheetRoot, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { formatRupiah } from '../lib/format';

export { Button } from '@/components/ui/button';
export { Card } from '@/components/ui/card';
export { Input } from '@/components/ui/input';
export { NativeSelect as Select } from '@/components/ui/native-select';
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
export function MoneyInput({ value, onChange, id, large, ...rest }: {
  value: number; onChange(n: number): void; id?: string; large?: boolean;
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange'>) {
  const text = value ? new Intl.NumberFormat('id-ID').format(value) : '';
  const parse = (s: string) => Number(s.replace(/\D/g, '')) || 0;
  if (large) {
    return (
      <div className="flex items-baseline gap-2 border-b border-input pb-2 focus-within:border-primary">
        <span className={cn('text-4xl font-extrabold', value ? 'text-foreground' : 'text-muted-foreground/50')} aria-hidden>Rp</span>
        <input
          {...rest} id={id} inputMode="numeric" autoComplete="off" value={text} placeholder="0"
          onChange={(e) => onChange(parse(e.target.value))}
          className="num w-full min-w-0 bg-transparent text-4xl font-extrabold outline-none placeholder:text-muted-foreground/50"
        />
      </div>
    );
  }
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground" aria-hidden>Rp</span>
      <Input {...rest} id={id} inputMode="numeric" autoComplete="off" value={text} placeholder="0" onChange={(e) => onChange(parse(e.target.value))} className="num pl-10" />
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

export function ProgressBar({ ratio, level = 'ok', label }: { ratio: number; level?: 'ok' | 'warning' | 'over'; label: string }) {
  const pct = Math.round(Math.min(100, Math.max(0, ratio * 100)));
  return (
    <Progress
      value={pct} aria-label={label}
      indicatorClassName={cn(level === 'warning' && 'bg-amber-500', level === 'over' && 'bg-expense')}
    />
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
  const toggle = () => setHidden((h) => { localStorage.setItem('catetin.hide', h ? '0' : '1'); return !h; });
  return { hidden, toggle, Icon: hidden ? EyeOff : Eye };
}
