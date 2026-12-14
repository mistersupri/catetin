import { expect, test } from '@playwright/test';
import { asAndroid, shot, uniqueEmail } from './helpers';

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

test('aplikasi Android: tanpa izin, diminta mengizinkan akses notifikasi', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: false });
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill('Tono');
  await page.getByLabel('Email').fill(uniqueEmail('tono'));
  await page.getByLabel('Kata sandi').fill('rahasia123');
  await page.getByRole('button', { name: 'Daftar' }).click();
  await page.getByTestId('month-expense').waitFor();
  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  await page.getByRole('dialog', { name: 'Mau catat pakai apa?' }).getByRole('button', { name: /Kotak masuk/ }).click();
  await expect(page).toHaveURL(/kotak-masuk/);
  const card = page.getByTestId('notification-card');
  await expect(card).toContainText('teks aslinya dihapus dari HP');
  await card.getByRole('button', { name: 'Izinkan akses notifikasi' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__native.calls.includes('NotificationCapture.openSettings'))).toBe(true);
});
