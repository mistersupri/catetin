import { assertPositiveInt } from '../domain/money.js';
import { findOriginal } from '../domain/dedupe.js';
import { notFound, validation } from '../domain/errors.js';
import type { Capture, CaptureSource, CaptureStatus } from '../domain/entities.js';
import { requireMember } from './access.js';
import type { Deps } from './ports.js';

/** What a source (device or Gmail) hands over. Raw message text never reaches this layer. */
export interface CaptureDraft {
  source: CaptureSource;
  externalId: string;
  type: 'expense' | 'income';
  amount: number;
  merchant: string;
  note?: string;
  categoryId?: string | null;
  occurredAt: string;
  reference?: string | null;
}

export interface CaptureView extends Capture {
  /** For duplicates: the capture this one repeats. */
  original: Capture | null;
}

export interface IngestResult { added: number; duplicates: number; skipped: number }

const DAY = 86_400_000;

/** Validates drafts, drops ones already seen, and flags payments already captured from another source. */
export async function ingestDrafts(d: Deps, userId: string, spaceId: string, drafts: CaptureDraft[]): Promise<IngestResult> {
  const result: IngestResult = { added: 0, duplicates: 0, skipped: 0 };
  const now = d.clock.now();
  const cats = new Map((await d.categories.listBySpace(spaceId)).map((c) => [c.id, c]));
  for (const draft of drafts.slice(0, 100)) {
    const at = Date.parse(draft.occurredAt);
    if (!draft.externalId || draft.externalId.length > 300 || !Number.isFinite(at) || at > now.getTime() + DAY) {
      result.skipped++;
      continue;
    }
    try { assertPositiveInt(draft.amount); } catch { result.skipped++; continue; }
    const cat = draft.categoryId ? cats.get(draft.categoryId) : null;
    const capture: Capture = {
      id: d.ids.next(), spaceId, userId, source: draft.source, externalId: draft.externalId,
      type: draft.type, amount: draft.amount, merchant: draft.merchant.trim().slice(0, 80),
      note: (draft.note ?? draft.merchant).trim().slice(0, 200),
      categoryId: cat && cat.type === draft.type ? cat.id : null,
      occurredAt: new Date(at).toISOString(), reference: draft.reference?.trim().slice(0, 60) || null,
      status: 'pending', duplicateOf: null, transactionId: null, createdAt: now.toISOString(),
    };
    const recent = await d.captures.listSince(spaceId, new Date(at - DAY).toISOString());
    const original = findOriginal(capture, recent);
    if (original) { capture.status = 'duplicate'; capture.duplicateOf = original.id; }
    if (!(await d.captures.insertIfNew(capture))) { result.skipped++; continue; }
    if (original) result.duplicates++; else result.added++;
  }
  return result;
}

export function captureUseCases(d: Deps) {
  const load = async (userId: string, spaceId: string, id: string) => {
    await requireMember(d, spaceId, userId);
    const c = await d.captures.findById(id);
    if (!c || c.spaceId !== spaceId) throw notFound('Catatan otomatis tidak ditemukan');
    return c;
  };
  return {
    async ingest(userId: string, spaceId: string, drafts: CaptureDraft[]): Promise<IngestResult> {
      await requireMember(d, spaceId, userId);
      if (drafts.some((x) => x.source !== 'notification')) throw validation('Sumber tidak valid');
      return ingestDrafts(d, userId, spaceId, drafts);
    },

    async list(userId: string, spaceId: string, status: CaptureStatus = 'pending'): Promise<CaptureView[]> {
      await requireMember(d, spaceId, userId);
      const items = await d.captures.listBySpace(spaceId, status, 100);
      return Promise.all(items.map(async (c) => ({
        ...c, original: c.duplicateOf ? await d.captures.findById(c.duplicateOf) : null,
      })));
    },

    async counts(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      const [pending, duplicates] = await Promise.all([
        d.captures.countByStatus(spaceId, 'pending'), d.captures.countByStatus(spaceId, 'duplicate'),
      ]);
      return { pending, duplicates };
    },

    async dismiss(userId: string, spaceId: string, id: string) {
      const c = await load(userId, spaceId, id);
      if (c.status === 'accepted') throw validation('Catatan ini sudah disimpan sebagai transaksi');
      await d.captures.update({ ...c, status: 'dismissed' });
    },

    /** "Bukan duplikat": bring a hidden duplicate (or a dismissed item) back to the inbox. */
    async restore(userId: string, spaceId: string, id: string) {
      const c = await load(userId, spaceId, id);
      if (c.status !== 'duplicate' && c.status !== 'dismissed') throw validation('Catatan ini tidak perlu dikembalikan');
      await d.captures.update({ ...c, status: 'pending', duplicateOf: null });
    },
  };
}
