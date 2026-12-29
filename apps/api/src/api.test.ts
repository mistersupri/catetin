import { SimulatedTelegramClient } from './infrastructure/telegram/client.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildContainer, type Container } from './composition.js';
import { buildServer } from './http/server.js';
import type { Config } from './config.js';

const config: Config = {
  port: 0, host: '127.0.0.1', databaseFile: ':memory:', jwtSecret: 'test', corsOrigin: true,
  marketProvider: 'simulated', marketFallback: 'none', antamSellUrl: '', antamBuybackUrl: '', telegramBotToken: null, telegramBotUsername: '', telegramWebhookSecret: 'hook-secret', telegramProvider: 'off', authRateLimit: 1000,
  geminiApiKey: null, geminiModel: 'x', receiptProvider: 'none',
  googleClientId: null, googleClientSecret: null, publicApiUrl: 'http://localhost', webUrl: '', gmailProvider: 'none', gmailSyncMinutes: 0, encryptionKey: 'test', trustProxy: false,
};

let container: Container;
let server: FastifyInstance;
beforeEach(() => {
  container = buildContainer(config);
  server = buildServer(container, config);
});
afterEach(async () => {
  await server.close();
  container.close();
});

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await server.inject({
    method: method as 'GET', url, payload: payload as object,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: res.statusCode, body: res.body ? (JSON.parse(res.body) as any) : null };
}

async function signup(name: string) {
  const r = await call('POST', '/api/v1/auth/register', undefined, {
    name, email: `${name.toLowerCase()}@example.com`, password: 'password123',
  });
  expect(r.status).toBe(201);
  const token = r.body.token as string;
  const spaces = (await call('GET', '/api/v1/spaces', token)).body.spaces as any[];
  return { token, personal: spaces[0].id as string };
}

describe('auth', () => {
  it('registers, logs in, rejects bad credentials and duplicate email', async () => {
    await signup('Ani');
    expect((await call('POST', '/api/v1/auth/register', undefined, { name: 'Ani', email: 'ani@example.com', password: 'password123' })).status).toBe(409);
    expect((await call('POST', '/api/v1/auth/login', undefined, { email: 'ani@example.com', password: 'salah-salah' })).status).toBe(401);
    expect((await call('POST', '/api/v1/auth/login', undefined, { email: 'ani@example.com', password: 'password123' })).status).toBe(200);
    expect((await call('GET', '/api/v1/me')).status).toBe(401);
  });
  it('validates input', async () => {
    const r = await call('POST', '/api/v1/auth/register', undefined, { name: 'A', email: 'x', password: '1' });
    expect(r.status).toBe(400);
  });
});

describe('spaces & authorization', () => {
  it('isolates personal spaces and lets family members share one', async () => {
    const ani = await signup('Ani');
    const budi = await signup('Budi');
    expect((await call('GET', `/api/v1/spaces/${ani.personal}/wallets`, budi.token)).status).toBe(403);

    const created = await call('POST', '/api/v1/spaces', ani.token, { name: 'Keluarga Ani' });
    const familyId = created.body.space.id as string;
    const code = created.body.space.inviteCode as string;
    expect((await call('POST', '/api/v1/spaces/join', budi.token, { inviteCode: 'NOPE' })).status).toBe(404);
    expect((await call('POST', '/api/v1/spaces/join', budi.token, { inviteCode: code.toLowerCase() })).status).toBe(200);
    expect((await call('POST', '/api/v1/spaces/join', budi.token, { inviteCode: code })).status).toBe(409);

    const detail = await call('GET', `/api/v1/spaces/${familyId}`, budi.token);
    expect(detail.body.members).toHaveLength(2);
    expect((await call('GET', `/api/v1/spaces/${familyId}/wallets`, budi.token)).status).toBe(200);
    // a personal space cannot be joined via its code
    const personal = (await call('GET', `/api/v1/spaces/${ani.personal}`, ani.token)).body.space;
    expect((await call('POST', '/api/v1/spaces/join', budi.token, { inviteCode: personal.inviteCode })).status).toBe(403);

    // only the owner can remove others; members can leave
    const budiId = detail.body.members.find((m: any) => m.name === 'Budi').userId;
    expect((await call('DELETE', `/api/v1/spaces/${familyId}/members/${budiId}`, ani.token)).status).toBe(204);
    expect((await call('GET', `/api/v1/spaces/${familyId}/wallets`, budi.token)).status).toBe(403);
  });
});

describe('money flow', () => {
  it('tracks wallet balances, budgets and reports across family members', async () => {
    const ani = await signup('Ani');
    const budi = await signup('Budi');
    const fam = (await call('POST', '/api/v1/spaces', ani.token, { name: 'Keluarga' })).body.space;
    await call('POST', '/api/v1/spaces/join', budi.token, { inviteCode: fam.inviteCode });
    const base = `/api/v1/spaces/${fam.id}`;

    const wallets = (await call('GET', `${base}/wallets`, ani.token)).body.wallets as any[];
    const cash = wallets[0];
    const bank = (await call('POST', `${base}/wallets`, ani.token, { name: 'BCA', type: 'bank', initialBalance: 1_000_000 })).body.wallet;
    const cats = (await call('GET', `${base}/categories`, ani.token)).body.categories as any[];
    const food = cats.find((c) => c.name === 'Makan & Minum');
    const salary = cats.find((c) => c.name === 'Gaji');

    const tx = (token: string, body: object) => call('POST', `${base}/transactions`, token, body);
    expect((await tx(ani.token, { type: 'income', amount: 5_000_000, walletId: bank.id, categoryId: salary.id, date: '2026-12-01' })).status).toBe(201);
    expect((await tx(ani.token, { type: 'expense', amount: 200_000, walletId: bank.id, categoryId: food.id, date: '2026-12-02' })).status).toBe(201);
    expect((await tx(budi.token, { type: 'expense', amount: 150_000, walletId: cash.id, categoryId: food.id, date: '2026-12-03' })).status).toBe(201);
    expect((await tx(ani.token, { type: 'transfer', amount: 100_000, walletId: bank.id, toWalletId: cash.id, date: '2026-12-04' })).status).toBe(201);

    // validation
    expect((await tx(ani.token, { type: 'expense', amount: 1000, walletId: bank.id, categoryId: salary.id, date: '2026-12-04' })).status).toBe(400);
    expect((await tx(ani.token, { type: 'expense', amount: 0, walletId: bank.id, categoryId: food.id, date: '2026-12-04' })).status).toBe(400);
    expect((await tx(ani.token, { type: 'transfer', amount: 5, walletId: bank.id, toWalletId: bank.id, date: '2026-12-04' })).status).toBe(400);
    expect((await tx(ani.token, { type: 'expense', amount: 5, walletId: bank.id, categoryId: food.id, date: 'kemarin' })).status).toBe(400);

    const after = (await call('GET', `${base}/wallets`, ani.token)).body.wallets as any[];
    expect(after.find((w) => w.id === bank.id).balance).toBe(1_000_000 + 5_000_000 - 200_000 - 100_000);
    expect(after.find((w) => w.id === cash.id).balance).toBe(-150_000 + 100_000);
    expect((await call('DELETE', `${base}/wallets/${bank.id}`, ani.token)).status).toBe(409);

    // budget
    expect((await call('PUT', `${base}/budgets`, ani.token, { categoryId: food.id, amount: 300_000 })).status).toBe(200);
    await call('PUT', `${base}/budgets`, ani.token, { categoryId: food.id, amount: 400_000 }); // replaces
    expect((await call('PUT', `${base}/budgets`, ani.token, { categoryId: salary.id, amount: 1 })).status).toBe(400);
    const budgets = (await call('GET', `${base}/budgets?month=2026-12`, budi.token)).body;
    expect(budgets.items).toHaveLength(1);
    expect(budgets.items[0]).toMatchObject({ amount: 400_000, spent: 350_000, level: 'warning' });

    // report
    const rep = (await call('GET', `${base}/reports/monthly?month=2026-12`, ani.token)).body;
    expect(rep).toMatchObject({ income: 5_000_000, expense: 350_000, net: 4_650_000 });
    expect(rep.expenseByCategory[0]).toMatchObject({ name: 'Makan & Minum', amount: 350_000 });
    expect(rep.byMember.map((m: any) => [m.name, m.expense])).toEqual([['Ani', 200_000], ['Budi', 150_000]]);
    expect(rep.daily).toHaveLength(31);

    // list is enriched; delete works
    const list = (await call('GET', `${base}/transactions?month=2026-12`, ani.token)).body.transactions as any[];
    expect(list).toHaveLength(4);
    expect(list[0]).toMatchObject({ type: 'transfer', walletName: 'BCA', toWalletName: 'Tunai', createdByName: 'Ani' });
    expect((await call('DELETE', `${base}/transactions/${list[0].id}`, ani.token)).status).toBe(204);

    const dash = (await call('GET', `${base}/dashboard?month=2026-12`, ani.token)).body;
    expect(dash).toMatchObject({ totalBalance: 1_000_000 + 5_000_000 - 350_000, income: 5_000_000, expense: 350_000, memberCount: 2, todayExpense: 0 });
    const day = (await call('GET', `${base}/dashboard?month=2026-12&today=2026-12-03`, ani.token)).body;
    expect(day.todayExpense).toBe(150_000);
    expect(food.icon).toBe('utensils');
  });
});

describe('goals', () => {
  it('creates and funds a goal', async () => {
    const { token, personal } = await signup('Ani');
    const g = (await call('POST', `/api/v1/spaces/${personal}/goals`, token, { name: 'Dana Darurat', targetAmount: 10_000_000 })).body.goal;
    const r = await call('POST', `/api/v1/spaces/${personal}/goals/${g.id}/contribute`, token, { amount: 2_500_000 });
    expect(r.body.goal.savedAmount).toBe(2_500_000);
    expect((await call('POST', `/api/v1/spaces/${personal}/goals`, token, { name: '', targetAmount: 1 })).status).toBe(400);
  });
});

describe('budget wizard options', () => {
  it('carries leftovers, limits a budget to a period and suggests limits from history', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const wallet = (await call('GET', `${base}/wallets`, token)).body.wallets[0].id;
    const cats = (await call('GET', `${base}/categories`, token)).body.categories as any[];
    const food = cats.find((c) => c.type === 'expense');
    const spend = (date: string, amount: number) => call('POST', `${base}/transactions`, token, { type: 'expense', amount, walletId: wallet, categoryId: food.id, date });
    await spend('2026-09-10', 100_000); await spend('2026-10-10', 400_000); await spend('2026-11-10', 700_000); await spend('2026-12-05', 300_000);
    await call('POST', `${base}/transactions`, token, { type: 'income', amount: 6_000_000, walletId: wallet, date: '2026-11-01', categoryId: cats.find((c) => c.type === 'income').id });

    const s = (await call('GET', `${base}/budgets/suggest?categoryId=${food.id}&month=2026-12`, token)).body;
    expect(s).toEqual({ lastMonth: 700_000, average: 400_000, averageIncome: 2_000_000 });

    // carry: November left 300.000 of 1.000.000 -> December limit 1.300.000
    await call('PUT', `${base}/budgets`, token, { categoryId: food.id, amount: 1_000_000, rollover: 'carry', startMonth: '2026-10' });
    let b = (await call('GET', `${base}/budgets?month=2026-12`, token)).body;
    expect(b.items[0]).toMatchObject({ amount: 1_000_000, carried: 300_000, limit: 1_300_000, spent: 300_000, remaining: 1_000_000 });
    expect(b.totalBudget).toBe(1_300_000);
    // October is the first month: nothing carried in, but it is active
    expect((await call('GET', `${base}/budgets?month=2026-10`, token)).body.items[0]).toMatchObject({ carried: 0, limit: 1_000_000 });
    // September is before the start: no budget
    expect((await call('GET', `${base}/budgets?month=2026-09`, token)).body.items).toHaveLength(0);

    // overspend deducted when carry_net: 800.000 limit, November spent 700.000 -> carry +100.000; with 500.000 limit -> -200.000
    await call('PUT', `${base}/budgets`, token, { categoryId: food.id, amount: 500_000, rollover: 'carry_net', startMonth: '2026-10' });
    b = (await call('GET', `${base}/budgets?month=2026-12`, token)).body;
    expect(b.items[0]).toMatchObject({ carried: -200_000, limit: 300_000, remaining: 0 });

    // period: only until November
    await call('PUT', `${base}/budgets`, token, { categoryId: food.id, amount: 500_000, startMonth: '2026-10', endMonth: '2026-11' });
    expect((await call('GET', `${base}/budgets?month=2026-12`, token)).body.items).toHaveLength(0);
    expect((await call('GET', `${base}/budgets?month=2026-11`, token)).body.items).toHaveLength(1);
    expect((await call('PUT', `${base}/budgets`, token, { categoryId: food.id, amount: 1, startMonth: '2026-11', endMonth: '2026-10' })).status).toBe(400);
    expect((await call('PUT', `${base}/budgets`, token, { categoryId: food.id, amount: 1, rollover: 'bogus' })).status).toBe(400);
  });
});

describe('import and categorising', () => {
  it('imports rows idempotently, lists them as uncategorised and categorises them', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const wallet = (await call('GET', `${base}/wallets`, token)).body.wallets[0].id;
    const cats = (await call('GET', `${base}/categories`, token)).body.categories as any[];
    const rows = [
      { date: '2026-12-01', type: 'expense', amount: 25_000, note: 'Kopi' },
      { date: '2026-12-01', type: 'expense', amount: 25_000, note: 'Kopi' }, // a genuine second coffee
      { date: '2026-12-02', type: 'income', amount: 1_000_000, note: 'Transfer masuk' },
    ];
    expect((await call('POST', `${base}/transactions/import`, token, { walletId: wallet, rows })).body).toEqual({ added: 3, duplicates: 0 });
    expect((await call('POST', `${base}/transactions/import`, token, { walletId: wallet, rows })).body).toEqual({ added: 0, duplicates: 3 });

    const un = (await call('GET', `${base}/transactions/uncategorized`, token)).body;
    expect(un.count).toBe(3);
    expect(un.total).toBe(1_050_000);
    const expense = cats.find((c) => c.type === 'expense'), income = cats.find((c) => c.type === 'income');
    const coffee = un.items.find((t: any) => t.type === 'expense');
    expect((await call('PUT', `${base}/transactions/${coffee.id}/category`, token, { categoryId: income.id })).status).toBe(400); // wrong kind
    expect((await call('PUT', `${base}/transactions/${coffee.id}/category`, token, { categoryId: expense.id })).status).toBe(200);
    expect((await call('GET', `${base}/transactions/uncategorized`, token)).body.count).toBe(2);
    // balances include imported rows
    expect((await call('GET', `${base}/wallets`, token)).body.wallets[0].balance).toBe(1_000_000 - 50_000);

    expect((await call('POST', `${base}/transactions/import`, token, { walletId: wallet, rows: [] })).status).toBe(400);
    expect((await call('POST', `${base}/transactions/import`, token, { walletId: wallet, rows: [{ date: '2026-12-01', type: 'expense', amount: 0, note: '' }] })).status).toBe(400);
    const other = await signup('Budi');
    expect((await call('POST', `${base}/transactions/import`, other.token, { walletId: wallet, rows })).status).toBe(403);
  });
});

describe('import from statements', () => {
  it('imports per-row wallets, transfers and categories, and the same rows twice only once', async () => {
    const { token, personal } = await signup('Cici');
    const base = `/api/v1/spaces/${personal}`;
    const a = (await call('GET', `${base}/wallets`, token)).body.wallets[0].id as string;
    const b = (await call('POST', `${base}/wallets`, token, { name: 'Jago', type: 'bank', initialBalance: 0 })).body.wallet.id as string;
    const cats = (await call('GET', `${base}/categories`, token)).body.categories as any[];
    const food = cats.find((c) => c.type === 'expense'), salary = cats.find((c) => c.type === 'income');
    const rows = [
      { date: '2026-03-01', type: 'income', amount: 5_000_000, note: 'Gaji', walletId: a, categoryId: salary.id },
      { date: '2026-03-02', type: 'transfer', amount: 1_000_000, note: 'Ke Jago', walletId: a, toWalletId: b },
      { date: '2026-03-03', type: 'expense', amount: 20_000, note: 'Kopi', walletId: b, categoryId: food.id },
    ];
    expect((await call('POST', `${base}/transactions/import`, token, { rows })).body).toEqual({ added: 3, duplicates: 0 });
    // the same payment worded differently still counts once
    expect((await call('POST', `${base}/transactions/import`, token, { rows: rows.map((r) => ({ ...r, note: r.note + ' lagi' })) })).body).toEqual({ added: 0, duplicates: 3 });
    const wallets = (await call('GET', `${base}/wallets`, token)).body.wallets as any[];
    expect(wallets.find((w) => w.id === a).balance).toBe(4_000_000);
    expect(wallets.find((w) => w.id === b).balance).toBe(980_000);
    const list = (await call('GET', `${base}/transactions?walletId=${b}`, token)).body.transactions as any[];
    expect(list.map((t) => t.type).sort()).toEqual(['expense', 'transfer']);
    expect((await call('GET', `${base}/transactions/uncategorized`, token)).body.count).toBe(0);

    const bad = (r: object) => call('POST', `${base}/transactions/import`, token, { rows: [{ date: '2026-03-05', type: 'expense', amount: 1000, note: '', walletId: a, ...r }] });
    expect((await bad({ type: 'transfer', toWalletId: a })).status).toBe(400); // same wallet
    expect((await bad({ type: 'transfer' })).status).toBe(400); // no destination
    expect((await bad({ categoryId: salary.id })).status).toBe(400); // income category on an expense
    expect((await bad({ walletId: undefined })).status).toBe(400); // no wallet at all
    const other = await signup('Dodi');
    const foreign = (await call('GET', `/api/v1/spaces/${other.personal}/wallets`, other.token)).body.wallets[0].id;
    expect((await bad({ walletId: foreign })).status).toBe(400); // wallet of another space
  });

  it('creates a category once per name and kind', async () => {
    const { token, personal } = await signup('Eka');
    const base = `/api/v1/spaces/${personal}`;
    const r1 = await call('POST', `${base}/categories`, token, { name: '  Bensin  ', type: 'expense' });
    expect(r1.status).toBe(201);
    const r2 = await call('POST', `${base}/categories`, token, { name: 'bensin', type: 'expense' });
    expect(r2.body.category.id).toBe(r1.body.category.id);
    expect((await call('POST', `${base}/categories`, token, { name: 'Bensin', type: 'income' })).body.category.id).not.toBe(r1.body.category.id);
    expect((await call('POST', `${base}/categories`, token, { name: '', type: 'expense' })).status).toBe(400);
    expect(((await call('GET', `${base}/categories`, token)).body.categories as any[]).filter((c) => c.name === 'Bensin')).toHaveLength(2);
  });

  it('imports fund trades once, applies units and skips a sale without a purchase', async () => {
    const { token, personal } = await signup('Fani');
    const base = `/api/v1/spaces/${personal}`;
    const fund = { kind: 'mutual_fund', symbol: 'FUND CONTOH', name: 'Fund Contoh' };
    const trades = [
      { ...fund, side: 'buy', quantity: 1000.5, price: 1500, date: '2026-01-15' },
      { ...fund, side: 'sell', quantity: 500.25, price: 1510, date: '2026-02-20' },
      { kind: 'mutual_fund', symbol: 'DANA LAMA', name: 'Dana Lama', side: 'sell', quantity: 10, price: 1000, date: '2026-02-21' },
    ];
    const first = (await call('POST', `${base}/holdings/import`, token, { trades })).body;
    expect(first).toMatchObject({ added: 2, duplicates: 0 });
    expect(first.skipped).toHaveLength(1);
    expect(first.skipped[0]).toMatchObject({ name: 'Dana Lama', side: 'sell' });
    const again = (await call('POST', `${base}/holdings/import`, token, { trades })).body;
    expect(again).toMatchObject({ added: 0, duplicates: 2 });
    const pf = (await call('GET', `${base}/portfolio`, token)).body;
    expect(pf.holdings).toHaveLength(1);
    expect(pf.holdings[0]).toMatchObject({ symbol: 'FUND CONTOH', quantity: 500.25 });
    expect(pf.holdings[0].price).toBe(1510); // latest NAV from the statement, flagged manual
    expect((await call('POST', `${base}/holdings/import`, token, { trades: [] })).status).toBe(400);
    expect((await call('POST', `${base}/holdings/import`, token, { trades: [{ ...fund, kind: 'stock', side: 'buy', quantity: 1, price: 1, date: '2026-01-01' }] })).status).toBe(400);
  });
});

describe('exchange rates', () => {
  it('serves labelled rates without a login, and null when the source is down', async () => {
    const res = await server.inject({ method: 'GET', url: '/api/v1/market/fx' });
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.rates.source).toBe('simulated');
    expect(body.rates.idrPer.IDR).toBe(1);
    expect(body.rates.idrPer.SAR).toBeGreaterThan(1000);
    const c = buildContainer(config, { fx: { rates: async () => { throw new Error('down'); } } });
    const s = buildServer(c, config);
    expect(JSON.parse((await s.inject({ method: 'GET', url: '/api/v1/market/fx' })).body)).toEqual({ rates: null });
  });
});

describe('telegram bot', () => {
  it('links a chat with a one-time code and turns messages into inbox captures', async () => {
    const bot = new SimulatedTelegramClient('catetin_test_bot');
    const c = buildContainer({ ...config, telegramProvider: 'simulated' }, { telegram: bot });
    const s = buildServer(c, config);
    const hit = async (method: string, url: string, token?: string, payload?: unknown, headers: Record<string, string> = {}) => {
      const res = await s.inject({ method: method as 'GET', url, payload: payload as object, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
      return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
    };
    const reg = (await hit('POST', '/api/v1/auth/register', undefined, { name: 'Ani', email: 'ani@example.com', password: 'password123' })).body;
    const space = (await hit('GET', '/api/v1/spaces', reg.token)).body.spaces[0].id as string;
    const base = `/api/v1/spaces/${space}`;
    const hook = '/api/v1/telegram/webhook/hook-secret';
    const say = (update_id: number, text: string, chat = 555) => hit('POST', hook, undefined, { update_id, message: { message_id: update_id, date: Math.floor(Date.now() / 1000), chat: { id: chat, type: 'private' }, text } });

    expect((await hit('GET', `${base}/telegram`, reg.token)).body).toMatchObject({ available: true, botUsername: 'catetin_test_bot', linked: false });
    expect((await hit('POST', '/api/v1/telegram/webhook/wrong', undefined, { update_id: 1 })).status).toBe(404);
    expect((await hit('POST', hook, undefined, { update_id: 1 }, { 'x-telegram-bot-api-secret-token': 'wrong' })).status).toBe(404);

    // not linked yet: the bot explains and records nothing
    await say(1, 'kopi 18rb');
    expect(bot.sent.at(-1)!.text).toContain('belum terhubung');
    expect((await hit('GET', `${base}/captures?status=pending`, reg.token)).body.items ?? (await hit('GET', `${base}/captures?status=pending`, reg.token)).body.captures).toHaveLength(0);

    // wrong code, then the right code (works once)
    await say(2, '/start SALAHSAL');
    expect(bot.sent.at(-1)!.text).toContain('tidak ditemukan');
    const { code } = (await hit('POST', `${base}/telegram/code`, reg.token)).body;
    await say(3, `/start ${code}`);
    expect(bot.sent.at(-1)!.text).toContain('Terhubung');
    await say(4, `/start ${code}`, 999);
    expect(bot.sent.at(-1)!.text).toContain('tidak ditemukan');
    expect((await hit('GET', `${base}/telegram`, reg.token)).body.linked).toBe(true);

    // a message becomes a pending capture, once even if Telegram retries it
    await say(5, 'kopi 18rb');
    await say(5, 'kopi 18rb');
    expect(bot.sent.filter((m) => m.text.startsWith('Tercatat')).length).toBe(1);
    expect(bot.sent.at(-1)!.text).toContain('sudah pernah diproses');
    const list = await hit('GET', `${base}/captures?status=pending`, reg.token);
    const items = (list.body.items ?? list.body.captures) as any[];
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ source: 'telegram', type: 'expense', amount: 18_000 });
    await say(6, 'halo apa kabar');
    expect(bot.sent.at(-1)!.text).toContain('tidak terbaca');

    expect((await hit('DELETE', `${base}/telegram`, reg.token)).status).toBe(204);
    await say(7, 'bensin 50rb');
    expect(bot.sent.at(-1)!.text).toContain('belum terhubung');
    await s.close(); c.close();
  });

  it('is unavailable when the bot is not configured', async () => {
    const { token, personal } = await signup('Ani');
    expect((await call('GET', `/api/v1/spaces/${personal}/telegram`, token)).body).toMatchObject({ available: false, linked: false });
    expect((await call('POST', `/api/v1/spaces/${personal}/telegram/code`, token)).status).toBe(409);
  });
});

describe('reminders', () => {
  it('lists reminders and dated debts together, repeats monthly bills, and is private to members', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const today = (await call('GET', `${base}/reminders`, token)).body.today as string;
    const plus = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

    const bill = (await call('POST', `${base}/reminders`, token, { kind: 'tagihan', title: 'Listrik', amount: 450_000, dueDate: plus(2), repeat: 'monthly' })).body.reminder;
    await call('POST', `${base}/reminders`, token, { kind: 'lainnya', title: 'Pajak motor', dueDate: plus(30) });
    await call('POST', `${base}/reminders`, token, { kind: 'tagihan', title: 'Internet', dueDate: plus(-1) });
    await call('POST', `${base}/debts`, token, { kind: 'hutang', person: 'Budi', amount: 500_000, dueDate: plus(1) });
    await call('POST', `${base}/debts`, token, { kind: 'piutang', person: 'Sari', amount: 100_000 }); // no date: not a reminder

    const list = (await call('GET', `${base}/reminders`, token)).body;
    expect(list.items.map((i: any) => [i.title, i.status])).toEqual([
      ['Internet', 'overdue'], ['Bayar hutang ke Budi', 'soon'], ['Listrik', 'soon'], ['Pajak motor', 'later'],
    ]);
    expect(list.dueCount).toBe(3);

    // a repeating bill moves to next month instead of closing
    const done = (await call('POST', `${base}/reminders/${bill.id}/done`, token)).body.reminder;
    expect(done.doneAt).toBeNull();
    expect(done.dueDate > bill.dueDate).toBe(true);
    // a one-off reminder closes
    const internet = list.items.find((i: any) => i.title === 'Internet');
    await call('POST', `${base}/reminders/${internet.id}/done`, token);
    expect((await call('GET', `${base}/reminders`, token)).body.items.map((i: any) => i.title)).not.toContain('Internet');

    // a paid debt drops out
    const debt = list.items.find((i: any) => i.source === 'debt');
    await call('POST', `${base}/debts/${debt.id}/pay`, token, { amount: 500_000 });
    expect((await call('GET', `${base}/reminders`, token)).body.items.map((i: any) => i.title)).not.toContain('Bayar hutang ke Budi');

    expect((await call('POST', `${base}/reminders`, token, { kind: 'tagihan', title: '  ', dueDate: plus(1) })).status).toBe(400);
    expect((await call('POST', `${base}/reminders`, token, { kind: 'tagihan', title: 'x', dueDate: plus(1), remindDaysBefore: 99 })).status).toBe(400);
    const other = await signup('Budi');
    expect((await call('GET', `${base}/reminders`, other.token)).status).toBe(403);
    expect((await call('DELETE', `${base}/reminders/${bill.id}`, token)).status).toBe(204);
  });
});

describe('debt editing', () => {
  it('changes person, amount, deadline and reminder lead, keeps what was paid, and refuses nonsense', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const today = (await call('GET', `${base}/reminders`, token)).body.today as string;
    const plus = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const debt = (await call('POST', `${base}/debts`, token, { kind: 'hutang', person: 'Budi', amount: 500_000, dueDate: plus(10) })).body.debt;
    expect(debt.remindDaysBefore).toBe(3);
    // 10 days away with a 3-day lead: still "later"
    expect((await call('GET', `${base}/reminders`, token)).body.items[0].status).toBe('later');
    await call('POST', `${base}/debts/${debt.id}/pay`, token, { amount: 200_000 });

    const e = await call('PUT', `${base}/debts/${debt.id}`, token, { person: 'Pak Budi', amount: 600_000, dueDate: plus(5), remindDaysBefore: 7, note: 'motor' });
    expect(e.status).toBe(200);
    expect(e.body.debt).toMatchObject({ person: 'Pak Budi', amount: 600_000, paidAmount: 200_000, dueDate: plus(5), remindDaysBefore: 7, note: 'motor' });
    // now inside the 7-day lead
    expect((await call('GET', `${base}/reminders`, token)).body.items[0]).toMatchObject({ title: 'Bayar hutang ke Pak Budi', status: 'soon', amount: 400_000 });

    expect((await call('PUT', `${base}/debts/${debt.id}`, token, { amount: 100_000 })).status).toBe(409); // below what was paid
    expect((await call('PUT', `${base}/debts/${debt.id}`, token, { person: '  ' })).status).toBe(400);
    expect((await call('PUT', `${base}/debts/${debt.id}`, token, { remindDaysBefore: 99 })).status).toBe(400);
    // removing the deadline drops it from reminders
    await call('PUT', `${base}/debts/${debt.id}`, token, { dueDate: null });
    expect((await call('GET', `${base}/reminders`, token)).body.items).toEqual([]);
    const other = await signup('Citra');
    expect((await call('PUT', `${base}/debts/${debt.id}`, other.token, { person: 'x' })).status).toBe(403);
  });
});

describe('investments', () => {
  it('serves the instrument catalog and tracks bonds with a manual price', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const cat = (await call('GET', '/api/v1/market/instruments?kind=stock&q=bbca', token)).body.items;
    expect(cat[0]).toMatchObject({ symbol: 'BBCA', kind: 'stock' });
    expect((await call('GET', '/api/v1/market/instruments?kind=gold&q=', token)).status).toBe(400);
    const gold = (await call('GET', '/api/v1/market/gold', token)).body;
    expect(gold.antam).toBeNull(); // simulated mode never invents an Antam price
    expect(gold.global).toMatchObject({ source: 'simulated' });
    for (const kind of ['sbn', 'fr', 'bond']) {
      const r = await call('POST', `${base}/holdings`, token, { kind, symbol: kind === 'fr' ? 'FR0096' : kind === 'sbn' ? 'ORI026' : 'ABCD01', name: 'Seri', quantity: 10, price: 1_000_000, date: '2026-12-01' });
      expect(r.status).toBe(201);
      expect((await call('PUT', `${base}/holdings/${r.body.holding.id}/price`, token, { price: 1_010_000 })).status).toBe(200);
    }
    const pf = (await call('GET', `${base}/portfolio`, token)).body;
    expect(pf.holdings).toHaveLength(3);
    expect(pf.holdings.every((h: any) => h.priceSource === 'manual' && h.value === 10_100_000)).toBe(true);
  });

  it('buys, averages, sells and values holdings with market quotes', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const gold = (await call('POST', `${base}/holdings`, token, { kind: 'gold', quantity: 10, price: 2_000_000, date: '2026-12-01' })).body.holding;
    const same = (await call('POST', `${base}/holdings`, token, { kind: 'gold', quantity: 10, price: 2_200_000, date: '2026-12-02' })).body.holding;
    expect(same.id).toBe(gold.id);
    expect(same).toMatchObject({ quantity: 20, avgCost: 2_100_000 });

    await call('POST', `${base}/holdings`, token, { kind: 'stock', symbol: 'bbca', name: 'BCA', quantity: 100, price: 9000, date: '2026-12-01' });
    const fund = (await call('POST', `${base}/holdings`, token, { kind: 'mutual_fund', symbol: 'SCHRODER', name: 'Schroder Dana Prestasi', quantity: 1000, price: 1500, date: '2026-12-01' })).body.holding;
    expect((await call('PUT', `${base}/holdings/${fund.id}/price`, token, { price: 1650 })).body.holding.manualPrice).toBe(1650);
    expect((await call('PUT', `${base}/holdings/${gold.id}/price`, token, { price: 1650 })).status).toBe(409);

    expect((await call('POST', `${base}/holdings/${gold.id}/trades`, token, { side: 'sell', quantity: 25, price: 2_300_000, date: '2026-12-03' })).status).toBe(400);
    expect((await call('POST', `${base}/holdings/${gold.id}/trades`, token, { side: 'sell', quantity: 5, price: 2_300_000, date: '2026-12-03' })).body.holding.quantity).toBe(15);
    expect((await call('POST', `${base}/holdings/${gold.id}/trades`, token, { side: 'buy', quantity: 1, price: 2_300_000, date: '2026-12-03' })).body.holding.quantity).toBe(16);

    const pf = (await call('GET', `${base}/portfolio`, token)).body;
    expect(pf.holdings).toHaveLength(3);
    const stock = pf.holdings.find((h: any) => h.kind === 'stock');
    expect(stock).toMatchObject({ symbol: 'BBCA', priceSource: 'simulated' });
    expect(pf.holdings.find((h: any) => h.kind === 'mutual_fund')).toMatchObject({ value: 1_650_000, priceSource: 'manual', pnl: 150_000 });
    expect(pf.totalValue).toBe(pf.holdings.reduce((s: number, h: any) => s + h.value, 0));

    const detail = (await call('GET', `${base}/holdings/${gold.id}`, token)).body;
    expect(detail.trades).toHaveLength(4);
    expect((await call('DELETE', `${base}/holdings/${gold.id}`, token)).status).toBe(204);
  });

  it('serves market overview', async () => {
    const r = await call('GET', '/api/v1/market/overview');
    expect(r.body.gold).toMatchObject({ symbol: 'GOLD', source: 'simulated' });
    expect(r.body.stocks.length).toBeGreaterThan(3);
  });
});

describe('debts, idempotent transactions and streak', () => {
  it('tracks hutang/piutang with partial payments', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const a = (await call('POST', `${base}/debts`, token, { kind: 'piutang', person: 'Andi', amount: 100_000 })).body.debt;
    await call('POST', `${base}/debts`, token, { kind: 'hutang', person: 'Toko', amount: 50_000 });
    expect((await call('POST', `${base}/debts/${a.id}/pay`, token, { amount: 150_000 })).status).toBe(409);
    expect((await call('POST', `${base}/debts/${a.id}/pay`, token, { amount: 40_000 })).body.debt.paidAmount).toBe(40_000);
    const list = (await call('GET', `${base}/debts`, token)).body;
    expect(list).toMatchObject({ totalPiutang: 60_000, totalHutang: 50_000 });
    expect((await call('POST', `${base}/debts`, token, { kind: 'hutang', person: ' ', amount: 5 })).status).toBe(400);
    expect((await call('DELETE', `${base}/debts/${a.id}`, token)).status).toBe(204);
  });

  it('is idempotent for client ids and computes the streak', async () => {
    const { token, personal } = await signup('Ani');
    const base = `/api/v1/spaces/${personal}`;
    const wallet = (await call('GET', `${base}/wallets`, token)).body.wallets[0];
    const cat = (await call('GET', `${base}/categories`, token)).body.categories.find((c: any) => c.type === 'expense');
    const id = '11111111-1111-4111-8111-111111111111';
    const body = (date: string, withId = false) => ({ type: 'expense', amount: 1000, walletId: wallet.id, categoryId: cat.id, date, ...(withId ? { id } : {}) });
    expect((await call('POST', `${base}/transactions`, token, body('2026-12-06', true))).status).toBe(201);
    expect((await call('POST', `${base}/transactions`, token, body('2026-12-06', true))).status).toBe(201); // retry
    await call('POST', `${base}/transactions`, token, body('2026-12-07'));
    expect((await call('GET', `${base}/transactions`, token)).body.transactions).toHaveLength(2);
    const streak = async (today: string) => (await call('GET', `${base}/dashboard?month=2026-12&today=${today}`, token)).body.streak;
    expect(await streak('2026-12-07')).toBe(2);
    expect(await streak('2026-12-08')).toBe(2); // yesterday still counts
    expect(await streak('2026-12-09')).toBe(0);
  });
});

describe('receipt scan', () => {
  const img = { mimeType: 'image/jpeg', image: 'aGVsbG8=' };

  it('is unavailable without a scanner', async () => {
    const { token, personal } = await signup('Ani');
    expect((await call('GET', '/api/v1/receipts/status', token)).body.available).toBe(false);
    const r = await call('POST', `/api/v1/spaces/${personal}/receipts/scan`, token, img);
    expect(r.status).toBe(503);
  });

  it('turns a reading into a reviewable expense and rejects bad input', async () => {
    const c = buildContainer(config, {
      receipts: { scan: async () => ({ merchant: 'Alfamart', total: 42_300.4, date: '2999-01-01', categoryName: 'Belanja', source: 'gemini' as const }) },
    });
    const s = buildServer(c, config);
    const post = async (url: string, payload: unknown, token: string) =>
      s.inject({ method: 'POST', url, payload: payload as object, headers: { authorization: `Bearer ${token}` } });
    const reg = await s.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Budi', email: 'budi@example.com', password: 'password123' } });
    const token = JSON.parse(reg.body).token as string;
    const spaces = JSON.parse((await s.inject({ method: 'GET', url: '/api/v1/spaces', headers: { authorization: `Bearer ${token}` } })).body).spaces;
    const url = `/api/v1/spaces/${spaces[0].id}/receipts/scan`;
    const ok = JSON.parse((await post(url, img, token)).body).receipt;
    expect(ok).toMatchObject({ type: 'expense', amount: 42_300, note: 'Alfamart', source: 'gemini' });
    expect(ok.date).toBeUndefined(); // future dates are dropped
    expect(ok.categoryId).toBeTruthy();
    expect((await post(url, { mimeType: 'application/pdf', image: 'aGVsbG8=' }, token)).statusCode).toBe(400);
    const other = JSON.parse((await s.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Cici', email: 'cici@example.com', password: 'password123' } })).body).token as string;
    expect((await post(url, img, other)).statusCode).toBe(403);
    await s.close(); c.close();
  });

  it('refuses a receipt with no readable total', async () => {
    const c = buildContainer(config, { receipts: { scan: async () => ({ merchant: null, total: null, date: null, categoryName: null, source: 'gemini' as const }) } });
    const s = buildServer(c, config);
    const reg = await s.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Dedi', email: 'dedi@example.com', password: 'password123' } });
    const token = JSON.parse(reg.body).token as string;
    const spaces = JSON.parse((await s.inject({ method: 'GET', url: '/api/v1/spaces', headers: { authorization: `Bearer ${token}` } })).body).spaces;
    const r = await s.inject({ method: 'POST', url: `/api/v1/spaces/${spaces[0].id}/receipts/scan`, payload: img, headers: { authorization: `Bearer ${token}` } });
    expect(r.statusCode).toBe(400);
    await s.close(); c.close();
  });
});
