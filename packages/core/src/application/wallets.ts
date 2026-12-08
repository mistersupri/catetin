import { conflict, notFound, validation } from '../domain/errors.js';
import type { Wallet, WalletType, WalletView } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

export function walletUseCases(d: Deps) {
  return {
    async list(userId: string, spaceId: string): Promise<WalletView[]> {
      await requireMember(d, spaceId, userId);
      const [wallets, deltas] = await Promise.all([d.wallets.listBySpace(spaceId), d.transactions.balanceDeltas(spaceId)]);
      return wallets.map((w) => ({ ...w, balance: w.initialBalance + (deltas[w.id] ?? 0) }));
    },

    async create(userId: string, spaceId: string, input: { name: string; type: WalletType; initialBalance: number }) {
      await requireMember(d, spaceId, userId);
      const name = input.name.trim();
      if (!name) throw validation('Nama dompet wajib diisi');
      if (!Number.isInteger(input.initialBalance)) throw validation('Saldo awal harus bilangan bulat');
      const wallet: Wallet = {
        id: d.ids.next(), spaceId, name, type: input.type,
        initialBalance: input.initialBalance, createdAt: d.clock.now().toISOString(),
      };
      await d.wallets.create(wallet);
      return wallet;
    },

    async remove(userId: string, spaceId: string, walletId: string) {
      await requireMember(d, spaceId, userId);
      const w = await d.wallets.findById(walletId);
      if (!w || w.spaceId !== spaceId) throw notFound('Dompet tidak ditemukan');
      if ((await d.transactions.countForWallet(walletId)) > 0) {
        throw conflict('Dompet masih punya transaksi, tidak bisa dihapus');
      }
      await d.wallets.delete(walletId);
    },
  };
}
