import type { TransactionType } from './entities.js';

/** Splits CSV/TSV text into rows. Handles quotes, escaped quotes, and `,` `;` or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length - 1;
  const sep = [';', '\t', ','].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
  return rows;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, aug: 8, agt: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };

/** Reads `2026-12-05`, `05/12/2026`, `5-12-26`, `5 Des 2026` (day first) into `YYYY-MM-DD`; null if it is not a real date. */
export function parseDate(s: string): string | null {
  const v = s.trim().toLowerCase().replace(/,/g, ' ').split(/[ t]/)[0] === s.trim().toLowerCase() ? s.trim().toLowerCase() : s.trim().toLowerCase().replace(/\s+\d{1,2}:\d{2}.*$/, '');
  let y: number, m: number, d: number;
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ t].*)?$/.exec(v))) { y = +r[1]!; m = +r[2]!; d = +r[3]!; }
  else if ((r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ t].*)?$/.exec(v))) { d = +r[1]!; m = +r[2]!; y = +r[3]!; if (y < 100) y += 2000; }
  else if ((r = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{2,4})$/.exec(v))) { d = +r[1]!; m = MONTHS[r[2]!] ?? 0; y = +r[3]!; if (y < 100) y += 2000; }
  else return null;
  if (m < 1 || m > 12 || d < 1) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > last || y < 1990 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Reads `1.250.000,00`, `1,250,000.00`, `Rp 50.000`, `(50.000)`, `-50000`, `50.000 DB` into a signed whole number (Rupiah). */
export function parseMoney(s: string): number | null {
  let v = s.trim().toLowerCase().replace(/rp\.?/g, '').replace(/\s/g, '');
  if (!v) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(v)) { sign = -1; v = v.slice(1, -1); }
  if (/(db|d)$/.test(v) && /\d/.test(v)) { sign = -1; v = v.replace(/(db|d)$/, ''); }
  else if (/(cr|k)$/.test(v) && /\d/.test(v)) v = v.replace(/(cr|k)$/, '');
  if (v.startsWith('-')) { sign = -sign; v = v.slice(1); } else if (v.startsWith('+')) v = v.slice(1);
  if (!/^[\d.,]+$/.test(v)) return null;
  // the last separator is the decimal one only when followed by 1-2 digits (e.g. ,00 or .5)
  const m = /^(.*?)[.,](\d{1,2})$/.exec(v);
  const whole = (m ? m[1]! : v).replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole)) return null;
  const n = Number(whole) + (m && Number(m[2]) >= 50 && m[2]!.length === 2 ? 1 : 0);
  return Number.isSafeInteger(n) ? sign * n : null;
}

export interface CsvMapping {
  date: number; description: number | null;
  /** `signed`: one amount column, negative is an expense. `split`: separate expense and income columns. */
  amountMode: 'signed' | 'split';
  amount: number | null; expense: number | null; income: number | null;
  /** Some exports list expenses as positive numbers. */
  positiveIsExpense: boolean;
}
export interface ImportDraft { date: string; type: Exclude<TransactionType, 'transfer'>; amount: number; note: string }
export interface ImportResult { drafts: ImportDraft[]; skipped: number }

const find = (header: string[], ...words: RegExp[]) => {
  for (const w of words) { const i = header.findIndex((h) => w.test(h.toLowerCase())); if (i >= 0) return i; }
  return null;
};

/** Best-effort column guess from a header row (Indonesian and English bank/e-wallet exports). */
export function guessMapping(header: string[]): CsvMapping {
  const date = find(header, /tanggal|tgl|date|waktu/) ?? 0;
  const description = find(header, /keterangan|deskripsi|uraian|description|remark|narasi|berita|catatan|merchant/);
  const expense = find(header, /^(debit|debet|db|keluar|pengeluaran|withdrawal)$/, /debit|debet|keluar|pengeluaran/);
  const income = find(header, /^(kredit|credit|cr|masuk|pemasukan|deposit)$/, /kredit|credit|masuk|pemasukan/);
  const amount = find(header, /^(jumlah|nominal|amount|mutasi|nilai)$/, /jumlah|nominal|amount|mutasi/);
  if (expense !== null && income !== null && expense !== income) return { date, description, amountMode: 'split', amount, expense, income, positiveIsExpense: false };
  return { date, description, amountMode: 'signed', amount: amount ?? Math.max(0, header.length - 1), expense: null, income: null, positiveIsExpense: false };
}

/** Turns data rows into transaction drafts. Rows without a valid date or a non-zero amount are skipped and counted. */
export function rowsToDrafts(rows: string[][], map: CsvMapping): ImportResult {
  const drafts: ImportDraft[] = [];
  let skipped = 0;
  for (const r of rows) {
    const date = parseDate(r[map.date] ?? '');
    if (!date) { skipped++; continue; }
    let type: ImportDraft['type'], amount: number;
    if (map.amountMode === 'split') {
      const e = map.expense !== null ? Math.abs(parseMoney(r[map.expense] ?? '') ?? 0) : 0;
      const i = map.income !== null ? Math.abs(parseMoney(r[map.income] ?? '') ?? 0) : 0;
      if (e > 0 && i === 0) { type = 'expense'; amount = e; } else if (i > 0 && e === 0) { type = 'income'; amount = i; } else { skipped++; continue; }
    } else {
      const a = map.amount !== null ? parseMoney(r[map.amount] ?? '') : null;
      if (!a) { skipped++; continue; }
      const negative = map.positiveIsExpense ? a > 0 : a < 0;
      type = negative ? 'expense' : 'income'; amount = Math.abs(a);
    }
    drafts.push({ date, type, amount, note: (map.description !== null ? r[map.description] ?? '' : '').slice(0, 200) });
  }
  return { drafts, skipped };
}

/** Stable 53-bit hash (cyrb53) used to give an imported row the same id every time, so re-importing a file adds nothing new. */
export function stableHash(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
