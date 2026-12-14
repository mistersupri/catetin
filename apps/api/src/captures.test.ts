import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildContainer, type Container } from './composition.js';
import { buildServer } from './http/server.js';
import type { Config } from './config.js';
import { aesSecretBox } from './infrastructure/security/crypto.js';
import { GoogleGmailClient } from './infrastructure/gmail/clients.js';

const config: Config = {
  port: 0, host: '127.0.0.1', databaseFile: ':memory:', jwtSecret: 'test', corsOrigin: true,
  marketProvider: 'simulated', marketFallback: 'none', antamSellUrl: '', antamBuybackUrl: '', telegramBotToken: null, telegramBotUsername: '', telegramWebhookSecret: 'hook-secret', telegramProvider: 'off', authRateLimit: 1000,
  geminiApiKey: null, geminiModel: 'x', receiptProvider: 'none',
  googleClientId: null, googleClientSecret: null, publicApiUrl: 'http://api.test', webUrl: 'http://web.test',
  gmailProvider: 'simulated', gmailSyncMinutes: 0, encryptionKey: 'test', trustProxy: false,
};

let container: Container;
let server: FastifyInstance;
beforeEach(() => { container = buildContainer(config); server = buildServer(container, config); });
afterEach(async () => { await server.close(); container.close(); });

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await server.inject({ method: method as 'GET', url, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.body && res.headers['content-type']?.toString().includes('json') ? (JSON.parse(res.body) as any) : null, headers: res.headers };
}
async function signup(name: string) {
  const r = await call('POST', '/api/v1/auth/register', undefined, { name, email: `${name.toLowerCase()}@example.com`, password: 'password123' });
  const token = r.body.token as string;
  const spaces = (await call('GET', '/api/v1/spaces', token)).body.spaces as any[];
  return { token, space: spaces[0].id as string };
}
async function connectGmail(token: string, space: string) {
  const { body } = await call('POST', '/api/v1/gmail/connect', token, { spaceId: space });
  const url = new URL(body.url as string);
  return call('GET', `/api/v1/gmail/callback${url.search}`);
}

describe('notification inbox', () => {
  it('stores drafts as pending, ignores repeats, and rejects bad input', async () => {
    const { token, space } = await signup('Ani');
    const item = { externalId: 'n1', type: 'expense', amount: 45000, merchant: 'GoPay', occurredAt: new Date().toISOString() };
    const r1 = await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, { items: [item] });
    expect(r1.body).toEqual({ added: 1, duplicates: 0, skipped: 0 });
    const r2 = await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, { items: [item, { ...item, externalId: 'n2', amount: 0 }] });
    expect(r2.body).toEqual({ added: 0, duplicates: 0, skipped: 2 });
    expect((await call('GET', `/api/v1/spaces/${space}/captures`, token)).body.captures).toHaveLength(1);
    expect((await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, { items: [{ ...item, externalId: 'n3', occurredAt: '2999-01-01T00:00:00Z' }] })).body.skipped).toBe(1);
  });

  it('is private to space members', async () => {
    const a = await signup('Ani');
    const b = await signup('Budi');
    expect((await call('GET', `/api/v1/spaces/${a.space}/captures`, b.token)).status).toBe(403);
  });
});

describe('Gmail + notification duplicates', () => {
  it('flags the e-mail receipt that repeats a notification, keeps the rest, and stays idempotent', async () => {
    const { token, space } = await signup('Citra');
    await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, {
      items: [{ externalId: 'gopay-1', type: 'expense', amount: 45000, merchant: 'GoPay', occurredAt: new Date(Date.now() - 60_000).toISOString() }],
    });
    expect((await connectGmail(token, space)).headers.location).toBe('http://web.test/kotak-masuk?gmail=connected');
    expect((await call('GET', '/api/v1/gmail/status', token)).body).toMatchObject({ available: true, connected: true, email: 'akun-simulasi@example.com' });

    const sync = await call('POST', '/api/v1/gmail/sync', token);
    expect(sync.body).toMatchObject({ fetched: 3, added: 1, duplicates: 1 }); // Tokopedia added; Gojek mail = the notification; promo ignored
    const pending = (await call('GET', `/api/v1/spaces/${space}/captures`, token)).body.captures as any[];
    expect(pending.map((c) => c.merchant).sort()).toEqual(['GoPay', 'Tokopedia']);
    expect(pending.find((c) => c.merchant === 'Tokopedia')).toMatchObject({ source: 'gmail', amount: 150000, reference: 'INV20261214XVIII123456' });

    const dups = (await call('GET', `/api/v1/spaces/${space}/captures?status=duplicate`, token)).body.captures as any[];
    expect(dups).toHaveLength(1);
    expect(dups[0]).toMatchObject({ source: 'gmail', amount: 45000, original: { source: 'notification', externalId: 'gopay-1' } });
    expect((await call('GET', `/api/v1/spaces/${space}/captures/counts`, token)).body).toEqual({ pending: 2, duplicates: 1 });

    expect((await call('POST', '/api/v1/gmail/sync', token)).body).toMatchObject({ added: 0, duplicates: 0 }); // same messages again
  });

  it('lets the user override a wrong duplicate', async () => {
    const { token, space } = await signup('Dewi');
    await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, { items: [{ externalId: 'a', type: 'expense', amount: 45000, merchant: 'Kopi', occurredAt: new Date().toISOString() }] });
    await connectGmail(token, space);
    await call('POST', '/api/v1/gmail/sync', token);
    const dup = ((await call('GET', `/api/v1/spaces/${space}/captures?status=duplicate`, token)).body.captures as any[])[0];
    expect((await call('POST', `/api/v1/spaces/${space}/captures/${dup.id}/restore`, token)).status).toBe(204);
    expect((await call('GET', `/api/v1/spaces/${space}/captures`, token)).body.captures).toHaveLength(3);
  });

  it('saving a capture as a transaction marks it accepted, and a later duplicate still matches it', async () => {
    const { token, space } = await signup('Eka');
    await call('POST', `/api/v1/spaces/${space}/captures/batch`, token, { items: [{ externalId: 'a', type: 'expense', amount: 45000, merchant: 'Gojek', occurredAt: new Date().toISOString() }] });
    const cap = ((await call('GET', `/api/v1/spaces/${space}/captures`, token)).body.captures as any[])[0];
    const wallet = ((await call('GET', `/api/v1/spaces/${space}/wallets`, token)).body.wallets as any[])[0]
      ?? (await call('POST', `/api/v1/spaces/${space}/wallets`, token, { name: 'Tunai', type: 'cash' })).body.wallet;
    const cat = ((await call('GET', `/api/v1/spaces/${space}/categories`, token)).body.categories as any[]).find((c) => c.type === 'expense');
    const tx = await call('POST', `/api/v1/spaces/${space}/transactions`, token, { type: 'expense', amount: 45000, walletId: wallet.id, categoryId: cat.id, date: '2026-12-14', captureId: cap.id });
    expect(tx.status).toBe(201);
    expect((await call('GET', `/api/v1/spaces/${space}/captures`, token)).body.captures).toHaveLength(0);
    expect((await call('GET', `/api/v1/spaces/${space}/captures?status=accepted`, token)).body.captures[0]).toMatchObject({ id: cap.id, transactionId: tx.body.transaction.id });
    await connectGmail(token, space);
    expect((await call('POST', '/api/v1/gmail/sync', token)).body.duplicates).toBe(1); // the Gojek mail repeats the saved one
    expect((await call('POST', `/api/v1/spaces/${space}/transactions`, token, { type: 'expense', amount: 1000, walletId: wallet.id, categoryId: cat.id, date: '2026-12-14', captureId: 'nope' })).status).toBe(400);
  });

  it('rejects an expired or forged connect state and can disconnect', async () => {
    const { token, space } = await signup('Fani');
    expect((await call('GET', '/api/v1/gmail/callback?code=x&state=forged')).headers.location).toBe('http://web.test/kotak-masuk?gmail=error');
    expect((await call('GET', '/api/v1/gmail/callback?error=access_denied')).headers.location).toBe('http://web.test/kotak-masuk?gmail=denied');
    await connectGmail(token, space);
    expect((await call('DELETE', '/api/v1/gmail', token)).status).toBe(204);
    expect((await call('GET', '/api/v1/gmail/status', token)).body.connected).toBe(false);
    expect((await call('POST', '/api/v1/gmail/sync', token)).status).toBe(400);
  });
});

describe('gmail not configured', () => {
  it('answers 503 instead of failing', async () => {
    const c = buildContainer({ ...config, gmailProvider: 'none' });
    const s = buildServer(c, config);
    const reg = await s.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Gita', email: 'gita@example.com', password: 'password123' } });
    const token = JSON.parse(reg.body).token as string;
    const spaces = JSON.parse((await s.inject({ method: 'GET', url: '/api/v1/spaces', headers: { authorization: `Bearer ${token}` } })).body).spaces;
    const r = await s.inject({ method: 'POST', url: '/api/v1/gmail/connect', payload: { spaceId: spaces[0].id }, headers: { authorization: `Bearer ${token}` } });
    expect(r.statusCode).toBe(503);
    await s.close(); c.close();
  });
});

describe('adapters', () => {
  it('encrypts secrets so the database never holds a readable token', () => {
    const box = aesSecretBox('k');
    const enc = box.encrypt('1//refresh-token');
    expect(enc).not.toContain('refresh');
    expect(box.decrypt(enc)).toBe('1//refresh-token');
    expect(() => aesSecretBox('other').decrypt(enc)).toThrow();
  });

  it('builds a read-only offline Google consent URL and reads message bodies', async () => {
    const urls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      urls.push(String(url));
      const u = String(url);
      if (u.includes('oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'at' }));
      if (u.includes('/messages?')) return new Response(JSON.stringify({ messages: [{ id: 'm1' }] }));
      expect((init?.headers as Record<string, string>).authorization).toBe('Bearer at');
      return new Response(JSON.stringify({
        internalDate: '1796000000000',
        payload: {
          headers: [{ name: 'From', value: '"Gojek" <a@gojek.com>' }, { name: 'Subject', value: 'Struk' }],
          mimeType: 'multipart/alternative',
          parts: [{ mimeType: 'text/plain', body: { data: Buffer.from('Total Rp45.000').toString('base64url') } }],
        },
      }));
    }) as unknown as typeof fetch;
    const g = new GoogleGmailClient('cid', 'secret', 'http://api/cb', fake);
    const auth = new URL(g.authUrl('st'));
    expect(auth.searchParams.get('scope')).toContain('gmail.readonly');
    expect(auth.searchParams.get('scope')).not.toContain('gmail.modify');
    expect(auth.searchParams.get('access_type')).toBe('offline');
    const mails = await g.fetchRecent('rt', 1795000000);
    expect(mails).toEqual([{ id: 'm1', from: '"Gojek" <a@gojek.com>', subject: 'Struk', body: 'Total Rp45.000', receivedAt: new Date(1796000000000).toISOString() }]);
    expect(urls.find((u) => u.includes('/messages?'))).toContain('after%3A1795000000');
  });
});
