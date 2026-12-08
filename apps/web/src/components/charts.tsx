import { formatRupiah, rupiahCompact } from '../lib/format';

/** Blue ramp + ink + greys: separable by lightness, stays inside the 2-color palette. */
export const CHART_COLORS = ['#1556d8', '#0e1a33', '#6c97ee', '#55657d', '#a9c2f5', '#9aa8bd'];

/** Accessible donut: segments carry titles, legend lives in the page. */
export function Donut({ slices, centerLabel, centerValue }: {
  slices: Array<{ label: string; value: number }>; centerLabel: string; centerValue: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" role="img" aria-label={`${centerLabel} ${centerValue}`} className="mx-auto size-44">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#f1f5fb" strokeWidth="18" />
      {total > 0 && slices.map((s, i) => {
        const len = (s.value / total) * c;
        const el = (
          <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth="18"
            strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)">
            <title>{`${s.label}: ${formatRupiah(s.value)}`}</title>
          </circle>
        );
        offset += len;
        return el;
      })}
      <text x="70" y="66" textAnchor="middle" className="fill-muted-foreground text-[9px] font-semibold">{centerLabel}</text>
      <text x="70" y="82" textAnchor="middle" className="fill-foreground text-[12px] font-extrabold">{centerValue}</text>
    </svg>
  );
}

/** Daily spending bars. */
export function DailyBars({ data }: { data: Array<{ date: string; expense: number; income: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.expense));
  const w = 300, h = 90, bw = w / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h + 16}`} role="img" aria-label="Pengeluaran harian" className="w-full">
      {data.map((d, i) => {
        const bh = (d.expense / max) * h;
        return (
          <rect key={d.date} x={i * bw + 1} y={h - bh} width={Math.max(1, bw - 2)} height={Math.max(bh, d.expense ? 2 : 0)} rx="2" fill="#1556d8" opacity={d.expense ? 1 : 0.12}>
            <title>{`${d.date}: ${formatRupiah(d.expense)}`}</title>
          </rect>
        );
      })}
      <line x1="0" x2={w} y1={h + 0.5} y2={h + 0.5} stroke="#e3e9f2" />
      <text x="0" y={h + 12} className="fill-muted-foreground text-[8px]">1</text>
      <text x={w / 2} y={h + 12} textAnchor="middle" className="fill-muted-foreground text-[8px]">{Math.ceil(data.length / 2)}</text>
      <text x={w} y={h + 12} textAnchor="end" className="fill-muted-foreground text-[8px]">{data.length}</text>
      <text x={w} y="8" textAnchor="end" className="fill-muted-foreground text-[8px]">maks {rupiahCompact(max)}</text>
    </svg>
  );
}
