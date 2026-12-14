import type { Budget, BudgetStatus, Category } from './entities.js';

export function budgetStatus(b: Budget, category: Category, spent: number, carried = 0): BudgetStatus {
  const limit = Math.max(0, b.amount + carried);
  const ratio = limit === 0 ? (spent > 0 ? 1.01 : 0) : spent / limit;
  return {
    ...b,
    categoryName: category.name,
    categoryIcon: category.icon,
    carried,
    limit,
    spent,
    remaining: limit - spent,
    ratio,
    level: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok',
  };
}

/** Is the budget in force for `month` (`YYYY-MM`)? */
export const budgetActive = (b: Pick<Budget, 'startMonth' | 'endMonth'>, month: string): boolean =>
  (!b.startMonth || month >= b.startMonth) && (!b.endMonth || month <= b.endMonth);

/** Amount carried into a month from the previous one, by rollover mode. `prevSpent` is last month's spending in the category. */
export function carriedIn(b: Budget, month: string, prevSpent: number): number {
  if (b.rollover === 'none') return 0;
  const prev = previousMonth(month);
  if (!b.startMonth || prev < b.startMonth || !budgetActive(b, prev)) return 0;
  const left = b.amount - prevSpent;
  return b.rollover === 'carry' ? Math.max(0, left) : left;
}

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
