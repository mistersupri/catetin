# Deployment Catetin

Satu server (VPS) dengan Docker sudah cukup. Susunannya:

```
Internet ──443──> Caddy (HTTPS otomatis) ──> web (nginx: aplikasi + proxy /api) ──> api (Node + SQLite di volume)
                                                                                    └─ backup (snapshot harian)
```

Image diambil dari GitHub Container Registry yang dipublikasikan CI saat rilis: `ghcr.io/mistersupri/catetin-api` dan `-web`.

## Yang kamu butuhkan
- Server Linux dengan Docker dan Docker Compose v2, port 80 dan 443 terbuka (RAM 512 MB cukup untuk pemakaian keluarga).
- Sebuah domain, dengan DNS A/AAAA yang sudah mengarah ke server.
- Kalau image di GHCR bersifat privat: `docker login ghcr.io` dengan token yang punya izin `read:packages`.

## Pasang
```bash
# di server
mkdir catetin && cd catetin
# salin isi folder deploy/ dari repo ini (docker-compose.yml, Caddyfile, .env.example)
cp .env.example .env
```
Isi `.env`: minimal `CATETIN_DOMAIN`, `ACME_EMAIL`, dan `JWT_SECRET` (`openssl rand -hex 32`). Isi juga `ENCRYPTION_KEY` (nilai acak lain) kalau memakai Gmail, lalu simpan kedua rahasia itu di tempat aman: `JWT_SECRET` yang berubah membuat semua orang keluar, `ENCRYPTION_KEY` yang berubah membuat semua sambungan Gmail harus diulang.

```bash
docker compose up -d
docker compose ps          # semua harus "healthy" / "running"
curl -fsS https://DOMAIN-KAMU/health
```
Buka `https://DOMAIN-KAMU`, daftar, selesai. Sertifikat HTTPS diurus Caddy otomatis (butuh port 80 dan 443 dapat dijangkau dari internet).

## Fitur opsional
| Fitur | Yang diisi di `.env` |
|---|---|
| Foto struk | `GEMINI_API_KEY` (Google AI Studio). Foto dikirim ke Gemini lewat server; tanpa kunci, fitur menampilkan pesan belum aktif. |
| Gmail | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Di Google Cloud: aktifkan Gmail API, buat OAuth client (Web), tambahkan redirect URI `https://DOMAIN-KAMU/api/v1/gmail/callback`. Scope `gmail.readonly` berstatus terbatas: selama aplikasi OAuth "Testing", daftarkan akun pengguna sebagai test user. |
| Telegram | Buat bot lewat @BotFather. Isi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, dan `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 16`). Lalu daftarkan webhook sekali: `curl "https://api.telegram.org/bot<TOKEN>/setWebhook" -d url=https://DOMAIN-KAMU/api/v1/telegram/webhook/<WEBHOOK_SECRET> -d secret_token=<WEBHOOK_SECRET>`. Belum diuji terhadap Telegram asli. |
| Harga pasar | `MARKET_PROVIDER=yahoo` (bawaan). Jika Yahoo tidak terjangkau, harga tidak tampil; `MARKET_FALLBACK=simulated` menampilkan harga simulasi yang berlabel "Simulasi", hanya untuk demo. |

Setelah mengubah `.env`: `docker compose up -d` (hanya layanan yang berubah yang dibuat ulang).

## Update dan rollback
Rilis baru muncul sebagai image bertag semver (`0.2.0`, `0.2`, `0`, `latest`).
```bash
# update ke versi terbaru
docker compose pull && docker compose up -d

# atau pin ke versi tertentu: ubah CATETIN_VERSION di .env, lalu
docker compose pull && docker compose up -d
```
Migrasi database berjalan otomatis saat API start. Untuk **rollback** ke versi lama, ubah `CATETIN_VERSION` ke versi sebelumnya. Migrasi hanya menambah tabel, tapi kalau rilis baru menambah tabel, versi lama tetap bisa jalan; jika ragu, pulihkan backup dulu (lihat di bawah). Pin versi (bukan `latest`) di server yang dipakai sungguhan.

## Backup dan pemulihan
- Layanan `backup` membuat snapshot konsisten tiap 24 jam di volume (`/data/backups`), menyimpan `BACKUP_KEEP` terbaru (14).
- **Salin keluar server.** Backup di disk yang sama tidak menolong kalau disk rusak. Contoh (cron di server atau komputermu):
  ```bash
  docker compose cp backup:/data/backups ./backups-$(date +%F)
  ```
- Backup manual kapan saja: `docker compose exec api node dist/backup.js`.
- **Pulihkan:**
  ```bash
  docker compose stop api backup
  docker compose run --rm --no-deps -v "$PWD:/restore" --entrypoint sh api \
    -c 'cp /restore/catetin-YYYYMMDDTHHMMSSZ.db /data/catetin.db && rm -f /data/catetin.db-wal /data/catetin.db-shm'
  docker compose up -d
  ```
  Coba prosedur ini sekali di awal, sebelum benar-benar butuh.

## Aplikasi Android
APK yang dilampirkan di GitHub Release menanyakan alamat server saat pertama dipakai: isi `https://DOMAIN-KAMU`. Atau bangun APK sendiri dengan alamat sudah terisi:
```bash
VITE_API_URL=https://DOMAIN-KAMU pnpm --filter @catetin/web android:apk
```
(di GitHub: set variabel repo `CATETIN_API_URL`, dipakai saat membangun APK rilis). APK rilis memakai kunci debug; untuk Play Store buat keystore rilis sendiri.

## Keamanan yang sudah diatur
- API berjalan sebagai user biasa (bukan root), hanya Caddy yang membuka port ke luar.
- Server menolak start di produksi bila `JWT_SECRET` kosong, kurang dari 32 karakter, atau masih placeholder.
- HTTPS + HSTS (Caddy); header keamanan, CSP, dan `no-store` untuk respons API (nginx dan API).
- Batas percobaan masuk/daftar per alamat IP asli (`TRUST_PROXY` sudah aktif di compose ini karena ada proxy di depan).
- Token Gmail disimpan terenkripsi (AES-256-GCM); isi email tidak disimpan.

## Pemantauan sederhana
- `docker compose ps` menunjukkan status healthcheck; `docker compose logs -f api` untuk log.
- Pantau `https://DOMAIN-KAMU/health` dengan layanan uptime apa pun (UptimeRobot, Healthchecks, dll).
- Perbarui host secara berkala (`apt upgrade`) dan tarik image terbaru untuk perbaikan keamanan.

## Batasan yang perlu kamu tahu
- Database SQLite di satu server: cocok untuk keluarga dan kelompok kecil, bukan untuk skala besar atau lebih dari satu replika API.
- Pengecekan Gmail berjalan di dalam proses API; jangan menjalankan lebih dari satu replika.
