import type { Category, TransactionType } from './entities.js';

export interface QuickEntry {
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  note: string;
  /** YYYY-MM-DD, when the source (e.g. a receipt) states one. */
  date?: string;
}

const MULTIPLIER: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 };
const AMOUNT_RE = /(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta)?(?![a-z0-9])/g;

/** "25rb" -> 25000, "2,5jt" -> 2500000, "1.500.000" -> 1500000. Largest plausible amount wins. */
export function parseAmount(text: string): number {
  let best = 0;
  for (const m of text.toLowerCase().matchAll(AMOUNT_RE)) {
    const raw = m[1]!;
    const suffix = m[2];
    let value: number;
    if (suffix) value = Number(raw.replace(',', '.')) * MULTIPLIER[suffix]!;
    else {
      const digits = raw.replace(/[.,]/g, '');
      if (digits.length < 3) continue; // "2 porsi" is not an amount
      value = Number(digits);
    }
    if (Number.isFinite(value) && Math.round(value) > best) best = Math.round(value);
  }
  return best;
}

const INCOME_WORDS = ['gaji', 'bonus', 'thr', 'terima', 'dapat', 'masuk', 'dividen', 'jualan', 'untung', 'pemasukan', 'cashback'];
const KEYWORDS: Record<string, string[]> = {
  'Makan & Minum': ['makan', 'minum', 'kopi', 'bakso', 'nasi', 'gofood', 'grabfood', 'shopeefood', 'resto', 'restoran', 'jajan', 'snack', 'sarapan', 'lunch', 'dinner', 'warteg', 'cafe'],
  Belanja: ['belanja', 'beli', 'tokopedia', 'shopee', 'lazada', 'baju', 'indomaret', 'alfamart', 'sepatu', 'supermarket'],
  Transportasi: ['bensin', 'parkir', 'gojek', 'grab', 'ojek', 'tol', 'kereta', 'bus', 'taksi', 'krl', 'mrt', 'pertamax'],
  Tagihan: ['listrik', 'pln', 'wifi', 'internet', 'pulsa', 'token', 'bpjs', 'cicilan', 'air pdam', 'pdam', 'tagihan'],
  Rumah: ['kontrakan', 'sewa', 'kos', 'perabot', 'renovasi'],
  Kesehatan: ['dokter', 'obat', 'apotek', 'rs', 'klinik', 'vitamin'],
  Pendidikan: ['sekolah', 'spp', 'kursus', 'buku', 'kuliah', 'les'],
  Hiburan: ['nonton', 'bioskop', 'netflix', 'game', 'spotify', 'liburan', 'konser'],
  Keluarga: ['anak', 'istri', 'suami', 'ortu', 'orang tua', 'mertua'],
  Gaji: ['gaji'],
  Bonus: ['bonus', 'thr'],
  Bisnis: ['jualan', 'dagang', 'usaha', 'omzet'],
  Investasi: ['dividen', 'bunga', 'saham', 'reksadana'],
};

const hasWord = (text: string, w: string) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(text);

/** Deterministic free-text parser ("makan siang 25rb gofood"). No network, no AI. */
export function parseQuickEntry(input: string, categories: Category[]): QuickEntry {
  const text = input.trim().toLowerCase();
  const type: TransactionType = INCOME_WORDS.some((w) => hasWord(text, w)) ? 'income' : 'expense';
  const pool = categories.filter((c) => c.type === type);
  let categoryId: string | null = null;
  for (const [name, words] of Object.entries(KEYWORDS)) {
    if (words.some((w) => hasWord(text, w))) {
      const cat = pool.find((c) => c.name === name);
      if (cat) { categoryId = cat.id; break; }
    }
  }
  const note = input.trim().replace(/\s+/g, ' ');
  return { type, amount: parseAmount(text), categoryId, note: note.charAt(0).toUpperCase() + note.slice(1) };
}

const dayMs = 86_400_000;
const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);

/**
 * Consecutive days with at least one entry, counting back from `today`.
 * A streak that ended yesterday is still alive (today isn't over yet).
 */
export function streakDays(dates: Iterable<string>, today: string): number {
  const set = new Set(dates);
  let cursor = ts(today);
  if (!set.has(today)) cursor -= dayMs;
  let n = 0;
  while (set.has(new Date(cursor).toISOString().slice(0, 10))) { n++; cursor -= dayMs; }
  return n;
}
