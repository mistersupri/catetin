import { X } from 'lucide-react';
import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { formatRupiah, parseMoney } from '../lib/format';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost' | 'danger'; size?: 'md' | 'sm' };
export function Button({ variant = 'primary', size = 'md', className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'md' ? 'min-h-11 px-5 text-[15px]' : 'min-h-9 px-3 text-sm',
        variant === 'primary' && 'bg-brand-700 text-white hover:bg-brand-800',
        variant === 'soft' && 'bg-brand-50 text-brand-800 hover:bg-brand-100',
        variant === 'ghost' && 'text-brand-800 hover:bg-brand-50',
        variant === 'danger' && 'bg-red-50 text-red-700 hover:bg-red-100',
        className,
      )}
    />
  );
}

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx('rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(16,40,36,0.04)]', className)}>{children}</div>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      {children(id)}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
const inputCls = 'min-h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] outline-none transition placeholder:text-muted/60 focus:border-brand-600 focus:ring-3 focus:ring-brand-100';
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, 'pr-8', p.className)} />;

/** Rupiah input: shows thousands separators, reports an integer. */
export function MoneyInput({ value, onChange, id, large, ...rest }: {
  value: number; onChange(n: number): void; id?: string; large?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <div className="relative">
      <span className={cx('pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted', large && 'text-lg')}>Rp</span>
      <input
        {...rest}
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={value ? new Intl.NumberFormat('id-ID').format(value) : ''}
        placeholder="0"
        onChange={(e) => onChange(parseMoney(e.target.value))}
        className={cx(inputCls, 'num pl-10', large && 'min-h-14 text-2xl font-extrabold')}
      />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: Array<{ value: T; label: string }>; onChange(v: T): void; label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-canvas p-1">
      {options.map((o) => (
        <button
          key={o.value} role="tab" aria-selected={value === o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('min-h-9 rounded-lg px-3 text-sm font-semibold transition', value === o.value ? 'bg-white text-brand-800 shadow-sm' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={title} className="sheet-enter relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white sm:rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button aria-label="Tutup" onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-canvas"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-6 pt-2">{children}</div>
      </div>
    </div>
  );
}

export function ProgressBar({ ratio, level = 'ok', label }: { ratio: number; level?: 'ok' | 'warning' | 'over'; label: string }) {
  const pct = Math.min(100, Math.max(0, ratio * 100));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-canvas">
      <div className={cx('h-full rounded-full transition-all', level === 'ok' && 'bg-brand-600', level === 'warning' && 'bg-amber-500', level === 'over' && 'bg-expense')} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid size-16 place-items-center rounded-2xl bg-brand-50 text-3xl" aria-hidden>{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Memuat…' }: { label?: string }) {
  return <div role="status" className="grid place-items-center py-16 text-sm text-muted">{label}</div>;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error instanceof Error ? error.message : 'Terjadi kesalahan'}</p>;
}

export const Money = ({ value, tone, className }: { value: number; tone?: 'income' | 'expense' | 'auto'; className?: string }) => (
  <span className={cx('num', tone === 'income' && 'text-income', tone === 'expense' && 'text-expense', tone === 'auto' && (value >= 0 ? 'text-income' : 'text-expense'), className)}>
    {formatRupiah(value)}
  </span>
);

export function MonthNav({ label, onPrev, onNext, nextDisabled }: { label: string; onPrev(): void; onNext(): void; nextDisabled?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-white px-1 py-1 ring-1 ring-line">
      <button aria-label="Bulan sebelumnya" onClick={onPrev} className="grid size-9 place-items-center rounded-lg hover:bg-canvas">‹</button>
      <span className="text-sm font-bold capitalize" aria-live="polite">{label}</span>
      <button aria-label="Bulan berikutnya" disabled={nextDisabled} onClick={onNext} className="grid size-9 place-items-center rounded-lg hover:bg-canvas disabled:opacity-30">›</button>
    </div>
  );
}

export function useMonth(initial: string) {
  const [month, setMonth] = useState(initial);
  return [month, setMonth] as const;
}
