import { expect, test } from '@playwright/test';
import { register, shot } from './helpers';

test('pasar menampilkan harga emas dan saham', async ({ page }) => {
  await register(page, 'Agus');
  await page.goto('/pasar');
  await expect(page.getByTestId('market-row').first()).toBeVisible();
  expect(await page.getByTestId('market-row').count()).toBeGreaterThan(3);
  await expect(page.getByRole('heading', { name: 'Emas dunia' })).toBeVisible();
  await expect(page.getByTestId('global-gold')).toContainText('/oz');
  // Antam is never faked: with no readable source the card says so
  await expect(page.getByTestId('antam-sell')).toContainText('Belum tersedia');
  await expect(page.getByTestId('antam-buyback')).toContainText('Belum tersedia');
  await expect(page.getByText('Simulasi').first()).toBeVisible(); // honest source badge
  await shot(page, '14-pasar');
});

test('investasi: tambah emas, saham, reksadana; hitung untung-rugi; jual; update NAV', async ({ page }) => {
  await register(page, 'Maya');
  await page.goto('/investasi');
  await expect(page.getByText('Belum ada investasi')).toBeVisible();
  await shot(page, '15-investasi-kosong');

  const open = () => page.getByRole('button', { name: '+ Aset' }).click();
  const dlg = page.getByRole('dialog');
  const choose = (title: string) => dlg.getByRole('button', { name: new RegExp(`^${title}`) }).click();

  // gold: live quote is shown, buy at a low price so P/L is positive
  await open();
  await expect(dlg.getByRole('heading', { name: 'Investasi apa?' })).toBeVisible();
  await shot(page, '15b-investasi-apa');
  await choose('Emas');
  await expect(dlg.getByTestId('live-quote')).toContainText('Harga pasar');
  await dlg.getByLabel('Jumlah (gram)').fill('10');
  await dlg.getByLabel('Harga beli per gram').fill('1000000');
  await shot(page, '16-tambah-aset');
  await dlg.getByRole('button', { name: 'Simpan aset' }).click();
  await expect(page.getByTestId('holding-row')).toHaveCount(1);

  // stock BBCA
  await open();
  await choose('Saham');
  await dlg.getByLabel('Cari di daftar').fill('bank central');
  await dlg.getByRole('button', { name: /Bank Central Asia/ }).click();
  await expect(dlg.getByLabel('Kode saham')).toHaveValue('BBCA');
  await dlg.getByLabel('Kode saham').fill('bbca');
  await expect(dlg.getByTestId('live-quote')).toContainText('Harga pasar');
  await dlg.getByLabel('Jumlah (lembar)').fill('100');
  await dlg.getByLabel('Harga beli per lembar').fill('9000');
  await dlg.getByRole('button', { name: 'Simpan aset' }).click();
  await expect(page.getByTestId('holding-row')).toHaveCount(2);

  // mutual fund (manual NAV)
  await open();
  await choose('Reksadana');
  await expect(dlg.getByRole('button', { name: /Schroder Dana Prestasi Plus/ })).toBeVisible();
  await dlg.getByLabel('Kode reksadana').fill('SCHRODER');
  await dlg.getByLabel('Nama (opsional)').fill('Schroder Dana Prestasi');
  await dlg.getByLabel('Jumlah (unit)').fill('1000');
  await dlg.getByLabel('NAV beli per unit').fill('1500');
  await dlg.getByRole('button', { name: 'Simpan aset' }).click();
  await expect(page.getByTestId('holding-row')).toHaveCount(3);
  await expect(page.getByTestId('portfolio-value')).not.toHaveText('Rp 0');
  await shot(page, '17-investasi-portofolio');

  // government bond series from the catalog, price typed in by the user
  await open();
  await choose('Obligasi negara');
  await dlg.getByLabel('Cari di daftar').fill('FR0096');
  await dlg.getByRole('button', { name: /FR0096/ }).click();
  await expect(dlg.getByLabel('Kode seri')).toHaveValue('FR0096');
  await dlg.getByLabel('Jumlah (unit)').fill('10');
  await dlg.getByLabel('Harga beli per unit').fill('1000000');
  await dlg.getByRole('button', { name: 'Simpan aset' }).click();
  await expect(page.getByTestId('holding-row')).toHaveCount(4);

  // fund detail: update NAV -> value follows
  await page.getByTestId('holding-row').filter({ hasText: 'Schroder' }).click();
  await expect(page.getByTestId('holding-value')).toHaveText('Rp 1.500.000');
  await page.getByRole('button', { name: 'Update NAV' }).click();
  await page.getByRole('dialog').getByLabel('NAV per unit').fill('1650');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('holding-value')).toHaveText('Rp 1.650.000');
  await expect(page.getByText('+Rp 150.000 (+10,0%)')).toBeVisible();
  await shot(page, '18-detail-reksadana');

  // sell part of the gold, overselling is rejected
  await page.goto('/investasi');
  await page.getByTestId('holding-row').filter({ hasText: 'Emas' }).click();
  await page.getByRole('button', { name: 'Jual' }).click();
  const sell = page.getByRole('dialog', { name: 'Jual aset' });
  await sell.getByLabel('Jumlah (gram)').fill('50');
  await sell.getByRole('button', { name: 'Simpan' }).click();
  await expect(sell.getByRole('alert')).toHaveText('Jumlah jual melebihi kepemilikan');
  await sell.getByLabel('Jumlah (gram)').fill('4');
  await sell.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('6 gram').first()).toBeVisible();
  await expect(page.getByRole('list').getByText('Jual').first()).toBeVisible();

  // dashboard reflects the portfolio in net worth
  await page.goto('/');
  await expect(page.getByTestId('net-worth')).not.toHaveText('Rp 0');
});
