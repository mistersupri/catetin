import { expect, test } from '@playwright/test';
import { addTransaction, register, shot } from './helpers';

test('beranda: kartu yang bisa diketuk membawa ke halaman yang sesuai', async ({ page }) => {
  await register(page, 'Gita');
  await page.goto('/dompet');
  await page.getByRole('button', { name: '+ Dompet' }).click();
  const w = page.getByRole('dialog', { name: 'Dompet baru' });
  await w.getByLabel('Nama dompet').fill('BCA');
  await w.getByLabel('Saldo awal').fill('3000000');
  await w.getByRole('button', { name: 'Simpan dompet' }).click();
  await expect(page.getByTestId('wallet-row').filter({ hasText: 'BCA' })).toBeVisible();
  await page.goto('/');
  await addTransaction(page, { amount: '50000', category: 'Makan & Minum', wallet: 'BCA', note: 'Makan siang' });

  // streak -> calendar
  await page.getByTestId('streak').click();
  await expect(page).toHaveURL(/\/streak$/);
  await expect(page.getByTestId('streak-days')).toHaveText('1 hari');
  await expect(page.locator('[role=gridcell][data-on=true]')).toHaveCount(1);
  await shot(page, '52-streak');

  // net worth card -> breakdown that adds up
  await page.goto('/');
  await page.getByTestId('net-worth-card').click();
  await expect(page).toHaveURL(/\/kekayaan$/);
  await expect(page.getByTestId('nw-total')).toHaveText('Rp 2.950.000');
  await expect(page.getByTestId('nw-wallet').filter({ hasText: '2.950.000' })).toBeVisible();
  await shot(page, '53-kekayaan');

  // wallet card -> that wallet's own transactions
  await page.goto('/');
  await page.getByTestId('wallet-card').filter({ hasText: 'BCA' }).click();
  await expect(page).toHaveURL(/\/dompet\/.+/);
  await expect(page.getByTestId('wallet-balance')).toHaveText('Rp 2.950.000');
  await expect(page.getByTestId('tx-row')).toHaveCount(1);
  await expect(page.getByTestId('tx-row')).toContainText('Makan siang');
  await shot(page, '54-dompet-detail');

  // stat tiles and cards
  await page.goto('/');
  await page.getByRole('link', { name: /Total saldo/ }).click();
  await expect(page).toHaveURL(/\/dompet$/);
  await page.goto('/');
  await page.getByRole('link', { name: /Hari ini/ }).click();
  await expect(page).toHaveURL(/\/transaksi$/);
  await page.goto('/');
  await page.getByRole('link', { name: /Sisa anggaran/ }).click();
  await expect(page).toHaveURL(/\/anggaran$/);
  await page.goto('/');
  await page.getByRole('link', { name: /Pemasukan bulan ini/ }).click();
  await expect(page).toHaveURL(/\/laporan$/);
});

test('split bill: nama teman sebagai tag', async ({ page }) => {
  await register(page, 'Hana');
  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  await page.getByRole('button', { name: /Split bill/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Split bill' });
  await dlg.getByLabel('Total tagihan (yang kamu bayar)').fill('90000');
  const box = dlg.getByLabel('Teman yang ikut');
  await box.fill('Andi');
  await box.press('Enter');
  await expect(dlg.getByTestId('tag')).toHaveText(['Andi']);
  await box.fill('Budi,');
  await expect(dlg.getByTestId('tag')).toHaveText(['Andi', 'Budi']);
  await box.fill('andi'); // same name again is not added twice
  await box.press('Enter');
  await expect(dlg.getByTestId('tag')).toHaveCount(2);
  await box.fill('Citra');
  await shot(page, '55-split-bill-tag');
  // text still being typed counts: 3 friends + me = 4 people
  await expect(dlg.getByTestId('split-summary')).toContainText('3 teman berutang');
  await dlg.getByRole('button', { name: 'Hapus Budi' }).click();
  await expect(dlg.getByTestId('tag')).toHaveText(['Andi', 'Citra']);
  await box.press('Backspace');
  await expect(dlg.getByTestId('tag')).toHaveText(['Andi']);
  await expect(dlg.getByTestId('split-summary')).toContainText('2 orang');
  await box.fill('Dewi, Eka');
  await expect(dlg.getByTestId('tag')).toHaveText(['Andi', 'Dewi']);
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg).toBeHidden();
  await page.goto('/hutang');
  await page.getByRole('tab', { name: 'Piutang' }).click();
  await expect(page.getByTestId('debt-card')).toHaveCount(3); // Andi, Dewi and Eka (the unfinished "Eka" was kept)
});
