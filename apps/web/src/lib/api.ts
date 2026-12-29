import type {
  AntamPrice, AssetKind, FxRates, ImportRowInput, ImportTradeInput, BudgetRollover, ReminderItem, ReminderKind, ReminderRepeat, BudgetStatus, Category, GlobalGold, Instrument, Debt, DebtKind, Goal, HoldingTrade, HoldingView, MemberView, Portfolio, PublicUser, Quote,
  CaptureStatus, CaptureView, IngestResult, ScannedReceipt, Space, TransactionType, TransactionView, WalletType, WalletView,
} from '@catetin/core';

import { serverUrl } from './platform';

const base = () => serverUrl.get() + '/api/v1';
const TOKEN_KEY = 'catetin.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Tidak dapat terhubung ke server');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, (data as { message?: string }).message ?? 'Terjadi kesalahan');
  }
  return data as T;
}
const get = <T,>(p: string) => request<T>('GET', p);
const post = <T,>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
const put = <T,>(p: string, b: unknown) => request<T>('PUT', p, b);
const del = (p: string) => request<void>('DELETE', p);

export interface Dashboard {
  space: Space; role: 'owner' | 'member'; memberCount: number; month: string; totalBalance: number; netWorth: number;
  walletCount: number; income: number; expense: number;
  budget: { total: number; spent: number; remaining: number; count: number; overCount: number };
  goals: Goal[];
  portfolio: { totalValue: number; totalPnl: number; totalPnlPct: number; count: number };
  recent: TransactionView[];
  streak: number;
  todayExpense: number;
}
export interface MonthlyReport {
  month: string; income: number; expense: number; net: number;
  expenseByCategory: CategoryTotal[]; incomeByCategory: CategoryTotal[];
  daily: Array<{ date: string; expense: number; income: number }>;
  byMember: Array<{ userId: string; name: string; expense: number; income: number }>;
}
export interface CategoryTotal { categoryId: string; name: string; icon: string; amount: number; share: number }
export interface SpaceListItem extends Space { role: 'owner' | 'member'; memberCount: number }
export interface NotificationDraft {
  externalId: string; type: 'expense' | 'income'; amount: number; merchant: string; note?: string;
  categoryId?: string | null; occurredAt: string; reference?: string | null;
}
export type GmailStatus =
  | { available: boolean; readsWithAi: boolean; connected: false }
  | { available: boolean; readsWithAi: boolean; connected: true; email: string; spaceId: string; lastSyncAt: string | null };

export interface NewTransaction {
  type: TransactionType; amount: number; walletId: string; toWalletId?: string | null;
  categoryId?: string | null; note?: string; date: string; id?: string;
  /** Confirms an automatic capture (notification / Gmail) when saved. */
  captureId?: string;
}
export interface ReminderList { items: ReminderItem[]; dueCount: number; today: string }
export interface NewReminder { kind: ReminderKind; title: string; amount?: number | null; dueDate: string; repeat: ReminderRepeat; remindDaysBefore: number }
export interface GoldOverview { antam: AntamPrice | null; global: GlobalGold | null }
export interface MarketOverview { gold: Quote | null; stocks: Array<Quote & { name: string }> }

const s = (id: string) => `/spaces/${id}`;
export const api = {
  register: (b: { name: string; email: string; password: string }) =>
    post<{ token: string; user: PublicUser }>('/auth/register', b),
  login: (b: { email: string; password: string }) => post<{ token: string; user: PublicUser }>('/auth/login', b),
  me: () => get<{ user: PublicUser }>('/me'),

  spaces: () => get<{ spaces: SpaceListItem[] }>('/spaces'),
  createSpace: (name: string) => post<{ space: Space }>('/spaces', { name }),
  joinSpace: (inviteCode: string) => post<{ space: Space }>('/spaces/join', { inviteCode }),
  space: (id: string) => get<{ space: Space; role: 'owner' | 'member'; members: MemberView[] }>(s(id)),
  removeMember: (id: string, uid: string) => del(`${s(id)}/members/${uid}`),

  dashboard: (id: string, month: string, today: string) => get<Dashboard>(`${s(id)}/dashboard?month=${month}&today=${today}`),
  report: (id: string, month: string) => get<MonthlyReport>(`${s(id)}/reports/monthly?month=${month}`),

  wallets: (id: string) => get<{ wallets: WalletView[] }>(`${s(id)}/wallets`),
  createWallet: (id: string, b: { name: string; type: WalletType; initialBalance: number }) => post(`${s(id)}/wallets`, b),
  deleteWallet: (id: string, wid: string) => del(`${s(id)}/wallets/${wid}`),
  captures: (id: string, status: CaptureStatus) => get<{ captures: CaptureView[] }>(`${s(id)}/captures?status=${status}`),
  captureCounts: (id: string) => get<{ pending: number; duplicates: number }>(`${s(id)}/captures/counts`),
  ingestCaptures: (id: string, items: NotificationDraft[]) => post<IngestResult>(`${s(id)}/captures/batch`, { items }),
  dismissCapture: (id: string, cid: string) => post<void>(`${s(id)}/captures/${cid}/dismiss`),
  restoreCapture: (id: string, cid: string) => post<void>(`${s(id)}/captures/${cid}/restore`),
  telegramStatus: (id: string) => get<{ available: boolean; botUsername: string | null; linked: boolean }>(`${s(id)}/telegram`),
  telegramCode: (id: string) => post<{ code: string; botUsername: string; expiresAt: string }>(`${s(id)}/telegram/code`),
  telegramUnlink: (id: string) => del(`${s(id)}/telegram`),
  gmailStatus: () => get<GmailStatus>('/gmail/status'),
  gmailConnect: (spaceId: string) => post<{ url: string }>('/gmail/connect', { spaceId }),
  gmailSync: () => post<IngestResult & { fetched: number }>('/gmail/sync'),
  gmailDisconnect: () => del('/gmail'),
  receiptsAvailable: () => get<{ available: boolean }>('/receipts/status'),
  scanReceipt: (id: string, image: { mimeType: string; image: string }) => post<{ receipt: ScannedReceipt }>(`${s(id)}/receipts/scan`, image),
  uncategorized: (id: string) => get<{ count: number; total: number; items: TransactionView[] }>(`${s(id)}/transactions/uncategorized`),
  setCategory: (id: string, tid: string, categoryId: string) => put<{ ok: true }>(`${s(id)}/transactions/${tid}/category`, { categoryId }),
  fxRates: () => get<{ rates: FxRates | null }>('/market/fx'),
  importTrades: (id: string, b: { trades: ImportTradeInput[] }) => post<{ added: number; duplicates: number; skipped: Array<{ name: string; date: string; side: 'buy' | 'sell'; reason: string }> }>(`${s(id)}/holdings/import`, b),
  importRows: (id: string, b: { walletId?: string; rows: ImportRowInput[] }) => post<{ added: number; duplicates: number }>(`${s(id)}/transactions/import`, b),
  createCategory: (id: string, b: { name: string; type: 'income' | 'expense' }) => post<{ category: Category }>(`${s(id)}/categories`, b),
  categories: (id: string) => get<{ categories: Category[] }>(`${s(id)}/categories`),

  transactions: (id: string, q: { month?: string; type?: string; walletId?: string; limit?: number } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
    return get<{ transactions: TransactionView[] }>(`${s(id)}/transactions?${p}`);
  },
  createTransaction: (id: string, b: NewTransaction) => post(`${s(id)}/transactions`, b),
  deleteTransaction: (id: string, tid: string) => del(`${s(id)}/transactions/${tid}`),

  budgets: (id: string, month: string) =>
    get<{ items: BudgetStatus[]; totalBudget: number; totalSpent: number; remaining: number }>(`${s(id)}/budgets?month=${month}`),
  setBudget: (id: string, b: { categoryId: string; amount: number; rollover?: BudgetRollover; startMonth?: string | null; endMonth?: string | null }) => put(`${s(id)}/budgets`, b),
  budgetSuggest: (id: string, categoryId: string, month: string) => get<{ lastMonth: number; average: number; averageIncome: number }>(`${s(id)}/budgets/suggest?categoryId=${categoryId}&month=${month}`),
  deleteBudget: (id: string, bid: string) => del(`${s(id)}/budgets/${bid}`),

  goals: (id: string) => get<{ goals: Goal[] }>(`${s(id)}/goals`),
  createGoal: (id: string, b: { name: string; icon?: string; targetAmount: number; targetDate?: string | null }) => post(`${s(id)}/goals`, b),
  contribute: (id: string, gid: string, amount: number) => post(`${s(id)}/goals/${gid}/contribute`, { amount }),
  deleteGoal: (id: string, gid: string) => del(`${s(id)}/goals/${gid}`),

  debts: (id: string) => get<{ items: Debt[]; totalHutang: number; totalPiutang: number }>(`${s(id)}/debts`),
  createDebt: (id: string, b: { kind: DebtKind; person: string; amount: number; dueDate?: string | null; note?: string; remindDaysBefore?: number }) => post(`${s(id)}/debts`, b),
  editDebt: (id: string, did: string, b: { person?: string; amount?: number; dueDate?: string | null; note?: string; remindDaysBefore?: number }) => put<{ debt: Debt }>(`${s(id)}/debts/${did}`, b),
  payDebt: (id: string, did: string, amount: number) => post(`${s(id)}/debts/${did}/pay`, { amount }),
  deleteDebt: (id: string, did: string) => del(`${s(id)}/debts/${did}`),

  portfolio: (id: string) => get<Portfolio>(`${s(id)}/portfolio`),
  buyAsset: (id: string, b: { kind: string; symbol?: string; name?: string; quantity: number; price: number; date: string }) => post(`${s(id)}/holdings`, b),
  holding: (id: string, hid: string) => get<{ holding: HoldingView; trades: HoldingTrade[] }>(`${s(id)}/holdings/${hid}`),
  trade: (id: string, hid: string, b: { side: 'buy' | 'sell'; quantity: number; price: number; date: string }) => post(`${s(id)}/holdings/${hid}/trades`, b),
  setNav: (id: string, hid: string, price: number) => put(`${s(id)}/holdings/${hid}/price`, { price }),
  deleteHolding: (id: string, hid: string) => del(`${s(id)}/holdings/${hid}`),

  market: () => get<MarketOverview>('/market/overview'),
  reminders: (id: string) => get<ReminderList>(`${s(id)}/reminders`),
  createReminder: (id: string, b: NewReminder) => post<{ reminder: unknown }>(`${s(id)}/reminders`, b),
  doneReminder: (id: string, rid: string) => post<{ reminder: unknown }>(`${s(id)}/reminders/${rid}/done`, {}),
  deleteReminder: (id: string, rid: string) => del(`${s(id)}/reminders/${rid}`),
  gold: () => get<GoldOverview>('/market/gold'),
  instruments: (kind: AssetKind, q: string) => get<{ items: Instrument[] }>(`/market/instruments?kind=${kind}&q=${encodeURIComponent(q)}`),
  quote: (kind: 'gold' | 'stock', symbol: string) => get<{ quote: Quote | null }>(`/market/quote?kind=${kind}&symbol=${encodeURIComponent(symbol)}`),
};
