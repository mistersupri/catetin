import { expect, test } from '@playwright/test';
import { addTransaction, register, shot } from './helpers';

test('anggaran: buat, pantau pemakaian, peringatan saat melebihi batas', async ({ page }) => {
  await register(page, 'Bayu');
  await page.goto('/anggaran');
  await expect(page.getByText('Belum ada anggaran')).toBeVisible();
  await shot(page, '10-anggaran-kosong');

  await page.getByRole('button', { name: '+ Anggaran' }).click();
  const dlg = page.getByRole('dialog', { name: 'Atur anggaran' });
  await dlg.getByLabel('Kategori').selectOption({ label: '🍜 Makan & Minum' });
  await dlg.getByLabel('Batas per bulan').fill('500000');
  await dlg.getByRole('button', { name: 'Simpan anggaran' }).click();
  await expect(page.getByTestId('budget-item')).toHaveCount(1);
  await expect(page.getByTestId('budget-remaining')).toHaveText('Rp 500.000');

  await addTransaction(page, { amount: '450000', category: 'Makan & Minum' });
  await expect(page.getByTestId('budget-remaining')).toHaveText('Rp 50.000');
  await expect(page.getByText('Sisa Rp 50.000')).toBeVisible();
  await shot(page, '11-anggaran-hampir-habis');

  await addTransaction(page, { amount: '100000', category: 'Makan & Minum' });
  await expect(page.getByText('Melebihi Rp 50.000')).toBeVisible();
  await shot(page, '12-anggaran-melebihi');

  await page.goto('/');
  await expect(page.getByText('1 kategori melebihi batas')).toBeVisible();

  await page.goto('/anggaran');
  await page.getByRole('button', { name: 'Hapus anggaran Makan & Minum' }).click();
  await expect(page.getByText('Belum ada anggaran')).toBeVisible();
});

test('laporan: rincian kategori, donut dan navigasi bulan', async ({ page }) => {
  await register(page, 'Lina');
  await addTransaction(page, { type: 'Pemasukan', amount: '8000000', category: 'Gaji' });
  await addTransaction(page, { amount: '600000', category: 'Makan & Minum' });
  await addTransaction(page, { amount: '400000', category: 'Transportasi' });
  await page.goto('/laporan');
  const list = page.getByRole('list', { name: 'Rincian kategori' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem').first()).toContainText('Makan & Minum');
  await expect(list.getByRole('listitem').first()).toContainText('60%');
  await expect(page.getByRole('img', { name: /Total keluar/ })).toBeVisible();
  await shot(page, '13-laporan');

  await page.getByRole('button', { name: 'Bulan sebelumnya' }).click();
  await expect(page.getByText('Belum ada data')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bulan berikutnya' })).toBeEnabled();
  await page.getByRole('button', { name: 'Bulan berikutnya' }).click();
  await expect(page.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Pemasukan' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
});
