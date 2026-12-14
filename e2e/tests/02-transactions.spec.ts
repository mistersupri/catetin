import { expect, test } from '@playwright/test';
import { pick, addTransaction, openManual, register, shot } from './helpers';

test('catat pemasukan, pengeluaran, transfer; saldo dompet dan beranda ikut berubah', async ({ page }) => {
  await register(page, 'Rani');

  // wallet BCA with initial balance
  await page.goto('/dompet');
  await expect(page.getByTestId('wallet-row')).toHaveCount(1); // default "Tunai"
  await page.getByRole('button', { name: '+ Dompet' }).click();
  const dlg = page.getByRole('dialog', { name: 'Dompet baru' });
  await dlg.getByLabel('Nama dompet').fill('BCA');
  await dlg.getByLabel('Jenis').click();
  await shot(page, '29-select-dropdown');
  await page.getByRole('option', { name: 'Rekening bank' }).click();
  await dlg.getByLabel('Saldo awal').fill('1000000');
  await expect(dlg.getByLabel('Saldo awal')).toHaveValue('1.000.000');
  await shot(page, '05-dompet-form');
  await dlg.getByRole('button', { name: 'Simpan dompet' }).click();
  await expect(page.getByTestId('wallet-row')).toHaveCount(2);
  await shot(page, '06-dompet');

  // transactions
  await page.goto('/');
  await openManual(page);
  await expect(page.getByRole('dialog', { name: 'Catat transaksi' })).toBeVisible();
  await shot(page, '07-catat-transaksi');
  await page.keyboard.press('Escape');

  await addTransaction(page, { type: 'Pemasukan', amount: '5000000', category: 'Gaji', wallet: 'BCA', note: 'Gaji Desember' });
  await addTransaction(page, { amount: '75000', category: 'Makan & Minum', wallet: 'BCA', note: 'Makan siang' });
  await addTransaction(page, { type: 'Transfer', amount: '500000', wallet: 'BCA', toWallet: 'Tunai' });

  // dashboard: 1.000.000 + 5.000.000 - 75.000 (transfer is neutral overall)
  await expect(page.getByTestId('total-balance')).toHaveText('Rp 5.925.000');
  await shot(page, '08-beranda-terisi');

  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row')).toHaveCount(3);
  await shot(page, '09-transaksi');
  await page.getByRole('tab', { name: 'Keluar' }).click();
  await expect(page.getByTestId('tx-row')).toHaveCount(1);
  await expect(page.getByTestId('tx-row')).toContainText('Makan siang');
  await page.getByRole('tab', { name: 'Semua' }).click();

  // delete the expense
  await page.getByRole('button', { name: /Hapus transaksi Makan & Minum/ }).click();
  await expect(page.getByTestId('tx-row')).toHaveCount(2);
  await page.goto('/');
  await expect(page.getByTestId('total-balance')).toHaveText('Rp 6.000.000');
});

test('simpan dinonaktifkan sampai data lengkap; dompet bertransaksi tidak bisa dihapus', async ({ page }) => {
  await register(page, 'Tono');
  await openManual(page);
  const dlg = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(dlg.getByRole('button', { name: 'Simpan' })).toBeDisabled();
  await dlg.getByLabel('Nominal').fill('10000');
  await expect(dlg.getByRole('button', { name: 'Simpan' })).toBeDisabled(); // no category yet
  await dlg.getByRole('button', { name: 'Transportasi' }).click();
  await expect(dlg.getByRole('button', { name: 'Simpan' })).toBeEnabled();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg).toBeHidden();

  await page.goto('/dompet');
  await page.getByRole('button', { name: 'Hapus dompet Tunai' }).click();
  await expect(page.getByRole('alert')).toHaveText('Dompet masih punya transaksi, tidak bisa dihapus');
});
