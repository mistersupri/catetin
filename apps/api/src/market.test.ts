import { describe, expect, it } from 'vitest';
import { CachedMarketProvider, SimulatedMarketProvider, YahooMarketProvider } from './infrastructure/market/providers.js';

const yahooBody = (price: number, prev: number) => ({
  chart: { result: [{ meta: { regularMarketPrice: price, chartPreviousClose: prev, regularMarketTime: 1_765_000_000 } }] },
});

const fakeFetch = (routes: Record<string, unknown>): typeof fetch =>
  (async (url: string) => {
    const hit = Object.entries(routes).find(([k]) => decodeURIComponent(String(url)).includes(`/chart/${k}?`));
    return hit ? new Response(JSON.stringify(hit[1])) : new Response('nope', { status: 404 });
  }) as unknown as typeof fetch;

describe('YahooMarketProvider', () => {
  const yahoo = new YahooMarketProvider(
    fakeFetch({ 'BBCA.JK': yahooBody(9700, 9600), 'GC=F': yahooBody(2400, 2380), 'USDIDR=X': yahooBody(16000, 16000) }),
  );
  it('quotes IDX stocks in rupiah', async () => {
    const q = await yahoo.getQuote('stock', 'BBCA');
    expect(q).toMatchObject({ symbol: 'BBCA', price: 9700, source: 'yahoo' });
    expect(q!.changePct).toBeCloseTo(100 / 9600);
  });
  it('converts COMEX gold USD/oz to rupiah per gram', async () => {
    const q = await yahoo.getQuote('gold', 'GOLD');
    expect(q!.price).toBe(Math.round((2400 * 16000) / 31.1034768));
  });
  it('returns null for unknown or invalid symbols and mutual funds', async () => {
    expect(await yahoo.getQuote('stock', 'ZZZZ')).toBeNull();
    expect(await yahoo.getQuote('stock', 'bad symbol!')).toBeNull();
    expect(await yahoo.getQuote('mutual_fund', 'X')).toBeNull();
  });
});

describe('CachedMarketProvider', () => {
  it('falls back, caches within ttl and refreshes after', async () => {
    let calls = 0;
    const failing = { getQuote: async () => { calls++; throw new Error('down'); } };
    let now = 0;
    const p = new CachedMarketProvider(failing, new SimulatedMarketProvider(() => 1_000_000), 1000, () => now);
    expect((await p.getQuote('stock', 'BBCA'))?.source).toBe('simulated');
    await p.getQuote('stock', 'BBCA');
    expect(calls).toBe(1);
    now = 2000;
    await p.getQuote('stock', 'BBCA');
    expect(calls).toBe(2);
  });
  it('yields null without a fallback', async () => {
    const p = new CachedMarketProvider({ getQuote: async () => null }, null);
    expect(await p.getQuote('stock', 'BBCA')).toBeNull();
  });
});
