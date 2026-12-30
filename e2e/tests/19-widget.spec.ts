import { expect, test } from '@playwright/test';
import { addTransaction, asAndroid, register, shot } from './helpers';

type W = { widget: null | { balance: number; todayExpense: number; budgetRemaining: number | null; showAmounts: boolean }; calls: string[] };
const widget = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { __native: W }).__native.widget);

test('Android: widget menerima angka terbaru dan menyembunyikan nominal secara bawaan', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await register(page, 'Widi');
  await page.goto('/dompet');
  await page.getByRole('button', { name: '+ Dompet' }).click();
  const w = page.getByRole('dialog', { name: 'Dompet baru' });
  await w.getByLabel('Nama dompet').fill('BCA');
  await w.getByLabel('Saldo awal').fill('1000000');
  await w.getByRole('button', { name: 'Simpan dompet' }).click();
  await page.goto('/');
  await expect.poll(() => widget(page)).toMatchObject({ balance: 1_000_000, todayExpense: 0, budgetRemaining: null, showAmounts: false });

  await addTransaction(page, { amount: '50000', category: 'Makan & Minum', wallet: 'BCA', note: 'Makan siang' });
  await expect.poll(() => widget(page)).toMatchObject({ balance: 950_000, todayExpense: 50_000, showAmounts: false });

  // the account page explains widgets and lets the person allow amounts
  await page.goto('/akun');
  await expect(page.getByTestId('widget-placed')).toContainText('2 widget terpasang');
  await shot(page, '66-widget-pengaturan');
  await page.getByLabel('Tampilkan nominal di widget').check();
  await expect.poll(() => widget(page)).toMatchObject({ showAmounts: true });

  // the privacy toggle on the home page hides amounts on the widget again
  await page.goto('/');
  await page.getByRole('button', { name: 'Sembunyikan nominal' }).click();
  await expect.poll(() => widget(page)).toMatchObject({ showAmounts: false });

  // signing out wipes the widget
  await page.goto('/akun');
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect.poll(() => widget(page)).toBeNull();
});

test('di browser biasa tidak ada pengaturan widget', async ({ page }) => {
  await register(page, 'Web');
  await page.goto('/akun');
  await expect(page.getByTestId('widget-card')).toHaveCount(0);
});
