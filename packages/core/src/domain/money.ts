import { validation } from './errors.js';

export function assertPositiveInt(n: unknown, field = 'Nominal'): asserts n is number {
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) {
    throw validation(`${field} harus bilangan bulat lebih dari 0`);
  }
}

export function assertPositive(n: unknown, field: string): asserts n is number {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) {
    throw validation(`${field} harus lebih dari 0`);
  }
}

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});
export const formatRupiah = (n: number): string => rupiah.format(Math.round(n)).replace(/ /g, ' ');

export const pct = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole);
