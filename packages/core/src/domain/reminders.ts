import type { ReminderRepeat, ReminderStatus } from './entities.js';

const DAY = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / DAY);

/** Today's date in Indonesia (WIB, UTC+7), which is what people mean by "today". */
export const todayWib = (now: Date): string => iso(now.getTime() + 7 * 3_600_000);

/** The next due date after `date`. Monthly and yearly clamp to the last day (31 Jan -> 28 Feb). */
export function nextDueDate(date: string, repeat: ReminderRepeat): string {
  if (repeat === 'none') return date;
  if (repeat === 'weekly') return iso(utc(date) + 7 * DAY);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const months = repeat === 'monthly' ? 1 : 12;
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12), nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export function reminderStatus(daysLeft: number, remindDaysBefore: number): ReminderStatus {
  if (daysLeft < 0) return 'overdue';
  if (daysLeft === 0) return 'today';
  return daysLeft <= remindDaysBefore ? 'soon' : 'later';
}
