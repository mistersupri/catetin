import { notFound, validation } from '../domain/errors.js';
import { assertMonth, monthRange } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import { budgetActive, budgetStatus, carriedIn, previousMonth } from '../domain/budget.js';
import type { BudgetRollover } from '../domain/entities.js';
import { todayWib } from '../domain/reminders.js';
import type { BudgetStatus } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

export async function budgetStatuses(d: Deps, spaceId: string, month: string): Promise<BudgetStatus[]> {
  const { from, to } = monthRange(month);
  const prev = monthRange(previousMonth(month));
  const [allBudgets, cats, txs, prevTxs] = await Promise.all([
    d.budgets.listBySpace(spaceId),
    d.categories.listBySpace(spaceId),
    d.transactions.list(spaceId, { from, to, type: 'expense' }),
    d.transactions.list(spaceId, { from: prev.from, to: prev.to, type: 'expense' }),
  ]);
  const budgets = allBudgets.filter((b) => budgetActive(b, month));
  const prevSpent = new Map<string, number>();
  for (const t of prevTxs) if (t.categoryId) prevSpent.set(t.categoryId, (prevSpent.get(t.categoryId) ?? 0) + t.amount);
  const catById = new Map(cats.map((c) => [c.id, c]));
  const spent = new Map<string, number>();
  for (const t of txs) if (t.categoryId) spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amount);
  return budgets
    .flatMap((b) => {
      const c = catById.get(b.categoryId);
      return c ? [budgetStatus(b, c, spent.get(b.categoryId) ?? 0, carriedIn(b, month, prevSpent.get(b.categoryId) ?? 0))] : [];
    })
    .sort((a, b) => b.ratio - a.ratio);
}

export function budgetUseCases(d: Deps) {
  return {
    async list(userId: string, spaceId: string, month: string) {
      await requireMember(d, spaceId, userId);
      const items = await budgetStatuses(d, spaceId, month);
      const totalBudget = items.reduce((s, b) => s + b.limit, 0);
      const totalSpent = items.reduce((s, b) => s + b.spent, 0);
      return { items, totalBudget, totalSpent, remaining: totalBudget - totalSpent };
    },

    /** What the user usually spends in a category and earns overall, to suggest a limit (last month and a 3-month average). */
    async suggest(userId: string, spaceId: string, categoryId: string, month: string) {
      await requireMember(d, spaceId, userId);
      const m1 = previousMonth(month), m2 = previousMonth(m1), m3 = previousMonth(m2);
      const months = [m1, m2, m3];
      const from = monthRange(months[2]!).from, to = monthRange(months[0]!).to;
      const txs = await d.transactions.list(spaceId, { from, to });
      const sum = (m: string, f: (t: (typeof txs)[number]) => boolean) => txs.filter((t) => t.date.slice(0, 7) === m && f(t)).reduce((s, t) => s + t.amount, 0);
      const cat = (t: (typeof txs)[number]) => t.type === 'expense' && t.categoryId === categoryId;
      const inc = (t: (typeof txs)[number]) => t.type === 'income';
      const avg = (f: (t: (typeof txs)[number]) => boolean) => Math.round(months.reduce((s, m) => s + sum(m, f), 0) / 3);
      return { lastMonth: sum(months[0]!, cat), average: avg(cat), averageIncome: avg(inc) };
    },

    /** One monthly limit per category; setting again replaces it. */
    async set(userId: string, spaceId: string, input: { categoryId: string; amount: number; rollover?: BudgetRollover; startMonth?: string | null; endMonth?: string | null }) {
      await requireMember(d, spaceId, userId);
      assertPositiveInt(input.amount, 'Anggaran');
      const cat = await d.categories.findById(input.categoryId);
      if (!cat || cat.spaceId !== spaceId) throw validation('Kategori tidak valid');
      if (cat.type !== 'expense') throw validation('Anggaran hanya untuk kategori pengeluaran');
      const rollover = input.rollover ?? 'none';
      if (!['none', 'carry', 'carry_net'].includes(rollover)) throw validation('Pengaturan sisa anggaran tidak valid');
      for (const m of [input.startMonth, input.endMonth]) if (m) assertMonth(m);
      if (input.startMonth && input.endMonth && input.endMonth < input.startMonth) throw validation('Bulan selesai tidak boleh sebelum bulan mulai');
      const existing = (await d.budgets.listBySpace(spaceId)).find((b) => b.categoryId === cat.id);
      // without a start month a plain budget applies to every month; carrying over needs a known first month
      const startMonth = input.startMonth ?? existing?.startMonth ?? (rollover !== 'none' ? todayWib(d.clock.now()).slice(0, 7) : null);
      return d.budgets.upsert({ id: d.ids.next(), spaceId, categoryId: cat.id, amount: input.amount, rollover, startMonth, endMonth: input.endMonth ?? null });
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      const b = await d.budgets.findById(id);
      if (!b || b.spaceId !== spaceId) throw notFound('Anggaran tidak ditemukan');
      await d.budgets.delete(id);
    },
  };
}
