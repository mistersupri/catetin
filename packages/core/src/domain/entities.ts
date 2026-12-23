/** All money is stored as integer Rupiah. Quantities (grams, shares, units) are decimals. */

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}
export type PublicUser = Omit<User, 'passwordHash'>;

export type SpaceKind = 'personal' | 'family';
export interface Space {
  id: string;
  name: string;
  kind: SpaceKind;
  inviteCode: string;
  ownerId: string;
  createdAt: string;
}
export type MemberRole = 'owner' | 'member';
export interface Member {
  spaceId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
}
export interface MemberView extends Member {
  name: string;
  email: string;
}

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'other';
export interface Wallet {
  id: string;
  spaceId: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  createdAt: string;
}
export interface WalletView extends Wallet {
  balance: number;
}

export type CategoryType = 'expense' | 'income';
export interface Category {
  id: string;
  spaceId: string;
  name: string;
  type: CategoryType;
  icon: string;
}

export type TransactionType = 'expense' | 'income' | 'transfer';
export interface Transaction {
  id: string;
  spaceId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string;
  /** Local calendar date, `YYYY-MM-DD`. */
  date: string;
  createdBy: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  spaceId: string;
  categoryId: string;
  /** Monthly limit, repeats every month. */
  amount: number;
  /** What happens to the money left (or overspent) at the end of a month. */
  rollover: BudgetRollover;
  /** First month the limit applies (`YYYY-MM`); null for budgets made before this existed (always applies). */
  startMonth: string | null;
  /** Last month the limit applies; null means it repeats until removed. */
  endMonth: string | null;
}
/** `none`: starts fresh each month. `carry`: unused money is added next month. `carry_net`: unused is added and overspending is deducted. */
export type BudgetRollover = 'none' | 'carry' | 'carry_net';
export interface BudgetStatus extends Budget {
  /** Amount carried in from last month (negative when overspending is deducted). */
  carried: number;
  /** `amount + carried`: what can be spent this month. */
  limit: number;
  categoryName: string;
  categoryIcon: string;
  spent: number;
  remaining: number;
  /** 0..n (can exceed 1 when overspent). */
  ratio: number;
  level: 'ok' | 'warning' | 'over';
}

export interface Goal {
  id: string;
  spaceId: string;
  name: string;
  icon: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string | null;
  createdAt: string;
}

/** `bond`: corporate bond, `sbn`: retail government securities (ORI, SBR, ST, SR), `fr`: government bond series FR. */
export type AssetKind = 'gold' | 'stock' | 'mutual_fund' | 'bond' | 'sbn' | 'fr';
export interface Holding {
  id: string;
  spaceId: string;
  kind: AssetKind;
  /** Gold: `GOLD`; stocks: ticker such as `BBCA`; funds: free text id. */
  symbol: string;
  name: string;
  quantity: number;
  /** Average cost per unit in Rupiah. */
  avgCost: number;
  /** User-entered price/NAV used for mutual funds or when no live quote exists. */
  manualPrice: number | null;
  manualPriceAt: string | null;
  createdAt: string;
}
export interface HoldingTrade {
  id: string;
  holdingId: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  date: string;
  createdBy: string;
}

export type QuoteSource = 'yahoo' | 'antam' | 'simulated' | 'manual';
export interface Quote {
  kind: AssetKind;
  symbol: string;
  /** Rupiah per unit (gram / share / NAV unit). */
  price: number;
  /** Percentage change vs previous close, when known. */
  changePct: number | null;
  asOf: string;
  source: QuoteSource;
}

/** Antam gold bar prices (Rupiah per gram). `sell` is what you pay Antam, `buyback` is what Antam pays you. */
export interface AntamPrice {
  sell: number | null;
  buyback: number | null;
  asOf: string;
  source: 'antam';
}
/** World gold price (spot/futures) converted to Rupiah per gram. */
export interface GlobalGold {
  usdPerOunce: number;
  usdIdr: number;
  idrPerGram: number;
  changePct: number | null;
  asOf: string;
  source: 'yahoo' | 'simulated';
}

export interface HoldingView extends Holding {
  price: number;
  priceSource: QuoteSource;
  priceAsOf: string;
  changePct: number | null;
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number;
}
export interface Portfolio {
  holdings: HoldingView[];
  totalValue: number;
  totalCost: number;
  totalPnl: number;
  totalPnlPct: number;
}

export type DebtKind = 'hutang' | 'piutang';
/** `hutang`: money I owe someone. `piutang`: money someone owes me. */
export interface Debt {
  id: string;
  spaceId: string;
  kind: DebtKind;
  person: string;
  amount: number;
  paidAmount: number;
  dueDate: string | null;
  /** How many days before the due date the reminder turns "soon" and notifies. */
  remindDaysBefore: number;
  note: string;
  createdBy: string;
  createdAt: string;
}

export type CaptureSource = 'notification' | 'gmail' | 'telegram';
/** `duplicate`: the same payment was already captured from another source (see `duplicateOf`). */
export type CaptureStatus = 'pending' | 'accepted' | 'dismissed' | 'duplicate';

/** A payment noticed automatically (Android notification or Gmail) and waiting for the user to confirm. */
export interface Capture {
  id: string;
  spaceId: string;
  userId: string;
  source: CaptureSource;
  /** Id in the source (notification key, Gmail message id). Unique per space + source. */
  externalId: string;
  type: 'expense' | 'income';
  amount: number;
  merchant: string;
  note: string;
  categoryId: string | null;
  /** When the payment happened (ISO timestamp). */
  occurredAt: string;
  /** Bank/merchant reference number when one was found. */
  reference: string | null;
  status: CaptureStatus;
  duplicateOf: string | null;
  transactionId: string | null;
  createdAt: string;
}

export interface GmailConnection {
  userId: string;
  spaceId: string;
  email: string;
  /** Encrypted at rest; never leaves the server. */
  refreshTokenEnc: string;
  connectedAt: string;
  lastSyncAt: string | null;
}

export type ReminderKind = 'tagihan' | 'hutang' | 'piutang' | 'lainnya';
export type ReminderRepeat = 'none' | 'weekly' | 'monthly' | 'yearly';
/** A due-date reminder (bill, loan instalment, anything with a date). Debts with a due date are reminded automatically. */
export interface Reminder {
  id: string;
  spaceId: string;
  kind: ReminderKind;
  title: string;
  /** Optional amount in Rupiah. */
  amount: number | null;
  dueDate: string;
  repeat: ReminderRepeat;
  /** Starts counting as "soon" this many days before the due date. */
  remindDaysBefore: number;
  doneAt: string | null;
  createdBy: string;
  createdAt: string;
}
export type ReminderStatus = 'overdue' | 'today' | 'soon' | 'later';
export interface ReminderItem {
  /** `reminder:<id>` or `debt:<id>`. */
  key: string;
  source: 'reminder' | 'debt';
  id: string;
  kind: ReminderKind;
  title: string;
  amount: number | null;
  dueDate: string;
  /** Negative when overdue. */
  daysLeft: number;
  status: ReminderStatus;
  repeat: ReminderRepeat;
  remindDaysBefore: number;
}

/** A Telegram chat linked to a Catetin user and space, so messages to the bot land in that user's inbox. */
export interface TelegramLink { chatId: string; userId: string; spaceId: string; linkedAt: string }
