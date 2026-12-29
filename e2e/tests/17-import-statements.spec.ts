import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { register, shot } from './helpers';

// Synthetic statements that imitate the layouts of Jago, blu, BSI and Bibit (see e2e/fixtures/make_fixtures.py).
const fx = (n: string) => join(fileURLToPath(new URL('.', import.meta.url)), '..', 'fixtures', n);
const PDFS = ['jago-contoh.pdf', 'blu-contoh.pdf', 'bsi-contoh.pdf', 'bibit-contoh.pdf'].map(fx);

test('impor e-statement PDF: rekening, transfer berpasangan dan investasi', async ({ page }) => {
  await register(page, 'Sinta');
  await page.goto('/impor');
  await page.getByLabel('Pilih berkas impor').setInputFiles(PDFS);
  const files = page.getByTestId('import-file');
  await expect(files).toHaveCount(4);
  await expect(files.filter({ hasText: 'jago-contoh.pdf' })).toContainText('Jago · 3 transaksi');
  await expect(files.filter({ hasText: 'blu-contoh.pdf' })).toContainText('blu BCA Digital · 2 transaksi');
  await expect(files.filter({ hasText: 'bsi-contoh.pdf' })).toContainText('BSI · 2 transaksi');
  await expect(files.filter({ hasText: 'bsi-contoh.pdf' })).toContainText('saldo cocok semua');
  await expect(files.filter({ hasText: 'bibit-contoh.pdf' })).toContainText('Bibit · 4 transaksi investasi');
  await expect(page.getByTestId('import-account')).toHaveCount(3);

  // 7 bank rows, the two sides of the blu to Jago transfer fold into one
  await expect(page.getByTestId('import-plan')).toContainText('6 transaksi');
  await expect(page.getByTestId('plan-transfer')).toHaveText('1');
  await expect(page.getByTestId('plan-expense')).toHaveText('2');
  await expect(page.getByTestId('plan-income')).toHaveText('3');
  await expect(page.getByTestId('plan-bibit')).toContainText('4 transaksi investasi (2 beli, 2 jual)');
  await shot(page, '56-impor-estatement');

  await page.getByRole('button', { name: 'Impor 10 data' }).click();
  const done = page.getByTestId('import-done');
  await expect(done).toContainText('6 transaksi masuk');
  await expect(page.getByTestId('import-bibit-done')).toContainText('3 transaksi investasi masuk');
  await expect(page.getByTestId('import-bibit-skipped')).toContainText('Dana Lama Sekali');
  await shot(page, '57-impor-estatement-selesai');

  // balances follow the statements: opening balance + moves (sub-rupiah interest rounds to the nearest rupiah)
  await page.goto('/dompet');
  const row = (name: string) => page.getByTestId('wallet-row').filter({ hasText: name });
  await expect(row('Jago 1234')).toContainText('1.475.687');
  await expect(row('blu BCA Digital 9999')).toContainText('8.000.000');
  await expect(row('BSI')).toContainText('147.500');

  // the transfer is one record in the Jago wallet, not an income plus an expense
  await row('Jago 1234').getByRole('link').click();
  await expect(page.getByTestId('tx-row')).toHaveCount(3);
  await expect(page.getByTestId('tx-row').filter({ hasText: 'blu BCA Digital 9999 ke Jago 1234' })).toBeVisible();

  await page.goto('/investasi');
  await expect(page.getByText('Fund Uang Contoh').first()).toBeVisible();
  await shot(page, '58-impor-investasi');

  // doing it again adds nothing
  await page.goto('/impor');
  await page.getByLabel('Pilih berkas impor').setInputFiles(PDFS);
  await page.getByRole('combobox', { name: 'Masuk ke dompet' }).first().click();
  await page.getByRole('option', { name: 'Jago 1234' }).click();
  await page.getByRole('combobox', { name: 'Masuk ke dompet' }).nth(1).click();
  await page.getByRole('option', { name: 'blu BCA Digital 9999' }).click();
  await page.getByRole('combobox', { name: 'Masuk ke dompet' }).nth(2).click();
  await page.getByRole('option', { name: 'BSI' }).click();
  await page.getByRole('button', { name: 'Impor 10 data' }).click();
  await expect(page.getByTestId('import-done')).toContainText('0 transaksi masuk');
  await expect(page.getByTestId('import-done')).toContainText('6 dilewati');
  await expect(page.getByTestId('import-bibit-done')).toContainText('0 transaksi investasi masuk, 3 sudah ada');
});

test('impor Excel rekap: rekening, kategori dan pasangan transfer', async ({ page }) => {
  await register(page, 'Tari');
  await page.goto('/impor');
  await page.getByLabel('Pilih berkas impor').setInputFiles(fx('rekap-contoh.xlsx'));
  await expect(page.getByTestId('import-file')).toContainText('Excel · 6 baris di lembar "Mutasi gabungan", 2 rekening');
  await expect(page.getByTestId('import-account')).toHaveCount(2);
  await expect(page.getByTestId('import-category')).toHaveCount(5);
  await expect(page.getByTestId('import-plan')).toContainText('5 transaksi');
  await expect(page.getByTestId('plan-transfer')).toHaveText('1');
  // a category that already exists is picked by name; "Bensin" is new
  await expect(page.getByRole('combobox', { name: 'Kategori untuk Gaji' })).toContainText('Gaji');
  await expect(page.getByRole('combobox', { name: 'Kategori untuk Bensin' })).toContainText('Buat kategori baru');
  await expect(page.getByRole('combobox', { name: 'Kategori untuk Ke rekening sendiri' })).toContainText('Biarkan kosong');
  await shot(page, '59-impor-excel');
  await page.getByRole('button', { name: 'Impor 5 data' }).click();
  await expect(page.getByTestId('import-done')).toContainText('5 transaksi masuk');
  await shot(page, '60-impor-excel-selesai');

  await page.goto('/dompet');
  await expect(page.getByTestId('wallet-row').filter({ hasText: 'Jago' })).toContainText('943.000');
  await expect(page.getByTestId('wallet-row').filter({ hasText: 'blu' })).toContainText('4.900.000');
  // everything got a category, so nothing waits in "Beri kategori"
  await page.goto('/beri-kategori');
  await expect(page.getByText('Semua sudah berkategori')).toBeVisible();
  await page.goto('/dompet');
  await page.getByTestId('wallet-row').filter({ hasText: 'blu' }).getByRole('link').click();
  await expect(page.getByTestId('tx-row').filter({ hasText: 'Isi bensin' })).toContainText('Bensin');
});

test('impor: berkas yang tidak dikenali ditolak dengan pesan jelas', async ({ page }) => {
  await register(page, 'Umar');
  await page.goto('/impor');
  await page.getByLabel('Pilih berkas impor').setInputFiles({ name: 'catatan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 bukan pdf sungguhan') });
  await expect(page.getByRole('alert')).toContainText('catatan.pdf');
  await page.getByLabel('Pilih berkas impor').setInputFiles({ name: 'rusak.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK bukan excel') });
  await expect(page.getByRole('alert')).toContainText('rusak.xlsx');
});
