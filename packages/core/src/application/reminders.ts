import { notFound, validation } from '../domain/errors.js';
import { assertDate } from '../domain/dates.js';
import { assertPositiveInt } from '../domain/money.js';
import { daysBetween, nextDueDate, reminderStatus, todayWib } from '../domain/reminders.js';
import type { Reminder, ReminderItem, ReminderKind, ReminderRepeat } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';

const KINDS: ReminderKind[] = ['tagihan', 'hutang', 'piutang', 'lainnya'];
const REPEATS: ReminderRepeat[] = ['none', 'weekly', 'monthly', 'yearly'];
/** Debts with a due date are reminded this many days ahead. */
const DEBT_LEAD_DAYS = 3;

export function reminderUseCases(d: Deps) {
  const load = async (spaceId: string, id: string): Promise<Reminder> => {
    const r = await d.reminders.findById(id);
    if (!r || r.spaceId !== spaceId) throw notFound('Pengingat tidak ditemukan');
    return r;
  };
  return {
    /** Open reminders plus unpaid debts that have a due date, soonest first. */
    async list(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      const today = todayWib(d.clock.now());
      const [own, debts] = await Promise.all([d.reminders.listOpen(spaceId), d.debts.listBySpace(spaceId)]);
      const items: ReminderItem[] = [
        ...own.map((r): ReminderItem => {
          const daysLeft = daysBetween(today, r.dueDate);
          return { key: `reminder:${r.id}`, source: 'reminder', id: r.id, kind: r.kind, title: r.title, amount: r.amount, dueDate: r.dueDate, daysLeft, status: reminderStatus(daysLeft, r.remindDaysBefore), repeat: r.repeat, remindDaysBefore: r.remindDaysBefore };
        }),
        ...debts.filter((x) => x.dueDate && x.amount > x.paidAmount).map((x): ReminderItem => {
          const daysLeft = daysBetween(today, x.dueDate!);
          return {
            key: `debt:${x.id}`, source: 'debt', id: x.id, kind: x.kind, amount: x.amount - x.paidAmount, dueDate: x.dueDate!, daysLeft,
            title: x.kind === 'hutang' ? `Bayar hutang ke ${x.person}` : `Tagih piutang dari ${x.person}`,
            status: reminderStatus(daysLeft, DEBT_LEAD_DAYS), repeat: 'none', remindDaysBefore: DEBT_LEAD_DAYS,
          };
        }),
      ].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
      return { items, dueCount: items.filter((i) => i.status !== 'later').length, today };
    },

    async create(userId: string, spaceId: string, input: { kind: ReminderKind; title: string; amount?: number | null; dueDate: string; repeat?: ReminderRepeat; remindDaysBefore?: number }) {
      await requireMember(d, spaceId, userId);
      const title = input.title.trim();
      if (!title) throw validation('Judul pengingat wajib diisi');
      if (!KINDS.includes(input.kind)) throw validation('Jenis pengingat tidak valid');
      const repeat = input.repeat ?? 'none';
      if (!REPEATS.includes(repeat)) throw validation('Pengulangan tidak valid');
      assertDate(input.dueDate, 'Jatuh tempo');
      if (input.amount) assertPositiveInt(input.amount);
      const lead = input.remindDaysBefore ?? 3;
      if (!Number.isInteger(lead) || lead < 0 || lead > 30) throw validation('Pengingat maksimal 30 hari sebelumnya');
      const r: Reminder = {
        id: d.ids.next(), spaceId, kind: input.kind, title: title.slice(0, 80), amount: input.amount || null, dueDate: input.dueDate,
        repeat, remindDaysBefore: lead, doneAt: null, createdBy: userId, createdAt: d.clock.now().toISOString(),
      };
      await d.reminders.create(r);
      return r;
    },

    /** Marks paid/done. A repeating reminder moves to its next date instead of closing. */
    async complete(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      const r = await load(spaceId, id);
      const updated: Reminder = r.repeat === 'none'
        ? { ...r, doneAt: d.clock.now().toISOString() }
        : { ...r, dueDate: nextDueDate(r.dueDate, r.repeat) };
      await d.reminders.update(updated);
      return updated;
    },

    async remove(userId: string, spaceId: string, id: string) {
      await requireMember(d, spaceId, userId);
      await load(spaceId, id);
      await d.reminders.delete(id);
    },
  };
}
