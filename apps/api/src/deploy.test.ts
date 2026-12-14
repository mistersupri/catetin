import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { buildContainer } from './composition.js';
import { buildServer } from './http/server.js';
import { backupDatabase } from './infrastructure/sqlite/backup.js';

describe('production config', () => {
  const prod = { NODE_ENV: 'production' };
  it('refuses a missing, short, or placeholder JWT secret', () => {
    expect(() => loadConfig(prod)).toThrow(/required/);
    expect(() => loadConfig({ ...prod, JWT_SECRET: 'short' })).toThrow(/32/);
    expect(() => loadConfig({ ...prod, JWT_SECRET: 'change-me-change-me-change-me-change-me' })).toThrow(/32/);
    expect(loadConfig({ ...prod, JWT_SECRET: 'a'.repeat(40) }).jwtSecret).toHaveLength(40);
  });
  it('only trusts proxy headers when told to', () => {
    expect(loadConfig({}).trustProxy).toBe(false);
    expect(loadConfig({ TRUST_PROXY: 'true' }).trustProxy).toBe(true);
  });
});

describe('proxy and headers', () => {
  const base = { ...loadConfig({}), databaseFile: ':memory:', marketProvider: 'simulated' as const, authRateLimit: 2 };
  const login = (s: ReturnType<typeof buildServer>, ip: string) =>
    s.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'x@y.z', password: 'nope' }, headers: { 'x-forwarded-for': ip } });

  it('rate-limits per real client behind a trusted proxy, not per proxy', async () => {
    const config = { ...base, trustProxy: true };
    const c = buildContainer(config); const s = buildServer(c, config);
    for (let i = 0; i < 3; i++) await login(s, '1.1.1.1');
    expect((await login(s, '1.1.1.1')).statusCode).toBe(429);
    expect((await login(s, '2.2.2.2')).statusCode).not.toBe(429); // another client is unaffected
    await s.close(); c.close();
  });

  it('allows PUT, PATCH and DELETE in CORS preflight (Android app calls the API cross-origin)', async () => {
    const config = { ...base, corsOrigin: ['https://localhost'] };
    const c = buildContainer(config); const s = buildServer(c, config);
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const r = await s.inject({ method: 'OPTIONS', url: '/api/v1/spaces/x/budgets', headers: { origin: 'https://localhost', 'access-control-request-method': method, 'access-control-request-headers': 'authorization,content-type' } });
      expect(r.statusCode).toBe(204);
      expect(r.headers['access-control-allow-methods']).toContain(method);
    }
    await s.close(); c.close();
  });

  it('ignores a spoofed X-Forwarded-For when no proxy is trusted', async () => {
    const config = { ...base, trustProxy: false };
    const c = buildContainer(config); const s = buildServer(c, config);
    for (let i = 0; i < 3; i++) await login(s, `9.9.9.${i}`);
    expect((await login(s, '8.8.8.8')).statusCode).toBe(429); // rotating the header does not dodge the limit
    await s.close(); c.close();
  });

  it('sends no-store and nosniff on API responses', async () => {
    const c = buildContainer(base); const s = buildServer(c, base);
    const r = await s.inject({ method: 'GET', url: '/api/v1/market/overview' });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    await s.close(); c.close();
  });
});

describe('backup', () => {
  it('writes a readable copy and keeps only the newest ones', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'catetin-backup-'));
    try {
      const file = join(dir, 'live.db');
      const c = buildContainer({ ...loadConfig({}), databaseFile: file, marketProvider: 'simulated' });
      const s = buildServer(c, { ...loadConfig({}), authRateLimit: 100 });
      await s.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Ani', email: 'ani@example.com', password: 'password123' } });
      const out = backupDatabase(file, join(dir, 'b'), 2, new Date('2026-12-14T01:00:00Z'));
      backupDatabase(file, join(dir, 'b'), 2, new Date('2026-12-15T01:00:00Z'));
      backupDatabase(file, join(dir, 'b'), 2, new Date('2026-12-16T01:00:00Z'));
      expect(readdirSync(join(dir, 'b')).sort()).toEqual(['catetin-20261215T010000Z.db', 'catetin-20261216T010000Z.db']);
      const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
      const copy = new DatabaseSync(join(dir, 'b', 'catetin-20261216T010000Z.db'));
      expect((copy.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n).toBe(1);
      copy.close();
      expect(out).toContain('catetin-20261214T010000Z.db');
      await s.close(); c.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
