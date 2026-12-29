import cors from '@fastify/cors';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { z, ZodError } from 'zod';
import { DomainError, type ErrorCode, type TelegramUpdate } from '@catetin/core';
import type { Config } from '../config.js';
import type { Container } from '../composition.js';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, UNAVAILABLE: 503,
};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal tidak valid');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Bulan tidak valid');
const money = z.number().int();
const currentMonth = () => new Date().toISOString().slice(0, 7);
const id = z.object({ id: z.string().min(1) });
const sid = z.object({ sid: z.string().min(1) });

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

export function buildServer(c: Container, config: Pick<Config, 'corsOrigin' | 'authRateLimit' | 'webUrl'> & Partial<Pick<Config, 'telegramWebhookSecret'>> & { trustProxy?: boolean }): FastifyInstance {
  const server = Fastify({ logger: false, bodyLimit: 100_000, trustProxy: config.trustProxy ?? false });
  void server.register(cors, { origin: config.corsOrigin, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });

  server.setErrorHandler((err, _req, reply) => {
    if (err instanceof DomainError) return reply.code(STATUS[err.code]).send({ error: err.code, message: err.message });
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'VALIDATION', message: err.issues[0]?.message ?? 'Data tidak valid' });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: 'BAD_REQUEST', message: (err as Error).message });
    console.error(err);
    return reply.code(500).send({ error: 'INTERNAL', message: 'Terjadi kesalahan pada server' });
  });

  // API responses are per-user and never cacheable; no sniffing; no referrers.
  server.addHook('onSend', async (req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
  });

  // Tiny in-memory limiter for credential endpoints (per IP, per minute).
  const hits = new Map<string, { n: number; reset: number }>();
  server.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/v1/auth/') || req.method !== 'POST') return;
    const now = Date.now();
    const h = hits.get(req.ip);
    if (!h || h.reset < now) hits.set(req.ip, { n: 1, reset: now + 60_000 });
    else if (++h.n > config.authRateLimit) {
      return reply.code(429).send({ error: 'RATE_LIMITED', message: 'Terlalu banyak percobaan, coba lagi nanti' });
    }
  });

  const requireAuth = async (req: FastifyRequest) => {
    const header = req.headers.authorization ?? '';
    const userId = header.startsWith('Bearer ') ? c.tokens.verify(header.slice(7)) : null;
    if (!userId) throw new DomainError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu');
    req.userId = userId;
  };

  const { app } = c;
  server.get('/health', async () => ({ status: 'ok' }));

  /* ---------- public ---------- */
  server.post('/api/v1/auth/register', async (req, reply) => {
    const body = z.object({ name: z.string(), email: z.string(), password: z.string() }).parse(req.body);
    return reply.code(201).send(await app.auth.register(body));
  });
  server.post('/api/v1/auth/login', async (req) =>
    app.auth.login(z.object({ email: z.string(), password: z.string() }).parse(req.body)));
  server.get('/api/v1/market/overview', async () => app.market.overview());
  server.get('/api/v1/market/fx', async () => app.fx.rates());
  server.get('/api/v1/market/gold', async () => app.market.gold());
  server.get('/api/v1/market/instruments', async (req) => {
    const q = z.object({ kind: z.enum(['stock', 'mutual_fund', 'bond', 'sbn', 'fr']), q: z.string().default('') }).parse(req.query);
    return app.market.instruments(q.kind, q.q);
  });
  server.get('/api/v1/market/quote', async (req) => {
    const q = z.object({ kind: z.enum(['gold', 'stock']), symbol: z.string().default('GOLD') }).parse(req.query);
    return { quote: await app.market.quote(q.kind, q.symbol) };
  });

  /** Telegram posts bot updates here. The secret in the path and Telegram's secret-token header must both match. */
  server.post('/api/v1/telegram/webhook/:secret', async (req, reply) => {
    const secret = config.telegramWebhookSecret;
    const given = (req.params as { secret: string }).secret;
    const header = req.headers['x-telegram-bot-api-secret-token'];
    if (!secret || given !== secret || (header !== undefined && header !== secret)) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Tidak ditemukan' });
    await app.telegram.handleUpdate(req.body as TelegramUpdate);
    return { ok: true };
  });

  /** Google sends the browser here after sign-in. No bearer token: the signed `state` identifies the user. */
  server.get('/api/v1/gmail/callback', async (req, reply) => {
    const q = z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }).parse(req.query);
    const back = (result: string) => reply.redirect(`${config.webUrl}/kotak-masuk?gmail=${result}`);
    if (q.error || !q.code || !q.state) return back('denied');
    try {
      await app.gmail.completeConnect(q.code, q.state);
      return back('connected');
    } catch (e) {
      if (!(e instanceof DomainError)) console.error('gmail callback', e);
      return back('error');
    }
  });

  /* ---------- authenticated ---------- */
  server.register(async (r) => {
    r.addHook('preHandler', requireAuth);

    r.get('/api/v1/me', async (req) => ({ user: await app.auth.me(req.userId) }));

    r.get('/api/v1/spaces', async (req) => ({ spaces: await app.spaces.list(req.userId) }));
    r.post('/api/v1/spaces', async (req, reply) => {
      const body = z.object({ name: z.string() }).parse(req.body);
      return reply.code(201).send({ space: await app.spaces.create(req.userId, body) });
    });
    r.post('/api/v1/spaces/join', async (req) => {
      const body = z.object({ inviteCode: z.string() }).parse(req.body);
      return { space: await app.spaces.join(req.userId, body) };
    });
    r.get('/api/v1/spaces/:sid', async (req) => app.spaces.detail(req.userId, sid.parse(req.params).sid));
    r.delete('/api/v1/spaces/:sid/members/:uid', async (req, reply) => {
      const p = sid.extend({ uid: z.string() }).parse(req.params);
      await app.spaces.removeMember(req.userId, p.sid, p.uid);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/dashboard', async (req) => {
      const q = z.object({ month: month.default(currentMonth()), today: date.optional() }).parse(req.query);
      return app.reports.dashboard(req.userId, sid.parse(req.params).sid, q.month, q.today);
    });
    r.get('/api/v1/spaces/:sid/reports/monthly', async (req) => {
      const q = z.object({ month: month.default(currentMonth()) }).parse(req.query);
      return app.reports.monthly(req.userId, sid.parse(req.params).sid, q.month);
    });

    r.get('/api/v1/spaces/:sid/wallets', async (req) => ({ wallets: await app.wallets.list(req.userId, sid.parse(req.params).sid) }));
    r.post('/api/v1/spaces/:sid/wallets', async (req, reply) => {
      const body = z.object({
        name: z.string(), type: z.enum(['cash', 'bank', 'ewallet', 'other']), initialBalance: money.default(0),
      }).parse(req.body);
      return reply.code(201).send({ wallet: await app.wallets.create(req.userId, sid.parse(req.params).sid, body) });
    });
    r.delete('/api/v1/spaces/:sid/wallets/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.wallets.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/receipts/status', async () => ({ available: app.receipts.available() }));
    r.post('/api/v1/spaces/:sid/receipts/scan', { bodyLimit: 7_000_000 }, async (req) => {
      const body = z.object({ mimeType: z.string(), image: z.string() }).parse(req.body);
      return { receipt: await app.receipts.scan(req.userId, sid.parse(req.params).sid, { mimeType: body.mimeType, base64: body.image }) };
    });

    r.get('/api/v1/captures/config', async () => ({ gmailAvailable: app.gmail.available() }));
    r.get('/api/v1/spaces/:sid/captures', async (req) => {
      const q = z.object({ status: z.enum(['pending', 'duplicate', 'dismissed', 'accepted']).default('pending') }).parse(req.query);
      return { captures: await app.captures.list(req.userId, sid.parse(req.params).sid, q.status) };
    });
    r.get('/api/v1/spaces/:sid/captures/counts', async (req) => app.captures.counts(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/captures/batch', async (req) => {
      const body = z.object({
        items: z.array(z.object({
          externalId: z.string().min(1).max(300), type: z.enum(['expense', 'income']), amount: money,
          merchant: z.string().max(200), note: z.string().max(300).optional(), categoryId: z.string().nullish(),
          occurredAt: z.string(), reference: z.string().max(80).nullish(),
        })).max(100),
      }).parse(req.body);
      return app.captures.ingest(req.userId, sid.parse(req.params).sid, body.items.map((i) => ({ ...i, source: 'notification' as const })));
    });
    r.post('/api/v1/spaces/:sid/captures/:id/dismiss', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.captures.dismiss(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });
    r.post('/api/v1/spaces/:sid/captures/:id/restore', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.captures.restore(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/gmail/status', async (req) => ({ available: app.gmail.available(), readsWithAi: app.gmail.readsWithAi(), ...(await app.gmail.status(req.userId)) }));
    r.post('/api/v1/gmail/connect', async (req) => {
      const body = z.object({ spaceId: z.string() }).parse(req.body);
      return { url: await app.gmail.connectUrl(req.userId, body.spaceId) };
    });
    r.post('/api/v1/gmail/sync', async (req) => app.gmail.sync(req.userId));
    r.delete('/api/v1/gmail', async (req, reply) => {
      await app.gmail.disconnect(req.userId);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/categories', async (req) => ({ categories: await app.transactions.categories(req.userId, sid.parse(req.params).sid) }));

    r.post('/api/v1/spaces/:sid/categories', async (req, reply) => {
      const body = z.object({ name: z.string(), type: z.enum(['income', 'expense']), icon: z.string().optional() }).parse(req.body);
      return reply.code(201).send({ category: await app.transactions.createCategory(req.userId, sid.parse(req.params).sid, body) });
    });
    r.get('/api/v1/spaces/:sid/transactions', async (req) => {
      const q = z.object({
        from: date.optional(), to: date.optional(), month: month.optional(),
        type: z.enum(['expense', 'income', 'transfer']).optional(), walletId: z.string().optional(),
        categoryId: z.string().optional(), limit: z.coerce.number().int().positive().max(500).optional(),
      }).parse(req.query);
      const range = q.month
        ? { from: `${q.month}-01`, to: `${q.month}-31` }
        : { from: q.from, to: q.to };
      const { month: _m, ...rest } = q;
      return { transactions: await app.transactions.list(req.userId, sid.parse(req.params).sid, { ...rest, ...range }) };
    });
    r.get('/api/v1/spaces/:sid/transactions/uncategorized', async (req) => app.transactions.uncategorized(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/transactions/import', { bodyLimit: 3_000_000 }, async (req) => {
      const body = z.object({
        walletId: z.string().optional(),
        rows: z.array(z.object({
          date, type: z.enum(['expense', 'income', 'transfer']), amount: money, note: z.string().max(200).default(''),
          walletId: z.string().optional(), toWalletId: z.string().optional(), categoryId: z.string().nullish(),
        })).max(5000),
      }).parse(req.body);
      return app.transactions.importRows(req.userId, sid.parse(req.params).sid, body);
    });
    r.put('/api/v1/spaces/:sid/transactions/:id/category', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({ categoryId: z.string() }).parse(req.body);
      await app.transactions.setCategory(req.userId, p.sid, p.id, body.categoryId);
      return { ok: true };
    });
    r.post('/api/v1/spaces/:sid/transactions', async (req, reply) => {
      const body = z.object({
        type: z.enum(['expense', 'income', 'transfer']), amount: money, walletId: z.string(),
        toWalletId: z.string().nullish(), categoryId: z.string().nullish(), note: z.string().optional(), date,
        id: z.string().uuid().optional(), captureId: z.string().optional(),
      }).parse(req.body);
      return reply.code(201).send({ transaction: await app.transactions.record(req.userId, sid.parse(req.params).sid, body) });
    });
    r.delete('/api/v1/spaces/:sid/transactions/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.transactions.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/budgets', async (req) => {
      const q = z.object({ month: month.default(currentMonth()) }).parse(req.query);
      return app.budgets.list(req.userId, sid.parse(req.params).sid, q.month);
    });
    r.get('/api/v1/spaces/:sid/budgets/suggest', async (req) => {
      const q = z.object({ categoryId: z.string(), month: month.default(currentMonth()) }).parse(req.query);
      return app.budgets.suggest(req.userId, sid.parse(req.params).sid, q.categoryId, q.month);
    });
    r.put('/api/v1/spaces/:sid/budgets', async (req) => {
      const body = z.object({
        categoryId: z.string(), amount: money, rollover: z.enum(['none', 'carry', 'carry_net']).optional(),
        startMonth: month.nullish(), endMonth: month.nullish(),
      }).parse(req.body);
      return { budget: await app.budgets.set(req.userId, sid.parse(req.params).sid, body) };
    });
    r.delete('/api/v1/spaces/:sid/budgets/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.budgets.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/goals', async (req) => ({ goals: await app.goals.list(req.userId, sid.parse(req.params).sid) }));
    r.post('/api/v1/spaces/:sid/goals', async (req, reply) => {
      const body = z.object({
        name: z.string(), icon: z.string().max(32).optional(), targetAmount: money, targetDate: date.nullish(),
      }).parse(req.body);
      return reply.code(201).send({ goal: await app.goals.create(req.userId, sid.parse(req.params).sid, body) });
    });
    r.post('/api/v1/spaces/:sid/goals/:id/contribute', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({ amount: money }).parse(req.body);
      return { goal: await app.goals.contribute(req.userId, p.sid, p.id, body) };
    });
    r.delete('/api/v1/spaces/:sid/goals/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.goals.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/debts', async (req) => app.debts.list(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/debts', async (req, reply) => {
      const body = z.object({
        kind: z.enum(['hutang', 'piutang']), person: z.string(), amount: money, dueDate: date.nullish(), note: z.string().optional(),
        remindDaysBefore: z.number().int().min(0).max(30).optional(),
      }).parse(req.body);
      return reply.code(201).send({ debt: await app.debts.create(req.userId, sid.parse(req.params).sid, body) });
    });
    r.put('/api/v1/spaces/:sid/debts/:id', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({
        person: z.string().optional(), amount: money.optional(), dueDate: date.nullish(), note: z.string().optional(),
        remindDaysBefore: z.number().int().min(0).max(30).optional(),
      }).parse(req.body);
      return { debt: await app.debts.edit(req.userId, p.sid, p.id, body) };
    });
    r.post('/api/v1/spaces/:sid/debts/:id/pay', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({ amount: money }).parse(req.body);
      return { debt: await app.debts.pay(req.userId, p.sid, p.id, body) };
    });
    r.delete('/api/v1/spaces/:sid/debts/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.debts.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/reminders', async (req) => app.reminders.list(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/reminders', async (req, reply) => {
      const body = z.object({
        kind: z.enum(['tagihan', 'hutang', 'piutang', 'lainnya']), title: z.string(), amount: money.nullish(), dueDate: date,
        repeat: z.enum(['none', 'weekly', 'monthly', 'yearly']).optional(), remindDaysBefore: z.number().int().optional(),
      }).parse(req.body);
      return reply.code(201).send({ reminder: await app.reminders.create(req.userId, sid.parse(req.params).sid, body) });
    });
    r.post('/api/v1/spaces/:sid/reminders/:id/done', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      return { reminder: await app.reminders.complete(req.userId, p.sid, p.id) };
    });
    r.delete('/api/v1/spaces/:sid/reminders/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.reminders.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/telegram', async (req) => app.telegram.status(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/telegram/code', async (req) => app.telegram.createLinkCode(req.userId, sid.parse(req.params).sid));
    r.delete('/api/v1/spaces/:sid/telegram', async (req, reply) => {
      await app.telegram.unlink(req.userId, sid.parse(req.params).sid);
      return reply.code(204).send();
    });

    r.get('/api/v1/spaces/:sid/portfolio', async (req) => app.portfolio.get(req.userId, sid.parse(req.params).sid));
    r.post('/api/v1/spaces/:sid/holdings', async (req, reply) => {
      const body = z.object({
        kind: z.enum(['gold', 'stock', 'mutual_fund', 'bond', 'sbn', 'fr']), symbol: z.string().default(''), name: z.string().default(''),
        quantity: z.number().positive(), price: money, date,
      }).parse(req.body);
      return reply.code(201).send({ holding: await app.portfolio.buy(req.userId, sid.parse(req.params).sid, body) });
    });
    r.post('/api/v1/spaces/:sid/holdings/import', { bodyLimit: 2_000_000 }, async (req) => {
      const body = z.object({
        trades: z.array(z.object({
          kind: z.enum(['mutual_fund', 'bond', 'sbn', 'fr']), symbol: z.string().min(1).max(80), name: z.string().max(120).default(''),
          side: z.enum(['buy', 'sell']), quantity: z.number().positive(), price: money, date,
        })).max(2000),
      }).parse(req.body);
      return app.portfolio.importTrades(req.userId, sid.parse(req.params).sid, body);
    });
    r.get('/api/v1/spaces/:sid/holdings/:id', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      return app.portfolio.detail(req.userId, p.sid, p.id);
    });
    r.post('/api/v1/spaces/:sid/holdings/:id/trades', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({ side: z.enum(['buy', 'sell']), quantity: z.number().positive(), price: money, date }).parse(req.body);
      const holding = body.side === 'sell'
        ? await app.portfolio.sell(req.userId, p.sid, p.id, body)
        : await (async () => {
            const h = (await app.portfolio.detail(req.userId, p.sid, p.id)).holding;
            return app.portfolio.buy(req.userId, p.sid, { kind: h.kind, symbol: h.symbol, name: h.name, ...body });
          })();
      return { holding };
    });
    r.put('/api/v1/spaces/:sid/holdings/:id/price', async (req) => {
      const p = sid.extend(id.shape).parse(req.params);
      const body = z.object({ price: money }).parse(req.body);
      return { holding: await app.portfolio.setManualPrice(req.userId, p.sid, p.id, body) };
    });
    r.delete('/api/v1/spaces/:sid/holdings/:id', async (req, reply) => {
      const p = sid.extend(id.shape).parse(req.params);
      await app.portfolio.remove(req.userId, p.sid, p.id);
      return reply.code(204).send();
    });
  });

  return server;
}
