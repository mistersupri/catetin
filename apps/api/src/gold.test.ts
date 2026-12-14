import { describe, expect, it } from 'vitest';
import { searchInstruments } from '@catetin/core';
import { AntamBuybackFirst, CachedGoldSource, LogamMuliaGoldSource, parseAntamBarPrice, parseAntamBuyback } from './infrastructure/market/gold.js';

// These HTML snippets are hand-written to match the structure the parser expects (a weight/price table and a
// "buyback" line). They are NOT copies of logammulia.com, which refuses server traffic from the build machine,
// so the parser has not been checked against the live page.
const table = `<table><tr><th>Berat</th><th>Harga Dasar</th><th>Pajak</th><th>Harga</th></tr>
<tr><td>0.5 gr</td><td>1.000.000</td><td>2.500</td><td>1.002.500</td></tr>
<tr><td>1 gr</td><td>2.000.000</td><td>5.000</td><td>2.005.000</td></tr></table>`;

describe('Antam parsing', () => {
  it('reads the 1 gram total from the price table', () => expect(parseAntamBarPrice(table)).toBe(2_005_000));
  it('returns null when there is no 1 gram row', () => expect(parseAntamBarPrice('<table><tr><td>5 gr</td><td>9.999.999</td></tr></table>')).toBeNull());
  it('reads the buyback amount after the word buyback', () => expect(parseAntamBuyback('<p>Harga Buyback <b>Rp 1.850.000</b> /gram</p>')).toBe(1_850_000));
  it('ignores tiny numbers that cannot be a gold price', () => expect(parseAntamBuyback('<p>Buyback 2025 dibuka 10 pagi</p>')).toBeNull());
});

describe('Antam source', () => {
  const page = (body: string) => (async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
  it('returns both prices when both pages parse', async () => {
    const fetchFn = (async (url: string) => new Response(url.includes('beli') ? table : '<p>Buyback Rp 1.850.000</p>')) as unknown as typeof fetch;
    const s = new LogamMuliaGoldSource({ sell: 'https://x/?tab=beli', buyback: 'https://x/?tab=jual' }, fetchFn);
    expect(await s.antam()).toMatchObject({ sell: 2_005_000, buyback: 1_850_000, source: 'antam' });
  });
  it('is null (never invented) when the site refuses us', async () => {
    const denied = (async () => new Response('Access Denied', { status: 403 })) as unknown as typeof fetch;
    expect(await new LogamMuliaGoldSource({ sell: 'a', buyback: 'b' }, denied).antam()).toBeNull();
  });
  it('is null when the page has no price', async () => {
    expect(await new LogamMuliaGoldSource({ sell: 'a', buyback: 'b' }, page('<html></html>')).antam()).toBeNull();
  });
  it('caches for the TTL', async () => {
    let calls = 0; let now = 0;
    const inner = { antam: async () => { calls++; return null; }, global: async () => null };
    const c = new CachedGoldSource(inner, 1000, () => now);
    await c.antam(); await c.antam(); now = 2000; await c.antam();
    expect(calls).toBe(2);
  });
  it('values gold at Antam buyback when known', async () => {
    const gold = { antam: async () => ({ sell: 2, buyback: 1_850_000, asOf: 'x', source: 'antam' as const }), global: async () => null };
    const inner = { getQuote: async () => ({ kind: 'gold' as const, symbol: 'GOLD', price: 5, changePct: null, asOf: 'y', source: 'yahoo' as const }) };
    const m = new AntamBuybackFirst(inner, gold);
    expect(await m.getQuote('gold', 'GOLD')).toMatchObject({ price: 1_850_000, source: 'antam' });
    expect((await m.getQuote('stock', 'BBCA'))?.price).toBe(5);
  });
});

describe('instrument catalog', () => {
  it('finds by code or name, per kind', () => {
    expect(searchInstruments('stock', 'bbca')[0]).toMatchObject({ symbol: 'BBCA', name: 'Bank Central Asia' });
    expect(searchInstruments('stock', 'telkom').map((i) => i.symbol)).toContain('TLKM');
    expect(searchInstruments('fr', 'FR0096')).toHaveLength(1);
    expect(searchInstruments('sbn', 'ORI0').length).toBeGreaterThan(5);
    expect(searchInstruments('mutual_fund', 'schroder').length).toBeGreaterThan(1);
    expect(searchInstruments('stock', 'zzzz')).toEqual([]);
  });
  it('has unique symbols within a kind', () => {
    for (const k of ['stock', 'mutual_fund', 'fr', 'sbn'] as const) {
      const all = searchInstruments(k, '', 1000).map((i) => i.symbol);
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
