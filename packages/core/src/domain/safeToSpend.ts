import { daysBetween } from './reminders.js';
import type { ReminderItem } from './entities.js';

const iso = (y: number, m0: number, d: number) => {
  const last = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
  return `${y}-${String(m0 + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

/** The next payday strictly after `today` (so on payday itself you plan for the next one). Day 31 clamps to short months. */
export function nextPayday(today: string, dayOfMonth: number): string {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const thisMonth = iso(y, m - 1, dayOfMonth);
  if (thisMonth > today) return thisMonth;
  return m === 12 ? iso(y + 1, 0, dayOfMonth) : iso(y, m, dayOfMonth);
}

export interface SafeToSpend {
  payday: string;
  daysLeft: number;
  balance: number;
  /** Bills and debts due before payday that are set aside. */
  reserved: number;
  reservedCount: number;
  safe: number;
  perDay: number;
}

/**
 * What is left to spend until the next payday: the balance minus every bill and debt that falls due before it.
 * Receivables are not counted (money you are owed is not money you have). This is arithmetic on your own numbers, not advice.
 */
export function safeToSpend(balance: number, reminders: ReminderItem[], today: string, payday: string): SafeToSpend {
  const due = reminders.filter((r) => r.amount && r.kind !== 'piutang' && r.dueDate <= payday);
  const reserved = due.reduce((s, r) => s + (r.amount ?? 0), 0);
  const daysLeft = Math.max(1, daysBetween(today, payday));
  const safe = Math.max(0, balance - reserved);
  return { payday, daysLeft, balance, reserved, reservedCount: due.length, safe, perDay: Math.floor(safe / daysLeft) };
}
