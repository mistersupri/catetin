import { expect, test } from '@playwright/test';
import { asAndroid, pick, register, shot } from './helpers';

// The app counts days in WIB, so the test must too (the CI runner is UTC).
const plus = (n: number) => {
  const wib = new Date(Date.now() + 7 * 3600_000 + n * 86_400_000);
  return wib.toISOString().slice(0, 10);
};

test('pengingat: tagihan berulang, hutang bertanggal muncul otomatis, dasbor mengingatkan', async ({ page }) => {
  await register(page, 'Rani');
  await page.goto('/pengingat');
  await expect(page.getByText('Belum ada pengingat')).toBeVisible();
  await shot(page, '30-pengingat-kosong');

  // a monthly bill due in 2 days
  await page.getByRole('button', { name: '+ Pengingat' }).click();
  const dlg = page.getByRole('dialog', { name: 'Pengingat baru' });
  await pick(dlg, 'Jenis', 'Tagihan');
  await dlg.getByLabel('Judul').fill('Listrik');
  await dlg.getByLabel('Nominal (opsional)').fill('450000');
  await dlg.getByLabel('Jatuh tempo').fill(plus(2));
  await pick(dlg, 'Ulangi', 'Tiap bulan');
  await pick(dlg, 'Ingatkan', '3 hari sebelumnya');
  await shot(page, '31-pengingat-baru');
  await dlg.getByRole('button', { name: 'Simpan pengingat' }).click();
  const row = page.getByTestId('reminder-row').filter({ hasText: 'Listrik' });
  await expect(row).toContainText('2 hari lagi');
  await expect(row).toContainText('Rp 450.000');

  // an overdue one-off
  await page.getByRole('button', { name: '+ Pengingat' }).click();
  await dlg.getByLabel('Judul').fill('Internet');
  await dlg.getByLabel('Jatuh tempo').fill(plus(-2));
  await dlg.getByRole('button', { name: 'Simpan pengingat' }).click();
  await expect(page.getByRole('region', { name: 'Terlambat' })).toContainText('Terlambat 2 hari');

  // a debt with a due date shows up on its own
  await page.goto('/hutang');
  await page.getByRole('button', { name: '+ Catat' }).click();
  const debt = page.getByRole('dialog', { name: 'Catat hutang piutang' });
  await debt.getByLabel('Pinjam dari').fill('Budi');
  await debt.getByLabel('Nominal').fill('200000');
  await debt.getByLabel('Jatuh tempo (opsional)').fill(plus(1));
  await debt.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('debt-card')).toBeVisible();
  await page.goto('/pengingat');
  await expect(page.getByTestId('reminder-row').filter({ hasText: 'Bayar hutang ke Budi' })).toContainText('Besok');
  await shot(page, '32-pengingat-daftar');

  // dashboard and account badge point to it
  await page.goto('/');
  await expect(page.getByTestId('reminder-card')).toContainText('3 pengingat jatuh tempo');
  await shot(page, '33-dasbor-pengingat');
  await page.goto('/akun');
  await expect(page.getByTestId('account-reminder-badge')).toHaveText('3');

  // marking the monthly bill done moves it a month ahead, the one-off disappears
  await page.goto('/pengingat');
  await page.getByRole('button', { name: 'Tandai selesai Listrik' }).click();
  await expect(page.getByTestId('reminder-row').filter({ hasText: 'Listrik' })).toContainText(/hari lagi/);
  await page.getByRole('button', { name: 'Tandai selesai Internet' }).click();
  await expect(page.getByTestId('reminder-row').filter({ hasText: 'Internet' })).toHaveCount(0);
});

test('pengingat di Android menjadwalkan notifikasi lokal', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await register(page, 'Rina');
  await page.goto('/pengingat');
  await page.getByRole('button', { name: '+ Pengingat' }).click();
  const dlg = page.getByRole('dialog', { name: 'Pengingat baru' });
  await dlg.getByLabel('Judul').fill('Cicilan motor');
  await dlg.getByLabel('Jatuh tempo').fill(plus(10));
  await pick(dlg, 'Ingatkan', '3 hari sebelumnya');
  await dlg.getByRole('button', { name: 'Simpan pengingat' }).click();
  await expect(page.getByTestId('reminder-row')).toHaveCount(1);

  await page.getByRole('button', { name: 'Nyalakan' }).click();
  await expect(page.getByRole('button', { name: 'Aktif' })).toBeVisible();
  const scheduled = await page.evaluate(() => (window as unknown as { __native: { scheduled: Array<{ title: string; body: string }> } }).__native.scheduled);
  expect(scheduled.map((n) => n.title).sort()).toEqual(['Jatuh tempo 3 hari lagi', 'Jatuh tempo hari ini']);
  expect(scheduled[0]!.body).toContain('Cicilan motor');
  await shot(page, '34-pengingat-android');
});

test('kalkulator nominal: hitung di keypad lalu pakai hasilnya', async ({ page }) => {
  await register(page, 'Kiki');
  await page.goto('/tujuan');
  await page.getByRole('button', { name: '+ Tujuan' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tujuan baru' });
  await dlg.getByRole('button', { name: 'Lainnya' }).click();
  await dlg.getByRole('button', { name: /Tambah sendiri/ }).click();
  // tapping the amount field opens the on-screen number pad (the phone keyboard stays closed)
  await dlg.getByLabel('Target nominal').click();
  const pad = dlg.getByRole('group', { name: 'Papan angka' });
  await pad.getByRole('button', { name: '5', exact: true }).click();
  await pad.getByRole('button', { name: '000', exact: true }).click();
  await pad.getByRole('button', { name: 'Tambah' }).click();
  await pad.getByRole('button', { name: '2', exact: true }).click();
  await pad.getByRole('button', { name: '00', exact: true }).click();
  await pad.getByRole('button', { name: 'Kali' }).click();
  await pad.getByRole('button', { name: '3', exact: true }).click();
  await expect(pad.getByTestId('calc-expression')).toContainText('5.000+200×3 = 5.600');
  await shot(page, '35-kalkulator');
  await pad.getByRole('button', { name: 'OK' }).click();
  await expect(dlg.getByLabel('Target nominal')).toHaveValue('5.600');
});

test('pengingat harian: atur jam, di Android menjadwalkan notifikasi berulang', async ({ page }) => {
  await asAndroid(page, { listenerEnabled: true });
  await register(page, 'Sari');
  await page.goto('/pengingat');
  await page.getByRole('link', { name: /Pengingat harian/ }).click();
  await page.getByLabel('Jam').fill('21:30');
  await page.getByRole('switch', { name: 'Ingatkan aku tiap hari' }).click();
  await expect(page.getByRole('switch', { name: 'Ingatkan aku tiap hari' })).toHaveAttribute('aria-checked', 'true');
  const sched = await page.evaluate(() => (window as unknown as { __native: { scheduled: Array<{ title: string; schedule?: { on?: { hour: number; minute: number } } }> } }).__native.scheduled);
  expect(sched.at(-1)?.schedule?.on).toEqual({ hour: 21, minute: 30 });
  await shot(page, '36-pengingat-harian');
  await page.getByRole('switch', { name: 'Ingatkan aku tiap hari' }).click();
  await expect(page.getByRole('switch', { name: 'Ingatkan aku tiap hari' })).toHaveAttribute('aria-checked', 'false');
});
