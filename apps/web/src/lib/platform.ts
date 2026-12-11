import { Capacitor } from '@capacitor/core';

/** True inside the Android app (Capacitor WebView), false in a normal browser. */
export const isNative = Capacitor.isNativePlatform();

const KEY = 'catetin.apiUrl';
const clean = (u: string) => u.trim().replace(/\/+$/, '');

/** Server address. Browsers use same-origin (or VITE_API_URL); the app lets the user point to their own server. */
export const serverUrl = {
  get: (): string => (isNative ? localStorage.getItem(KEY) ?? '' : '') || (import.meta.env.VITE_API_URL ?? ''),
  saved: (): string => localStorage.getItem(KEY) ?? '',
  set(url: string) {
    const v = clean(url);
    if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
  },
  isValid: (url: string) => /^https:\/\/[^\s/]+(:\d+)?(\/[^\s]*)?$/.test(clean(url)),
};
