import { validation } from '../domain/errors.js';
import { WATCHLIST_STOCKS } from '../domain/defaults.js';
import { isManualKind, searchInstruments } from '../domain/instruments.js';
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

    /** Antam (sell and buyback) and the world gold price. Each side is null when its source cannot be read. */
    async gold() {
      const [antam, global] = await Promise.all([
        d.gold?.antam().catch(() => null) ?? null,
        d.gold?.global().catch(() => null) ?? null,
      ]);
      return { antam, global };
    },

    /** Search the bundled instrument catalog (stocks, funds, SBN, FR). Prices are not part of it. */
    instruments(kind: AssetKind, query: string) {
      return { items: searchInstruments(kind, query) };
    },

    async quote(kind: AssetKind, symbol: string) {
      if (isManualKind(kind)) throw validation('Harga untuk jenis ini diisi manual');
      const q = await d.market.getQuote(kind, symbol.trim().toUpperCase());
      return q;
    },
  };
}
