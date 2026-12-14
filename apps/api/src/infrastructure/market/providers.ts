import { isManualKind, type AssetKind, type GlobalGold, type MarketDataProvider, type Quote } from '@catetin/core';

const OUNCE_GRAMS = 31.1034768;

interface YahooMeta {
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  regularMarketTime?: number;
}

/**
 * Live prices from Yahoo Finance's public chart endpoint.
 *  - stocks: IDX tickers (`BBCA` -> `BBCA.JK`), already in Rupiah
 *  - gold:   COMEX gold (USD/oz) x USD/IDR, converted to Rupiah per gram
 * Mutual funds have no public price feed; the user enters NAV manually.
 */
export class YahooMarketProvider implements MarketDataProvider {
  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 5000,
  ) {}

  private async meta(ticker: string): Promise<YahooMeta | null> {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`;
    const res = await this.fetchFn(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; catetin/0.1)', accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { chart?: { result?: Array<{ meta?: YahooMeta }> } };
    return body.chart?.result?.[0]?.meta ?? null;
  }

  /** COMEX gold (USD/oz) and USD/IDR, so the market page can show both currencies. */
  async globalGold(): Promise<GlobalGold | null> {
    const [gold, fx] = await Promise.all([this.meta('GC=F').catch(() => null), this.meta('USDIDR=X').catch(() => null)]);
    if (!gold?.regularMarketPrice || !fx?.regularMarketPrice) return null;
    const prev = gold.chartPreviousClose ?? gold.previousClose;
    return {
      usdPerOunce: gold.regularMarketPrice, usdIdr: fx.regularMarketPrice,
      idrPerGram: Math.round((gold.regularMarketPrice * fx.regularMarketPrice) / OUNCE_GRAMS),
      changePct: prev ? gold.regularMarketPrice / prev - 1 : null,
      asOf: new Date((gold.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(), source: 'yahoo',
    };
  }

  async getQuote(kind: AssetKind, symbol: string): Promise<Quote | null> {
    if (kind === 'stock') {
      if (!/^[A-Z0-9]{2,6}$/.test(symbol)) return null;
      const m = await this.meta(`${symbol}.JK`);
      if (!m?.regularMarketPrice) return null;
      const prev = m.chartPreviousClose ?? m.previousClose;
      return {
        kind, symbol, price: Math.round(m.regularMarketPrice), changePct: prev ? m.regularMarketPrice / prev - 1 : null,
        asOf: new Date((m.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(), source: 'yahoo',
      };
    }
    if (kind === 'gold') {
      const [gold, fx] = await Promise.all([this.meta('GC=F'), this.meta('USDIDR=X')]);
      if (!gold?.regularMarketPrice || !fx?.regularMarketPrice) return null;
      const perGram = (gold.regularMarketPrice * fx.regularMarketPrice) / OUNCE_GRAMS;
      const prev = gold.chartPreviousClose ?? gold.previousClose;
      return {
        kind, symbol: 'GOLD', price: Math.round(perGram), changePct: prev ? gold.regularMarketPrice / prev - 1 : null,
        asOf: new Date((gold.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(), source: 'yahoo',
      };
    }
    return null;
  }
}

const BASE_PRICES: Record<string, number> = {
  GOLD: 2_380_000, BBCA: 9_650, BBRI: 4_320, BMRI: 5_480, TLKM: 3_090, ASII: 4_810, GOTO: 62,
};

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Deterministic offline prices (slow sine wave around a base price).
 * For local development, demos and tests. Quotes are labelled `simulated`.
 */
export class SimulatedMarketProvider implements MarketDataProvider {
  constructor(private readonly now: () => number = Date.now) {}

  async getQuote(kind: AssetKind, symbol: string): Promise<Quote | null> {
    if (isManualKind(kind)) return null;
    const sym = kind === 'gold' ? 'GOLD' : symbol;
    if (kind === 'stock' && !/^[A-Z0-9]{2,6}$/.test(sym)) return null;
    const base = BASE_PRICES[sym] ?? 500 + (hash(sym) % 9500);
    const t = this.now() / 3_600_000; // hours
    const wave = (h: number) => Math.sin(t / 6 + (hash(sym) % 100)) * h;
    const price = base * (1 + wave(0.015));
    const prev = base * (1 + Math.sin((t - 24) / 6 + (hash(sym) % 100)) * 0.015);
    return {
      kind, symbol: sym, price: Math.max(1, Math.round(price)),
      changePct: price / prev - 1, asOf: new Date(this.now()).toISOString(), source: 'simulated',
    };
  }
}

/** Primary provider with TTL cache and an optional fallback. */
export class CachedMarketProvider implements MarketDataProvider {
  private readonly cache = new Map<string, { at: number; quote: Quote | null }>();
  constructor(
    private readonly primary: MarketDataProvider,
    private readonly fallback: MarketDataProvider | null,
    private readonly ttlMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  async getQuote(kind: AssetKind, symbol: string): Promise<Quote | null> {
    const key = `${kind}:${symbol}`;
    const hit = this.cache.get(key);
    if (hit && this.now() - hit.at < this.ttlMs) return hit.quote;
    let quote = await this.primary.getQuote(kind, symbol).catch(() => null);
    if (!quote && this.fallback) quote = await this.fallback.getQuote(kind, symbol).catch(() => null);
    this.cache.set(key, { at: this.now(), quote });
    return quote;
  }
}
