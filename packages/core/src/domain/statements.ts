/**
 * Readers for e-statement text (already pulled out of the PDF as lines). Pure functions, no PDF library here:
 * the web app turns each page into lines and hands them over, so these can be tested with plain strings.
 *
 * Supported layouts: Bank Jago "Main Pocket", blu by BCA Digital, Bank Syariah Indonesia (BSI), Bibit.
 * Amounts are rounded to whole Rupiah because the app stores money as integers; the exact value is kept in `exact`.
 */

export type StatementBank = 'jago' | 'blu' | 'bsi';

export interface StatementRow {
  date: string;
  /** Signed, whole Rupiah. Negative is money going out. */
  amount: number;
  /** Signed, with cents (used only for the balance check). */
  exact: number;
  note: string;
  balance: number | null;
}

export interface ParsedStatement {
  kind: 'bank';
  bank: StatementBank;
  /** Account number or pocket number, when the header shows one. */
  account: string;
  rows: StatementRow[];
  /** Balance just before the first row, so a wallet created with it ends on the statement's closing balance. */
  opening: number | null;
  closing: number | null;
  from: string | null;
  to: string | null;
  /** Rows whose running balance did and did not follow from the previous one. */
  balanceOk: number;
  balanceBad: number;
  /** Rows dropped because they round to Rp 0 (for example a few cents of interest). */
  zeroRows: number;
  /** Lines that looked like a transaction but could not be read. */
  unreadable: number;
}

export interface BibitTrade {
  kind: 'mutual_fund' | 'fr';
  name: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  /** Whole Rupiah per unit. */
  price: number;
  date: string;
}

export interface ParsedBibit {
  kind: 'bibit';
  trades: BibitTrade[];
  /** Coupon lines are ignored on purpose: the same money already shows up in the bank statement. */
  couponLines: number;
  /** Empty or cancelled lines (no units). */
  ignored: number;
  unreadable: number;
  from: string | null;
  to: string | null;
}

export type ParsedStatementFile = ParsedStatement | ParsedBibit;

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, ags: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
const DATE_START = /^\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(20\d{2})(?!\d)/;
const TIME_ONLY = /^\s*\d{1,2}:\d{2}(:\d{2})?\s*(WIB|WITA|WIT)?\s*$/;

function isoDate(d: string, mon: string, y: string): string | null {
  const m = MONTHS[mon.slice(0, 3).toLowerCase()];
  const day = Number(d);
  if (!m || day < 1 || day > 31) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function startDate(line: string): { date: string; rest: string } | null {
  const m = DATE_START.exec(line);
  if (!m) return null;
  const date = isoDate(m[1]!, m[2]!, m[3]!);
  return date ? { date, rest: line.slice(m[0].length) } : null;
}

/** Indonesian style: dots for thousands, comma for decimals ("1.234.567,89"). A lone "14.000" is thousands. */
export function idNumber(tok: string): number | null {
  let t = tok.trim().replace(/^Rp\.?\s*/i, '');
  let sign = 1;
  if (/^[-−–]/.test(t)) { sign = -1; t = t.slice(1).trim(); } else if (t.startsWith('+')) t = t.slice(1).trim();
  if (!/^\d[\d.]*(,\d+)?$/.test(t)) return null;
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(/\./g, ''));
  return Number.isFinite(n) ? sign * n : null;
}

/** English style: commas for thousands, dot for decimals ("1,997.1108"). */
export function enNumber(tok: string): number | null {
  const t = tok.trim().replace(/^Rp\s*/i, '');
  if (!/^\d[\d,]*(\.\d+)?$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
const parts = (s: string) => s.split(/\s{2,}/).map(squash).filter(Boolean);
const joinNote = (...p: string[]) => p.map(squash).filter(Boolean).join(' · ').slice(0, 200);
const round = (n: number) => Math.round(n);

export function detectStatement(lines: string[]): 'jago' | 'blu' | 'bsi' | 'bibit' | null {
  const head = lines.slice(0, 80).join('\n');
  const all = lines.join('\n');
  if (/Transaction History/i.test(head) && /(Mutual Fund|SBN Retail|FR Bonds)/i.test(all) && /BIBIT|Txn\. Date/i.test(all)) return 'bibit';
  if (/bluAccount/i.test(all) && /Sisa Saldo/i.test(all)) return 'blu';
  if (/Main Pocket|Bank Jago|PT Bank Jago/i.test(head) || (/Source\/Destination/i.test(all) && /Transaction Details/i.test(all))) return 'jago';
  if (/blu\b/i.test(head) && /(BCA Digital|bluAccount)/i.test(all)) return 'blu';
  if (/bluAccount/i.test(all) && /Sisa Saldo/i.test(all)) return 'blu';
  if (/LAPORAN REKENING/i.test(head) || (/Bank Syariah Indonesia|BSI/i.test(head) && /Dana (Masuk|Keluar)/i.test(all))) return 'bsi';
  return null;
}

function finish(bank: StatementBank, account: string, rows: StatementRow[], extra: { unreadable: number; zeroRows: number; closing: number | null }): ParsedStatement {
  let ok = 0, bad = 0;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!;
    if (a.balance === null || b.balance === null) continue;
    if (Math.abs(a.balance + b.exact - b.balance) <= 1) ok++; else bad++;
  }
  const first = rows[0];
  const opening = first && first.balance !== null ? round(first.balance - first.exact) : null;
  const last = rows[rows.length - 1];
  return {
    kind: 'bank', bank, account, rows, opening,
    closing: extra.closing ?? (last?.balance ?? null),
    from: first?.date ?? null, to: last?.date ?? null,
    balanceOk: ok, balanceBad: bad, zeroRows: extra.zeroRows, unreadable: extra.unreadable,
  };
}

/** Pushes a row; amounts that round to zero are counted, not stored. */
function push(rows: StatementRow[], zero: { n: number }, date: string, exact: number, note: string, balance: number | null) {
  const amount = round(exact);
  if (amount === 0) { zero.n++; return; }
  rows.push({ date, amount, exact, note, balance });
}

export function parseJago(lines: string[]): ParsedStatement {
  const rows: StatementRow[] = [];
  const zero = { n: 0 };
  let unreadable = 0;
  const account = /Main Pocket\s+(\d{6,})/i.exec(lines.join('\n'))?.[1] ?? '';
  const closing = (() => { const m = /Latest Balance[^\n]*?IDR\s+([\d.,]+)/i.exec(lines.join('\n')); return m ? idNumber(m[1]!) : null; })();
  const amountTail = /^(.*?)\s+([+-]\s?[\d.]+(?:,\d+)?)\s+(-?[\d.]+(?:,\d+)?)\s*$/;
  for (let i = 0; i < lines.length; i++) {
    const sd = startDate(lines[i]!);
    if (!sd) continue;
    const m = amountTail.exec(sd.rest);
    if (!m) { if (/[+-]\s?\d[\d.]*(,\d+)?\s+-?\d/.test(sd.rest)) unreadable++; continue; }
    const exact = idNumber(m[2]!.replace(/\s/g, ''));
    const balance = idNumber(m[3]!);
    if (exact === null) { unreadable++; continue; }
    // the next line is "HH:MM  counterparty   ID# ..."
    let sub = '';
    const next = lines[i + 1] ?? '';
    if (/^\s*\d{1,2}:\d{2}/.test(next)) sub = next.replace(/^\s*\d{1,2}:\d{2}\s*/, '').replace(/ID#.*$/, '');
    push(rows, zero, sd.date, exact, joinNote(parts(m[1]!).join(' · '), sub), balance);
  }
  return finish('jago', account, rows, { unreadable, zeroRows: zero.n, closing });
}

export function parseBlu(lines: string[]): ParsedStatement {
  const rows: StatementRow[] = [];
  const zero = { n: 0 };
  let unreadable = 0;
  const account = /bluAccount\s*-\s*([\d ]{8,})/i.exec(lines.join('\n'))?.[1]?.replace(/\s/g, '') ?? '';
  const amountLine = /(?:^|\s)(-\s?)?([\d.]+,\d{2})\s+([\d.]+,\d{2})\s*$/;
  for (let i = 0; i < lines.length; i++) {
    const sd = startDate(lines[i]!);
    if (!sd) continue;
    const text: string[] = [sd.rest];
    let found: { neg: boolean; amount: number; balance: number; idx: number } | null = null;
    // the record spans the date line, a time line, the amount line and one detail line
    for (let j = i; j < Math.min(lines.length, i + 6); j++) {
      if (j > i && startDate(lines[j]!)) break;
      const src = j === i ? sd.rest : lines[j]!;
      if (j > i && !TIME_ONLY.test(src)) text.push(src);
      const am = amountLine.exec(src);
      if (am) {
        const a = idNumber(am[2]!), b = idNumber(am[3]!);
        if (a !== null && b !== null) {
          found = { neg: !!am[1], amount: a, balance: b, idx: j };
          if (j === i) text[0] = src.slice(0, am.index);
          else text.pop();
          break;
        }
      }
    }
    if (!found) { unreadable++; continue; }
    const detail = lines[found.idx + 1] ?? '';
    const detailOk = detail.trim() && !startDate(detail) && !TIME_ONLY.test(detail) && !/(PT Bank|Disclaimer|halaman|page \d)/i.test(detail);
    push(rows, zero, sd.date, found.neg ? -found.amount : found.amount, joinNote(text.flatMap(parts).join(' · '), detailOk ? parts(detail).join(' · ') : ''), found.balance);
  }
  return finish('blu', account, rows, { unreadable, zeroRows: zero.n, closing: null });
}

export function parseBsi(lines: string[]): ParsedStatement {
  const rows: StatementRow[] = [];
  const zero = { n: 0 };
  let unreadable = 0;
  const all = lines.join('\n');
  const account = /(?:No\.?\s*Rekening|Nomor\s*Rekening|Account\s*No\.?)\s*:?\s*(\d{8,})/i.exec(all)?.[1] ?? '';
  const rec = /^(.*?)\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s*$/;
  for (const line of lines) {
    const sd = startDate(line);
    if (!sd) continue;
    const m = rec.exec(sd.rest);
    if (!m) { if (/Dana (Masuk|Keluar)/i.test(sd.rest)) unreadable++; continue; }
    const debit = idNumber(m[2]!), credit = idNumber(m[3]!), balance = idNumber(m[4]!);
    if (debit === null || credit === null) { unreadable++; continue; }
    let detail = squash(m[1]!).replace(/^Dana (Masuk|Keluar)\s*/i, '');
    detail = detail.replace(/\s+\d{6,}$/, ''); // trailing reference number
    const exact = credit > 0 && debit === 0 ? credit : debit > 0 && credit === 0 ? -debit : null;
    if (exact === null) { unreadable++; continue; }
    push(rows, zero, sd.date, exact, joinNote(detail), balance);
  }
  const closing = (() => { const mm = /Saldo Akhir[^\d]*([\d.]+,\d{2})/i.exec(all); return mm ? idNumber(mm[1]!) : null; })();
  return finish('bsi', account, rows, { unreadable, zeroRows: zero.n, closing });
}

export function parseBibit(lines: string[]): ParsedBibit {
  const trades: BibitTrade[] = [];
  let section: 'fund' | 'pending' | 'coupon' | 'fr' | 'none' = 'none';
  let couponLines = 0, unreadable = 0, ignored = 0;
  const dates: string[] = [];
  const fund = /^(.+?)\s+(Buy|Sell|Unit Dividend|Switch In|Switch Out)\s+(-|[\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)\s+(-|[\d,]+(?:\.\d+)?)\s+(-|[\d,]+(?:\.\d+)?)\s*$/;
  const fr = /^(\d{1,2}\s+[A-Za-z]{3,9}\.?\s+20\d{2})\s+\d{1,2}\s+[A-Za-z]{3,9}\.?\s+20\d{2}\s+(.+?)\s+(Buy|Sell)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)%\s+(-|[\d,]+(?:\.\d+)?)\s+(-|[\d,]+(?:\.\d+)?)\s*$/;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (/Pending\s+Mutual\s+Fund/i.test(line)) { section = 'pending'; continue; }
    if (/SBN\s+Retail\s*-\s*Coupon/i.test(line)) { section = 'coupon'; continue; }
    if (/FR\s+Bonds\s*-\s*Transaction/i.test(line)) { section = 'fr'; continue; }
    if (/^\s*Mutual\s+Fund\s*-\s*IDR/i.test(line)) { section = 'fund'; continue; }
    const sd = startDate(line);
    if (!sd) continue;
    dates.push(sd.date);
    if (section === 'coupon') { couponLines++; continue; }
    if (section === 'fund') {
      const m = fund.exec(sd.rest);
      if (!m) { unreadable++; continue; }
      if (m[3] === '-') { ignored++; continue; } // a cancelled or empty line, nothing moved
      const units = enNumber(m[3]!), nav = enNumber(m[4]!);
      // dividends paid out as extra units and switches in raise the holding like a purchase; switches out lower it
      const side = /^(Sell|Switch Out)$/i.test(m[2]!) ? 'sell' : 'buy';
      const value = enNumber(side === 'buy' ? m[5]! : m[6]!);
      if (!units || !nav || units <= 0 || Math.round(nav) <= 0) { unreadable++; continue; }
      const name = squash(m[1]!);
      // The price is the NAV, whole Rupiah. Using it keeps unit counts exact, value may differ by well under 0.1%.
      void value;
      trades.push({ kind: 'mutual_fund', name, symbol: name.toUpperCase(), side, quantity: units, price: Math.round(nav), date: sd.date });
    } else if (section === 'fr') {
      const m = fr.exec(line.trim());
      if (!m) { unreadable++; continue; }
      const dm = DATE_START.exec(m[1]!);
      const date = dm ? isoDate(dm[1]!, dm[2]!, dm[3]!) : null;
      const units = enNumber(m[4]!);
      const side = m[3] === 'Buy' ? 'buy' : 'sell';
      const value = enNumber(side === 'buy' ? m[6]! : m[7]!);
      if (!date || !units || !value || units <= 0) { unreadable++; continue; }
      const name = squash(m[2]!);
      trades.push({ kind: 'fr', name, symbol: name.toUpperCase(), side, quantity: units, price: Math.max(1, Math.round(value / units)), date });
    }
  }
  dates.sort();
  return { kind: 'bibit', trades, couponLines, ignored, unreadable, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null };
}

/** Detects which statement the lines are, then reads it. `null` when the layout is not recognised. */
export function parseStatement(lines: string[]): ParsedStatementFile | null {
  const kind = detectStatement(lines);
  if (kind === 'jago') return parseJago(lines);
  if (kind === 'blu') return parseBlu(lines);
  if (kind === 'bsi') return parseBsi(lines);
  if (kind === 'bibit') return parseBibit(lines);
  return null;
}
