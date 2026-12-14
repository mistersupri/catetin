import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { parseNotification, type Category } from '@catetin/core';
import { api, type NotificationDraft } from './api';
import { NotificationCapture } from './notificationCapture';
import { isNative } from './platform';

/**
 * Android: hand the payment notifications collected by the native listener to the server inbox.
 * Only the parsed fields (amount, merchant, time, reference) leave the phone; the notification text is deleted
 * from the device once the server has them. Notifications that are not payments are deleted without being sent.
 */
export async function syncNotifications(spaceId: string, categories: Category[]): Promise<number> {
  const { enabled } = await NotificationCapture.status();
  if (!enabled) return 0;
  const { items } = await NotificationCapture.pending();
  if (items.length === 0) return 0;
  const drafts: NotificationDraft[] = [];
  for (const n of items) {
    const e = parseNotification(n.title, n.text, categories);
    if (!e || (e.type !== 'expense' && e.type !== 'income')) continue;
    drafts.push({
      externalId: n.id, type: e.type, amount: e.amount, merchant: n.title || n.app, note: e.note,
      categoryId: e.categoryId, occurredAt: new Date(n.postedAt).toISOString(), reference: e.reference ?? null,
    });
  }
  if (drafts.length > 0) await api.ingestCaptures(spaceId, drafts); // throws when offline: keep everything for next time
  for (const n of items) await NotificationCapture.dismiss({ id: n.id });
  return drafts.length;
}

/** Runs the notification sync at start, on every return to the app, and every minute while it is open. */
export function useNotificationSync(spaceId: string) {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['categories', spaceId], queryFn: () => api.categories(spaceId), enabled: isNative });
  const categories = useRef<Category[]>([]);
  categories.current = cats.data?.categories ?? [];
  const ready = !!cats.data;
  useEffect(() => {
    if (!isNative || !ready) return;
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        if ((await syncNotifications(spaceId, categories.current)) > 0) void qc.invalidateQueries({ queryKey: ['capture-counts'] });
        void qc.invalidateQueries({ queryKey: ['captures'] });
      } catch { /* offline or signed out: try again later */ } finally { busy = false; }
    };
    void run();
    const timer = setInterval(() => void run(), 60_000);
    const sub = App.addListener('resume', () => void run());
    return () => { clearInterval(timer); void sub.then((s) => s.remove()); };
  }, [spaceId, ready, qc]);
}
