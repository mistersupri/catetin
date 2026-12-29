import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { detectStatement, enNumber, idNumber, parseBibit, parseBlu, parseBsi, parseJago, parseStatement } from './statements.js';
import { planImport, readLedger, type PlanCandidate } from './importPlan.js';
import { readXlsx } from './xlsx.js';

// Made-up statements that follow each bank's layout. No real account data.
const JAGO = `
Budi Contoh                                  Main Pocket 5551234
Latest Balance per 31 Dec 2026 IDR 1.000.000,00

Date & Time     Source/Destination    Transaction Details    Notes    Amount    Balance
January 2026
01 Jan 2026     Interest                                                          +0,40             100.000
08:00           Bunga_Tabungan                ID# 111-AB

05 Jan 2026     Incoming Transfer    BCA Digital 0003              Isi saldo      +150.000,50       250.000,50
09:30           Budi Contoh 0003              ID# 222-CD

06 Jan 2026     Payment with Jago Pay    GoPay     Kopi pagi            -14.000        236.000,50
10:15           GOPAY 0851                    ID# 333-EF

07 Jan 2026     Outgoing Transfer    Kos Bu Sari                  -22.000.000         -21.763.999,50
11:00           Bu Sari                       ID# 444
`.split('\n');

const BLU = `
bluAccount - 0003 2709 9999
Tanggal & Jam      Keterangan                          Nominal            Sisa Saldo
01 Des 2026        Transfer dari Jago
08:00
                                                       500.000,00        1.500.000,00
Jago 5551234 | 1796

02 Des 2026        Belanja GOPAY
09:00
                                                       - 120.000,00      1.380.000,00
GOPAY 0851 | 1796
`.split('\n');

const BSI = `
LAPORAN REKENING
PERIODE LAPORAN: 01 Nov - 30 Nov 2026
Date & Time    Detail Transaksi    No Reff    Debit    Kredit    Saldo
03 Nov 2026    Dana Masuk Gaji November   123456789012   0,00   5.000.000,00   6.000.000,00
08:00
10 Nov 2026    Dana Keluar Adm BSINet   123456789013   2.500,00   0,00   5.997.500,00
09:00
Saldo Akhir Rp 5.997.500,00
`.split('\n');

const BIBIT = `
PT BIBIT TUMBUH BERSAMA
Transaction History • 01 Jan 2026 – 28 Dec 2026
Mutual Fund - IDR
Txn. Date   Name     Type    Unit   NAV   Buy Value   Sell Value
15 Jan 2026   Fund Uang Contoh   Buy   1,997.1108   1,500.0000   2,995,666   -
20 Feb 2026   Fund Uang Contoh   Sell   500.0000   1,510.0000   -   755,000
Total   Rp2,995,666   Rp755,000
Pending Mutual Fund - IDR
Txn. Date   Name   Type   Buy Value   Est. Sell Value
27 Dec 2026   Fund Tertunda   Buy   1,000,000   -
SBN Retail - Coupon Disbursed
Txn. Date   Name   Type   Unit   Coupon Rate   Net Value
10 Jan 2026   ST014-T2   Coupon   50   6.5%   243,765
FR Bonds - Transaction
Txn. Date   Settle Date   Name   Type   Unit   Price   Buy Value   Net Sell Value
18 Aug 2026   20 Aug 2026   PBS030   Buy   35   98.15%   34,352,500   -
`.split('\n');

describe('number formats', () => {
  it('reads Indonesian and English style amounts', () => {
    expect(idNumber('-14.000')).toBe(-14000);
    expect(idNumber('+1.234.567,89')).toBe(1234567.89);
    expect(idNumber('686,61')).toBe(686.61);
    expect(idNumber('abc')).toBeNull();
    expect(enNumber('1,997.1108')).toBe(1997.1108);
    expect(enNumber('2,900,000')).toBe(2900000);
    expect(enNumber('-')).toBeNull();
  });
});

describe('statement readers', () => {
  it('detects each layout', () => {
    expect(detectStatement(JAGO)).toBe('jago');
    expect(detectStatement(BLU)).toBe('blu');
    expect(detectStatement(BSI)).toBe('bsi');
    expect(detectStatement(BIBIT)).toBe('bibit');
    expect(detectStatement(['hello', 'world'])).toBeNull();
    expect(parseStatement(['hello'])).toBeNull();
  });

  it('reads Jago rows, skips sub-rupiah interest and works out the opening balance', () => {
    const s = parseJago(JAGO);
    expect(s.account).toBe('5551234');
    expect(s.zeroRows).toBe(1); // +0,40 rounds to Rp 0
    expect(s.rows.map((r) => r.amount)).toEqual([150001, -14000, -22000000]); // 150.000,50 rounds up
    expect(s.rows[0]).toMatchObject({ date: '2026-01-05' });
    expect(s.rows[0]!.note).toContain('Incoming Transfer');
    expect(s.rows[0]!.note).toContain('Budi Contoh');
    expect(s.rows[0]!.note).not.toContain('ID#');
    expect(s.opening).toBe(100000); // 250.000,50 - 150.000,50
    expect(s.closing).toBe(1000000);
    expect(s.balanceOk).toBe(2);
    expect(s.balanceBad).toBe(0);
  });

  it('flags a balance that does not follow', () => {
    const broken = JAGO.map((l) => l.replace('236.000,50', '999.999,00'));
    const s = parseJago(broken);
    expect(s.balanceBad).toBeGreaterThan(0);
  });

  it('reads blu records spread over several lines', () => {
    const s = parseBlu(BLU);
    expect(s.account).toBe('000327099999');
    expect(s.rows.map((r) => [r.date, r.amount, r.balance])).toEqual([['2026-12-01', 500000, 1500000], ['2026-12-02', -120000, 1380000]]);
    expect(s.rows[1]!.note).toContain('Belanja GOPAY');
    expect(s.opening).toBe(1000000);
  });

  it('reads BSI debit and credit columns', () => {
    const s = parseBsi(BSI);
    expect(s.rows.map((r) => r.amount)).toEqual([5000000, -2500]);
    expect(s.rows[0]!.note).toBe('Gaji November');
    expect(s.rows[0]!.note).not.toMatch(/\d{9}/);
    expect(s.opening).toBe(1000000);
    expect(s.closing).toBe(5997500);
    expect(s.balanceBad).toBe(0);
  });

  it('reads Bibit trades and ignores pending and coupon sections', () => {
    const b = parseBibit(BIBIT);
    expect(b.trades).toEqual([
      { kind: 'mutual_fund', name: 'Fund Uang Contoh', symbol: 'FUND UANG CONTOH', side: 'buy', quantity: 1997.1108, price: 1500, date: '2026-01-15' },
      { kind: 'mutual_fund', name: 'Fund Uang Contoh', symbol: 'FUND UANG CONTOH', side: 'sell', quantity: 500, price: 1510, date: '2026-02-20' },
      { kind: 'fr', name: 'PBS030', symbol: 'PBS030', side: 'buy', quantity: 35, price: 981500, date: '2026-08-18' },
    ]);
    expect(b.couponLines).toBe(1);
    expect(b.unreadable).toBe(0);
  });
});

describe('import planning', () => {
  const c = (account: string, date: string, amount: number, note: string, extra: Partial<PlanCandidate> = {}): PlanCandidate => ({ account, date, amount, note, ...extra });
  const base = { wallets: { A: 'w-a', B: 'w-b' }, categories: { Makan: 'c-food', Gaji: 'c-salary' }, categoryKinds: { 'c-food': 'expense', 'c-salary': 'income' } as Record<string, 'income' | 'expense'>, autoPair: true };

  it('folds a matching out and in into one transfer when the text points at an own account', () => {
    const r = planImport([c('A', '2026-03-01', -500000, 'Transfer ke BCA Digital'), c('B', '2026-03-02', 500000, 'Dari Jago')], base);
    expect(r.pairs).toBe(1);
    expect(r.rows).toEqual([{ date: '2026-03-01', type: 'transfer', amount: 500000, note: 'Transfer ke BCA Digital', walletId: 'w-a', toWalletId: 'w-b' }]);
  });

  it('does not pair without a hint, with another amount, or inside one account', () => {
    expect(planImport([c('A', '2026-03-01', -500000, 'Bayar toko'), c('B', '2026-03-01', 500000, 'Dari teman')], base).pairs).toBe(0);
    expect(planImport([c('A', '2026-03-01', -500000, 'ke jago'), c('B', '2026-03-01', 400000, 'dari jago')], base).pairs).toBe(0);
    expect(planImport([c('A', '2026-03-01', -500000, 'ke jago'), c('A', '2026-03-01', 500000, 'dari jago')], base).pairs).toBe(0);
    expect(planImport([c('A', '2026-03-01', -500000, 'ke jago'), c('B', '2026-03-09', 500000, 'dari jago')], base).pairs).toBe(0);
    expect(planImport([c('A', '2026-03-01', -500000, 'ke jago'), c('B', '2026-03-02', 500000, 'dari jago')], { ...base, autoPair: false }).pairs).toBe(0);
  });

  it('settles a fee between the two sides', () => {
    const r = planImport([c('A', '2026-03-01', -502500, 'x', { id: 'o', pairId: 'i' }), c('B', '2026-03-01', 500000, 'y', { id: 'i', pairId: 'o' })], base);
    expect(r.pairs).toBe(1);
    expect(r.withFee).toBe(1);
    expect(r.rows.find((x) => x.type === 'transfer')!.amount).toBe(500000);
    expect(r.rows.find((x) => x.type === 'expense')).toMatchObject({ amount: 2500, walletId: 'w-a' });
  });

  it('attaches categories of the right kind only, and drops rows without a wallet', () => {
    const r = planImport([
      c('A', '2026-03-01', -25000, 'nasi', { category: 'Makan' }),
      c('A', '2026-03-02', -25000, 'salah jenis', { category: 'Gaji' }),
      c('A', '2026-03-03', 9000000, 'gaji', { category: 'Gaji' }),
      c('Z', '2026-03-04', -1000, 'tanpa dompet'),
    ], base);
    expect(r.noWallet).toBe(1);
    expect(r.kindMismatch).toBe(1);
    expect(r.rows.map((x) => x.categoryId)).toEqual(['c-food', null, 'c-salary']);
  });
});

// ---- xlsx ---------------------------------------------------------------------------------------------------

function crc32(b: Buffer) { let c, crc = 0xffffffff; for (const x of b) { c = (crc ^ x) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function zip(files: Record<string, string>): Uint8Array {
  const locals: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text), comp = deflateRawSync(data), nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nb, comp); central.push(ch, nb);
    offset += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const SHEET = (rows: string) => `<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`;
const WORKBOOK = {
  '[Content_Types].xml': '<Types/>',
  'xl/workbook.xml': '<workbook><sheets><sheet name="Ringkasan" sheetId="1" r:id="rId1"/><sheet name="Mutasi &amp; gabungan" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>ID</t></si><si><t>Rekening</t></si><si><t>Tanggal</t></si><si><t>Kategori</t></si><si><t>Keterangan</t></si><si><t>Masuk</t></si><si><t>Keluar</t></si><si><t>ID pasangan</t></si><si><t>Jago</t></si><si><t>blu</t></si><si><t>Makan &amp; minum</t></si><si><t>Ke rekening sendiri</t></si><si><r><t>Kopi </t></r><r><t>susu</t></r></si><si><t>Ringkasan</t></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': SHEET('<row r="1"><c r="A1" t="s"><v>13</v></c></row>'),
  'xl/worksheets/sheet2.xml': SHEET(
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c><c r="G1" t="s"><v>6</v></c><c r="H1" t="s"><v>7</v></c></row>' +
    '<row r="2"><c r="A2"><v>1</v></c><c r="B2" t="s"><v>8</v></c><c r="C2" s="1"><v>46023</v></c><c r="D2" t="s"><v>10</v></c><c r="E2" t="s"><v>12</v></c><c r="G2"><v>25000</v></c></row>' +
    '<row r="3"><c r="A3"><v>2</v></c><c r="B3" t="s"><v>8</v></c><c r="C3" s="2"><v>46024</v></c><c r="D3" t="s"><v>11</v></c><c r="G3"><v>300000</v></c><c r="H3"><v>3</v></c></row>' +
    '<row r="4"><c r="A4"><v>3</v></c><c r="B4" t="s"><v>9</v></c><c r="C4" s="1"><v>46024</v></c><c r="D4" t="s"><v>11</v></c><c r="F4"><v>300000</v></c><c r="H4"><v>2</v></c></row>' +
    '<row r="5"><c r="A5"><v>4</v></c><c r="B5" t="s"><v>9</v></c><c r="C5" t="s"><v>8</v></c></row>',
  ),
};

describe('xlsx reader', () => {
  it('reads strings, numbers and dates from a workbook', async () => {
    const sheets = await readXlsx(zip(WORKBOOK));
    expect(sheets.map((s) => s.name)).toEqual(['Ringkasan', 'Mutasi & gabungan']);
    expect(sheets[0]!.rows[0]).toEqual(['Ringkasan']);
    const rows = sheets[1]!.rows;
    expect(rows[0]).toEqual(['ID', 'Rekening', 'Tanggal', 'Kategori', 'Keterangan', 'Masuk', 'Keluar', 'ID pasangan']);
    expect(rows[1]).toEqual([1, 'Jago', '2026-01-01', 'Makan & minum', 'Kopi susu', null, 25000]);
    expect(rows[2]![2]).toBe('2026-01-02');
  });

  it('refuses something that is not a workbook', async () => {
    await expect(readXlsx(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow(/Excel/);
  });

  it('finds the ledger, its accounts and categories, and the pair links', async () => {
    const ledger = readLedger(await readXlsx(zip(WORKBOOK)))!;
    expect(ledger.sheet).toBe('Mutasi & gabungan');
    expect(ledger.skipped).toBe(1); // the row without a date or amount
    expect(ledger.accounts).toEqual([{ name: 'Jago', rows: 2 }, { name: 'blu', rows: 1 }]);
    expect(ledger.categories.map((x) => x.name)).toEqual(['Makan & minum', 'Ke rekening sendiri']);
    const plan = planImport(ledger.candidates.map((x) => ({ ...x, id: x.id, pairId: x.pairId })), { wallets: { Jago: 'w-j', blu: 'w-b' }, categories: { 'Makan & minum': 'c1' }, categoryKinds: { c1: 'expense' }, autoPair: false });
    expect(plan.pairs).toBe(1);
    expect(plan.rows.map((r) => r.type)).toEqual(['expense', 'transfer']);
    expect(plan.rows[1]).toMatchObject({ amount: 300000, walletId: 'w-j', toWalletId: 'w-b' });
  });
});

import { convertCurrency, CURRENCIES } from './fx.js';
describe('currency conversion', () => {
  const rates = { idrPer: { IDR: 1, USD: 16000, SAR: 4000, JPY: 100 } };
  it('converts through the Rupiah in both directions', () => {
    expect(convertCurrency(100, 'SAR', 'IDR', rates)).toBe(400000);
    expect(convertCurrency(400000, 'IDR', 'SAR', rates)).toBe(100);
    expect(convertCurrency(1, 'USD', 'SAR', rates)).toBe(4);
    expect(convertCurrency(5, 'USD', 'USD', rates)).toBe(5);
  });
  it('gives null for an unknown currency or a bad amount', () => {
    expect(convertCurrency(1, 'XXX', 'IDR', rates)).toBeNull();
    expect(convertCurrency(Number.NaN, 'USD', 'IDR', rates)).toBeNull();
  });
  it('lists Rupiah first and no duplicate codes', () => {
    expect(CURRENCIES[0]!.code).toBe('IDR');
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length);
  });
});
