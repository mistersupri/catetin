import { validation } from './errors.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function assertDate(d: string, field = 'Tanggal'): void {
  if (!DATE_RE.test(d) || Number.isNaN(Date.parse(d))) throw validation(`${field} tidak valid`);
}
export function assertMonth(m: string): void {
  if (!MONTH_RE.test(m)) throw validation('Bulan tidak valid (format YYYY-MM)');
}
export const monthOf = (date: string): string => date.slice(0, 7);

/** First and last calendar day (inclusive) for a `YYYY-MM` string. */
export function monthRange(month: string): { from: string; to: string } {
  assertMonth(month);
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}
export const daysInMonth = (month: string): number => Number(monthRange(month).to.slice(8));
