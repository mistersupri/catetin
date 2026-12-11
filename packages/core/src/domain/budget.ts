import type { Budget, BudgetStatus, Category } from './entities.js';

export function budgetStatus(b: Budget, category: Category, spent: number): BudgetStatus {
  const ratio = b.amount === 0 ? 0 : spent / b.amount;
  return {
    ...b,
    categoryName: category.name,
    categoryIcon: category.icon,
    spent,
    remaining: b.amount - spent,
    ratio,
    level: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok',
  };
}
