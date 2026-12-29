import type { Deps } from './ports.js';
import { authUseCases } from './auth.js';
import { budgetUseCases } from './budgets.js';
import { captureUseCases } from './captures.js';
import { debtUseCases } from './debts.js';
import { reminderUseCases } from './reminders.js';
import { telegramUseCases } from './telegram.js';
import { gmailUseCases } from './gmail.js';
import { goalUseCases } from './goals.js';
import { marketUseCases } from './market.js';
import { fxUseCases } from './fx.js';
import { portfolioUseCases } from './portfolio.js';
import { receiptUseCases } from './receipts.js';
import { reportUseCases } from './reports.js';
import { spaceUseCases } from './spaces.js';
import { transactionUseCases } from './transactions.js';
import { walletUseCases } from './wallets.js';

/** Application facade: the only thing delivery layers (HTTP, CLI, ...) depend on. */
export function createApplication(deps: Deps) {
  return {
    auth: authUseCases(deps),
    spaces: spaceUseCases(deps),
    wallets: walletUseCases(deps),
    transactions: transactionUseCases(deps),
    budgets: budgetUseCases(deps),
    captures: captureUseCases(deps),
    gmail: gmailUseCases(deps),
    goals: goalUseCases(deps),
    debts: debtUseCases(deps),
    reminders: reminderUseCases(deps),
    telegram: telegramUseCases(deps),
    portfolio: portfolioUseCases(deps),
    market: marketUseCases(deps),
    fx: fxUseCases(deps),
    receipts: receiptUseCases(deps),
    reports: reportUseCases(deps),
  };
}
export type Application = ReturnType<typeof createApplication>;
