import { formatRupiah } from '@catetin/core';

export { formatRupiah };

const compactFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
/** 1.250.000 -> "Rp1,25jt" for tight spaces. */
export function rupiahCompact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}Rp${compactFmt.format(a / 1e9)}M`;
  if (a >= 1e6) return `${sign}Rp${compactFmt.format(a / 1e6)}jt`;
  if (a >= 1e3) return `${sign}Rp${compactFmt.format(a / 1e3)}rb`;
  return `${sign}Rp${a}`;
}

export const percent = (r: number, digits = 1) =>
  `${r >= 0 ? '+' : ''}${(r * 100).toFixed(digits).replace('.', ',')}%`;

export const quantityFmt = (q: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 }).format(q);

const pad = (n: number) => String(n).padStart(2, '0');
export const todayStr = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const currentMonth = (): string => todayStr().slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  if (date === todayStr()) return 'Hari ini';
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  if (date === `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`) return 'Kemarin';
  return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
}
export const timeAgo = (iso: string): string => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} mnt lalu`;
  if (mins < 1440) return `${Math.round(mins / 60)} jam lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};
export const parseMoney = (s: string): number => Number(s.replace(/\D/g, '')) || 0;
