import { expect, test } from '@playwright/test';
import { register, shot } from './helpers';

test('integrasi: hubungkan Telegram, pesan masuk ke Kotak masuk', async ({ page }) => {
  await register(page, 'Tari');
  await page.goto('/akun');
  await page.getByRole('link', { name: /Integrasi/ }).click();
  await expect(page.getByRole('heading', { name: 'Integrasi' })).toBeVisible();
  await expect(page.getByTestId('telegram-card')).toContainText('Belum');
  await shot(page, '41-integrasi');

  await page.getByRole('button', { name: 'Hubungkan' }).click();
  const codeBox = page.getByTestId('telegram-code');
  await expect(codeBox).toContainText('/start');
  const code = (await codeBox.locator('p.num').innerText()).replace('/start', '').trim();
  await shot(page, '42-integrasi-telegram-kode');

  // Telegram calls the webhook; here the test plays Telegram's part
  const hook = (update_id: number, text: string) => page.request.post('/api/v1/telegram/webhook/e2e-hook', {
    data: { update_id, message: { message_id: update_id, date: Math.floor(Date.now() / 1000), chat: { id: 4242, type: 'private' }, text } },
  });
  expect((await hook(1, `/start ${code}`)).ok()).toBe(true);
  await page.getByRole('button', { name: 'Sudah kukirim' }).click();
  await expect(page.getByTestId('telegram-card')).toContainText('Terhubung');

  await hook(2, 'bensin 50rb');
  await page.goto('/kotak-masuk');
  await expect(page.getByText('Telegram').first()).toBeVisible();
  await expect(page.getByText('Rp 50.000').first()).toBeVisible();
  await shot(page, '43-kotak-masuk-telegram');

  await page.goto('/integrasi');
  await page.getByRole('button', { name: 'Putuskan' }).click();
  await expect(page.getByRole('button', { name: 'Hubungkan' })).toBeVisible();
});
