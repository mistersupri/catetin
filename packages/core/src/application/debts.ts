import { conflict, notFound, validation } from '../domain/errors.js';
import { assertDate } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import type { Debt, DebtKind } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

function assertLead(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 30) throw validation('Pengingat harus 0 sampai 30 hari sebelum jatuh tempo');
}

export function debtUseCases(d: Deps) {
  const load = async (spaceId: string, id: string): Promise<Debt> => {
    const x = await d.debts.findById(id);
    if (!x || x.spaceId !== spaceId) throw notFound('Catatan tidak ditemukan');
    return x;
  };
  return {
    async list(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      const items = await d.debts.listBySpace(spaceId);
      const open = (k: DebtKind) => items.filter((x) => x.kind === k).reduce((s, x) => s + x.amount - x.paidAmount, 0);
      return { items, totalHutang: open('hutang'), totalPiutang: open('piutang') };
    },

    async create(
      userId: string,
      spaceId: string,
      input: { kind: DebtKind; person: string; amount: number; dueDate?: string | null; note?: string; remindDaysBefore?: number },
    ) {
      await requireMember(d, spaceId, userId);
      const person = input.person.trim();
      if (!person) throw validation('Nama orang wajib diisi');
      assertPositiveInt(input.amount);
      if (input.dueDate) assertDate(input.dueDate, 'Jatuh tempo');
      const lead = input.remindDaysBefore ?? 3;
      assertLead(lead);
      const debt: Debt = {
        id: d.ids.next(), spaceId, kind: input.kind, person, amount: input.amount, paidAmount: 0,
        dueDate: input.dueDate || null, remindDaysBefore: lead, note: (input.note ?? '').trim().slice(0, 200),
        createdBy: userId, createdAt: d.clock.now().toISOString(),
      };
      await d.debts.create(debt);
      return debt;
    },

    /** Changes who, how much, the deadline and its reminder. What was already paid stays; the amount can't drop below it. */
    async edit(
      userId: string,
      spaceId: string,
      id: string,
      input: { person?: string; amount?: number; dueDate?: string | null; note?: string; remindDaysBefore?: number },
    ) {
      await requireMember(d, spaceId, userId);
      const x = await load(spaceId, id);
      const person = (input.person ?? x.person).trim();
      if (!person) throw validation('Nama orang wajib diisi');
      const amount = input.amount ?? x.amount;
      assertPositiveInt(amount);
      if (amount < x.paidAmount) throw conflict('Nominal tidak boleh lebih kecil dari yang sudah dibayar');
      const dueDate = input.dueDate === undefined ? x.dueDate : input.dueDate || null;
      if (dueDate) assertDate(dueDate, 'Jatuh tempo');
      const lead = input.remindDaysBefore ?? x.remindDaysBefore;
      assertLead(lead);
      const updated: Debt = { ...x, person, amount, dueDate, remindDaysBefore: lead, note: (input.note ?? x.note).trim().slice(0, 200) };
      await d.debts.update(updated);
      return updated;
    },

    /** Records a (partial) repayment. */
    async pay(userId: string, spaceId: string, id: string, input: { amount: number }) {
      await requireMember(d, spaceId, userId);
      assertPositiveInt(input.amount, 'Pembayaran');
      const x = await load(spaceId, id);
      if (input.amount > x.amount - x.paidAmount) throw conflict('Pembayaran melebihi sisa');
      const updated = { ...x, paidAmount: x.paidAmount + input.amount };
      await d.debts.update(updated);
      return updated;
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      await load(spaceId, id);
      await d.debts.delete(id);
    },
  };
}
