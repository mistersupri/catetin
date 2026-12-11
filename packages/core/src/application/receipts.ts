import { assertDate } from '../domain/dates.js';
import { unavailable, validation } from '../domain/errors.js';
import type { QuickEntry } from '../domain/quickEntry.js';
import { requireMember } from './access.js';
import type { Deps, ReceiptImage } from './ports.js';

const MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64 = 5_000_000;

export interface ScannedReceipt extends QuickEntry {
  merchant: string;
  source: 'gemini' | 'simulated';
}

export function receiptUseCases(d: Deps) {
  return {
    available: () => Boolean(d.receipts),

    /** Read a receipt photo into a ready-to-review expense. The user always confirms before saving. */
    async scan(userId: string, spaceId: string, image: ReceiptImage): Promise<ScannedReceipt> {
      await requireMember(d, spaceId, userId);
      if (!d.receipts) throw unavailable('Baca struk belum diaktifkan di server ini');
      if (!MIME.has(image.mimeType)) throw validation('Format foto harus JPG, PNG, atau WebP');
      if (!image.base64 || image.base64.length > MAX_BASE64) throw validation('Foto kosong atau terlalu besar');

      const categories = (await d.categories.listBySpace(spaceId)).filter((c) => c.type === 'expense');
      const today = d.clock.now().toISOString().slice(0, 10);
      const r = await d.receipts.scan(image, categories.map((c) => c.name), today);

      const total = r.total !== null && Number.isFinite(r.total) ? Math.round(r.total) : 0;
      if (total <= 0) throw validation('Total di struk tidak terbaca. Coba foto lebih dekat dan terang, atau catat manual');
      let date: string | undefined;
      if (r.date) { try { assertDate(r.date); if (r.date <= today) date = r.date; } catch { /* unreadable date: leave blank */ } }
      const cat = categories.find((c) => c.name.toLowerCase() === r.categoryName?.toLowerCase());
      const merchant = (r.merchant ?? '').trim().slice(0, 80);
      return { type: 'expense', amount: total, categoryId: cat?.id ?? null, note: merchant, date, merchant, source: r.source };
    },
  };
}
