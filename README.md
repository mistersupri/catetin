# Catetin

Aplikasi pencatat keuangan pribadi & keluarga. Fase 1: **web** (mobile-first, responsif). Android menyusul dengan Capacitor memakai web app yang sama.

## Fitur
- **Space**: ruang keuangan bersama (keluarga/pasangan) lewat kode undangan; setiap user otomatis punya space pribadi. Laporan per anggota.
- Dompet, transaksi (pemasukan, pengeluaran, transfer), kategori
- **Anggaran** bulanan per kategori dengan peringatan hampir/melebihi batas
- **Laporan** bulanan (donut kategori, tren harian)
- **Investasi**: emas, saham (IDX), reksadana. Rata-rata harga beli, untung/rugi, riwayat beli/jual
- **Pasar**: harga emas per gram & saham pilihan
- Tujuan menabung

## Arsitektur (clean architecture)
```
packages/core   domain (entitas, aturan bisnis) + application (use case) + ports  — TypeScript murni, tanpa dependensi
apps/api        adapter: Fastify (HTTP), SQLite (repository), scrypt/HS256 (auth), Yahoo Finance (pasar)
apps/web        React + Vite + Tailwind v4 + shadcn/ui (Radix) + Lucide + TanStack Query; arah desain di DESIGN.md
e2e             Playwright (menjalankan API + web sungguhan)
```
Dependensi mengarah ke dalam: `api`/`web` → `core`. Use case hanya bergantung pada interface (`ports.ts`), sehingga database/penyedia harga mudah diganti (mis. Postgres). Wiring ada di `apps/api/src/composition.ts`.

## Menjalankan
```bash
pnpm install
pnpm dev:api    # http://localhost:3001  (MARKET_PROVIDER=simulated untuk harga offline)
pnpm dev:web    # http://localhost:5173  (proxy /api ke API)
pnpm test       # unit + integrasi
pnpm e2e        # end-to-end (screenshot di e2e/screenshots)
```
Butuh Node ≥ 22.13 (memakai `node:sqlite` bawaan).

## Konfigurasi API
| Env | Keterangan |
|---|---|
| `JWT_SECRET` | wajib di production |
| `DATABASE_FILE` | default `./catetin.db` |
| `MARKET_PROVIDER` | `yahoo` (default) / `simulated` |
| `GEMINI_API_KEY` | Mengaktifkan "Foto struk" (baca struk dengan Google Gemini). Tanpa ini fitur menampilkan pesan belum aktif. |
| `GEMINI_MODEL` | Model Gemini, default `gemini-2.5-flash` |
| `RECEIPT_PROVIDER` | `simulated` hanya untuk tes e2e (hasil tetap, berlabel simulasi) |
| `MARKET_FALLBACK` | `none` (default) / `simulated` bila Yahoo gagal |
| `CORS_ORIGIN` | daftar origin dipisah koma |

**Sumber harga**: saham = Yahoo Finance (`BBCA.JK`); emas = emas dunia (COMEX) × kurs USD/IDR per gram — estimasi, bukan harga toko emas lokal; reksadana tidak punya feed publik sehingga NAV diisi manual. Setiap harga ditandai sumbernya (Langsung / Simulasi / Manual).

## CI/CD
- `ci.yml`: typecheck, test, build, e2e pada pull request.
- `publish.yml`: setiap push ke `main` menjalankan CI lalu mem-publish image Docker `ghcr.io/<owner>/<repo>-api` dan `-web` (tag `latest` + SHA).
- Deploy lokal: `JWT_SECRET=... docker compose up --build` → http://localhost:8080
