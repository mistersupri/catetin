import { expect, test } from '@playwright/test';
import { register, shot } from './helpers';

const csv = [
  'Tanggal;Keterangan;Debit;Kredit',
  '03/12/2026;Kopi Kenangan;25.000,00;0,00',
  '04/12/2026;Transfer dari Budi;0,00;1.000.000,00',
  '05/12/2026;Listrik PLN;450.000,00;0,00',
  'bukan tanggal;rusak;1;0',
].join('\n');

test('impor CSV lalu beri kategori', async ({ page }) => {
  await register(page, 'Wira');
  await page.goto('/akun');
  await page.getByRole('link', { name: /Impor data/ }).click();
  await expect(page.getByRole('heading', { name: 'Impor data' })).toBeVisible();
  await page.getByLabel('Pilih berkas impor').setInputFiles({ name: 'mutasi.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByTestId('import-summary')).toContainText('3 baris siap, 1 dilewati');
  await shot(page, '37-impor-pratinjau');
  await page.getByRole('button', { name: 'Impor 3 transaksi' }).click();
  await expect(page.getByTestId('import-done')).toContainText('3 transaksi masuk');
  await shot(page, '38-impor-selesai');

  // importing the same file again adds nothing
  await page.goto('/impor');
  await page.getByLabel('Pilih berkas impor').setInputFiles({ name: 'mutasi.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Impor 3 transaksi' }).click();
  await expect(page.getByTestId('import-done')).toContainText('0 transaksi masuk');
  await expect(page.getByTestId('import-done')).toContainText('3 baris dilewati');

  // dashboard and account point at the uncategorised rows
  await page.goto('/');
  await expect(page.getByTestId('uncategorized-card')).toContainText('belum berkategori');
  await shot(page, '39-dasbor-belum-berkategori');
  await page.goto('/akun');
  await expect(page.getByTestId('account-uncategorized-badge')).toHaveText('3');

  await page.goto('/beri-kategori');
  await expect(page.getByTestId('uncategorized-summary')).toContainText('3 transaksi perlu kategori');
  await shot(page, '40-beri-kategori');
  const row = page.getByTestId('uncategorized-row').filter({ hasText: 'Kopi Kenangan' });
  await expect(row.getByRole('button', { name: 'Pilih kategori dulu' })).toBeDisabled();
  await row.getByRole('button', { name: 'Makan & Minum' }).click();
  await row.getByRole('button', { name: 'Simpan kategori' }).click();
  await expect(page.getByTestId('uncategorized-summary')).toContainText('2 transaksi perlu kategori');
  await expect(page.getByTestId('uncategorized-row').filter({ hasText: 'Transfer dari Budi' }).getByRole('button', { name: 'Makan & Minum' })).toHaveCount(0); // income rows only offer income categories

  // the saved row now shows its category in the transaction list
  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row').filter({ hasText: 'Kopi Kenangan' })).toContainText('Makan & Minum');
});
