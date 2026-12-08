import { useSyncExternalStore } from 'react';
import { api, ApiError, type NewTransaction } from './api';

const KEY = 'catetin.queue';
interface Queued { spaceId: string; tx: NewTransaction & { id: string }; queuedAt: string }

const listeners = new Set<() => void>();
const read = (): Queued[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Queued[]; } catch { return []; }
};
const write = (q: Queued[]) => { localStorage.setItem(KEY, JSON.stringify(q)); listeners.forEach((l) => l()); };
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
    window.removeEventListener('storage', cb);
  };
};

export const isNetworkError = (e: unknown) => e instanceof ApiError && e.status === 0;

export function enqueueTransaction(spaceId: string, tx: NewTransaction & { id: string }) {
  write([...read(), { spaceId, tx, queuedAt: new Date().toISOString() }]);
}

let flushing = false;
/** Sends queued entries in order. Client ids make retries idempotent. Returns how many were sent. */
export async function flushQueue(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of read()) {
      try {
        await api.createTransaction(item.spaceId, item.tx);
      } catch (e) {
        if (isNetworkError(e)) break; // still offline: keep the rest
        // Server rejected it (e.g. wallet deleted): drop it so the queue can't jam.
      }
      write(read().filter((x) => x.tx.id !== item.tx.id));
      sent++;
    }
  } finally {
    flushing = false;
  }
  return sent;
}

/** `{ online, pending, lastSync }` for the banner. */
export function useConnectivity() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) ?? '[]');
  return { online, pending: (JSON.parse(raw) as Queued[]).length };
}
