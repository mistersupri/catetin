import { expect, test } from '@playwright/test';
import { addTransaction, register, shot } from './helpers';

const chooser = (page: import('@playwright/test').Page) => page.getByRole('dialog', { name: 'Mau catat pakai apa?' });
const openChooser = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Catat transaksi' }).first().click();

test('menu "Mau catat pakai apa?" menampilkan semua cara mencatat', async ({ page }) => {
  await register(page, 'Nina');
  await openChooser(page);
  for (const name of ['Ketik', 'Bicara', 'Split bill', 'Hutang piutang', 'Catat manual']) {
    await expect(chooser(page).getByRole('button', { name })).toBeEnabled();
  }
  await expect(chooser(page).getByRole('button', { name: /Foto struk/ })).toBeEnabled();
  await shot(page, '26-mau-catat-pakai-apa');
});

test('ketik: kalimat bebas dibaca jadi nominal, jenis, kategori lalu disimpan', async ({ page }) => {
  await register(page, 'Oki');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Ketik' }).click();
  const dlg = page.getByRole('dialog', { name: 'Ketik' });
  await expect(dlg.getByRole('button', { name: 'Lanjut' })).toBeDisabled();
  await dlg.getByLabel('Ceritakan transaksimu').fill('makan siang gofood 45rb');
  await expect(dlg.getByTestId('parsed-amount')).toHaveText('Rp 45.000');
  await expect(dlg.getByTestId('parsed-meta')).toContainText('Pengeluaran · Makan & Minum');
  await shot(page, '27-ketik');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();

  const form = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(form.getByLabel('Nominal')).toHaveValue('45.000');
  await expect(form.getByRole('button', { name: 'Makan & Minum' })).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByLabel('Catatan (opsional)')).toHaveValue('Makan siang gofood 45rb');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form).toBeHidden();

  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row')).toHaveCount(1);
  await expect(page.getByTestId('tx-row')).toContainText('Rp 45.000');

  // income phrase switches type
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Ketik' }).click();
  await page.getByLabel('Ceritakan transaksimu').fill('gaji desember 8jt');
  await expect(page.getByTestId('parsed-meta')).toContainText('Pemasukan · Gaji');
});

test('bicara: hasil pengenalan suara masuk ke pembaca kalimat', async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = ''; interimResults = false; continuous = false;
      onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onerror: unknown = null;
      start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: 'bensin lima puluh ribu 50.000' }]] }); this.onend?.(); }, 50); }
      stop() { this.onend?.(); }
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
  });
  await register(page, 'Pandu');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Bicara' }).click();
  const dlg = page.getByRole('dialog', { name: 'Bicara' });
  await expect(dlg.getByTestId('parsed-amount')).toHaveText('Rp 50.000');
  await expect(dlg.getByTestId('parsed-meta')).toContainText('Transportasi');
  await shot(page, '28-bicara');
});

test('bicara tanpa dukungan browser menampilkan pesan', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as any).SpeechRecognition; delete (window as any).webkitSpeechRecognition;
  });
  await register(page, 'Qori');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Bicara' }).click();
  await expect(page.getByRole('alert')).toContainText('belum mendukung input suara');
});

test('split bill: bagian sendiri jadi pengeluaran, bagian teman jadi piutang', async ({ page }) => {
  await register(page, 'Rina');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Split bill' }).click();
  const dlg = page.getByRole('dialog', { name: 'Split bill' });
  await dlg.getByLabel('Total tagihan (yang kamu bayar)').fill('300000');
  await dlg.getByLabel('Teman yang ikut').fill('Andi, Budi');
  await dlg.getByLabel('Catatan (opsional)').fill('Makan malam');
  await expect(dlg.getByTestId('split-summary')).toContainText('3 orang');
  await expect(dlg.getByTestId('split-summary')).toContainText('Rp 100.000');
  await shot(page, '29-split-bill');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg).toBeHidden();

  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row')).toContainText('Rp 100.000');
  await page.goto('/hutang');
  await page.getByRole('tab', { name: 'Piutang' }).click();
  await expect(page.getByTestId('debt-card')).toHaveCount(2);
  await expect(page.getByTestId('total-piutang')).toHaveText('Rp 200.000');
});

test('hutang piutang: catat, bayar sebagian, lunas, hapus', async ({ page }) => {
  await register(page, 'Sari');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: 'Hutang piutang' }).click();
  await expect(page).toHaveURL(/\/hutang$/);
  await expect(page.getByText('Belum ada hutang')).toBeVisible();

  await page.getByRole('button', { name: '+ Catat' }).click();
  const dlg = page.getByRole('dialog', { name: 'Catat hutang piutang' });
  await dlg.getByLabel('Pinjam dari').fill('Pak Joko');
  await dlg.getByLabel('Nominal').fill('500000');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toContainText('Sisa Rp 500.000');
  await expect(page.getByTestId('total-hutang')).toHaveText('Rp 500.000');
  await shot(page, '30-hutang-piutang');

  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  const pay = page.getByRole('dialog', { name: /Bayar/ });
  await pay.getByLabel('Nominal').fill('200000');
  await pay.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toContainText('Sisa Rp 300.000');

  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('dialog', { name: /Bayar/ }).getByRole('button', { name: 'Simpan' }).click(); // prefilled with remainder
  await expect(page.getByTestId('debt-card')).toContainText('Lunas');
  await page.getByRole('button', { name: 'Hapus catatan Pak Joko' }).click();
  await expect(page.getByText('Belum ada hutang')).toBeVisible();
});

test('offline: catatan disimpan di perangkat lalu dikirim otomatis saat online', async ({ page, context }) => {
  await register(page, 'Tia');
  await page.goto('/transaksi');
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toContainText('Offline');
  await addTransaction(page, { amount: '35000', category: 'Transportasi', note: 'Ojek offline' });
  await expect(page.getByTestId('offline-banner')).toContainText('1 catatan menunggu dikirim');
  await shot(page, '31-offline');

  await context.setOffline(false);
  await expect(page.getByTestId('offline-banner')).toBeHidden();
  await expect(page.getByTestId('tx-row')).toHaveCount(1);
  await expect(page.getByTestId('tx-row')).toContainText('Ojek offline');
  await page.reload();
  await expect(page.getByTestId('tx-row')).toHaveCount(1); // not duplicated
});

test('streak: hari berturut-turut mencatat tampil di beranda', async ({ page }) => {
  await register(page, 'Umar');
  await expect(page.getByTestId('streak')).toHaveText('0 hari');
  await addTransaction(page, { amount: '10000', category: 'Makan & Minum' });
  await page.goto('/');
  await expect(page.getByTestId('streak')).toHaveText('1 hari');
  await shot(page, '32-beranda-streak');
});

test('foto struk: gambar dibaca lalu mengisi form, dicek, dan disimpan', async ({ page }) => {
  await register(page, 'Rani');
  await openChooser(page);
  await chooser(page).getByRole('button', { name: /Foto struk/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Foto struk' });
  await expect(dlg.getByRole('button', { name: 'Ambil atau pilih foto' })).toBeEnabled();
  await shot(page, '34-foto-struk');
  // 1x1 PNG: the simulated scanner ignores pixels, the browser still has to decode and resize it.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await dlg.getByTestId('receipt-input').setInputFiles({ name: 'struk.png', mimeType: 'image/png', buffer: png });

  const form = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(form.getByLabel('Nominal')).toHaveValue('87.500');
  await expect(form.getByLabel('Catatan (opsional)')).toHaveValue('Toko contoh (simulasi)');
  await expect(form.getByRole('button', { name: 'Belanja' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '35-struk-terbaca');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form).toBeHidden();
  await page.goto('/transaksi');
  await expect(page.getByTestId('tx-row')).toContainText('Rp 87.500');
});
