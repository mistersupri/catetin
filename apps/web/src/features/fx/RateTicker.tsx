import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';

const SHOWN = ['USD', 'SAR', 'CNY', 'KRW'];

/** Rupiah for one unit; small values keep decimals so 1 won is not shown as Rp12. */
export function formatRate(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 }).format(n);
}

/** A strip of current exchange rates. Tapping one opens the converter. Hidden when no rate source answers. */
export function RateTicker({ className = '' }: { className?: string }) {
  const q = useQuery({ queryKey: ['fx'], queryFn: api.fxRates, staleTime: 5 * 60_000, retry: 0 });
  const r = q.data?.rates;
  if (!r) return null;
  const pills = SHOWN.filter((c) => r.idrPer[c]).map((c) => ({ label: `${c}/IDR`, value: formatRate(r.idrPer[c]!), to: `/kurs?dari=${c}` }));
  if (r.btcIdr) pills.push({ label: 'BTC', value: new Intl.NumberFormat('id-ID').format(r.btcIdr), to: '/kurs?dari=USD' });
  return (
    <ul aria-label="Kurs terkini" data-testid="rate-ticker" className={`flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
      {pills.map((p) => (
        <li key={p.label} className="shrink-0">
          <Link to={p.to} className="flex items-baseline gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs outline-none ring-1 ring-white/15 backdrop-blur transition active:scale-95 focus-visible:ring-2 focus-visible:ring-white/70">
            <span className="font-medium text-white/70">{p.label}</span><span className="num font-bold text-white">Rp{p.value}</span>
          </Link>
        </li>
      ))}
      {r.source === 'simulated' && <li className="shrink-0 self-center text-[10px] font-semibold uppercase tracking-wide text-white/60">simulasi</li>}
    </ul>
  );
}
