import { expect, test, type Page } from '@playwright/test';
import { addTransaction, register, shot } from './helpers';

/** Every element must sit inside the viewport horizontally, and no text may be clipped by its own box. */
async function audit(page: Page, label: string) {
  await page.waitForLoadState('networkidle');
  const problems = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    for (const el of document.querySelectorAll<HTMLElement>('main *, header *, aside *, nav *, [role=dialog] *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' && el.closest('nav')) continue;
      // cards inside a swipeable rail are meant to extend past the edge; the rail itself is still checked
      let railed = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === 'auto' || ox === 'scroll') { railed = true; break; } }
      if (!railed && (r.right > vw + 1 || r.left < -1)) out.push(`off-screen: <${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}" [${Math.round(r.left)}..${Math.round(r.right)}] vw=${vw}`);
      // text overflowing its own box (not intentionally truncated/scrollable)
      if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && style.overflow === 'visible' && style.display !== 'inline') {
        out.push(`text overflows its box: <${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}"`);
      }
    }
    // a control squeezed narrower than its own icon/label (the "B" avatar bug)
    for (const el of document.querySelectorAll<HTMLElement>('main [aria-hidden=true].rounded-full, main button')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.width < 28 && el.textContent && el.textContent.trim().length > 0) out.push(`squeezed control: "${el.textContent.trim().slice(0, 20)}" ${Math.round(r.width)}px`);
    }
    return out;
  });
  expect(problems, `${label}: ${problems.join('\n')}`).toEqual([]);
}

const PAGES = ['/', '/transaksi', '/laporan', '/anggaran', '/investasi', '/pasar', '/dompet', '/tujuan', '/hutang', '/space', '/akun', '/kotak-masuk', '/pengingat', '/pengingat-harian', '/impor', '/beri-kategori', '/integrasi', '/streak', '/kekayaan', '/kurs'];

for (const vp of [
  { name: 'mobile-360', width: 360, height: 740 },
  { name: 'mobile-412', width: 412, height: 915 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
]) {
  test(`tata letak rapi di ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await register(page, 'Auditor Dengan Nama Yang Sangat Panjang Sekali');
    // realistic data: long names, big numbers
    await page.goto('/dompet');
    await page.getByRole('button', { name: '+ Dompet' }).click();
    const w = page.getByRole('dialog', { name: 'Dompet baru' });
    await w.getByLabel('Nama dompet').fill('Rekening Tabungan Bersama Keluarga Besar Sentosa');
    await w.getByLabel('Saldo awal').fill('125000000');
    await w.getByRole('button', { name: 'Simpan dompet' }).click();
    await page.goto('/');
    await addTransaction(page, { type: 'Pemasukan', amount: '85000000', category: 'Gaji', note: 'Gaji bulanan plus tunjangan keluarga dan bonus tahunan perusahaan' });
    await addTransaction(page, { amount: '2750000', category: 'Makan & Minum', note: 'Makan malam keluarga besar di restoran yang namanya panjang sekali' });
    await page.goto('/space');
    await page.getByLabel('Nama space').fill('Keluarga Besar Sentosa dan Para Sepupu');
    await page.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(page.getByTestId('invite-code')).toBeVisible();

    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await audit(page, `${vp.name} ${path}`);
      await shot(page, `layout-${vp.name}${path === '/' ? '-beranda' : path.replace('/', '-')}`);
    }
  });
}
