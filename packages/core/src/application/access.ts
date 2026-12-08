import { forbidden, notFound } from '../domain/errors.js';
import type { Member, Space } from '../domain/entities.js';
import type { Deps } from './ports.js';

/** Authorization guard shared by every space-scoped use case. */
export async function requireMember(
  d: Pick<Deps, 'spaces'>,
  spaceId: string,
  userId: string,
): Promise<{ space: Space; member: Member }> {
  const space = await d.spaces.findById(spaceId);
  if (!space) throw notFound('Space tidak ditemukan');
  const member = await d.spaces.getMember(spaceId, userId);
  if (!member) throw forbidden('Kamu bukan anggota space ini');
  return { space, member };
}
