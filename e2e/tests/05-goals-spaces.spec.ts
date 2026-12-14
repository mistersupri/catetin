import { expect, test } from '@playwright/test';
import { pick, addTransaction, register, shot } from './helpers';

test('tujuan: buat dan setor', async ({ page }) => {
  await register(page, 'Citra');
  await page.goto('/tujuan');
  await expect(page.getByText('Belum ada tujuan')).toBeVisible();
  await page.getByRole('button', { name: '+ Tujuan' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tujuan baru' });
  await expect(dlg.getByText('Mau nabung untuk apa?')).toBeVisible();
  await shot(page, '19a-tujuan-kategori');
  await dlg.getByRole('button', { name: 'Dana Darurat' }).click();
  await expect(dlg.getByText('Mulai dari template?')).toBeVisible();
  await shot(page, '19b-tujuan-template');
  await dlg.getByRole('button', { name: /Tambah sendiri/ }).click();
  await dlg.getByLabel('Nama tujuan').fill('Dana darurat');
  await dlg.getByLabel('Target nominal').fill('10000000');
  await shot(page, '19-tujuan-form');
  await dlg.getByRole('button', { name: 'Simpan tujuan' }).click();
  await expect(page.getByTestId('goal-card')).toContainText('Dana darurat');

  await page.getByRole('button', { name: 'Setor' }).click();
  await page.getByRole('dialog').getByLabel('Nominal setoran').fill('2500000');
  await page.getByRole('dialog').getByRole('button', { name: 'Setor' }).click();
  await expect(page.getByText('25% tercapai')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Progres Dana darurat' })).toHaveAttribute('aria-valuenow', '25');
  await shot(page, '20-tujuan');
});

test('tujuan: template menghitung setoran bulanan', async ({ page }) => {
  await register(page, 'Dewi');
  await page.goto('/tujuan');
  await page.getByRole('button', { name: '+ Tujuan' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tujuan baru' });
  await dlg.getByRole('button', { name: 'Liburan' }).click();
  await dlg.getByRole('button', { name: /Liburan ke Bali/ }).click();
  await expect(dlg.getByLabel('Nama tujuan')).toHaveValue('Liburan ke Bali');
  await expect(dlg.getByTestId('monthly-hint')).toContainText('250.000');
  await dlg.getByRole('button', { name: '6 bln' }).click();
  await expect(dlg.getByTestId('monthly-hint')).toContainText('500.000');
  await dlg.getByRole('button', { name: 'Kembali' }).click();
  await expect(dlg.getByText('Mulai dari template?')).toBeVisible();
  await dlg.getByRole('button', { name: 'Kembali' }).click();
  await expect(dlg.getByText('Mau nabung untuk apa?')).toBeVisible();
  await dlg.getByRole('button', { name: 'Liburan' }).click();
  await dlg.getByRole('button', { name: /Liburan ke Bali/ }).click();
  await shot(page, '19c-tujuan-template-terisi');
  await dlg.getByRole('button', { name: 'Simpan tujuan' }).click();
  await expect(page.getByTestId('goal-card')).toContainText('Liburan ke Bali');
});

test('space keluarga: undang anggota, catat bersama, laporan per anggota, keluar', async ({ browser }) => {
  const mk = async () => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
    return { ctx, page: await ctx.newPage() };
  };
  const ani = await mk();
  const budi = await mk();
  try {
    await register(ani.page, 'Ani');
    await register(budi.page, 'Budi');

    // Ani creates a family space
    await ani.page.goto('/space');
    await shot(ani.page, '21-space-pribadi');
    await ani.page.getByLabel('Nama space').fill('Keluarga Ani');
    await ani.page.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(ani.page.getByRole('heading', { name: 'Keluarga Ani' })).toBeVisible();
    const code = (await ani.page.getByTestId('invite-code').textContent())!.trim();
    expect(code).toMatch(/^[A-Z2-9]{8}$/);

    // Budi: wrong code first, then the right one
    await budi.page.goto('/space');
    await budi.page.getByLabel('Kode undangan').fill('SALAHSALAH');
    await budi.page.getByRole('button', { name: 'Gabung', exact: true }).click();
    await expect(budi.page.getByRole('alert')).toHaveText('Kode undangan tidak ditemukan');
    await budi.page.getByLabel('Kode undangan').fill(code);
    await budi.page.getByRole('button', { name: 'Gabung', exact: true }).click();
    await expect(budi.page.getByRole('heading', { name: 'Keluarga Ani' })).toBeVisible();
    await expect(budi.page.getByTestId('member-row')).toHaveCount(2);

    // each records an expense in the shared space
    await budi.page.goto('/');
    await expect(budi.page.getByLabel('Space aktif')).toContainText(/.+/);
    await addTransaction(budi.page, { amount: '120000', category: 'Belanja', note: 'Belanja bulanan' });
    await addTransaction(ani.page, { amount: '80000', category: 'Tagihan', note: 'Listrik' });

    // Ani sees Budi's transaction and the per-member report
    await ani.page.goto('/transaksi');
    await expect(ani.page.getByTestId('tx-row')).toHaveCount(2);
    await expect(ani.page.getByTestId('tx-row').filter({ hasText: 'Belanja bulanan' })).toContainText('Budi');
    await shot(ani.page, '22-space-transaksi-bersama');
    await ani.page.goto('/laporan');
    await expect(ani.page.getByText('Per anggota')).toBeVisible();
    await shot(ani.page, '23-space-laporan-anggota');

    await ani.page.goto('/space');
    await shot(ani.page, '24-space-keluarga');

    // personal space of Ani stays private (no transactions there)
    await pick(ani.page, 'Space aktif', 'Pribadi');
    await ani.page.goto('/transaksi');
    await expect(ani.page.getByText('Belum ada transaksi')).toBeVisible();

    // Budi leaves and loses access
    await budi.page.goto('/space');
    await budi.page.getByRole('button', { name: 'Keluar' }).click();
    await budi.page.goto('/space');
    await expect(budi.page.getByRole('heading', { name: 'Pribadi' })).toBeVisible();
  } finally {
    await ani.ctx.close();
    await budi.ctx.close();
  }
});

test('tampilan desktop memakai sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await register(page, 'Desktop');
  await addTransaction(page, { type: 'Pemasukan', amount: '3000000', category: 'Gaji' });
  await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigasi bawah' })).toBeHidden();
  await shot(page, '25-desktop-beranda');
});
