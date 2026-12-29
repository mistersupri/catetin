import { guessMapping, parseCsv, parseStatement, readLedger, readXlsx, type LedgerRead, type ParsedStatementFile } from '@catetin/core';

export type Loaded =
  | { id: string; name: string; kind: 'grid'; grid: string[][] }
  | { id: string; name: string; kind: 'statement'; parsed: ParsedStatementFile }
  | { id: string; name: string; kind: 'ledger'; ledger: LedgerRead };

const MAX_BYTES = 25_000_000;
let seq = 0;

/** Reads a chosen file: CSV, Excel or a bank/investment PDF. Throws a message that is fine to show the user. */
export async function readImportFile(f: File): Promise<Loaded> {
  if (f.size > MAX_BYTES) throw new Error(`${f.name}: berkas terlalu besar (maksimal 25 MB).`);
  const id = `${f.name}-${f.size}-${seq++}`;
  const lower = f.name.toLowerCase();
  const buf = await f.arrayBuffer();
  const head = new Uint8Array(buf, 0, Math.min(5, buf.byteLength));
  const isPdf = lower.endsWith('.pdf') || (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46);
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (isPdf) {
    const { pdfLines } = await import('./pdfText');
    let lines: string[];
    try { lines = await pdfLines(buf); } catch (e) { throw new Error(`${f.name}: ${(e as Error).message}`); }
    const parsed = parseStatement(lines);
    if (!parsed) throw new Error(`${f.name}: bentuk PDF ini belum dikenali. Yang didukung: e-statement Jago, blu BCA Digital, BSI, dan riwayat transaksi Bibit.`);
    if ((parsed.kind === 'bank' && parsed.rows.length === 0) || (parsed.kind === 'bibit' && parsed.trades.length === 0)) throw new Error(`${f.name}: tidak ada transaksi yang terbaca di PDF ini.`);
    return { id, name: f.name, kind: 'statement', parsed };
  }
  if (isZip || lower.endsWith('.xlsx')) {
    let sheets;
    try { sheets = await readXlsx(new Uint8Array(buf)); } catch (e) { throw new Error(`${f.name}: ${(e as Error).message}`); }
    const ledger = readLedger(sheets);
    if (ledger) return { id, name: f.name, kind: 'ledger', ledger };
    const first = sheets.find((s) => s.rows.length > 1);
    if (!first) throw new Error(`${f.name}: lembar kerjanya kosong.`);
    const grid = first.rows.map((r) => r.map((c) => (c === null ? '' : String(c))));
    return { id, name: f.name, kind: 'grid', grid };
  }
  if (lower.endsWith('.xls')) throw new Error(`${f.name}: format .xls lama belum didukung. Simpan ulang sebagai .xlsx atau CSV.`);
  const rows = parseCsv(new TextDecoder().decode(buf));
  if (rows.length < 2) throw new Error(`${f.name}: isi berkas kosong atau bukan CSV.`);
  guessMapping(rows[0]!); // fails early on a ragged header
  return { id, name: f.name, kind: 'grid', grid: rows };
}
