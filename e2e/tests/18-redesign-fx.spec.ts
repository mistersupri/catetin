import { expect, test } from '@playwright/test';
import { pick, register, shot } from './helpers';

test('beranda biru: kurs, avatar lucu, carousel dan navigasi kaca', async ({ page }) => {
  await register(page, 'Wulan');
  await expect(page.getByTestId('rate-ticker')).toContainText('USD/IDR');
  await expect(page.getByTestId('rate-ticker')).toContainText('Rp16.000');
  await expect(page.getByTestId('rate-ticker')).toContainText('simulasi'); // never passes simulated data off as real
  await expect(page.getByRole('region', { name: 'Ringkasan keuangan' })).toBeVisible();
  await expect(page.getByTestId('floating-nav')).toBeVisible();
  await shot(page, '61-beranda-biru');

  // carousel dots move the rail to the next card
  await page.getByRole('button', { name: 'Ke kartu 2' }).click();
  await expect(page.getByRole('button', { name: 'Ke kartu 2' })).toHaveAttribute('aria-current', 'true');

  // avatar drawer
  const before = await page.getByTestId('avatar-button').locator('svg').getAttribute('data-avatar');
  await page.getByTestId('avatar-button').click();
  const dlg = page.getByRole('dialog', { name: 'Pilih avatar' });
  await shot(page, '62-pilih-avatar');
  const choice = before === 'panda' ? 'Kucing' : 'Panda';
  await dlg.getByRole('radio', { name: choice }).click();
  await expect(dlg).toBeHidden();
  const after = choice === 'Panda' ? 'panda' : 'kucing';
  await expect(page.getByTestId('avatar-button').locator('svg')).toHaveAttribute('data-avatar', after);
  await page.reload();
  await expect(page.getByTestId('avatar-button').locator('svg')).toHaveAttribute('data-avatar', after);

  // the floating bar moves between pages and the plus opens the chooser
  const nav = page.getByTestId('floating-nav');
  await nav.getByRole('link', { name: 'Dompet' }).click();
  await expect(page).toHaveURL(/\/dompet$/);
  await expect(page.getByRole('link', { name: 'Profil dan akun' }).locator('svg')).toHaveAttribute('data-avatar', after);
  await nav.getByRole('button', { name: 'Catat transaksi' }).click();
  await expect(page.getByRole('dialog', { name: 'Mau catat pakai apa?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await nav.getByRole('link', { name: 'Akun' }).click();
  await expect(page).toHaveURL(/\/akun$/);

  // Transfer on the home header opens the entry form on the transfer tab
  await page.goto('/');
  await page.getByRole('button', { name: 'Transfer' }).click();
  await expect(page.getByRole('dialog', { name: 'Catat transaksi' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Transfer' })).toHaveAttribute('aria-selected', 'true');
});

test('konversi mata uang', async ({ page }) => {
  await register(page, 'Yoga');
  await page.getByRole('link', { name: 'Konversi mata uang' }).click();
  await expect(page).toHaveURL(/\/kurs$/);
  await expect(page.getByTestId('fx-result')).toHaveText('Rp 1.600.000,00'); // 100 USD
  await expect(page.getByTestId('fx-rate')).toContainText('1 USD = 16.000');
  await expect(page.getByTestId('fx-source')).toContainText('simulasi');

  // pick another currency in the drawer, search by name
  await page.getByRole('button', { name: /Mata uang asal/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Pilih mata uang' });
  await dlg.getByLabel('Cari mata uang').fill('riyal');
  await expect(dlg.getByRole('option')).toHaveCount(1);
  await dlg.getByRole('option').click();
  await expect(page.getByTestId('fx-result')).toHaveText('Rp 426.667,00');
  await shot(page, '63-konversi-kurs');

  // type with a comma, then swap the two sides
  await page.getByTestId('fx-amount').fill('1,5');
  await expect(page.getByTestId('fx-result')).toHaveText('Rp 6.400,01');
  await page.getByTestId('fx-amount').fill('100');
  await page.getByTestId('fx-swap').click();
  await expect(page.getByTestId('fx-amount')).toHaveValue('426667');
  await expect(page.getByTestId('fx-result')).toHaveText('SAR 100,00');
  await expect(page.getByTestId('fx-rate')).toContainText('1 IDR =');

  // a quick rate card sets the currency
  await page.getByTestId('fx-popular').filter({ hasText: 'EUR' }).click();
  await expect(page.getByTestId('fx-rate')).toContainText('1 EUR = 17.400 IDR');

  // the header pill opens the converter on that currency
  await page.goto('/');
  await page.getByTestId('rate-ticker').getByRole('link', { name: /SAR\/IDR/ }).click();
  await expect(page).toHaveURL(/dari=SAR/);
  await expect(page.getByTestId('fx-rate')).toContainText('1 SAR =');
});

test('konversi: angka besar tetap muat, tidak terpotong', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await register(page, 'Zaki');
  await page.goto('/kurs');
  await page.getByTestId('fx-amount').fill('69999999');
  const r = page.getByTestId('fx-result');
  await expect(r).toContainText('Rp 1.119.999.984.000,00');
  const clipped = await r.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || getComputedStyle(el).textOverflow === 'ellipsis');
  expect(clipped).toBe(false);
  await shot(page, '64-konversi-angka-besar');
});

test('kolom nominal membuka kalkulator di layar, bukan keyboard sistem', async ({ page }) => {
  await register(page, 'Lia');
  await page.goto('/anggaran');
  await page.getByRole('button', { name: '+ Anggaran' }).click();
  const dlg = page.getByRole('dialog', { name: 'Buat anggaran' });
  await pick(dlg, 'Kategori', 'Makan & Minum');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();
  const field = dlg.getByLabel('Batas per bulan');
  await expect(field).toHaveAttribute('inputmode', 'none'); // keeps the phone keyboard closed
  await field.click();
  await expect(dlg.getByRole('group', { name: 'Papan angka' })).toBeVisible();
  await dlg.getByRole('button', { name: '5', exact: true }).click();
  await dlg.getByRole('button', { name: '000', exact: true }).click();
  await dlg.getByRole('button', { name: 'OK' }).click();
  await expect(field).toHaveValue('5.000');
  await expect(dlg.getByRole('group', { name: 'Papan angka' })).toBeHidden();
  await shot(page, '65-kalkulator-nominal');
});
