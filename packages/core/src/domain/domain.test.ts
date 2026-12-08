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
