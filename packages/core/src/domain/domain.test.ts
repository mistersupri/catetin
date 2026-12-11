import { describe, expect, it } from 'vitest';
import { applyBuy, applySell, summarizePortfolio, toHoldingView } from './portfolio.js';
import { budgetStatus } from './budget.js';
import { daysInMonth, monthRange } from './dates.js';
import { assertPositiveInt, formatRupiah } from './money.js';
import type { Category, Holding } from './entities.js';

describe('portfolio math', () => {
  it('averages cost on buy', () => {
    const r = applyBuy({ quantity: 10, avgCost: 1000 }, 10, 2000);
    expect(r).toEqual({ quantity: 20, avgCost: 1500 });
  });
  it('keeps avg cost on sell and rejects overselling', () => {
    expect(applySell({ quantity: 10, avgCost: 1000 }, 4)).toEqual({ quantity: 6, avgCost: 1000 });
    expect(() => applySell({ quantity: 1, avgCost: 1 }, 2)).toThrow();
  });
  it('computes pnl for holdings and totals', () => {
    const h: Holding = {
      id: 'h', spaceId: 's', kind: 'gold', symbol: 'GOLD', name: 'Emas', quantity: 10, avgCost: 1_000_000,
      manualPrice: null, manualPriceAt: null, createdAt: '',
    };
    const v = toHoldingView(h, { kind: 'gold', symbol: 'GOLD', price: 1_200_000, changePct: 0.01, asOf: '', source: 'yahoo' });
    expect(v.value).toBe(12_000_000);
    expect(v.pnl).toBe(2_000_000);
    expect(v.pnlPct).toBeCloseTo(0.2);
    expect(summarizePortfolio([v]).totalPnl).toBe(2_000_000);
  });
});

describe('budget status', () => {
  const cat: Category = { id: 'c', spaceId: 's', name: 'Makan', type: 'expense', icon: '🍜' };
  const b = { id: 'b', spaceId: 's', categoryId: 'c', amount: 1000 };
  it.each([
    [100, 'ok'],
    [800, 'warning'],
    [1001, 'over'],
  ])('spent %i is %s', (spent, level) => {
    expect(budgetStatus(b, cat, spent).level).toBe(level);
  });
});

describe('dates & money', () => {
  it('handles month ranges incl. leap years', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(daysInMonth('2028-02')).toBe(29);
    expect(() => monthRange('2026-13')).toThrow();
  });
  it('validates integer amounts and formats rupiah', () => {
    expect(() => assertPositiveInt(0)).toThrow();
    expect(() => assertPositiveInt(1.5)).toThrow();
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
  });
});

import { parseAmount, parseNotification, parseQuickEntry, streakDays } from './quickEntry.js';

describe('quick entry parser', () => {
  const cats = [
    { id: 'food', spaceId: 's', name: 'Makan & Minum', type: 'expense', icon: '' },
    { id: 'trans', spaceId: 's', name: 'Transportasi', type: 'expense', icon: '' },
    { id: 'sal', spaceId: 's', name: 'Gaji', type: 'income', icon: '' },
  ] as Category[];
  it.each([
    ['25rb', 25000], ['2,5jt', 2_500_000], ['1.500.000', 1_500_000], ['kopi 18k', 18000], ['beli 2 porsi', 0], ['gaji 5 juta', 5_000_000],
  ])('parses amount %s', (t, n) => expect(parseAmount(t)).toBe(n));
  it('detects type and category', () => {
    expect(parseQuickEntry('makan siang gofood 45rb', cats)).toMatchObject({ type: 'expense', amount: 45000, categoryId: 'food' });
    expect(parseQuickEntry('bensin 50.000', cats)).toMatchObject({ categoryId: 'trans', amount: 50000 });
    expect(parseQuickEntry('Gaji desember 8jt', cats)).toMatchObject({ type: 'income', categoryId: 'sal', amount: 8_000_000 });
    expect(parseQuickEntry('sesuatu 10rb', cats).categoryId).toBeNull();
  });
  it('computes streaks', () => {
    expect(streakDays(['2026-12-07', '2026-12-08', '2026-12-05'], '2026-12-08')).toBe(2);
    expect(streakDays(['2026-12-07'], '2026-12-08')).toBe(1);
    expect(streakDays(['2026-12-05'], '2026-12-08')).toBe(0);
  });
});

describe('notification parser', () => {
  const cats = [
    { id: 'food', spaceId: 's', name: 'Makan & Minum', type: 'expense', icon: 'x' },
    { id: 'sal', spaceId: 's', name: 'Gaji', type: 'income', icon: 'x' },
  ] as never[];
  it('reads payments and incoming transfers', () => {
    expect(parseNotification('GoPay', 'Pembayaran GoFood Rp45.000 berhasil', cats)).toMatchObject({ type: 'expense', amount: 45000, categoryId: 'food' });
    expect(parseNotification('BCA mobile', 'Transfer masuk Rp 1.250.000,00 dari BUDI', cats)).toMatchObject({ type: 'income', amount: 1_250_000 });
  });
  it('refuses ambiguous or amount-less notifications', () => {
    expect(parseNotification('Promo', 'Diskon sampai Rp50.000 untukmu', cats)).toBeNull();
    expect(parseNotification('Bank', 'Transfer masuk dan pembayaran Rp10.000', cats)).toBeNull();
    expect(parseNotification('Bank', 'Pembayaran berhasil', cats)).toBeNull();
  });
});
