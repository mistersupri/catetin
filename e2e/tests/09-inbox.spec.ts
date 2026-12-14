import { expect, test } from '@playwright/test';
import { asAndroid, register, shot } from './helpers';

test('kotak masuk: notifikasi Android masuk otomatis, Gmail tersambung, struk yang sama ditandai duplikat', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await page.goto('/daftar');
  await register(page, 'Lina');

  // 1. Notifications arrive on their own: nobody opened anything. The promo is dropped, never sent.
  await expect(page.getByTestId('inbox-card')).toContainText('2 pembayaran terbaca otomatis', { timeout: 15_000 });
  expect(await page.evaluate(() => (window as any).__native.items.length)).toBe(0); // raw notification text left the phone
  await shot(page, '38-beranda-kotak-masuk');

  await page.getByTestId('inbox-card').click();
  await expect(page).toHaveURL(/kotak-masuk/);
  await expect(page.getByTestId('capture-row')).toHaveCount(2);
  await expect(page.getByTestId('notification-card')).toContainText('Aktif');

  // 2. Connect Gmail (simulated Google), first sync runs by itself.
  await page.getByTestId('gmail-card').getByRole('button', { name: 'Sambungkan Gmail' }).click();
  await expect(page).toHaveURL(/kotak-masuk/);
  const gmail = page.getByTestId('gmail-card');
  await expect(gmail).toContainText('akun-simulasi@example.com');
  await expect(page.getByTestId('gmail-sync-result')).toHaveText('3 email diperiksa: 1 baru, 1 duplikat disembunyikan.');

  // GoPay (notification) + BCA (notification) + Tokopedia (email). The Gojek e-mail is the GoPay payment again.
  const rows = page.getByTestId('capture-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Tokopedia' })).toContainText('Email');
  await expect(page.getByTestId('duplicates')).toContainText('1 duplikat disembunyikan');
  await shot(page, '39-kotak-masuk-gmail');

  await page.getByTestId('duplicates').getByRole('button', { name: /duplikat disembunyikan/ }).click();
  await expect(page.getByTestId('duplicate-row')).toContainText('Email sama dengan notifikasi GoPay');
  await shot(page, '40-duplikat-disembunyikan');

  // 3. Record the GoPay payment: opens the form prefilled, saving removes it from the inbox.
  await rows.filter({ hasText: 'GoPay' }).getByRole('button', { name: 'Catat' }).click();
  const form = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(form.getByLabel('Nominal')).toHaveValue('45.000');
  await expect(form.getByRole('button', { name: 'Makan & Minum' })).toHaveAttribute('aria-pressed', 'true');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form).toBeHidden();
  await expect(rows).toHaveCount(2);
  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row')).toContainText('Rp 45.000');

  // 4. Dismiss one, and bring a wrongly hidden duplicate back.
  await page.goto('/kotak-masuk');
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: 'BCA' }).getByRole('button', { name: 'Abaikan' }).click();
  await expect(rows).toHaveCount(1);
  await page.getByTestId('duplicates').getByRole('button', { name: /duplikat disembunyikan/ }).click();
  await page.getByTestId('duplicate-row').getByRole('button', { name: 'Bukan duplikat' }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('duplicates')).toHaveCount(0);

  // 5. Disconnect.
  await page.getByTestId('gmail-card').getByRole('button', { name: 'Putuskan' }).click();
  await expect(page.getByTestId('gmail-card').getByRole('button', { name: 'Sambungkan Gmail' })).toBeVisible();
});

test('kotak masuk di browser: Gmail bisa disambung tanpa aplikasi Android', async ({ page }) => {
  await page.goto('/daftar');
  await register(page, 'Mira');
  await page.goto('/kotak-masuk');
  await expect(page.getByTestId('notification-card')).toContainText('Hanya di aplikasi Android');
  await page.getByTestId('gmail-card').getByRole('button', { name: 'Sambungkan Gmail' }).click();
  await expect(page.getByTestId('gmail-sync-result')).toContainText('3 email diperiksa: 2 baru, 0 duplikat');
  await expect(page.getByTestId('capture-row')).toHaveCount(2); // Gojek + Tokopedia; the promo is not a payment
  await shot(page, '41-kotak-masuk-browser');
});
