import { describe, expect, it } from 'vitest';
import { applyBuy, applySell, summarizePortfolio, toHoldingView } from './portfolio.js';
import { budgetStatus } from './budget.js';
import { daysInMonth, monthRange } from './dates.js';
import { assertPositiveInt, formatRupiah } from './money.js';
import type { Budget, Category, Holding } from './entities.js';
import { budgetActive, carriedIn } from './budget.js';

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
  const b: Budget = { id: 'b', spaceId: 's', categoryId: 'c', amount: 1000, rollover: 'none', startMonth: null, endMonth: null };
  it.each([
    [100, 'ok'],
    [800, 'warning'],
    [1001, 'over'],
  ])('spent %i is %s', (spent, level) => {
    expect(budgetStatus(b, cat, spent).level).toBe(level);
  });
});

describe('budget rollover and period', () => {
  const base: Budget = { id: 'b', spaceId: 's', categoryId: 'c', amount: 1000, rollover: 'carry', startMonth: '2026-10', endMonth: null };
  const cat: Category = { id: 'c', spaceId: 's', name: 'Makan', type: 'expense', icon: 'utensils' };
  it('carries only what was left, or also the overspend, from last month', () => {
    expect(carriedIn(base, '2026-12', 400)).toBe(600);
    expect(carriedIn(base, '2026-12', 1500)).toBe(0);
    expect(carriedIn({ ...base, rollover: 'carry_net' }, '2026-12', 1500)).toBe(-500);
    expect(carriedIn({ ...base, rollover: 'none' }, '2026-12', 400)).toBe(0);
  });
  it('does not carry from before the budget existed, across the year end, or outside its period', () => {
    expect(carriedIn(base, '2026-10', 0)).toBe(0); // September had no budget
    expect(carriedIn({ ...base, startMonth: '2025-12' }, '2026-01', 100)).toBe(900);
    expect(carriedIn({ ...base, startMonth: '2026-10', endMonth: '2026-10' }, '2026-12', 0)).toBe(0);
    expect(budgetActive({ startMonth: '2026-10', endMonth: '2026-11' }, '2026-12')).toBe(false);
    expect(budgetActive({ startMonth: null, endMonth: null }, '2020-01')).toBe(true);
  });
  it('shows the carried amount in the limit and never lets the limit go below zero', () => {
    const s = budgetStatus(base, cat, 300, 600);
    expect([s.limit, s.remaining]).toEqual([1600, 1300]);
    expect(budgetStatus(base, cat, 0, -5000).limit).toBe(0);
    expect(budgetStatus(base, cat, 10, -5000).level).toBe('over');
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
  it('does not treat "terima kasih" as incoming money', () => {
    expect(parseNotification('Gojek', 'Terima kasih! Pembayaran GoFood Rp45.000 berhasil', cats)).toMatchObject({ type: 'expense', amount: 45000 });
    expect(parseNotification('DANA', 'Kamu menerima Rp20.000 dari Sari', cats)).toMatchObject({ type: 'income' });
  });
  it('refuses ambiguous or amount-less notifications', () => {
    expect(parseNotification('Promo', 'Diskon sampai Rp50.000 untukmu', cats)).toBeNull();
    expect(parseNotification('Bank', 'Transfer masuk dan pembayaran Rp10.000', cats)).toBeNull();
    expect(parseNotification('Bank', 'Pembayaran berhasil', cats)).toBeNull();
    // the balance line is not the payment
    expect(parseNotification('Livin', 'Pembayaran QRIS Rp 25.000 berhasil. Saldo Rp 5.000.000', cats)).toMatchObject({ type: 'expense', amount: 25000 });
    expect(parseNotification('Jenius', 'Transfer berhasil. IDR 150.000 ke Andi', cats)).toMatchObject({ type: 'expense', amount: 150000 });
  });
});

import { extractReference, isSamePayment, findOriginal } from './dedupe.js';

describe('duplicate detection', () => {
  const base = { type: 'expense' as const, amount: 45000, merchant: 'GoPay', reference: null };
  const t = (min: number) => new Date(Date.UTC(2026, 11, 14, 5, min)).toISOString();

  it('matches a notification and an e-mail within minutes', () => {
    expect(isSamePayment({ ...base, source: 'notification', occurredAt: t(0) }, { ...base, merchant: 'Gojek', source: 'gmail', occurredAt: t(9) })).toBe(true);
  });
  it('needs a shared merchant when the e-mail is hours late', () => {
    const n = { ...base, source: 'notification' as const, merchant: 'Gojek GoFood', occurredAt: t(0) };
    expect(isSamePayment(n, { ...base, source: 'gmail', merchant: 'Gojek', occurredAt: t(180) })).toBe(true);
    expect(isSamePayment(n, { ...base, source: 'gmail', merchant: 'Tokopedia', occurredAt: t(180) })).toBe(false);
    expect(isSamePayment(n, { ...base, source: 'gmail', merchant: 'Gojek', occurredAt: t(60 * 8) })).toBe(false);
  });
  it('never merges different amounts or types', () => {
    const n = { ...base, source: 'notification' as const, occurredAt: t(0) };
    expect(isSamePayment(n, { ...base, source: 'gmail', amount: 45001, occurredAt: t(1) })).toBe(false);
    expect(isSamePayment(n, { ...base, source: 'gmail', type: 'income', occurredAt: t(1) })).toBe(false);
  });
  it('keeps two identical payments from the same source apart, unless the reference is equal', () => {
    const a = { ...base, source: 'notification' as const, occurredAt: t(0) };
    expect(isSamePayment(a, { ...a, occurredAt: t(2) })).toBe(false);
    expect(isSamePayment({ ...a, reference: 'INV123456' }, { ...a, reference: 'inv-123456', occurredAt: t(2) })).toBe(true);
  });
  it('reference numbers decide even when times are far apart or differ', () => {
    const a = { ...base, source: 'notification' as const, occurredAt: t(0), reference: 'INV123456' };
    expect(isSamePayment(a, { ...base, source: 'gmail', occurredAt: t(600), reference: 'INV123456' })).toBe(true);
    expect(isSamePayment(a, { ...base, source: 'gmail', occurredAt: t(1), reference: 'INV999999' })).toBe(false);
  });
  it('reads reference numbers from text', () => {
    expect(extractReference('Pembayaran berhasil. No. Referensi: 8841209933 Rp45.000')).toBe('8841209933');
    expect(extractReference('Invoice INV/20261214/XVIII/123456 lunas')).toBe('INV20261214XVIII123456');
    expect(extractReference('Terima kasih sudah belanja')).toBeNull();
  });
  it('picks the earliest canonical capture as the original', () => {
    const mk = (id: string, status: 'pending' | 'duplicate', createdAt: string) => ({ ...base, id, status, createdAt, source: 'notification' as const, occurredAt: t(0) });
    const found = findOriginal({ ...base, source: 'gmail', occurredAt: t(2) }, [mk('late', 'pending', '2026-12-14T05:02:00Z'), mk('dup', 'duplicate', '2026-12-14T05:00:00Z'), mk('first', 'pending', '2026-12-14T05:01:00Z')]);
    expect(found?.id).toBe('first');
  });
});

import { daysBetween, nextDueDate, reminderStatus, todayWib } from './reminders.js';

describe('reminders', () => {
  it('computes the next due date, clamping to month end', () => {
    expect(nextDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(nextDueDate('2028-01-31', 'monthly')).toBe('2028-02-29');
    expect(nextDueDate('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(nextDueDate('2028-02-29', 'yearly')).toBe('2029-02-28');
    expect(nextDueDate('2026-12-28', 'weekly')).toBe('2027-01-04');
    expect(nextDueDate('2026-12-15', 'none')).toBe('2026-12-15');
  });
  it('counts days and classifies urgency', () => {
    expect(daysBetween('2026-12-14', '2026-12-17')).toBe(3);
    expect(daysBetween('2026-12-14', '2026-12-10')).toBe(-4);
    expect(reminderStatus(-1, 3)).toBe('overdue');
    expect(reminderStatus(0, 3)).toBe('today');
    expect(reminderStatus(3, 3)).toBe('soon');
    expect(reminderStatus(4, 3)).toBe('later');
  });
  it('uses the Indonesian calendar day for today', () => {
    expect(todayWib(new Date('2026-12-14T20:00:00Z'))).toBe('2026-12-15'); // 03:00 WIB next day
    expect(todayWib(new Date('2026-12-14T10:00:00Z'))).toBe('2026-12-14');
  });
});

import { evalAmount } from './calc.js';
describe('keypad calculator', () => {
  it('evaluates with precedence and rounds to whole Rupiah', () => {
    expect(evalAmount('12500+3000×2')).toBe(18500);
    expect(evalAmount('100000-25000')).toBe(75000);
    expect(evalAmount('90000÷3')).toBe(30000);
    expect(evalAmount('10000÷3')).toBe(3333);
    expect(evalAmount('2+3*4-1')).toBe(13);
  });
  it('rejects incomplete, zero-divide and non-positive expressions', () => {
    for (const bad of ['', '12+', '+5', '5÷0', '5-5', '5-9', '1..2', 'abc']) expect(evalAmount(bad)).toBeNull();
  });
});

import { guessMapping, parseMoney, parseCsv, parseDate, rowsToDrafts, stableHash } from './csvImport.js';
describe('csv import', () => {
  it('parses quoted CSV with different separators', () => {
    expect(parseCsv('a;b;c\n1;"x;y";3\n')).toEqual([['a', 'b', 'c'], ['1', 'x;y', '3']]);
    expect(parseCsv('﻿Tanggal,Ket\r\n05/12/2026,"Beli ""kopi"""\r\n')).toEqual([['Tanggal', 'Ket'], ['05/12/2026', 'Beli "kopi"']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('reads Indonesian and ISO dates, rejects impossible ones', () => {
    expect(parseDate('2026-12-05')).toBe('2026-12-05');
    expect(parseDate('05/12/2026')).toBe('2026-12-05');
    expect(parseDate('5-12-26')).toBe('2026-12-05');
    expect(parseDate('5 Des 2026')).toBe('2026-12-05');
    expect(parseDate('2026-12-05 13:45:00')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('hari ini')).toBeNull();
  });
  it('reads amounts in common bank formats', () => {
    expect(parseMoney('1.250.000,00')).toBe(1_250_000);
    expect(parseMoney('1,250,000.00')).toBe(1_250_000);
    expect(parseMoney('Rp 50.000')).toBe(50_000);
    expect(parseMoney('-50000')).toBe(-50_000);
    expect(parseMoney('(75.000)')).toBe(-75_000);
    expect(parseMoney('50.000 DB')).toBe(-50_000);
    expect(parseMoney('50.000 CR')).toBe(50_000);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });
  it('maps signed and split layouts to drafts and counts skipped rows', () => {
    const signed = parseCsv('Tanggal,Keterangan,Jumlah\n05/12/2026,Kopi,-25000\n06/12/2026,Gaji,5000000\nrusak,x,1\n07/12/2026,Nol,0');
    const m = guessMapping(signed[0]!);
    expect(m).toMatchObject({ amountMode: 'signed', amount: 2, description: 1, date: 0 });
    expect(rowsToDrafts(signed.slice(1), m)).toEqual({ skipped: 2, drafts: [
      { date: '2026-12-05', type: 'expense', amount: 25_000, note: 'Kopi' }, { date: '2026-12-06', type: 'income', amount: 5_000_000, note: 'Gaji' } ] });
    const split = parseCsv('Tgl;Uraian;Debit;Kredit\n05/12/2026;Listrik;450.000,00;0,00\n06/12/2026;Transfer;0,00;1.000.000,00');
    const sm = guessMapping(split[0]!);
    expect(sm.amountMode).toBe('split');
    expect(rowsToDrafts(split.slice(1), sm).drafts.map((d) => [d.type, d.amount])).toEqual([['expense', 450_000], ['income', 1_000_000]]);
    expect(rowsToDrafts(signed.slice(1, 2), { ...m, positiveIsExpense: true }).drafts[0]!.type).toBe('income');
  });
  it('hashes the same input the same way', () => {
    expect(stableHash('a|b')).toBe(stableHash('a|b'));
    expect(stableHash('a|b')).not.toBe(stableHash('a|c'));
  });
});

import { nextPayday, safeToSpend } from './safeToSpend.js';
import type { ReminderItem } from './entities.js';

describe('safe to spend', () => {
  it('finds the next payday after today and clamps short months', () => {
    expect(nextPayday('2026-12-14', 25)).toBe('2026-12-25');
    expect(nextPayday('2026-12-25', 25)).toBe('2027-01-25'); // payday itself plans for the next one
    expect(nextPayday('2026-12-30', 5)).toBe('2027-01-05');
    expect(nextPayday('2027-02-10', 31)).toBe('2027-02-28');
    expect(nextPayday('2026-01-31', 31)).toBe('2026-02-28');
  });

  it('sets aside bills and debts due before payday, not receivables or later ones', () => {
    const item = (o: Partial<ReminderItem>): ReminderItem => ({ key: 'k', source: 'reminder', id: 'i', kind: 'tagihan', title: 't', amount: 0, dueDate: '2026-12-20', daysLeft: 6, status: 'soon', repeat: 'none', remindDaysBefore: 3, ...o });
    const r = safeToSpend(5_000_000, [
      item({ amount: 450_000 }),
      item({ kind: 'hutang', amount: 500_000, dueDate: '2026-12-10', daysLeft: -4, status: 'overdue' }),
      item({ kind: 'piutang', amount: 900_000 }),
      item({ amount: 300_000, dueDate: '2027-01-02' }),
      item({ amount: null }),
    ], '2026-12-14', '2026-12-25');
    expect(r).toMatchObject({ reserved: 950_000, reservedCount: 2, safe: 4_050_000, daysLeft: 11, perDay: 368_181 });
    expect(safeToSpend(100_000, [item({ amount: 450_000 })], '2026-12-14', '2026-12-25')).toMatchObject({ safe: 0, perDay: 0 });
  });
});
