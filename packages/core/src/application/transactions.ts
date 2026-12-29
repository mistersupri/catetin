import { notFound, validation } from '../domain/errors.js';
import { assertDate } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import { stableHash } from '../domain/csvImport.js';
import type { Category, Transaction, TransactionType } from '../domain/entities.js';
import type { Deps, TransactionFilter } from './ports.js';
import { requireMember } from './access.js';

export interface RecordTransactionInput {
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  note?: string;
  date: string;
  /** Client-generated id; makes retries (e.g. offline queue) idempotent. */
  id?: string;
  /** Set when this entry confirms an automatic capture (notification / Gmail). */
  captureId?: string;
}

export interface TransactionView extends Transaction {
  categoryName: string | null;
  categoryIcon: string | null;
  walletName: string;
  toWalletName: string | null;
  createdByName: string;
}

/** Joins display names so clients need no extra lookups. */
export async function enrichTransactions(d: Deps, spaceId: string, txs: Transaction[]): Promise<TransactionView[]> {
  const [cats, wallets, members] = await Promise.all([
    d.categories.listBySpace(spaceId), d.wallets.listBySpace(spaceId), d.spaces.listMembers(spaceId),
  ]);
  const cat = new Map(cats.map((c) => [c.id, c]));
  const wal = new Map(wallets.map((w) => [w.id, w.name]));
  const mem = new Map(members.map((m) => [m.userId, m.name]));
  return txs.map((t) => ({
    ...t,
    categoryName: (t.categoryId && cat.get(t.categoryId)?.name) || null,
    categoryIcon: (t.categoryId && cat.get(t.categoryId)?.icon) || null,
    walletName: wal.get(t.walletId) ?? '-',
    toWalletName: t.toWalletId ? (wal.get(t.toWalletId) ?? '-') : null,
    createdByName: mem.get(t.createdBy) ?? 'Mantan anggota',
  }));
}

export interface ImportRowInput {
  date: string;
  type: TransactionType;
  amount: number;
  note: string;
  /** Falls back to the request's `walletId`. */
  walletId?: string;
  /** Transfers only. */
  toWalletId?: string;
  categoryId?: string | null;
}

export function transactionUseCases(d: Deps) {
  return {
    async record(userId: string, spaceId: string, input: RecordTransactionInput): Promise<Transaction> {
      await requireMember(d, spaceId, userId);
      if (input.id) {
        const existing = await d.transactions.findById(input.id);
        if (existing && existing.spaceId === spaceId && existing.createdBy === userId) return existing;
        if (existing) throw validation('ID transaksi sudah dipakai');
      }
      assertPositiveInt(input.amount);
      assertDate(input.date);

      const wallet = await d.wallets.findById(input.walletId);
      if (!wallet || wallet.spaceId !== spaceId) throw validation('Dompet tidak valid');

      let toWalletId: string | null = null;
      let categoryId: string | null = null;
      if (input.type === 'transfer') {
        const to = input.toWalletId ? await d.wallets.findById(input.toWalletId) : null;
        if (!to || to.spaceId !== spaceId) throw validation('Dompet tujuan tidak valid');
        if (to.id === wallet.id) throw validation('Dompet asal dan tujuan harus berbeda');
        toWalletId = to.id;
      } else {
        const cat: Category | null = input.categoryId ? await d.categories.findById(input.categoryId) : null;
        if (!cat || cat.spaceId !== spaceId) throw validation('Kategori wajib dipilih');
        if (cat.type !== input.type) throw validation('Jenis kategori tidak sesuai dengan transaksi');
        categoryId = cat.id;
      }

      const tx: Transaction = {
        id: input.id ?? d.ids.next(), spaceId, type: input.type, amount: input.amount, walletId: wallet.id,
        toWalletId, categoryId, note: (input.note ?? '').trim().slice(0, 200), date: input.date,
        createdBy: userId, createdAt: d.clock.now().toISOString(),
      };
      let capture = null;
      if (input.captureId) {
        capture = await d.captures.findById(input.captureId);
        if (!capture || capture.spaceId !== spaceId) throw validation('Catatan otomatis tidak ditemukan');
      }
      await d.transactions.create(tx);
      if (capture && capture.status !== 'accepted') await d.captures.update({ ...capture, status: 'accepted', transactionId: tx.id });
      return tx;
    },

    async list(userId: string, spaceId: string, filter: TransactionFilter = {}): Promise<TransactionView[]> {
      await requireMember(d, spaceId, userId);
      const txs = await d.transactions.list(spaceId, filter);
      return enrichTransactions(d, spaceId, txs);
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      const tx = await d.transactions.findById(id);
      if (!tx || tx.spaceId !== spaceId) throw notFound('Transaksi tidak ditemukan');
      await d.transactions.delete(id);
    },

    /**
     * Adds rows read from a bank or e-wallet export, without categories. Each row gets an id derived from its
     * content, so importing the same file twice adds nothing the second time.
     */
    async importRows(userId: string, spaceId: string, input: { walletId?: string; rows: ImportRowInput[] }) {
      await requireMember(d, spaceId, userId);
      if (input.rows.length === 0) throw validation('Tidak ada baris untuk diimpor');
      if (input.rows.length > 5000) throw validation('Maksimal 5.000 baris sekali impor');
      const wallets = new Map<string, Awaited<ReturnType<typeof d.wallets.findById>>>();
      const wallet = async (id: string | undefined) => {
        if (!id) throw validation('Dompet wajib diisi');
        if (!wallets.has(id)) wallets.set(id, await d.wallets.findById(id));
        const w = wallets.get(id);
        if (!w || w.spaceId !== spaceId) throw validation('Dompet tidak valid');
        return w;
      };
      const categories = new Map<string, Awaited<ReturnType<typeof d.categories.findById>>>();
      const seen = new Map<string, number>();
      let added = 0, duplicates = 0;
      for (const r of input.rows) {
        assertPositiveInt(r.amount);
        assertDate(r.date);
        if (r.type !== 'expense' && r.type !== 'income' && r.type !== 'transfer') throw validation('Jenis baris tidak valid');
        const from = await wallet(r.walletId ?? input.walletId);
        let toId: string | null = null;
        let categoryId: string | null = null;
        if (r.type === 'transfer') {
          const to = await wallet(r.toWalletId);
          if (to.id === from.id) throw validation('Dompet asal dan tujuan transfer harus berbeda');
          toId = to.id;
        } else if (r.categoryId) {
          if (!categories.has(r.categoryId)) categories.set(r.categoryId, await d.categories.findById(r.categoryId));
          const c = categories.get(r.categoryId);
          if (!c || c.spaceId !== spaceId || c.type !== r.type) throw validation('Kategori tidak valid');
          categoryId = c.id;
        }
        // The note is left out on purpose: the same payment read from a PDF and from a spreadsheet words its note differently,
        // and must still count once. Rows that are truly alike (same day, amount, wallet) are told apart by their order.
        const key = [spaceId, from.id, toId ?? '', r.date, r.type, r.amount].join('|');
        const n = (seen.get(key) ?? 0) + 1;
        seen.set(key, n);
        const id = `imp-${stableHash(key)}-${n}`;
        if (await d.transactions.findById(id)) { duplicates++; continue; }
        await d.transactions.create({
          id, spaceId, type: r.type, amount: r.amount, walletId: from.id, toWalletId: toId, categoryId,
          note: r.note.trim().slice(0, 200), date: r.date, createdBy: userId, createdAt: d.clock.now().toISOString(),
        });
        added++;
      }
      return { added, duplicates };
    },

    /** Records still waiting for a category, newest first. */
    async uncategorized(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      const txs = await d.transactions.list(spaceId, { uncategorized: true, limit: 500 });
      return { count: txs.length, total: txs.reduce((s, t) => s + t.amount, 0), items: await enrichTransactions(d, spaceId, txs) };
    },

    async setCategory(userId: string, spaceId: string, id: string, categoryId: string) {
      await requireMember(d, spaceId, userId);
      const tx = await d.transactions.findById(id);
      if (!tx || tx.spaceId !== spaceId) throw notFound('Transaksi tidak ditemukan');
      if (tx.type === 'transfer') throw validation('Transfer tidak punya kategori');
      const cat = await d.categories.findById(categoryId);
      if (!cat || cat.spaceId !== spaceId) throw validation('Kategori tidak valid');
      if (cat.type !== tx.type) throw validation('Jenis kategori tidak sesuai dengan transaksi');
      await d.transactions.setCategory(id, cat.id);
    },

    async categories(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      return d.categories.listBySpace(spaceId);
    },

    /** A category of the member's own, e.g. "Bensin". Names are unique per kind within a space. */
    async createCategory(userId: string, spaceId: string, input: { name: string; type: 'income' | 'expense'; icon?: string }) {
      await requireMember(d, spaceId, userId);
      const name = input.name.trim().replace(/\s+/g, ' ');
      if (!name || name.length > 40) throw validation('Nama kategori 1 sampai 40 huruf');
      if (input.type !== 'income' && input.type !== 'expense') throw validation('Jenis kategori tidak valid');
      const existing = (await d.categories.listBySpace(spaceId)).find((c) => c.type === input.type && c.name.toLowerCase() === name.toLowerCase());
      if (existing) return existing;
      const c: Category = { id: d.ids.next(), spaceId, name, type: input.type, icon: (input.icon ?? '').slice(0, 30) || 'tag' };
      await d.categories.createMany([c]);
      return c;
    },
  };
}
