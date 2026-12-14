import type { Capture } from './entities.js';

type Comparable = Pick<Capture, 'source' | 'type' | 'amount' | 'merchant' | 'occurredAt' | 'reference'>;

const MIN = 60_000;
/** A bank push and its e-mail receipt arrive within minutes of each other. */
export const SAME_MOMENT_MS = 15 * MIN;
/** Same merchant and amount from different sources, a few hours apart (delayed e-mail). */
export const SAME_MERCHANT_MS = 6 * 60 * MIN;

const STOP = new Set([
  'pt', 'tbk', 'cv', 'id', 'com', 'co', 'the', 'app', 'payment', 'pembayaran', 'transaksi', 'struk', 'order',
  'pesanan', 'bukti', 'invoice', 'receipt', 'noreply', 'no', 'reply', 'info', 'mail', 'email', 'indonesia',
]);

/** Lower-case alphanumeric words that actually identify a merchant. */
export function merchantTokens(name: string): string[] {
  return name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
}

const normRef = (r: string) => r.toUpperCase().replace(/[^A-Z0-9]/g, '');

const REF_RE = /\b(?:no\.?\s*(?:ref(?:erensi)?|transaksi|order|pesanan|invoice|trx)|ref(?:erence)?(?:\s*(?:no|number|id))?|order\s*id|trx\s*id|invoice|id\s*transaksi)\s*[:#]?\s*([A-Z0-9][A-Z0-9/\-]{5,})/i;

/** A reference/order number printed in the text, normalised; null when none is readable. */
export function extractReference(text: string): string | null {
  const m = REF_RE.exec(text);
  const ref = m?.[1] ? normRef(m[1]) : '';
  return ref.length >= 6 && /\d/.test(ref) ? ref : null;
}

/**
 * Do two captures describe the same payment?
 *  - different type or amount: never.
 *  - both carry a reference number: same iff the references match (decisive either way).
 *  - different sources (notification vs e-mail): within 15 minutes, or within 6 hours when the merchant names overlap.
 *  - same source: only a matching reference. Two identical coffees from the same app are two payments.
 */
export function isSamePayment(a: Comparable, b: Comparable): boolean {
  if (a.type !== b.type || a.amount !== b.amount) return false;
  if (a.reference && b.reference) return normRef(a.reference) === normRef(b.reference);
  if (a.source === b.source) return false;
  const dt = Math.abs(Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  if (!Number.isFinite(dt)) return false;
  if (dt <= SAME_MOMENT_MS) return true;
  if (dt > SAME_MERCHANT_MS) return false;
  const ta = new Set(merchantTokens(a.merchant));
  return merchantTokens(b.merchant).some((t) => ta.has(t));
}

/** The earliest-captured, still-canonical capture that this one repeats, if any. */
export function findOriginal<T extends Comparable & { id: string; status: Capture['status']; createdAt: string }>(
  candidate: Comparable, existing: T[],
): T | null {
  return existing
    .filter((e) => e.status !== 'duplicate' && isSamePayment(candidate, e))
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt))[0] ?? null;
}
