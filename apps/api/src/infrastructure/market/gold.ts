import type { AntamPrice, AssetKind, GlobalGold, GoldPriceSource, MarketDataProvider, Quote } from '@catetin/core';
import { YahooMarketProvider } from './providers.js';

const rupiah = (s: string): number | null => {
  const n = Number(s.replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n >= 100_000 ? n : null; // a 1 gram bar is always far above Rp100.000
};
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

/**
 * Antam price per gram from the "1 gr" row of the price table: the last Rupiah figure in the row
 * (columns are weight, base price, tax, total). Null when the page has no such row.
 */
export function parseAntamBarPrice(html: string): number | null {
  for (const row of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]!).trim());
    if (cells.length < 2 || !/^1([.,]0)?\s*(gr|gram)$/i.test(cells[0]!)) continue;
    const prices = cells.slice(1).map(rupiah).filter((n): n is number => n !== null);
    if (prices.length) return prices[prices.length - 1]!;
  }
  return null;
}

/** Antam buyback price per gram: the first sensible Rupiah amount after the word "buyback". */
export function parseAntamBuyback(html: string): number | null {
  const m = /buy\s*back[^0-9]{0,200}?(?:Rp\.?\s*)?([\d][\d.,]{5,})/i.exec(text(html));
  return m ? rupiah(m[1]!) : null;
}

export interface AntamUrls { sell: string; buyback: string }

/**
 * Reads Antam's public price pages. Antam sits behind bot protection that can refuse server traffic,
 * so every failure returns null and the app says "not available" instead of showing a made-up number.
 */
export class LogamMuliaGoldSource implements GoldPriceSource {
  private readonly yahoo: YahooMarketProvider;
  constructor(
    private readonly urls: AntamUrls,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 8000,
  ) { this.yahoo = new YahooMarketProvider(fetchFn); }

  private async page(url: string): Promise<string | null> {
    const res = await this.fetchFn(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; catetin/0.2)', accept: 'text/html', 'accept-language': 'id-ID,id;q=0.9' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    return res.ok ? res.text() : null;
  }

  async antam(): Promise<AntamPrice | null> {
    const [sellHtml, buybackHtml] = await Promise.all([this.page(this.urls.sell).catch(() => null), this.page(this.urls.buyback).catch(() => null)]);
    const sell = sellHtml ? parseAntamBarPrice(sellHtml) : null;
    const buyback = buybackHtml ? parseAntamBuyback(buybackHtml) ?? parseAntamBarPrice(buybackHtml) : null;
    if (sell === null && buyback === null) return null;
    return { sell, buyback, asOf: new Date().toISOString(), source: 'antam' };
  }

  global(): Promise<GlobalGold | null> { return this.yahoo.globalGold(); }
}

/** Deterministic prices for local development and tests. Labelled `simulated`; Antam is never faked. */
export class SimulatedGoldSource implements GoldPriceSource {
  async antam(): Promise<AntamPrice | null> { return null; }
  async global(): Promise<GlobalGold | null> {
    return { usdPerOunce: 2650, usdIdr: 16000, idrPerGram: Math.round((2650 * 16000) / 31.1034768), changePct: 0.004, asOf: new Date().toISOString(), source: 'simulated' };
  }
}

/** Short TTL cache so the market page does not hit Antam on every visit. */
export class CachedGoldSource implements GoldPriceSource {
  private a: { at: number; v: AntamPrice | null } | null = null;
  private g: { at: number; v: GlobalGold | null } | null = null;
  constructor(private readonly inner: GoldPriceSource, private readonly ttlMs = 5 * 60_000, private readonly now: () => number = Date.now) {}
  async antam() {
    if (this.a && this.now() - this.a.at < this.ttlMs) return this.a.v;
    this.a = { at: this.now(), v: await this.inner.antam() }; return this.a.v;
  }
  async global() {
    if (this.g && this.now() - this.g.at < this.ttlMs) return this.g.v;
    this.g = { at: this.now(), v: await this.inner.global() }; return this.g.v;
  }
}

/** Values gold holdings at Antam's buyback price (what you would actually get), else the inner provider's price. */
export class AntamBuybackFirst implements MarketDataProvider {
  constructor(private readonly inner: MarketDataProvider, private readonly gold: GoldPriceSource) {}
  async getQuote(kind: AssetKind, symbol: string): Promise<Quote | null> {
    if (kind === 'gold') {
      const a = await this.gold.antam().catch(() => null);
      if (a?.buyback) return { kind, symbol: 'GOLD', price: a.buyback, changePct: null, asOf: a.asOf, source: 'antam' };
    }
    return this.inner.getQuote(kind, symbol);
  }
}
