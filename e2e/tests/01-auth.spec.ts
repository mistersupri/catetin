import { expect, test } from '@playwright/test';
import { register, shot, uniqueEmail } from './helpers';

test('halaman masuk dan daftar tampil, validasi dan error ditangani', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/masuk$/);
  await shot(page, '01-masuk');

  await page.getByRole('link', { name: 'Daftar' }).click();
  await expect(page.getByRole('heading', { name: 'Buat akun' })).toBeVisible();
  await shot(page, '02-daftar');

  await page.getByLabel('Nama').fill('Siti');
  await page.getByLabel('Email').fill(uniqueEmail('siti'));
  await page.getByLabel('Kata sandi').fill('pendek');
  await page.getByRole('button', { name: 'Daftar' }).click();
  // native minlength validation blocks the submit
  await expect(page).toHaveURL(/\/daftar$/);
});

test('daftar, keluar, gagal masuk dengan sandi salah, lalu masuk lagi', async ({ page }) => {
  const { email, password } = await register(page, 'Siti');
  await expect(page.getByTestId('net-worth')).toHaveText('Rp 0');
  await shot(page, '03-beranda-kosong');

  await page.getByRole('link', { name: 'Akun' }).click();
  await shot(page, '04-akun');
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect(page).toHaveURL(/\/masuk$/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill('salah-banget');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email atau kata sandi salah');

  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('heading', { name: 'Pribadi' })).toBeVisible();
});

test('email yang sama tidak bisa mendaftar dua kali', async ({ page, context }) => {
  const { email } = await register(page, 'Dewi');
  await context.clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill('Dewi 2');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill('rahasia123');
  await page.getByRole('button', { name: 'Daftar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email sudah terdaftar');
});
