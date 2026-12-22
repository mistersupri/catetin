import { expect, test } from '@playwright/test';
import { pick, addTransaction, register, shot } from './helpers';

test('anggaran: buat, pantau pemakaian, peringatan saat melebihi batas', async ({ page }) => {
  await register(page, 'Bayu');
  await page.goto('/anggaran');
  await expect(page.getByText('Belum ada anggaran')).toBeVisible();
  await shot(page, '10-anggaran-kosong');

  await page.getByRole('button', { name: '+ Anggaran' }).click();
  const dlg = page.getByRole('dialog', { name: 'Buat anggaran' });
  await pick(dlg, 'Kategori', 'Makan & Minum');
  await shot(page, '10a-anggaran-langkah-1');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();
  await dlg.getByLabel('Batas per bulan').fill('500000');
  await shot(page, '10b-anggaran-langkah-2');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();
  await expect(dlg.getByText('Kalau ada sisa di akhir bulan?')).toBeVisible();
  await shot(page, '10c-anggaran-langkah-3');
  await dlg.getByRole('button', { name: 'Simpan anggaran' }).click();
  await expect(page.getByTestId('budget-item')).toHaveCount(1);
  await expect(page.getByTestId('budget-remaining')).toHaveText('Rp 500.000');

  await addTransaction(page, { amount: '450000', category: 'Makan & Minum' });
  await expect(page.getByTestId('budget-remaining')).toHaveText('Rp 50.000');
  await expect(page.getByTestId('budget-item').getByText('Sisa Rp 50.000')).toBeVisible();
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

test('anggaran berlangkah: saran dari riwayat, persen pemasukan, bulan tertentu, sisa dibawa', async ({ page }) => {
  await register(page, 'Lina');
  const month = (delta: number) => { const d = new Date(); d.setMonth(d.getMonth() + delta, 15); return d.toISOString().slice(0, 10); };
  await addTransaction(page, { amount: '300000', category: 'Makan & Minum', date: month(-1) });
  await addTransaction(page, { type: 'Pemasukan', amount: '5000000', category: 'Gaji', date: month(-1) });
  await page.goto('/anggaran');
  await page.getByRole('button', { name: '+ Anggaran' }).click();
  const dlg = page.getByRole('dialog', { name: 'Buat anggaran' });
  await pick(dlg, 'Kategori', 'Makan & Minum');

  // a period needs end >= start
  await dlg.getByRole('radio', { name: /Bulan tertentu/ }).click();
  await dlg.getByLabel('Mulai').fill('2026-12');
  await dlg.getByLabel('Selesai').fill('2026-10');
  await expect(dlg.getByRole('alert')).toContainText('tidak boleh sebelum');
  await expect(dlg.getByRole('button', { name: 'Lanjut' })).toBeDisabled();
  await dlg.getByRole('radio', { name: /Berulang/ }).click();
  await dlg.getByRole('button', { name: 'Lanjut' }).click();

  // suggestions come from last month's spending
  await expect(dlg.getByRole('button', { name: /Bulan lalu/ })).toContainText('300');
  await dlg.getByRole('button', { name: /Bulan lalu/ }).click();
  await expect(dlg.getByLabel('Batas per bulan')).toHaveValue('300.000');

  // percentage of income: 10% of the 3-month average income
  await dlg.getByRole('tab', { name: '% pemasukan' }).click();
  await dlg.getByLabel('Persen dari pemasukan').fill('30');
  await expect(dlg.getByTestId('percent-result')).toContainText('500.000'); // 30% of (5.000.000 / 3) = 500.000
  await dlg.getByRole('button', { name: 'Lanjut' }).click();

  await dlg.getByRole('radio', { name: /Sisanya ditambahkan/ }).click();
  await dlg.getByRole('button', { name: 'Simpan anggaran' }).click();
  await expect(page.getByTestId('budget-item')).toHaveCount(1);
  await expect(page.getByTestId('budget-item')).toContainText('500.000');
});
