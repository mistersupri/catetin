import { validation } from '../domain/errors.js';
import { WATCHLIST_STOCKS } from '../domain/defaults.js';
import type { AssetKind, Quote } from '../domain/entities.js';
import type { Deps } from './ports.js';

export function marketUseCases(d: Deps) {
  const compact = (qs: Array<Quote | null>) => qs.filter((q): q is Quote => q !== null);
  return {
    /** Gold price per gram plus a watchlist of popular IDX stocks. */
    async overview() {
      const [gold, stocks] = await Promise.all([
        d.market.getQuote('gold', 'GOLD').catch(() => null),
        Promise.all(WATCHLIST_STOCKS.map((s) => d.market.getQuote('stock', s.symbol).catch(() => null))),
      ]);
      return {
        gold,
        stocks: compact(stocks).map((q) => ({ ...q, name: WATCHLIST_STOCKS.find((s) => s.symbol === q.symbol)?.name ?? q.symbol })),
      };
    },

    async quote(kind: AssetKind, symbol: string) {
      if (kind === 'mutual_fund') throw validation('Reksadana tidak punya harga langsung, isi NAV manual');
      const q = await d.market.getQuote(kind, symbol.trim().toUpperCase());
      return q;
    },
  };
}
