import { expect, test } from '@playwright/test';
import { addTransaction, pick, register, shot } from './helpers';

const plus = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);

test('beranda: kekayaan bersih, kartu dompet, dan aman dipakai sampai gajian', async ({ page }) => {
  await register(page, 'Dian');
  // two wallets, a debt and a bill so the numbers have something to say
  await page.goto('/dompet');
  for (const [name, saldo] of [['BCA', '4000000'], ['GoPay', '1000000']] as const) {
    await page.getByRole('button', { name: '+ Dompet' }).click();
    const w = page.getByRole('dialog', { name: 'Dompet baru' });
    await w.getByLabel('Nama dompet').fill(name);
    await w.getByLabel('Saldo awal').fill(saldo);
    await w.getByRole('button', { name: 'Simpan dompet' }).click();
    await expect(page.getByTestId('wallet-row').filter({ hasText: name })).toBeVisible();
  }
  await page.goto('/hutang');
  await page.getByRole('button', { name: '+ Catat' }).click();
  const debt = page.getByRole('dialog', { name: 'Catat hutang piutang' });
  await debt.getByLabel('Pinjam dari').fill('Budi');
  await debt.getByLabel('Nominal').fill('500000');
  await debt.getByLabel('Jatuh tempo (opsional)').fill(plus(2));
  await debt.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toBeVisible();

  await page.goto('/');
  const total = page.getByTestId('total-balance');
  await expect(total).toContainText('5.000.000'); // plus the default wallet, which starts at zero
  // net worth = assets - debts
  await expect(page.getByTestId('net-assets')).toHaveText('Rp 5.000.000');
  await expect(page.getByTestId('net-debts')).toHaveText('Rp 500.000');
  await expect(page.getByTestId('net-worth')).toHaveText('Rp 4.500.000');

  // wallets as cards
  expect(await page.getByTestId('wallet-card').count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId('wallet-card').filter({ hasText: 'BCA' })).toContainText('Rp 4.000.000');

  // safe to spend: asks for payday first, then sets aside the debt due before it
  const safe = page.getByTestId('safe-card');
  await expect(safe).toContainText('Isi tanggal gajianmu');
  await safe.getByRole('button', { name: 'Atur' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tanggal gajian' });
  // a payday 10 days from now, so the debt (due in 2 days) falls before it
  const day = String(Number(plus(10).slice(8)));
  await dlg.getByLabel('Gajian tiap tanggal').fill(day);
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('safe-reserved')).toContainText('1 tagihan atau hutang senilai Rp 500.000');
  await expect(page.getByTestId('safe-amount')).toHaveText('Rp 4.500.000');
  await expect(page.getByTestId('safe-perday')).toContainText('per hari');
  await expect(dlg).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '48-beranda-kekayaan');
  await page.getByTestId('safe-card').scrollIntoViewIfNeeded();
  await shot(page, '49-beranda-dompet-aman');
});

test('anggaran: garis batas wajar hari ini dan sisa per hari', async ({ page }) => {
  await register(page, 'Eko');
  await page.goto('/anggaran');
  await page.getByRole('button', { name: '+ Anggaran' }).click();
  const dlg = page.getByRole('dialog', { name: 'Buat anggaran' });
  await pick(dlg, 'Kategori', 'Makan & Minum');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();
  await dlg.getByLabel('Batas per bulan').fill('3000000');
  await dlg.getByRole('button', { name: 'Lanjut' }).click();
  await dlg.getByRole('button', { name: 'Simpan anggaran' }).click();
  await expect(page.getByTestId('budget-item')).toHaveCount(1);
  await expect(page.getByTestId('pace-marker')).toHaveCount(2); // total + the category
  await expect(page.getByTestId('budget-pace-total')).toContainText('per hari');
  await expect(page.getByTestId('budget-item')).toContainText('sesuai jatah hari ini');
  // spending 99% only counts as "ahead of pace" until the last two days of the month, when the pace itself is ~97%
  const day = Number(plus(0).slice(8)), days = new Date(Number(plus(0).slice(0, 4)), Number(plus(0).slice(5, 7)), 0).getDate();
  await addTransaction(page, { amount: '2900000', category: 'Makan & Minum' });
  await page.goto('/anggaran');
  if (day / days < 0.9) await expect(page.getByTestId('budget-item')).toContainText('lebih cepat dari jatah hari ini');
  await shot(page, '50-anggaran-jatah');
  // last month has no "today": no marker
  await page.getByRole('button', { name: /bulan sebelumnya|Sebelumnya/i }).first().click();
  await expect(page.getByTestId('pace-marker')).toHaveCount(0);
});

test('tujuan: kartu lingkaran di Tujuan dan Beranda', async ({ page }) => {
  await register(page, 'Fani');
  await page.goto('/tujuan');
  await page.getByRole('button', { name: '+ Tujuan' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tujuan baru' });
  await dlg.getByRole('button', { name: 'Dana Darurat' }).click();
  await dlg.getByRole('button', { name: /Tambah sendiri/ }).click();
  await dlg.getByLabel('Nama tujuan').fill('Dana darurat');
  await dlg.getByLabel('Target nominal').fill('10000000');
  await dlg.getByRole('button', { name: 'Simpan tujuan' }).click();
  await page.getByRole('button', { name: 'Setor' }).click();
  await page.getByRole('dialog').getByLabel('Nominal setoran').fill('2500000');
  await page.getByRole('dialog').getByRole('button', { name: 'Setor' }).click();
  await expect(page.getByTestId('goals-total')).toContainText('Rp 2.500.000');
  await expect(page.getByTestId('goal-rings').getByRole('img', { name: 'Dana darurat 25 persen' })).toBeVisible();
  await shot(page, '51-tujuan-lingkaran');
  await page.goto('/');
  await expect(page.getByTestId('goal-rings')).toContainText('Dana darurat');
});
