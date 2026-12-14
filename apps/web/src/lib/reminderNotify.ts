import { LocalNotifications } from '@capacitor/local-notifications';
import type { ReminderItem } from '@catetin/core';
import { formatRupiah } from './format';
import { isNative } from './platform';

const KEY = 'catetin.reminderNotifications';
const HOUR = 9; // reminders go off at 09:00 local time

export const notificationsAvailable = isNative;
export const notificationsWanted = (): boolean => isNative && localStorage.getItem(KEY) === '1';

/** Stable positive 31-bit id from a string, so a re-sync replaces the same notification. */
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) & 0x7fffffff;

const at = (date: string, offsetDays: number): Date => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d + offsetDays, HOUR, 0, 0);
};

/** What to notify and when: on the day, and (when asked) some days before. Past times are skipped. */
export function plan(items: ReminderItem[], now = new Date()): Array<{ id: number; at: Date; title: string; body: string }> {
  const out: Array<{ id: number; at: Date; title: string; body: string }> = [];
  for (const i of items) {
    const money = i.amount ? ` ${formatRupiah(i.amount)}` : '';
    const offsets = i.remindDaysBefore > 0 ? [-i.remindDaysBefore, 0] : [0];
    for (const off of offsets) {
      const when = at(i.dueDate, off);
      if (when <= now) continue;
      out.push({
        id: hash(`${i.key}:${i.dueDate}:${off}`), at: when,
        title: off === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${-off} hari lagi`,
        body: `${i.title}${money}`,
      });
    }
  }
  return out;
}

/** Turn notifications on: asks Android for permission, then schedules. Returns false when the user said no. */
export async function enableNotifications(items: ReminderItem[]): Promise<boolean> {
  if (!isNative) return false;
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return false;
  localStorage.setItem(KEY, '1');
  await syncNotifications(items);
  return true;
}

export async function disableNotifications(): Promise<void> {
  localStorage.removeItem(KEY);
  if (!isNative) return;
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications });
}

/** Replace everything we scheduled with the current plan (call whenever the reminder list changes). */
export async function syncNotifications(items: ReminderItem[]): Promise<void> {
  if (!notificationsWanted()) return;
  try {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications });
    const next = plan(items).slice(0, 60); // Android caps pending alarms per app; the soonest matter most
    if (next.length) await LocalNotifications.schedule({ notifications: next.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: false } })) });
  } catch {
    /* notifications are best effort; the list in the app is the source of truth */
  }
}

/* ---------- Daily "don't forget to record" reminder ---------- */
const DAILY_KEY = 'catetin.dailyReminder';
const DAILY_ID = 7_100_001;
export interface DailySetting { on: boolean; time: string }
export const readDaily = (): DailySetting => {
  try { const v = JSON.parse(localStorage.getItem(DAILY_KEY) ?? 'null') as DailySetting | null; if (v && typeof v.time === 'string') return v; } catch { /* default */ }
  return { on: false, time: '20:00' };
};

/** Saves the setting and (re)schedules one repeating notification. Returns false when permission is refused. */
export async function applyDaily(s: DailySetting): Promise<boolean> {
  localStorage.setItem(DAILY_KEY, JSON.stringify(s));
  if (!isNative) return true;
  await LocalNotifications.cancel({ notifications: [{ id: DAILY_ID }] }).catch(() => {});
  if (!s.on) return true;
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') { localStorage.setItem(DAILY_KEY, JSON.stringify({ ...s, on: false })); return false; }
  const [hour, minute] = s.time.split(':').map(Number) as [number, number];
  await LocalNotifications.schedule({ notifications: [{ id: DAILY_ID, title: 'Catetin', body: 'Jangan lupa catat pengeluaran hari ini ya', schedule: { on: { hour, minute }, allowWhileIdle: false } }] });
  return true;
}
