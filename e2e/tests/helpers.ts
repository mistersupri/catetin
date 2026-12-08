import { expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const shotDir = resolve(dirname(fileURLToPath(import.meta.url)), '../screenshots');
mkdirSync(shotDir, { recursive: true });

/** Full-page screenshot saved under e2e/screenshots. */
export async function shot(page: Page, name: string) {
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: resolve(shotDir, `${name}.png`), fullPage: true });
}

let counter = 0;
export const uniqueEmail = (name: string) => `${name.toLowerCase()}.${Date.now()}.${counter++}.${Math.random().toString(36).slice(2, 6)}@example.com`;

export async function register(page: Page, name: string, password = 'rahasia123') {
  const email = uniqueEmail(name);
  await page.goto('/daftar');
  await page.getByLabel('Nama').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: 'Daftar' }).click();
  await expect(page.getByRole('heading', { name: 'Pribadi' })).toBeVisible();
  return { email, password };
}

export async function addTransaction(
  page: Page,
  o: { type?: 'Pengeluaran' | 'Pemasukan' | 'Transfer'; amount: string; category?: string; wallet?: string; toWallet?: string; note?: string; date?: string },
) {
  await page.getByRole('button', { name: 'Catat transaksi' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Catat transaksi' });
  if (o.type) await dialog.getByRole('tab', { name: o.type }).click();
  await dialog.getByLabel('Nominal').fill(o.amount);
  if (o.category) await dialog.getByRole('button', { name: o.category }).click();
  if (o.wallet) await dialog.getByLabel(o.type === 'Transfer' ? 'Dari dompet' : 'Dompet').selectOption({ label: o.wallet });
  if (o.toWallet) await dialog.getByLabel('Ke dompet').selectOption({ label: o.toWallet });
  if (o.date) await dialog.getByLabel('Tanggal').fill(o.date);
  if (o.note) await dialog.getByLabel('Catatan (opsional)').fill(o.note);
  await dialog.getByRole('button', { name: 'Simpan' }).click();
  await expect(dialog).toBeHidden();
}
