import { expect, test, type Page } from '@playwright/test';
import { shot, uniqueEmail } from './helpers';

/**
 * Pretend to be the Android app: Capacitor decides it is native when `window.androidBridge` exists,
 * and plugin calls go through `androidBridge.postMessage`. Here the native side is faked in JS, so this
 * covers the web half of the Android features (the Java half is compiled by the CI APK build).
 */
async function asAndroid(page: Page, opts: { listenerEnabled: boolean }) {
  await page.addInitScript((o) => {
    const now = Date.now();
    const state = {
      enabled: o.listenerEnabled,
      items: [
        { id: 'a', app: 'com.gojek.gopay', title: 'GoPay', text: 'Pembayaran GoFood Rp45.000 berhasil', postedAt: now - 60_000 },
        { id: 'b', app: 'com.bca', title: 'BCA mobile', text: 'Transfer masuk Rp 1.250.000,00 dari BUDI', postedAt: now - 120_000 },
        { id: 'c', app: 'com.shopee.id', title: 'Promo', text: 'Diskon sampai Rp50.000 untukmu', postedAt: now - 180_000 },
      ],
      calls: [] as string[],
    };
    (window as unknown as { __native: typeof state }).__native = state;
    // `androidBridge` makes Capacitor report the android platform; nativePromise/nativeCallback are what
    // the native WebView bridge normally injects, answered here by a JS fake of the Java plugin.
    const w = window as unknown as Record<string, unknown>;
    w.androidBridge = { postMessage() {} };
    w.Capacitor = {
      nativePromise: async (plugin: string, method: string, options: { id?: string }) => {
        state.calls.push(`${plugin}.${method}`);
        if (plugin !== 'NotificationCapture') return {};
        if (method === 'status') return { enabled: state.enabled };
        if (method === 'pending') return { items: state.items };
        if (method === 'dismiss') state.items = state.items.filter((i) => i.id !== options.id);
        if (method === 'openSettings') state.enabled = true;
        return {};
      },
      nativeCallback: () => 'listener-id',
      PluginHeaders: [
        { name: 'NotificationCapture', methods: ['status', 'openSettings', 'pending', 'dismiss'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'App', methods: [{ name: 'addListener' }, { name: 'exitApp', rtype: 'promise' }] },
        { name: 'StatusBar', methods: ['setStyle', 'setBackgroundColor'].map((name) => ({ name, rtype: 'promise' })) },
      ],
    };
    localStorage.setItem('catetin.apiUrl', location.origin); // dev server proxies /api to the test API
  }, opts);
}

test('aplikasi Android: kolom alamat server hanya muncul di app dan wajib https', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await page.goto('/daftar');
  const field = page.getByTestId('server-field');
  await expect(field).toBeVisible();
  await field.getByLabel('Alamat server').fill('http://catetin.example');
  await expect(field.getByRole('alert')).toContainText('https://');
  await expect(field.getByRole('button', { name: 'Simpan alamat' })).toBeDisabled();
  await field.getByLabel('Alamat server').fill('https://catetin.example/');
  await expect(field.getByRole('button', { name: 'Simpan alamat' })).toBeEnabled();
  await shot(page, '36-android-alamat-server');
  expect(await page.evaluate(() => localStorage.getItem('catetin.apiUrl'))).toBe('http://localhost:5273'); // not saved until submitted
});

test('browser biasa tidak menampilkan kolom alamat server', async ({ page }) => {
  await page.goto('/masuk');
  await expect(page.getByTestId('server-field')).toHaveCount(0);
});

test('aplikasi Android: notifikasi pembayaran jadi draft catatan', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill('Sari');
  await page.getByLabel('Email').fill(uniqueEmail('sari'));
  await page.getByLabel('Kata sandi').fill('rahasia123');
  await page.getByRole('button', { name: 'Daftar' }).click();
  await page.getByTestId('month-expense').waitFor();

  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  await page.getByRole('dialog', { name: 'Mau catat pakai apa?' }).getByRole('button', { name: /Dari notifikasi/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Dari notifikasi' });
  await expect(dlg.getByRole('button', { name: /GoPay/ })).toBeVisible();
  await expect(dlg.getByRole('button', { name: /BCA mobile/ })).toBeVisible();
  await expect(dlg.getByRole('button', { name: /Promo/ })).toHaveCount(0); // promo without a clear direction is skipped
  await shot(page, '37-android-notifikasi');

  await dlg.getByRole('button', { name: /GoPay/ }).click();
  const form = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(form.getByLabel('Nominal')).toHaveValue('45.000');
  await expect(form.getByRole('button', { name: 'Makan & Minum' })).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form).toBeHidden();
  expect(await page.evaluate(() => (window as any).__native.items.map((i: { id: string }) => i.id))).toEqual(['b', 'c']);
});

test('aplikasi Android: tanpa izin, diminta mengizinkan akses notifikasi', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: false });
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill('Tono');
  await page.getByLabel('Email').fill(uniqueEmail('tono'));
  await page.getByLabel('Kata sandi').fill('rahasia123');
  await page.getByRole('button', { name: 'Daftar' }).click();
  await page.getByTestId('month-expense').waitFor();
  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  await page.getByRole('dialog', { name: 'Mau catat pakai apa?' }).getByRole('button', { name: /Dari notifikasi/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Dari notifikasi' });
  await expect(dlg).toContainText('tidak dikirim ke server');
  await dlg.getByRole('button', { name: 'Izinkan akses notifikasi' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__native.calls.includes('NotificationCapture.openSettings'))).toBe(true);
});
