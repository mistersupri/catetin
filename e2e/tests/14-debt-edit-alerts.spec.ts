import { expect, test } from '@playwright/test';
import { asAndroid, pick, register, shot } from './helpers';

const plus = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10); // WIB, like the app

test('hutang: ubah nama, nominal, jatuh tempo, dan pengingat', async ({ page }) => {
  await register(page, 'Rina');
  await page.goto('/hutang');
  await page.getByRole('button', { name: '+ Catat' }).click();
  const form = page.getByRole('dialog', { name: 'Catat hutang piutang' });
  await form.getByLabel('Pinjam dari').fill('Budi');
  await form.getByLabel('Nominal').fill('500000');
  await form.getByLabel('Jatuh tempo (opsional)').fill(plus(10));
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toContainText('Budi');

  // 10 days away with the default 3-day lead: not "soon" yet
  await page.goto('/pengingat');
  await expect(page.getByRole('region', { name: 'Nanti' })).toContainText('Bayar hutang ke Budi');

  await page.goto('/hutang');
  await page.getByRole('button', { name: 'Ubah catatan Budi' }).click();
  const edit = page.getByRole('dialog', { name: 'Ubah catatan' });
  await expect(edit.getByLabel('Pinjam dari')).toHaveValue('Budi');
  await shot(page, '46-hutang-ubah');
  await edit.getByLabel('Pinjam dari').fill('Pak Budi');
  await edit.getByLabel('Jatuh tempo (opsional)').fill(plus(5));
  await pick(edit, 'Ingatkan', '7 hari sebelumnya');
  await edit.getByLabel('Catatan (opsional)').fill('Motor');
  await edit.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByTestId('debt-card')).toContainText('Pak Budi');
  await expect(page.getByTestId('debt-card')).toContainText('Motor');

  await page.goto('/pengingat');
  await expect(page.getByRole('region', { name: 'Segera' })).toContainText('Bayar hutang ke Pak Budi');

  // a nominal below what was paid is refused with a clear message
  await page.goto('/hutang');
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Nominal').fill('300000');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toContainText('Sisa Rp 200.000');
  await page.getByRole('button', { name: 'Ubah catatan Pak Budi' }).click();
  await page.getByRole('dialog', { name: 'Ubah catatan' }).getByLabel('Nominal').fill('100000');
  await page.getByRole('dialog', { name: 'Ubah catatan' }).getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByRole('alert')).toContainText('lebih kecil');
});

test('notifikasi pesan masuk: pesan Telegram baru memunculkan notifikasi, dan bisa dimatikan', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true, items: [] });
  await register(page, 'Wati');
  await page.goto('/integrasi');
  const sw = page.getByRole('switch', { name: 'Beri tahu pesan masuk' });
  await expect(sw).toHaveAttribute('aria-checked', 'true'); // asked once on first launch, the fake grants it
  await shot(page, '47-integrasi-notifikasi');

  await page.getByRole('button', { name: 'Hubungkan' }).click();
  const code = (await page.getByTestId('telegram-code').locator('p.num').innerText()).replace('/start', '').trim();
  const hook = (update_id: number, text: string) => page.request.post('/api/v1/telegram/webhook/e2e-hook', {
    data: { update_id, message: { message_id: update_id, date: Math.floor(Date.now() / 1000), chat: { id: 5151, type: 'private' }, text } },
  });
  await hook(1, `/start ${code}`);
  const scheduled = () => page.evaluate(() => (window as unknown as { __native: { scheduled: Array<{ title: string; body: string }> } }).__native.scheduled);
  expect(await scheduled()).toEqual([]);

  await hook(2, 'bensin 50rb');
  await page.reload();
  await expect.poll(scheduled).toHaveLength(1);
  const [n] = await scheduled();
  expect(n!.title).toBe('Pesan masuk dari Telegram');
  expect(n!.body).toContain('Rp 50.000');

  // the same message is not announced twice (the fake native side starts empty after a reload)
  await page.reload();
  await page.waitForTimeout(800);
  expect(await scheduled()).toEqual([]);

  // off: nothing more, and the native side is told
  await page.goto('/integrasi');
  await page.getByRole('switch', { name: 'Beri tahu pesan masuk' }).click();
  await expect(page.getByRole('switch', { name: 'Beri tahu pesan masuk' })).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => (window as unknown as { __native: { alerts: boolean } }).__native.alerts)).toBe(false);
  await hook(3, 'kopi 18rb');
  await page.reload();
  await page.waitForTimeout(800);
  expect(await scheduled()).toEqual([]);
});
