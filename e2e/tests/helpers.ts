import { expect, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const shotDir = resolve(dirname(fileURLToPath(import.meta.url)), '../screenshots');
mkdirSync(shotDir, { recursive: true });

/** Choose an option in the styled Select (a Radix combobox, not a native <select>). */
export async function pick(scope: Locator | Page, label: string, option: string) {
  const page = 'page' in scope ? scope.page() : scope;
  await scope.getByLabel(label, { exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Full-page screenshot saved under e2e/screenshots. */
export async function shot(page: Page, name: string) {
  await page.waitForLoadState('networkidle');
  // Open sheets are fixed to the viewport, so capture just the viewport then.
  const dialogOpen = await page.getByRole('dialog').isVisible();
  await page.screenshot({ path: resolve(shotDir, `${name}.png`), fullPage: !dialogOpen });
}

let counter = 0;
export const uniqueEmail = (name: string) => `${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)}.${Date.now()}.${counter++}.${Math.random().toString(36).slice(2, 6)}@example.com`;

export async function register(page: Page, name: string, password = 'rahasia123') {
  const email = uniqueEmail(name);
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Daftar' }).click();
  await expect(page.getByTestId('month-expense')).toBeVisible();
  return { email, password };
}

/** Opens the capture chooser and picks "Catat manual". */
export async function openManual(page: Page) {
  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  await page.getByRole('dialog', { name: 'Mau catat pakai apa?' }).getByRole('button', { name: 'Catat manual' }).click();
}

export async function addTransaction(
  page: Page,
  o: { type?: 'Pengeluaran' | 'Pemasukan' | 'Transfer'; amount: string; category?: string; wallet?: string; toWallet?: string; note?: string; date?: string },
) {
  await openManual(page);
  const dialog = page.getByRole('dialog', { name: 'Catat transaksi' });
  if (o.type) await dialog.getByRole('tab', { name: o.type }).click();
  await dialog.getByLabel('Nominal').fill(o.amount);
  if (o.category) await dialog.getByRole('button', { name: o.category }).click();
  if (o.wallet) await pick(dialog, o.type === 'Transfer' ? 'Dari dompet' : 'Dompet', o.wallet);
  if (o.toWallet) await pick(dialog, 'Ke dompet', o.toWallet);
  if (o.date) await dialog.getByLabel('Tanggal').fill(o.date);
  if (o.note) await dialog.getByLabel('Catatan (opsional)').fill(o.note);
  await dialog.getByRole('button', { name: 'Simpan' }).click();
  await expect(dialog).toBeHidden();
}

/**
 * Pretend to be the Android app: Capacitor decides it is native when `window.androidBridge` exists,
 * and plugin calls go through `androidBridge.postMessage`. Here the native side is faked in JS, so this
 * covers the web half of the Android features (the Java half is compiled by the CI APK build).
 */
export async function asAndroid(page: Page, opts: { listenerEnabled: boolean; items?: Array<{ id: string; app: string; title: string; text: string; postedAt: number }> }) {
  await page.addInitScript((o) => {
    const now = Date.now();
    const state = {
      enabled: o.listenerEnabled,
      items: o.items ?? [
        { id: 'a', app: 'com.gojek.gopay', title: 'GoPay', text: 'Pembayaran GoFood Rp45.000 berhasil', postedAt: now - 60_000 },
        { id: 'b', app: 'com.bca', title: 'BCA mobile', text: 'Transfer masuk Rp 1.250.000,00 dari BUDI', postedAt: now - 120_000 },
        { id: 'c', app: 'com.shopee.id', title: 'Promo', text: 'Diskon sampai Rp50.000 untukmu', postedAt: now - 180_000 },
      ],
      calls: [] as string[],
      scheduled: [] as Array<{ id: number; title: string; body: string }>,
      widget: null as null | { balance: number; todayExpense: number; budgetRemaining: number | null; showAmounts: boolean },
      widgetPlaced: 2,
    };
    (window as unknown as { __native: typeof state }).__native = state;
    // `androidBridge` makes Capacitor report the android platform; nativePromise/nativeCallback are what
    // the native WebView bridge normally injects, answered here by a JS fake of the Java plugin.
    const w = window as unknown as Record<string, unknown>;
    w.androidBridge = { postMessage() {} };
    w.Capacitor = {
      nativePromise: async (plugin: string, method: string, options: { id?: string; url?: string }) => {
        state.calls.push(`${plugin}.${method}`);
        if (plugin === 'Browser' && method === 'open') { window.location.assign((options as { url?: string }).url ?? '/'); return {}; }
        if (plugin === 'LocalNotifications') {
          if (method === 'requestPermissions' || method === 'checkPermissions') return { display: 'granted' };
          if (method === 'getPending') return { notifications: state.scheduled.map((n) => ({ id: n.id })) };
          if (method === 'cancel') state.scheduled = [];
          if (method === 'schedule') state.scheduled.push(...(options as unknown as { notifications: Array<{ id: number; title: string; body: string }> }).notifications);
          return { notifications: [] };
        }
        if (plugin === 'HomeWidget') {
          if (method === 'update') state.widget = options as unknown as typeof state.widget;
          if (method === 'clear') state.widget = null;
          if (method === 'status') return { placed: state.widgetPlaced };
          return {};
        }
        if (plugin !== 'NotificationCapture') return {};
        if (method === 'status') return { enabled: state.enabled, lastSeenAt: state.items.length ? Date.now() : 0, lastCapturedAt: state.items.length ? Date.now() : 0, alerts: (state as unknown as { alerts?: boolean }).alerts ?? false };
        if (method === 'pending') return { items: state.items };
        if (method === 'dismiss') state.items = state.items.filter((i) => i.id !== options.id);
        if (method === 'openSettings') state.enabled = true;
        if (method === 'setAlerts') (state as unknown as { alerts: boolean }).alerts = !!(options as unknown as { enabled: boolean }).enabled;
        return {};
      },
      nativeCallback: () => 'listener-id',
      PluginHeaders: [
        { name: 'NotificationCapture', methods: ['status', 'openSettings', 'pending', 'dismiss', 'setAlerts'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'HomeWidget', methods: ['update', 'clear', 'status'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'LocalNotifications', methods: ['requestPermissions', 'checkPermissions', 'getPending', 'cancel', 'schedule'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'App', methods: [{ name: 'addListener' }, { name: 'exitApp', rtype: 'promise' }] },
        { name: 'Browser', methods: [{ name: 'open', rtype: 'promise' }] },
        { name: 'StatusBar', methods: ['setStyle', 'setBackgroundColor'].map((name) => ({ name, rtype: 'promise' })) },
      ],
    };
    localStorage.setItem('catetin.apiUrl', location.origin); // dev server proxies /api to the test API
  }, opts);
}

