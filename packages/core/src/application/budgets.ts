import { notFound, validation } from '../domain/errors.js';
import { monthRange } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import { budgetStatus } from '../domain/budget.js';
import type { BudgetStatus } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

export async function budgetStatuses(d: Deps, spaceId: string, month: string): Promise<BudgetStatus[]> {
  const { from, to } = monthRange(month);
  const [budgets, cats, txs] = await Promise.all([
    d.budgets.listBySpace(spaceId),
    d.categories.listBySpace(spaceId),
    d.transactions.list(spaceId, { from, to, type: 'expense' }),
  ]);
  const catById = new Map(cats.map((c) => [c.id, c]));
  const spent = new Map<string, number>();
  for (const t of txs) if (t.categoryId) spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amount);
  return budgets
    .flatMap((b) => {
      const c = catById.get(b.categoryId);
      return c ? [budgetStatus(b, c, spent.get(b.categoryId) ?? 0)] : [];
    })
    .sort((a, b) => b.ratio - a.ratio);
}

export function budgetUseCases(d: Deps) {
  return {
    async list(userId: string, spaceId: string, month: string) {
      await requireMember(d, spaceId, userId);
      const items = await budgetStatuses(d, spaceId, month);
      const totalBudget = items.reduce((s, b) => s + b.amount, 0);
      const totalSpent = items.reduce((s, b) => s + b.spent, 0);
      return { items, totalBudget, totalSpent, remaining: totalBudget - totalSpent };
    },

    /** One recurring monthly limit per category; setting again replaces it. */
    async set(userId: string, spaceId: string, input: { categoryId: string; amount: number }) {
      await requireMember(d, spaceId, userId);
      assertPositiveInt(input.amount, 'Anggaran');
      const cat = await d.categories.findById(input.categoryId);
      if (!cat || cat.spaceId !== spaceId) throw validation('Kategori tidak valid');
      if (cat.type !== 'expense') throw validation('Anggaran hanya untuk kategori pengeluaran');
      return d.budgets.upsert({ id: d.ids.next(), spaceId, categoryId: cat.id, amount: input.amount });
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      const b = await d.budgets.findById(id);
      if (!b || b.spaceId !== spaceId) throw notFound('Anggaran tidak ditemukan');
      await d.budgets.delete(id);
    },
  };
}
