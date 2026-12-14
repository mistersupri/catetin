import { parseNotification } from '../domain/quickEntry.js';
import { extractReference } from '../domain/dedupe.js';
import { unavailable, validation } from '../domain/errors.js';
import type { GmailConnection } from '../domain/entities.js';
import { requireMember } from './access.js';
import { ingestDrafts, type CaptureDraft, type IngestResult } from './captures.js';
import type { Deps, EmailMessage, EmailReading } from './ports.js';

const STATE_TTL_MS = 15 * 60_000;
const FIRST_SYNC_DAYS = 7;

/** "Tokopedia" <no-reply@tokopedia.com> -> Tokopedia */
export function senderName(from: string): string {
  const quoted = /^\s*"?([^"<]+?)"?\s*</.exec(from)?.[1]?.trim();
  if (quoted) return quoted;
  const domain = /@([a-z0-9-]+)\./i.exec(from)?.[1];
  return domain ?? from.trim();
}

/** Built-in reader: an amount ("Rp ...") plus a clear direction, same rules as notifications. */
export function readEmailByRules(msg: EmailMessage, categories: { id: string; name: string; type: 'expense' | 'income' }[]): EmailReading | null {
  const entry = parseNotification(msg.subject, msg.body.slice(0, 4000), categories.map((c) => ({ ...c, spaceId: '', icon: '' })));
  if (!entry) return null;
  const cat = categories.find((c) => c.id === entry.categoryId);
  return {
    type: entry.type as 'expense' | 'income', amount: entry.amount, merchant: senderName(msg.from),
    categoryName: cat?.name ?? null, reference: extractReference(`${msg.subject}. ${msg.body.slice(0, 4000)}`),
  };
}

export function gmailUseCases(d: Deps) {
  const need = () => {
    if (!d.gmail || !d.secrets) throw unavailable('Integrasi Gmail belum diaktifkan di server ini');
    return { gmail: d.gmail, secrets: d.secrets };
  };

  async function syncOne(conn: GmailConnection): Promise<IngestResult & { fetched: number }> {
    const { gmail, secrets } = need();
    const now = d.clock.now();
    const since = conn.lastSyncAt
      ? Date.parse(conn.lastSyncAt) - 86_400_000 // overlap a day; already-seen messages are skipped by id
      : now.getTime() - FIRST_SYNC_DAYS * 86_400_000;
    const messages = await gmail.fetchRecent(secrets.decrypt(conn.refreshTokenEnc), Math.floor(since / 1000));
    const cats = await d.categories.listBySpace(conn.spaceId);
    const expenseNames = cats.filter((c) => c.type === 'expense').map((c) => c.name);
    const drafts: CaptureDraft[] = [];
    for (const m of messages) {
      let reading: EmailReading | null;
      try {
        reading = d.emailExtractor ? await d.emailExtractor.extract(m, expenseNames) : readEmailByRules(m, cats);
      } catch {
        reading = readEmailByRules(m, cats); // smarter reader down: still try the rules
      }
      if (!reading) continue;
      const cat = cats.find((c) => c.type === reading!.type && c.name.toLowerCase() === reading!.categoryName?.toLowerCase());
      drafts.push({
        source: 'gmail', externalId: m.id, type: reading.type, amount: reading.amount, merchant: reading.merchant,
        note: m.subject, categoryId: cat?.id ?? null, occurredAt: m.receivedAt, reference: reading.reference,
      });
    }
    const result = await ingestDrafts(d, conn.userId, conn.spaceId, drafts);
    await d.gmailConnections.upsert({ ...conn, lastSyncAt: now.toISOString() });
    return { ...result, fetched: messages.length };
  }

  return {
    available: () => Boolean(d.gmail && d.secrets),
    /** True when e-mail text is read by Gemini (sent to Google's API) instead of the built-in rules. */
    readsWithAi: () => Boolean(d.emailExtractor),

    async status(userId: string) {
      const c = await d.gmailConnections.findByUser(userId);
      return c ? { connected: true as const, email: c.email, spaceId: c.spaceId, lastSyncAt: c.lastSyncAt } : { connected: false as const };
    },

    /** Step 1: the URL to send the user to. The signed `state` ties the callback to this user and space. */
    async connectUrl(userId: string, spaceId: string): Promise<string> {
      const { gmail } = need();
      await requireMember(d, spaceId, userId);
      return gmail.authUrl(d.tokens.sign(`${userId}|${spaceId}|${d.clock.now().getTime()}`));
    },

    /** Step 2: Google redirected back with a code. */
    async completeConnect(code: string, state: string): Promise<GmailConnection> {
      const { gmail, secrets } = need();
      const [userId, spaceId, at] = (d.tokens.verify(state) ?? '').split('|');
      if (!userId || !spaceId || !at || d.clock.now().getTime() - Number(at) > STATE_TTL_MS) {
        throw validation('Permintaan sambung Gmail kedaluwarsa. Coba lagi');
      }
      await requireMember(d, spaceId, userId);
      const tokens = await gmail.exchange(code);
      if (!tokens.refreshToken) throw validation('Google tidak memberi izin akses berkelanjutan. Coba sambungkan lagi dan setujui semua izin');
      const conn: GmailConnection = {
        userId, spaceId, email: tokens.email, refreshTokenEnc: secrets.encrypt(tokens.refreshToken),
        connectedAt: d.clock.now().toISOString(), lastSyncAt: null,
      };
      await d.gmailConnections.upsert(conn);
      return conn;
    },

    async disconnect(userId: string) {
      const conn = await d.gmailConnections.findByUser(userId);
      if (!conn) return;
      if (d.gmail && d.secrets) await d.gmail.revoke(d.secrets.decrypt(conn.refreshTokenEnc)).catch(() => {});
      await d.gmailConnections.delete(userId);
    },

    async sync(userId: string) {
      need();
      const conn = await d.gmailConnections.findByUser(userId);
      if (!conn) throw validation('Gmail belum disambungkan');
      return syncOne(conn);
    },

    /** Background job: every connected account. One failing account never stops the others. */
    async syncAll(): Promise<number> {
      if (!d.gmail || !d.secrets) return 0;
      let ok = 0;
      for (const conn of await d.gmailConnections.listAll()) {
        try { await syncOne(conn); ok++; } catch (e) { console.error('gmail sync failed', conn.userId, (e as Error).message); }
      }
      return ok;
    },
  };
}
