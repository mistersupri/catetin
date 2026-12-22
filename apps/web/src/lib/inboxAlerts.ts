import { LocalNotifications } from '@capacitor/local-notifications';
import { App } from '@capacitor/app';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { CaptureSource } from '@catetin/core';
import { api } from './api';
import { formatRupiah } from './format';
import { NotificationCapture } from './notificationCapture';
import { isNative } from './platform';

const KEY = 'catetin.inboxAlerts'; // '1' on, '0' off, unset = not asked yet
const SOURCE: Record<CaptureSource, string> = { notification: 'Notifikasi', gmail: 'Gmail', telegram: 'Telegram' };

export const inboxAlertsOn = (): boolean => isNative && localStorage.getItem(KEY) === '1';

/** Turn "new item in Kotak masuk" alerts on or off. Turning on asks Android for permission; returns the resulting state. */
export async function setInboxAlerts(on: boolean): Promise<boolean> {
  if (!isNative) return false;
  let granted = on;
  if (on) granted = (await LocalNotifications.requestPermissions()).display === 'granted';
  localStorage.setItem(KEY, granted ? '1' : '0');
  // The native listener alerts about payments it notices while the app is closed.
  await NotificationCapture.setAlerts({ enabled: granted }).catch(() => {});
  return granted;
}

const seenKey = (spaceId: string) => `catetin.inboxSeen.${spaceId}`;
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 11) & 0x7fffffff;

/**
 * Android: tell the user when something from Gmail or Telegram lands in Kotak masuk. The server only learns about
 * those while the app is not looking, so this checks at start, on every return to the app and every minute while open.
 * Payments from phone notifications are announced by the native listener itself, so they are not repeated here.
 */
export function useInboxAlerts(spaceId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!isNative) return;
    let stop = false;
    const run = async () => {
      try {
        if (localStorage.getItem(KEY) === null) await setInboxAlerts(true); // first launch: ask once
        if (!inboxAlertsOn()) return;
        const { captures } = await api.captures(spaceId, 'pending');
        const raw = localStorage.getItem(seenKey(spaceId));
        const seen = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
        const fresh = captures.filter((c) => !seen.has(c.id));
        if (stop) return; // a newer run took over (the effect restarted); let it do the remembering
        localStorage.setItem(seenKey(spaceId), JSON.stringify(captures.map((c) => c.id).slice(0, 200)));
        void qc.invalidateQueries({ queryKey: ['capture-counts'] });
        if (raw === null) return; // the first look only records what is already there
        const news = fresh.filter((c) => c.source !== 'notification');
        if (news.length === 0 || location.pathname.startsWith('/kotak-masuk')) return;
        const one = news[0]!;
        await LocalNotifications.schedule({
          notifications: [{
            id: hash(news.map((c) => c.id).join(',')),
            title: news.length === 1 ? `Pesan masuk dari ${SOURCE[one.source]}` : `${news.length} pesan baru di Kotak masuk`,
            body: news.length === 1
              ? `${one.merchant || SOURCE[one.source]} ${formatRupiah(one.amount)}. Ketuk untuk memeriksa.`
              : 'Ketuk untuk memeriksa dan mencatatnya.',
          }],
        });
      } catch { /* offline or signed out: next time */ }
    };
    void run();
    const timer = setInterval(() => void run(), 60_000);
    const sub = App.addListener('resume', () => void run());
    return () => { stop = true; clearInterval(timer); void sub.then((s) => s.remove()); };
  }, [spaceId, qc]);
}
