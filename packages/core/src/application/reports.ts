import { streakDays } from '../domain/quickEntry.js';
import { monthRange, daysInMonth } from '../domain/dates.js';
import { pct } from '../domain/money.js';
import type { Transaction } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';
import { budgetStatuses } from './budgets.js';
import { buildPortfolio } from './portfolio.js';
import { enrichTransactions } from './transactions.js';

const sum = (xs: Transaction[]) => xs.reduce((s, t) => s + t.amount, 0);
const addDays = (month: string) =>
  Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

export function reportUseCases(d: Deps) {
  return {
    async monthly(userId: string, spaceId: string, month: string) {
      await requireMember(d, spaceId, userId);
      const { from, to } = monthRange(month);
      const [txs, cats, members] = await Promise.all([
        d.transactions.list(spaceId, { from, to }),
        d.categories.listBySpace(spaceId),
        d.spaces.listMembers(spaceId),
      ]);
      const real = txs.filter((t) => t.type !== 'transfer');
      const expenses = real.filter((t) => t.type === 'expense');
      const incomes = real.filter((t) => t.type === 'income');
      const expense = sum(expenses);
      const income = sum(incomes);
      const catById = new Map(cats.map((c) => [c.id, c]));

      const group = (list: Transaction[]) => {
        const m = new Map<string, number>();
        for (const t of list) if (t.categoryId) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount);
        const total = sum(list);
        return [...m.entries()]
          .map(([id, amount]) => ({
            categoryId: id, name: catById.get(id)?.name ?? '?', icon: catById.get(id)?.icon ?? '📦',
            amount, share: pct(amount, total),
          }))
          .sort((a, b) => b.amount - a.amount);
      };

      const daily = addDays(month).map((date) => ({
        date,
        expense: sum(expenses.filter((t) => t.date === date)),
        income: sum(incomes.filter((t) => t.date === date)),
      }));

      const byMember = members
        .map((m) => ({
          userId: m.userId, name: m.name,
          expense: sum(expenses.filter((t) => t.createdBy === m.userId)),
          income: sum(incomes.filter((t) => t.createdBy === m.userId)),
        }))
        .sort((a, b) => b.expense - a.expense);

      return {
        month, income, expense, net: income - expense,
        expenseByCategory: group(expenses), incomeByCategory: group(incomes), daily, byMember,
      };
    },

    /** One call powering the dashboard. */
    async dashboard(userId: string, spaceId: string, month: string, today?: string) {
      const { space, member } = await requireMember(d, spaceId, userId);
      const { from, to } = monthRange(month);
      const [wallets, deltas, monthTxs, budgets, goals, portfolio, recent, members] = await Promise.all([
        d.wallets.listBySpace(spaceId),
        d.transactions.balanceDeltas(spaceId),
        d.transactions.list(spaceId, { from, to }),
        budgetStatuses(d, spaceId, month),
        d.goals.listBySpace(spaceId),
        buildPortfolio(d, spaceId),
        d.transactions.list(spaceId, { limit: 5 }),
        d.spaces.listMembers(spaceId),
      ]);
      const real = monthTxs.filter((t) => t.type !== 'transfer');
      const todayStr = today ?? d.clock.now().toISOString().slice(0, 10);
      const since = new Date(Date.parse(`${todayStr}T00:00:00Z`) - 400 * 86_400_000).toISOString().slice(0, 10);
      const mine = (await d.transactions.list(spaceId, { from: since })).filter((t) => t.createdBy === userId);
      const totalBalance = wallets.reduce((s, w) => s + w.initialBalance + (deltas[w.id] ?? 0), 0);
      const budgetTotal = budgets.reduce((s, b) => s + b.amount, 0);
      const budgetSpent = budgets.reduce((s, b) => s + b.spent, 0);
      return {
        space, role: member.role, memberCount: members.length, month, totalBalance,
        walletCount: wallets.length,
        income: sum(real.filter((t) => t.type === 'income')),
        expense: sum(real.filter((t) => t.type === 'expense')),
        budget: { total: budgetTotal, spent: budgetSpent, remaining: budgetTotal - budgetSpent, count: budgets.length,
          overCount: budgets.filter((b) => b.level === 'over').length },
        goals: goals.slice(0, 3),
        portfolio: { totalValue: portfolio.totalValue, totalPnl: portfolio.totalPnl, totalPnlPct: portfolio.totalPnlPct,
          count: portfolio.holdings.length },
        recent: await enrichTransactions(d, spaceId, recent),
        todayExpense: sum(real.filter((t) => t.type === 'expense' && t.date === todayStr)),
        netWorth: totalBalance + portfolio.totalValue,
        streak: streakDays(mine.map((t) => t.date), todayStr),
      };
    },
  };
}
