/** Currencies offered by the converter. `decimals` is how many digits that currency is normally written with. */
export interface Currency { code: string; name: string; decimals: number }

export const CURRENCIES: ReadonlyArray<Currency> = [
  { code: 'IDR', name: 'Rupiah Indonesia', decimals: 2 },
  { code: 'USD', name: 'Dolar Amerika', decimals: 2 },
  { code: 'SAR', name: 'Riyal Arab Saudi', decimals: 2 },
  { code: 'EUR', name: 'Euro', decimals: 2 },
  { code: 'GBP', name: 'Poundsterling', decimals: 2 },
  { code: 'JPY', name: 'Yen Jepang', decimals: 0 },
  { code: 'KRW', name: 'Won Korea', decimals: 0 },
  { code: 'CNY', name: 'Yuan Tiongkok', decimals: 2 },
  { code: 'SGD', name: 'Dolar Singapura', decimals: 2 },
  { code: 'MYR', name: 'Ringgit Malaysia', decimals: 2 },
  { code: 'AUD', name: 'Dolar Australia', decimals: 2 },
  { code: 'AED', name: 'Dirham Uni Emirat Arab', decimals: 2 },
  { code: 'HKD', name: 'Dolar Hong Kong', decimals: 2 },
  { code: 'THB', name: 'Baht Thailand', decimals: 2 },
  { code: 'INR', name: 'Rupee India', decimals: 2 },
  { code: 'CHF', name: 'Franc Swiss', decimals: 2 },
  { code: 'CAD', name: 'Dolar Kanada', decimals: 2 },
  { code: 'TRY', name: 'Lira Turki', decimals: 2 },
];

export interface FxRates {
  /** Rupiah for one unit of each currency (IDR is 1). */
  idrPer: Record<string, number>;
  /** Rupiah for one bitcoin, when the source has it. */
  btcIdr: number | null;
  asOf: string;
  source: 'live' | 'simulated';
}

/** Amount in `from` expressed in `to`, or null when either rate is unknown. Not rounded. */
export function convertCurrency(amount: number, from: string, to: string, rates: Pick<FxRates, 'idrPer'>): number | null {
  const a = from === 'IDR' ? 1 : rates.idrPer[from];
  const b = to === 'IDR' ? 1 : rates.idrPer[to];
  if (!a || !b || !Number.isFinite(amount)) return null;
  return (amount * a) / b;
}
