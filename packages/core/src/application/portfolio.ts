import { conflict, notFound, validation } from '../domain/errors.js';
import { assertDate } from '../domain/dates.js';
import { assertPositive, assertPositiveInt } from '../domain/money.js';
import { applyBuy, applySell, summarizePortfolio, toHoldingView } from '../domain/portfolio.js';
import { isManualKind } from '../domain/instruments.js';
import type { AssetKind, Holding, HoldingTrade, HoldingView, Portfolio, Quote } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

const KINDS: AssetKind[] = ['gold', 'stock', 'mutual_fund', 'bond', 'sbn', 'fr'];

/** Live quote when available, else the user's manual price, else cost (flagged `manual`). */
async function resolveQuote(d: Deps, h: Holding): Promise<Quote> {
  if (!isManualKind(h.kind)) {
    const live = await d.market.getQuote(h.kind, h.symbol).catch(() => null);
    if (live) return live;
  }
  return {
    kind: h.kind, symbol: h.symbol, price: h.manualPrice ?? Math.round(h.avgCost), changePct: null,
    asOf: h.manualPriceAt ?? h.createdAt, source: 'manual',
  };
}

export async function buildPortfolio(d: Deps, spaceId: string): Promise<Portfolio> {
  const holdings = (await d.holdings.listBySpace(spaceId)).filter((h) => h.quantity > 0);
  const views: HoldingView[] = await Promise.all(
    holdings.map(async (h) => toHoldingView(h, await resolveQuote(d, h))),
  );
  views.sort((a, b) => b.value - a.value);
  return summarizePortfolio(views);
}

export interface OpenPositionInput {
  kind: AssetKind;
  symbol: string;
  name: string;
  quantity: number;
  price: number;
  date: string;
}

export function portfolioUseCases(d: Deps) {
  const load = async (spaceId: string, id: string): Promise<Holding> => {
    const h = await d.holdings.findById(id);
    if (!h || h.spaceId !== spaceId) throw notFound('Aset tidak ditemukan');
    return h;
  };
  const trade = (h: Holding, userId: string, side: HoldingTrade['side'], quantity: number, price: number, date: string): HoldingTrade => ({
    id: d.ids.next(), holdingId: h.id, side, quantity, price, date, createdBy: userId,
  });

  return {
    async get(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      return buildPortfolio(d, spaceId);
    },

    /** Buys an asset; merges into the existing holding of the same instrument. */
    async buy(userId: string, spaceId: string, input: OpenPositionInput) {
      await requireMember(d, spaceId, userId);
      if (!KINDS.includes(input.kind)) throw validation('Jenis aset tidak valid');
      assertPositive(input.quantity, 'Jumlah');
      assertPositiveInt(input.price, 'Harga beli');
      assertDate(input.date);
      const symbol = input.kind === 'gold' ? 'GOLD' : input.symbol.trim().toUpperCase();
      if (!symbol) throw validation('Kode aset wajib diisi');
      const name = input.name.trim() || (input.kind === 'gold' ? 'Emas' : symbol);

      const existing = await d.holdings.findBySymbol(spaceId, input.kind, symbol);
      if (existing) {
        const next = applyBuy(existing, input.quantity, input.price);
        const updated = { ...existing, ...next };
        await d.holdings.update(updated);
        await d.holdings.addTrade(trade(existing, userId, 'buy', input.quantity, input.price, input.date));
        return updated;
      }
      const now = d.clock.now().toISOString();
      const holding: Holding = {
        id: d.ids.next(), spaceId, kind: input.kind, symbol, name, quantity: input.quantity,
        avgCost: input.price, manualPrice: isManualKind(input.kind) ? input.price : null,
        manualPriceAt: isManualKind(input.kind) ? now : null, createdAt: now,
      };
      await d.holdings.create(holding, trade(holding, userId, 'buy', input.quantity, input.price, input.date));
      return holding;
    },

    async sell(userId: string, spaceId: string, id: string, input: { quantity: number; price: number; date: string }) {
      await requireMember(d, spaceId, userId);
      assertPositive(input.quantity, 'Jumlah');
      assertPositiveInt(input.price, 'Harga jual');
      assertDate(input.date);
      const h = await load(spaceId, id);
      const updated = { ...h, ...applySell(h, input.quantity) };
      await d.holdings.update(updated);
      await d.holdings.addTrade(trade(h, userId, 'sell', input.quantity, input.price, input.date));
      return updated;
    },

    async setManualPrice(userId: string, spaceId: string, id: string, input: { price: number }) {
      await requireMember(d, spaceId, userId);
      assertPositiveInt(input.price, 'Harga / NAV');
      const h = await load(spaceId, id);
      if (!isManualKind(h.kind)) throw conflict('Harga manual hanya untuk reksadana, obligasi, SBN, dan FR');
      const updated = { ...h, manualPrice: input.price, manualPriceAt: d.clock.now().toISOString() };
      await d.holdings.update(updated);
      return updated;
    },

    async detail(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      const h = await load(spaceId, id);
      return { holding: toHoldingView(h, await resolveQuote(d, h)), trades: await d.holdings.listTrades(id) };
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      await load(spaceId, id);
      await d.holdings.delete(id);
    },
  };
}
