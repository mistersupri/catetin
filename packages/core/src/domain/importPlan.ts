import type { ImportRowInput } from '../application/transactions.js';

/** One money movement read from a statement or a spreadsheet, before it is matched to wallets and categories. */
export interface PlanCandidate {
  /** Which account it came from (the key the user maps to a wallet). */
  account: string;
  date: string;
  /** Signed whole Rupiah: negative is money going out. */
  amount: number;
  note: string;
  /** Category name as written in the file (spreadsheet only). */
  category?: string;
  /** Spreadsheet only: this row's id and the id of the row it was matched with. */
  id?: string;
  pairId?: string;
}

export interface PlanOptions {
  /** account key -> wallet id. Accounts without a wallet are left out. */
  wallets: Record<string, string>;
  /** category name in the file -> category id (or null for "leave empty"). */
  categories: Record<string, string | null>;
  /** category id -> kind, so a category is only attached to rows of the same kind. */
  categoryKinds: Record<string, 'income' | 'expense'>;
  /** Also pair rows that carry no pair id when the text hints at an own-account transfer. */
  autoPair: boolean;
}

export interface PlanResult {
  rows: ImportRowInput[];
  /** Out and in rows folded into one transfer. */
  pairs: number;
  /** Rows left out because their account has no wallet. */
  noWallet: number;
  /** Rows that kept no category because the chosen one is of the other kind (income vs expense). */
  kindMismatch: number;
  /** Pairs whose two sides differed in amount (a fee), settled with an extra expense or income. */
  withFee: number;
}

const OWN_HINT = /rekening sendiri|antar ?rekening|antar ?bank sendiri|kantong|pocket|bca digital|\bblu\b|bank jago|\bjago\b|syariah indonesia|\bbsi\b|ke rekening sendiri|dari rekening sendiri/i;
const DAY = 86_400_000;
const dayNumber = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;

/** Turns candidates into import rows: wallets, categories, and own-account transfers instead of income plus expense. */
export function planImport(cands: PlanCandidate[], opt: PlanOptions): PlanResult {
  const res: PlanResult = { rows: [], pairs: 0, noWallet: 0, kindMismatch: 0, withFee: 0 };
  const live = cands.filter((c) => {
    if (opt.wallets[c.account]) return true;
    res.noWallet++;
    return false;
  });
  const used = new Set<PlanCandidate>();

  const transfer = (out: PlanCandidate, inn: PlanCandidate) => {
    const from = opt.wallets[out.account]!, to = opt.wallets[inn.account]!;
    const o = Math.abs(out.amount), i = Math.abs(inn.amount);
    const moved = Math.min(o, i);
    res.rows.push({ date: out.date, type: 'transfer', amount: moved, note: out.note, walletId: from, toWalletId: to });
    if (o > i) { res.rows.push({ date: out.date, type: 'expense', amount: o - i, note: `Biaya transfer · ${out.note}`.slice(0, 200), walletId: from, categoryId: null }); res.withFee++; }
    if (i > o) { res.rows.push({ date: inn.date, type: 'income', amount: i - o, note: `Selisih transfer · ${inn.note}`.slice(0, 200), walletId: to, categoryId: null }); res.withFee++; }
    used.add(out); used.add(inn);
    res.pairs++;
  };

  // 1) pairs the spreadsheet already settled
  const byId = new Map<string, PlanCandidate>();
  for (const c of live) if (c.id) byId.set(c.id, c);
  for (const c of live) {
    if (used.has(c) || c.amount >= 0 || !c.pairId) continue;
    const other = byId.get(c.pairId);
    if (other && !used.has(other) && other.amount > 0 && other.account !== c.account) transfer(c, other);
  }

  // 2) pairs found by amount and date, only when the text hints at one's own accounts
  if (opt.autoPair) {
    const ins = live.filter((c) => c.amount > 0 && !used.has(c));
    for (const out of live.filter((c) => c.amount < 0 && !used.has(c))) {
      let best: PlanCandidate | null = null, bestGap = 3;
      for (const inn of ins) {
        if (used.has(inn) || inn.account === out.account || inn.amount !== -out.amount) continue;
        if (!OWN_HINT.test(out.note) && !OWN_HINT.test(inn.note)) continue;
        const gap = Math.abs(dayNumber(inn.date) - dayNumber(out.date));
        if (gap < bestGap) { best = inn; bestGap = gap; }
      }
      if (best) transfer(out, best);
    }
  }

  // 3) everything else is income or expense
  for (const c of live) {
    if (used.has(c)) continue;
    const type = c.amount < 0 ? 'expense' : 'income';
    let categoryId: string | null = null;
    const wanted = c.category ? opt.categories[c.category] ?? null : null;
    if (wanted) {
      if (opt.categoryKinds[wanted] === type) categoryId = wanted; else res.kindMismatch++;
    }
    res.rows.push({ date: c.date, type, amount: Math.abs(c.amount), note: c.note, walletId: opt.wallets[c.account]!, categoryId });
  }
  res.rows.sort((a, b) => a.date.localeCompare(b.date));
  return res;
}

// ---------------------------------------------------------------------------------------------------------------
// Spreadsheet ledgers

import type { Cell } from './xlsx.js';
import { parseDate, parseMoney } from './csvImport.js';

export interface LedgerRead {
  sheet: string;
  candidates: PlanCandidate[];
  skipped: number;
  /** Distinct values of the account column, with the row count of each. */
  accounts: Array<{ name: string; rows: number }>;
  /** Distinct category names, with the row count of each. */
  categories: Array<{ name: string; rows: number }>;
}

const cellText = (c: Cell | undefined) => (c === null || c === undefined ? '' : String(c).trim());
const norm = (c: Cell | undefined) => cellText(c).toLowerCase();

function cellAmount(c: Cell | undefined): number | null {
  if (c === null || c === undefined || c === '') return null;
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  return parseMoney(c);
}

function readSheet(name: string, rows: Cell[][]): LedgerRead | null {
  let h = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = (rows[i] ?? []).map(norm);
    if (r.some((x) => /^(tanggal|tgl|date)$/.test(x)) && r.some((x) => /^(masuk|keluar|kredit|debit|debet|credit|pemasukan|pengeluaran|nominal|jumlah|amount)$/.test(x))) { h = i; break; }
  }
  if (h < 0) return null;
  const head = (rows[h] ?? []).map(norm);
  const col = (re: RegExp) => { const i = head.findIndex((x) => re.test(x)); return i < 0 ? null : i; };
  const cDate = col(/^(tanggal|tgl|date)$/)!;
  const cAcc = col(/^(rekening|akun|dompet|account|wallet)$/);
  const cCat = col(/^(kategori|category)$/);
  const cNote = col(/^(keterangan|deskripsi|catatan|description|note|uraian)$/);
  const cIn = col(/^(masuk|kredit|credit|pemasukan)$/);
  const cOut = col(/^(keluar|debit|debet|pengeluaran)$/);
  const cAmt = col(/^(nominal|jumlah|amount)$/);
  const cId = col(/^id$/);
  const cPair = col(/^id pasangan$/);
  if (cIn === null && cOut === null && cAmt === null) return null;

  const candidates: PlanCandidate[] = [];
  const accs = new Map<string, number>(), cats = new Map<string, number>();
  let skipped = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (r.every((c) => c === null || c === '')) continue;
    const dv = r[cDate];
    const date = typeof dv === 'string' ? (/^\d{4}-\d{2}-\d{2}$/.test(dv) ? dv : parseDate(dv)) : null;
    let amount: number | null = null;
    if (cIn !== null || cOut !== null) {
      const inn = cellAmount(cIn !== null ? r[cIn] : null) ?? 0, out = cellAmount(cOut !== null ? r[cOut] : null) ?? 0;
      amount = Math.round(Math.abs(inn)) - Math.round(Math.abs(out));
    } else if (cAmt !== null) {
      const a = cellAmount(r[cAmt]);
      amount = a === null ? null : Math.round(a);
    }
    if (!date || !amount) { skipped++; continue; }
    const account = cAcc !== null ? cellText(r[cAcc]) || 'Tanpa nama' : 'Berkas ini';
    const category = cCat !== null ? cellText(r[cCat]) : '';
    accs.set(account, (accs.get(account) ?? 0) + 1);
    if (category) cats.set(category, (cats.get(category) ?? 0) + 1);
    candidates.push({
      account, date, amount, note: (cNote !== null ? cellText(r[cNote]) : '').slice(0, 200), category: category || undefined,
      id: cId !== null ? cellText(r[cId]) || undefined : undefined, pairId: cPair !== null ? cellText(r[cPair]) || undefined : undefined,
    });
  }
  if (candidates.length === 0) return null;
  const list = (m: Map<string, number>) => [...m].map(([n, rows]) => ({ name: n, rows }));
  return { sheet: name, candidates, skipped, accounts: list(accs), categories: list(cats) };
}

/**
 * Finds the transaction table in a workbook. When several sheets look like one (a summary of unpaired rows is a subset of the
 * main ledger), the sheet with the most rows is used so nothing is counted twice.
 */
export function readLedger(sheets: Array<{ name: string; rows: Cell[][] }>): LedgerRead | null {
  let best: LedgerRead | null = null;
  for (const s of sheets) {
    const r = readSheet(s.name, s.rows);
    if (r && (!best || r.candidates.length > best.candidates.length)) best = r;
  }
  return best;
}
