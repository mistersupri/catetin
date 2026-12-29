import type { FxRateSource, FxRates } from '@catetin/core';
import { CURRENCIES } from '@catetin/core';

/**
 * Live rates from open.er-api.com (free, no key) and the bitcoin price from Yahoo. Rates are mid-market,
 * not what a bank or money changer charges. Any failure returns null so the app says "not available".
 */
export class LiveFxSource implements FxRateSource {
  constructor(private readonly fetchFn: typeof fetch = fetch, private readonly timeoutMs = 6000) {}

  async rates(): Promise<FxRates | null> {
    const res = await this.fetchFn('https://open.er-api.com/v6/latest/IDR', { signal: AbortSignal.timeout(this.timeoutMs), headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: string; time_last_update_unix?: number; rates?: Record<string, number> };
    if (body.result !== 'success' || !body.rates) return null;
    const idrPer: Record<string, number> = { IDR: 1 };
    for (const c of CURRENCIES) {
      const perIdr = body.rates[c.code];
      if (c.code !== 'IDR' && typeof perIdr === 'number' && perIdr > 0) idrPer[c.code] = 1 / perIdr;
    }
    let btcIdr: number | null = null;
    try {
      const r = await this.fetchFn('https://query1.finance.yahoo.com/v8/finance/chart/BTC-USD?interval=1d&range=1d', { signal: AbortSignal.timeout(this.timeoutMs), headers: { 'user-agent': 'Mozilla/5.0 (compatible; catetin/0.1)' } });
      const m = r.ok ? ((await r.json()) as { chart?: { result?: Array<{ meta?: { regularMarketPrice?: number } }> } }).chart?.result?.[0]?.meta : null;
      if (m?.regularMarketPrice && idrPer.USD) btcIdr = Math.round(m.regularMarketPrice * idrPer.USD);
    } catch { /* bitcoin is a bonus, the currencies are what matter */ }
    return { idrPer, btcIdr, asOf: new Date((body.time_last_update_unix ?? Date.now() / 1000) * 1000).toISOString(), source: 'live' };
  }
}

/** Fixed, clearly labelled rates for tests and demos. Not real prices. */
export class SimulatedFxSource implements FxRateSource {
  async rates(): Promise<FxRates> {
    return {
      idrPer: { IDR: 1, USD: 16_000, SAR: 4_266.67, EUR: 17_400, GBP: 20_300, JPY: 105, KRW: 11.6, CNY: 2_200, SGD: 12_100, MYR: 3_600, AUD: 10_500, AED: 4_357, HKD: 2_050, THB: 460, INR: 190, CHF: 18_000, CAD: 11_700, TRY: 400 },
      btcIdr: 1_600_000_000, asOf: new Date().toISOString(), source: 'simulated',
    };
  }
}

/** Keeps the last good answer for a while so the header ticker does not hit the network on every page. */
export class CachedFxSource implements FxRateSource {
  private hit: { at: number; v: FxRates } | null = null;
  constructor(private readonly inner: FxRateSource, private readonly ttlMs = 10 * 60_000, private readonly now: () => number = Date.now) {}
  async rates(): Promise<FxRates | null> {
    if (this.hit && this.now() - this.hit.at < this.ttlMs) return this.hit.v;
    const v = await this.inner.rates().catch(() => null);
    if (v) { this.hit = { at: this.now(), v }; return v; }
    return this.hit?.v ?? null; // stale beats nothing, the page shows its timestamp
  }
}
