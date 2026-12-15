import { expect, test } from '@playwright/test';
import { asAndroid, register, shot } from './helpers';

test('status bar: header turun sebesar inset, tidak tertutup', async ({ page }) => {
  await register(page, 'Sari');
  await page.goto('/laporan');
  const top = async () => page.getByRole('link', { name: /catetin/i }).first().evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  // what the Android shell reports for a 36px status bar (Capacitor injects this variable)
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-area-inset-top', '36px'));
  await expect.poll(top).toBeGreaterThanOrEqual(36);
  expect(await top()).toBeGreaterThan(before + 30);
  await shot(page, '44-statusbar-inset');
  // the header stays pinned below the bar while scrolling
  await page.evaluate(() => window.scrollTo(0, 400));
  expect(await top()).toBeGreaterThanOrEqual(36);
});

test('animasi: halaman masuk, tombol menekan, dan mati bila gerak dikurangi', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await register(page, 'Dewi');
  await page.goto('/laporan');
  const name = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).animationName);
  expect(await name('.page-enter')).toBe('page-in');
  const fab = page.getByRole('button', { name: 'Catat transaksi' }).first();
  await fab.hover();
  await page.mouse.down();
  await expect.poll(() => fab.evaluate((el) => getComputedStyle(el).scale)).not.toBe('none');
  await page.mouse.up();
  await page.keyboard.press('Escape');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await name('.page-enter')).toBe('none');
});

test('notifikasi Android: kartu menunjukkan kapan terakhir menerima notifikasi', async ({ page }) => {
  await asAndroid(page, {
    listenerEnabled: true,
    items: [{ id: 'x1', app: 'id.bmri.livin', title: 'Livin', text: 'Pembayaran QRIS Rp 25.000 berhasil. Saldo Rp 5.000.000', postedAt: Date.now() }],
  });
  await register(page, 'Wulan');
  await page.goto('/kotak-masuk');
  await expect(page.getByTestId('notif-diagnostic')).toContainText('Terakhir menerima notifikasi');
  await shot(page, '45-notifikasi-diagnostik');
  // the balance line must not become the amount
  await expect(page.getByTestId('capture-row').first()).toContainText('25.000');
  await expect(page.getByTestId('capture-row').first()).not.toContainText('5.000.000');
});
