import { notFound, validation } from '../domain/errors.js';
import { assertDate } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import type { Goal } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

export function goalUseCases(d: Deps) {
  const load = async (spaceId: string, id: string): Promise<Goal> => {
    const g = await d.goals.findById(id);
    if (!g || g.spaceId !== spaceId) throw notFound('Tujuan tidak ditemukan');
    return g;
  };

  return {
    async list(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      return d.goals.listBySpace(spaceId);
    },

    async create(
      userId: string,
      spaceId: string,
      input: { name: string; icon?: string; targetAmount: number; targetDate?: string | null },
    ) {
      await requireMember(d, spaceId, userId);
      const name = input.name.trim();
      if (!name) throw validation('Nama tujuan wajib diisi');
      assertPositiveInt(input.targetAmount, 'Target');
      if (input.targetDate) assertDate(input.targetDate, 'Tanggal target');
      const goal: Goal = {
        id: d.ids.next(), spaceId, name, icon: input.icon || 'target', targetAmount: input.targetAmount,
        savedAmount: 0, targetDate: input.targetDate || null, createdAt: d.clock.now().toISOString(),
      };
      await d.goals.create(goal);
      return goal;
    },

    async contribute(userId: string, spaceId: string, id: string, input: { amount: number }) {
      await requireMember(d, spaceId, userId);
      assertPositiveInt(input.amount, 'Setoran');
      const g = await load(spaceId, id);
      const updated = { ...g, savedAmount: g.savedAmount + input.amount };
      await d.goals.update(updated);
      return updated;
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      await load(spaceId, id);
      await d.goals.delete(id);
    },
  };
}
