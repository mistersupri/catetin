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

  const uc = {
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

    /**
     * Brings in trades read from a platform statement (e.g. Bibit). Safe to repeat: a trade with the same day, side,
     * units and price is skipped. A sale whose purchase is not in the data (it happened before the statement starts)
     * is skipped and reported, never invented.
     */
    async importTrades(userId: string, spaceId: string, input: { trades: ImportTradeInput[] }) {
      await requireMember(d, spaceId, userId);
      if (input.trades.length === 0) throw validation('Tidak ada transaksi untuk diimpor');
      if (input.trades.length > 2000) throw validation('Maksimal 2.000 transaksi sekali impor');
      const ordered = [...input.trades].sort((a, b) => a.date.localeCompare(b.date) || (a.side === b.side ? 0 : a.side === 'buy' ? -1 : 1));
      const result = { added: 0, duplicates: 0, skipped: [] as Array<{ name: string; date: string; side: 'buy' | 'sell'; reason: string }> };
      for (const t of ordered) {
        if (!['mutual_fund', 'bond', 'sbn', 'fr'].includes(t.kind)) throw validation('Jenis aset tidak didukung untuk impor');
        assertPositive(t.quantity, 'Jumlah');
        assertPositiveInt(t.price, 'Harga');
        assertDate(t.date);
        const symbol = t.symbol.trim().toUpperCase();
        const existing = await d.holdings.findBySymbol(spaceId, t.kind, symbol);
        if (existing) {
          const trades = await d.holdings.listTrades(existing.id);
          if (trades.some((x) => x.date === t.date && x.side === t.side && Math.abs(x.quantity - t.quantity) < 1e-6 && x.price === t.price)) { result.duplicates++; continue; }
        }
        if (t.side === 'buy') {
          await uc.buy(userId, spaceId, { kind: t.kind, symbol, name: t.name, quantity: t.quantity, price: t.price, date: t.date });
          result.added++;
          continue;
        }
        if (!existing) { result.skipped.push({ name: t.name, date: t.date, side: 'sell', reason: 'Pembeliannya tidak ada di data ini (sebelum periode berkas). Tambahkan posisi awalnya dulu lewat Investasi, lalu impor ulang.' }); continue; }
        const qty = t.quantity > existing.quantity && t.quantity - existing.quantity < 0.001 ? existing.quantity : t.quantity; // 4-decimal unit rounding
        if (qty > existing.quantity + 1e-9) { result.skipped.push({ name: t.name, date: t.date, side: 'sell', reason: 'Jumlah unit yang dijual lebih besar dari yang tercatat dimiliki.' }); continue; }
        await uc.sell(userId, spaceId, existing.id, { quantity: qty, price: t.price, date: t.date });
        result.added++;
      }
      // Funds have no live price: show the latest NAV seen in the statement, marked as manual, until the user updates it.
      const latest = new Map<string, ImportTradeInput>();
      for (const t of ordered) { const k = `${t.kind}|${t.symbol.trim().toUpperCase()}`; const cur = latest.get(k); if (!cur || t.date >= cur.date) latest.set(k, t); }
      for (const t of latest.values()) {
        const h = await d.holdings.findBySymbol(spaceId, t.kind, t.symbol.trim().toUpperCase());
        if (!h) continue;
        const newest = (await d.holdings.listTrades(h.id)).reduce((m, x) => (x.date > m ? x.date : m), '');
        if (t.date >= newest) await d.holdings.update({ ...h, manualPrice: t.price, manualPriceAt: `${t.date}T00:00:00.000Z` });
      }
      return result;
    },
  };
  return uc;
}

export interface ImportTradeInput {
  kind: 'mutual_fund' | 'bond' | 'sbn' | 'fr';
  symbol: string;
  name: string;
  side: 'buy' | 'sell';
  quantity: number;
  /** Whole Rupiah per unit (NAV rounded). */
  price: number;
  date: string;
}
