import type { Category, CategoryType } from './entities.js';

/** `icon` is a Lucide icon name (kebab-case); clients map it to a component. */
export const DEFAULT_CATEGORIES: ReadonlyArray<Pick<Category, 'name' | 'type' | 'icon'>> = [
  ...(
    [
      ['Makan & Minum', 'utensils'],
      ['Belanja', 'shopping-bag'],
      ['Transportasi', 'car'],
      ['Tagihan', 'receipt'],
      ['Rumah', 'house'],
      ['Kesehatan', 'heart-pulse'],
      ['Pendidikan', 'graduation-cap'],
      ['Hiburan', 'clapperboard'],
      ['Keluarga', 'users'],
      ['Lainnya', 'package'],
    ] as const
  ).map(([name, icon]) => ({ name, icon, type: 'expense' as CategoryType })),
  ...(
    [
      ['Gaji', 'briefcase'],
      ['Bonus', 'gift'],
      ['Bisnis', 'store'],
      ['Investasi', 'trending-up'],
      ['Lainnya', 'wallet'],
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
