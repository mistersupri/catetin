import { conflict, forbidden, notFound, validation } from '../domain/errors.js';
import { DEFAULT_CATEGORIES } from '../domain/defaults.js';
import type { Space, SpaceKind, Wallet } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

/** Creates a space, its owner membership, default categories and a cash wallet. */
export async function createSpaceWithDefaults(
  d: Deps,
  input: { name: string; kind: SpaceKind; ownerId: string },
): Promise<Space> {
  const now = d.clock.now().toISOString();
  const space: Space = {
    id: d.ids.next(),
    name: input.name,
    kind: input.kind,
    inviteCode: d.ids.inviteCode(),
    ownerId: input.ownerId,
    createdAt: now,
  };
  await d.spaces.create(space, { spaceId: space.id, userId: input.ownerId, role: 'owner', joinedAt: now });
  await d.categories.createMany(
    DEFAULT_CATEGORIES.map((c) => ({ ...c, id: d.ids.next(), spaceId: space.id })),
  );
  const cash: Wallet = {
    id: d.ids.next(), spaceId: space.id, name: 'Tunai', type: 'cash', initialBalance: 0, createdAt: now,
  };
  await d.wallets.create(cash);
  return space;
}

export function spaceUseCases(d: Deps) {
  return {
    list: (userId: string) => d.spaces.listForUser(userId),

    async create(userId: string, input: { name: string }) {
      const name = input.name.trim();
      if (name.length < 2) throw validation('Nama space minimal 2 karakter');
      return createSpaceWithDefaults(d, { name, kind: 'family', ownerId: userId });
    },

    async join(userId: string, input: { inviteCode: string }) {
      const space = await d.spaces.findByInviteCode(input.inviteCode.trim().toUpperCase());
      if (!space) throw notFound('Kode undangan tidak ditemukan');
      if (space.kind === 'personal') throw forbidden('Space pribadi tidak bisa dimasuki');
      if (await d.spaces.getMember(space.id, userId)) throw conflict('Kamu sudah menjadi anggota space ini');
      await d.spaces.addMember({
        spaceId: space.id, userId, role: 'member', joinedAt: d.clock.now().toISOString(),
      });
      return space;
    },

    async detail(userId: string, spaceId: string) {
      const { space, member } = await requireMember(d, spaceId, userId);
      return { space, role: member.role, members: await d.spaces.listMembers(spaceId) };
    },

    /** A member leaves, or the owner removes someone else. The owner cannot be removed. */
    async removeMember(actorId: string, spaceId: string, targetId: string) {
      const { space, member } = await requireMember(d, spaceId, actorId);
      if (targetId === space.ownerId) throw forbidden('Pemilik space tidak bisa dikeluarkan');
      if (targetId !== actorId && member.role !== 'owner') throw forbidden('Hanya pemilik yang bisa mengeluarkan anggota');
      if (!(await d.spaces.getMember(spaceId, targetId))) throw notFound('Anggota tidak ditemukan');
      await d.spaces.removeMember(spaceId, targetId);
    },
  };
}
