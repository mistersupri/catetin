import { validation } from './errors.js';
import type { Holding, HoldingView, Portfolio, Quote } from './entities.js';

/** Weighted-average cost buy. */
export function applyBuy(h: Pick<Holding, 'quantity' | 'avgCost'>, qty: number, price: number) {
  const quantity = h.quantity + qty;
  const avgCost = (h.quantity * h.avgCost + qty * price) / quantity;
  return { quantity, avgCost };
}

/** Selling reduces quantity; the average cost of what remains is unchanged. */
export function applySell(h: Pick<Holding, 'quantity' | 'avgCost'>, qty: number) {
  if (qty > h.quantity + 1e-9) throw validation('Jumlah jual melebihi kepemilikan');
  const quantity = Math.max(0, +(h.quantity - qty).toFixed(8));
  return { quantity, avgCost: h.avgCost };
}

export function toHoldingView(h: Holding, quote: Quote): HoldingView {
  const value = Math.round(h.quantity * quote.price);
  const cost = Math.round(h.quantity * h.avgCost);
  const pnl = value - cost;
  return {
    ...h,
    price: quote.price,
    priceSource: quote.source,
    priceAsOf: quote.asOf,
    changePct: quote.changePct,
    value,
    cost,
    pnl,
    pnlPct: cost === 0 ? 0 : pnl / cost,
  };
}

export function summarizePortfolio(holdings: HoldingView[]): Portfolio {
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const totalCost = holdings.reduce((s, h) => s + h.cost, 0);
  const totalPnl = totalValue - totalCost;
  return { holdings, totalValue, totalCost, totalPnl, totalPnlPct: totalCost === 0 ? 0 : totalPnl / totalCost };
}
