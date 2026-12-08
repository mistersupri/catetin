import type { Category, CategoryType } from './entities.js';

export const DEFAULT_CATEGORIES: ReadonlyArray<Pick<Category, 'name' | 'type' | 'icon'>> = [
  ...(
    [
      ['Makan & Minum', '🍜'],
      ['Belanja', '🛍️'],
      ['Transportasi', '🚗'],
      ['Tagihan', '💡'],
      ['Rumah', '🏠'],
      ['Kesehatan', '💊'],
      ['Pendidikan', '🎓'],
      ['Hiburan', '🎬'],
      ['Keluarga', '👨‍👩‍👧'],
      ['Lainnya', '📦'],
    ] as const
  ).map(([name, icon]) => ({ name, icon, type: 'expense' as CategoryType })),
  ...(
    [
      ['Gaji', '💼'],
      ['Bonus', '🎁'],
      ['Bisnis', '🏪'],
      ['Investasi', '📈'],
      ['Lainnya', '💰'],
    ] as const
  ).map(([name, icon]) => ({ name, icon, type: 'income' as CategoryType })),
];

/** Popular IDX tickers shown on the market page. */
export const WATCHLIST_STOCKS: ReadonlyArray<{ symbol: string; name: string }> = [
  { symbol: 'BBCA', name: 'Bank Central Asia' },
  { symbol: 'BBRI', name: 'Bank Rakyat Indonesia' },
  { symbol: 'BMRI', name: 'Bank Mandiri' },
  { symbol: 'TLKM', name: 'Telkom Indonesia' },
  { symbol: 'ASII', name: 'Astra International' },
  { symbol: 'GOTO', name: 'GoTo Gojek Tokopedia' },
];
