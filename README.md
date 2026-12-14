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
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Mengaktifkan integrasi Gmail (lihat bagian Kotak masuk) |
| `PUBLIC_API_URL` | Alamat publik API, dipakai untuk redirect URI Google: `<PUBLIC_API_URL>/api/v1/gmail/callback` |
| `WEB_URL` | Alamat web app; ke sinilah browser kembali setelah masuk Google (kosong = satu origin) |
| `ENCRYPTION_KEY` | Kunci enkripsi token Gmail di database (default: `JWT_SECRET`) |
| `GMAIL_SYNC_MINUTES` | Interval cek Gmail otomatis, default 15, `0` untuk mematikan |
| `GMAIL_PROVIDER` | `simulated` hanya untuk tes e2e (tiga email contoh, tanpa Google) |
| `RECEIPT_PROVIDER` | `simulated` hanya untuk tes e2e (hasil tetap, berlabel simulasi) |
| `MARKET_FALLBACK` | `none` (default) / `simulated` bila Yahoo gagal |
| `CORS_ORIGIN` | daftar origin dipisah koma |

**Sumber harga**: saham = Yahoo Finance (`BBCA.JK`); emas = emas dunia (COMEX) × kurs USD/IDR per gram — estimasi, bukan harga toko emas lokal; reksadana tidak punya feed publik sehingga NAV diisi manual. Setiap harga ditandai sumbernya (Langsung / Simulasi / Manual).

## CI/CD
- `ci.yml`: typecheck, test, build, e2e pada pull request.
- `publish.yml`: setiap push ke `main` menjalankan CI lalu mem-publish image Docker `ghcr.io/<owner>/<repo>-api` dan `-web` (tag `latest` + SHA).
- Deploy lokal: `JWT_SECRET=... docker compose up --build` → http://localhost:8080


## Versi (semver)

Versi rilis = `version` di `package.json` root (format `X.Y.Z`). Saat push ke `main`:

- Versi baru (tag `vX.Y.Z` belum ada): image Docker diberi tag `X.Y.Z`, `X.Y`, `X`, `latest`, lalu tag git `vX.Y.Z` dan GitHub Release dibuat, lengkap dengan APK Android.
- Versi sama dengan tag yang sudah ada: image hanya diberi tag `sha-<commit>`, jadi versi yang sudah dirilis tidak tertimpa.

Untuk merilis lagi, naikkan `version` (mis. `pnpm version minor --no-git-tag-version`). Versi aplikasi Android (`versionName`) mengikuti angka yang sama.

## Android

Aplikasi Android memakai Capacitor, membungkus web app yang sama (`apps/web`).

```bash
# butuh JDK 21 dan Android SDK (platform 36); set ANDROID_HOME
pnpm --filter @catetin/web android:apk   # hasil: apps/web/android/app/build/outputs/apk/debug/app-debug.apk
```

- **Alamat server**: di aplikasi, isi alamat server Catetin (wajib `https://`) di halaman masuk/daftar. Atau bangun dengan `VITE_API_URL=https://...` supaya sudah terisi.
- **Foto struk**: memakai kamera HP, dibaca oleh server (butuh `GEMINI_API_KEY`).
- **Bicara**: memakai pengenal suara Android (id-ID).
- **Kotak masuk otomatis**: setelah kamu memberi izin "akses notifikasi", Catetin membaca notifikasi pembayaran dari aplikasi bank/e-wallet yang dikenal (daftar di `NotificationStore.java`). Saat aplikasi dibuka (dan tiap menit selama terbuka), notifikasi diurai di HP; hanya nominal, nama, waktu, dan nomor referensi yang dikirim ke Kotak masuk di server, lalu teks aslinya dihapus dari HP. Notifikasi yang bukan pembayaran dihapus tanpa dikirim. Pembacaan terjadi saat aplikasi dibuka, bukan di latar belakang.
- Tombol back menutup sheet yang terbuka dulu, lalu mundur satu halaman, lalu keluar dari aplikasi.
- APK dari CI/rilis ditandatangani dengan kunci debug, cukup untuk dipasang manual. Untuk Play Store perlu keystore rilis sendiri.


## Kotak masuk: Gmail, notifikasi, dan deteksi duplikat

Pembayaran yang terbaca otomatis (dari notifikasi Android atau email Gmail) masuk ke **Kotak masuk** dulu. Kamu periksa, lalu tekan **Catat** (form terisi, tinggal pilih dompet) atau **Abaikan**. Tidak ada transaksi yang disimpan tanpa persetujuanmu.

**Deteksi duplikat** (`packages/core/src/domain/dedupe.ts`): struk yang sama dari notifikasi dan email tidak muncul dua kali. Dua catatan dianggap sama jika:
- jenis dan nominalnya sama, dan
- nomor referensi/invoice sama (menentukan, walau waktunya berbeda; referensi berbeda berarti pasti bukan duplikat), atau
- tanpa referensi: sumbernya berbeda dan waktunya berdekatan (maks. 15 menit), atau sampai 6 jam dengan nama merchant yang beririsan (email telat).

Dua pembayaran identik dari sumber yang sama (mis. dua kopi Rp25.000 dari aplikasi yang sama) dianggap dua pembayaran, kecuali nomor referensinya sama. Duplikat disembunyikan, bukan dibuang: buka "duplikat disembunyikan" dan tekan **Bukan duplikat** jika salah. Pembayaran yang sudah kamu catat juga tetap dipakai sebagai pembanding.

**Menyiapkan Gmail** (di Google Cloud Console):
1. Buat project, aktifkan **Gmail API**, lalu buat **OAuth client ID** tipe Web application.
2. Tambahkan Authorized redirect URI: `<PUBLIC_API_URL>/api/v1/gmail/callback`.
3. Isi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_API_URL`, `WEB_URL` di server.
4. Scope yang diminta hanya `gmail.readonly` (baca saja). Google menggolongkannya scope terbatas: selama aplikasi OAuth berstatus "Testing", hanya akun yang kamu daftarkan sebagai test user yang bisa menyambung; untuk umum perlu verifikasi Google.

Yang disimpan dari Gmail: refresh token (dienkripsi AES-256-GCM), serta per email pembayaran: nominal, merchant, waktu, referensi. Isi email tidak disimpan. Jika `GEMINI_API_KEY` diisi, teks email dikirim ke Gemini untuk dibaca; tanpa itu dipakai aturan bawaan (nominal "Rp" dengan arah jelas). Server mengecek Gmail tiap 15 menit untuk akun yang tersambung, atau kapan saja lewat **Cek sekarang**. Putuskan sambungan kapan saja: token dicabut di Google dan dihapus.


## Deployment

Paket siap pakai ada di [`deploy/`](deploy/): Docker Compose untuk dipasangkan dengan Cloudflare Tunnel milikmu (satu port `web` dibuka untuk tunnel, HTTPS dari Cloudflare), healthcheck, backup harian, dan panduan lengkap di [`deploy/DEPLOY.md`](deploy/DEPLOY.md) (pasang, update/rollback, backup/pemulihan, keamanan). Variabel `JWT_SECRET` wajib acak dan minimal 32 karakter di produksi; `TRUST_PROXY=true` dipakai bila API di belakang proxy (nginx mengisi IP klien dari `CF-Connecting-IP`, hanya dipercaya dari alamat privat).
