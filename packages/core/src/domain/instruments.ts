import type { AssetKind } from './entities.js';

/** Kinds whose price the user types in (no live feed): funds, bonds and government securities. */
export const MANUAL_KINDS: ReadonlyArray<AssetKind> = ['mutual_fund', 'bond', 'sbn', 'fr'];
export const isManualKind = (k: AssetKind): boolean => MANUAL_KINDS.includes(k);

export interface Instrument {
  kind: AssetKind;
  symbol: string;
  name: string;
  /** Short description shown under the name. */
  group: string;
}

/**
 * Bundled starter catalog used by the "pick an instrument" search.
 * It is a convenience list, NOT live-synced with IDX, OJK or the Ministry of Finance, and it carries no prices.
 * Any instrument that is not listed can still be typed in manually.
 */
const series = (prefix: string, from: number, to: number, pad: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${String(from + i).padStart(pad, '0')}`);

const STOCKS: Array<[string, string]> = [
  ['BBCA', 'Bank Central Asia'],
  ['BBRI', 'Bank Rakyat Indonesia'],
  ['BMRI', 'Bank Mandiri'],
  ['BBNI', 'Bank Negara Indonesia'],
  ['BBTN', 'Bank Tabungan Negara'],
  ['BRIS', 'Bank Syariah Indonesia'],
  ['ARTO', 'Bank Jago'],
  ['TLKM', 'Telkom Indonesia'],
  ['EXCL', 'XL Axiata'],
  ['ISAT', 'Indosat Ooredoo Hutchison'],
  ['TOWR', 'Sarana Menara Nusantara'],
  ['ASII', 'Astra International'],
  ['UNTR', 'United Tractors'],
  ['UNVR', 'Unilever Indonesia'],
  ['ICBP', 'Indofood CBP Sukses Makmur'],
  ['INDF', 'Indofood Sukses Makmur'],
  ['MYOR', 'Mayora Indah'],
  ['CPIN', 'Charoen Pokphand Indonesia'],
  ['KLBF', 'Kalbe Farma'],
  ['SIDO', 'Industri Jamu dan Farmasi Sido Muncul'],
  ['GGRM', 'Gudang Garam'],
  ['HMSP', 'HM Sampoerna'],
  ['GOTO', 'GoTo Gojek Tokopedia'],
  ['BUKA', 'Bukalapak.com'],
  ['EMTK', 'Elang Mahkota Teknologi'],
  ['ANTM', 'Aneka Tambang'],
  ['MDKA', 'Merdeka Copper Gold'],
  ['AMMN', 'Amman Mineral Internasional'],
  ['INCO', 'Vale Indonesia'],
  ['PTBA', 'Bukit Asam'],
  ['ITMG', 'Indo Tambangraya Megah'],
  ['HRUM', 'Harum Energy'],
  ['MEDC', 'Medco Energi Internasional'],
  ['PGAS', 'Perusahaan Gas Negara'],
  ['BREN', 'Barito Renewables Energy'],
  ['TPIA', 'Chandra Asri Pacific'],
  ['INKP', 'Indah Kiat Pulp & Paper'],
  ['SMGR', 'Semen Indonesia'],
  ['JSMR', 'Jasa Marga'],
  ['CTRA', 'Ciputra Development'],
  ['BSDE', 'Bumi Serpong Damai'],
  ['SMRA', 'Summarecon Agung'],
  ['AKRA', 'AKR Corporindo'],
  ['MAPI', 'Mitra Adiperkasa'],
  ['ACES', 'Aspirasi Hidup Indonesia'],
  ['ERAA', 'Erajaya Swasembada']
];

const FUNDS: string[] = [
  'Sucorinvest Money Market Fund',
  'Sucorinvest Equity Fund',
  'Schroder Dana Prestasi Plus',
  'Schroder Dana Mantap Plus II',
  'Schroder Dana Likuid',
  'Manulife Dana Kas II',
  'Manulife Dana Saham',
  'BNP Paribas Pesona',
  'BNP Paribas Solaris',
  'Batavia Dana Kas Maxima',
  'Batavia Dana Saham',
  'Mandiri Investa Pasar Uang',
  'Mandiri Investa Atraktif',
  'Danareksa Mawar',
  'Danareksa Seruni Pasar Uang II',
  'BNI-AM Dana Likuid',
  'TRIM Kas 2',
  'Eastspring IDR Fixed Income Fund'
];

const FR: string[] = ['FR0056', 'FR0058', 'FR0059', 'FR0061', 'FR0063', 'FR0064', 'FR0065', 'FR0068', 'FR0070', 'FR0071', 'FR0072', 'FR0073', 'FR0074', 'FR0075', 'FR0076', 'FR0077', 'FR0078', 'FR0079', 'FR0080', 'FR0081', 'FR0082', 'FR0083', 'FR0084', 'FR0085', 'FR0086', 'FR0087', 'FR0088', 'FR0089', 'FR0090', 'FR0091', 'FR0092', 'FR0093', 'FR0095', 'FR0096', 'FR0097', 'FR0098', 'FR0100', 'FR0101', 'FR0102', 'FR0103'];

const SBN_GROUPS: Array<[string, string, string[]]> = [
  ['ORI', 'Obligasi Negara Ritel Indonesia', series('ORI', 1, 26, 3)],
  ['SBR', 'Savings Bond Ritel', series('SBR', 1, 13, 3)],
  ['ST', 'Sukuk Tabungan', series('ST', 1, 12, 3)],
  ['SR', 'Sukuk Ritel', series('SR', 1, 21, 3)],
];

export const INSTRUMENTS: ReadonlyArray<Instrument> = [
  ...STOCKS.map(([symbol, name]): Instrument => ({ kind: 'stock', symbol, name, group: 'Saham · Bursa Efek Indonesia' })),
  ...FUNDS.map((name): Instrument => ({ kind: 'mutual_fund', symbol: name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, ''), name, group: 'Reksadana' })),
  ...FR.map((symbol): Instrument => ({ kind: 'fr', symbol, name: `Obligasi Negara seri ${symbol}`, group: 'Obligasi negara · seri FR' })),
  ...SBN_GROUPS.flatMap(([, label, codes]) => codes.map((symbol): Instrument => ({ kind: 'sbn', symbol, name: `${label} ${symbol}`, group: 'SBN ritel' }))),
];

/** Case-insensitive search over code and name; an empty query returns the first `limit` entries. */
export function searchInstruments(kind: AssetKind, query: string, limit = 40): Instrument[] {
  const q = query.trim().toLowerCase();
  return INSTRUMENTS.filter((i) => i.kind === kind && (!q || i.symbol.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))).slice(0, limit);
}
