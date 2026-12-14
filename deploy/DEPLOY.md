# Deployment Catetin

Satu server dengan Docker sudah cukup. Akses dari internet lewat **Cloudflare Tunnel yang sudah kamu punya** (container `cloudflared`-mu sendiri); paket ini hanya membuka satu port untuk tunnel itu.

```
Internet ──HTTPS──> Cloudflare ══tunnel══> cloudflared (milikmu) ──http──> web:8080 (nginx: aplikasi + proxy /api) ──> api (Node + SQLite)
                                                                                                                   └─ backup (snapshot harian)
```

Hanya `web` yang membuka port (`WEB_PORT`, bawaan 8080). `api` tidak punya port terbuka; ia hanya terjangkau dari `web` lewat jaringan internal Docker.

Image diambil dari GitHub Container Registry yang dipublikasikan CI saat rilis: `ghcr.io/mistersupri/catetin-api` dan `-web`.

## Yang kamu butuhkan
- Server Linux dengan Docker dan Docker Compose v2 (RAM 512 MB cukup untuk pemakaian keluarga).
- Cloudflare Tunnel yang sudah berjalan, dan domain yang DNS-nya di Cloudflare.
- Kalau image di GHCR bersifat privat: `docker login ghcr.io` dengan token yang punya izin `read:packages`.

## Pasang
```bash
mkdir catetin && cd catetin
# salin isi folder deploy/ dari repo ini (docker-compose.yml, .env.example)
cp .env.example .env
```
Isi `.env`: `CATETIN_DOMAIN`, `JWT_SECRET` (`openssl rand -hex 32`), dan `ENCRYPTION_KEY` (nilai acak lain) kalau memakai Gmail. Simpan kedua rahasia itu di tempat aman: `JWT_SECRET` yang berubah membuat semua orang keluar, `ENCRYPTION_KEY` yang berubah membuat semua sambungan Gmail harus diulang.

```bash
docker compose up -d
docker compose ps                      # web, api: healthy
curl -fsS http://localhost:8080/health # dari server itu sendiri
```

## Arahkan tunnelmu ke Catetin
Di Cloudflare Zero Trust > Networks > Tunnels > tunnelmu > **Public Hostname** > Add: isi domain (`CATETIN_DOMAIN`), **Service type = HTTP**, lalu **URL** sesuai cara tunnelmu berjalan:

| Tunnelmu berjalan sebagai | URL service | Catatan |
|---|---|---|
| Container di server yang sama, jaringan bridge biasa | `http://172.17.0.1:8080` (gateway Docker) atau `http://host.docker.internal:8080` | Yang kedua butuh `extra_hosts: ["host.docker.internal:host-gateway"]` di container tunnel. `WEB_BIND=0.0.0.0` (bawaan). |
| Container dengan `network_mode: host`, atau `cloudflared` langsung di host | `http://localhost:8080` | `WEB_BIND=127.0.0.1` sudah cukup dan lebih aman. |
| Container yang bergabung ke jaringan Compose ini | `http://web:80` | Jalankan sekali `docker network connect catetin_default <nama-container-tunnel>`; port tidak perlu dibuka ke luar (`WEB_BIND=127.0.0.1`). Perlu diulang kalau container tunnel dibuat ulang; atau pasang jaringan itu di compose tunnelmu sebagai `external`. |
| Di server lain | `http://IP-SERVER:8080` | Batasi dengan firewall agar hanya server tunnel yang boleh menjangkau port itu. |

Lalu aktifkan **SSL/TLS > Edge Certificates > Always Use HTTPS** (opsional: HSTS) di dashboard domain. Buka `https://DOMAIN-KAMU`, daftar, selesai.

## Fitur opsional
| Fitur | Yang diisi di `.env` |
|---|---|
| Foto struk | `GEMINI_API_KEY` (Google AI Studio). Foto dikirim ke Gemini lewat server; tanpa kunci, fitur menampilkan pesan belum aktif. |
| Gmail | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Di Google Cloud: aktifkan Gmail API, buat OAuth client (Web), tambahkan redirect URI `https://DOMAIN-KAMU/api/v1/gmail/callback`. Scope `gmail.readonly` berstatus terbatas: selama aplikasi OAuth "Testing", daftarkan akun pengguna sebagai test user. |
| Telegram | Buat bot lewat @BotFather. Isi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, dan `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 16`). Lalu daftarkan webhook sekali: `curl "https://api.telegram.org/bot<TOKEN>/setWebhook" -d url=https://DOMAIN-KAMU/api/v1/telegram/webhook/<WEBHOOK_SECRET> -d secret_token=<WEBHOOK_SECRET>`. Belum diuji terhadap Telegram asli. |
| Harga pasar | `MARKET_PROVIDER=yahoo` (bawaan). Jika Yahoo tidak terjangkau, harga tidak tampil; `MARKET_FALLBACK=simulated` menampilkan harga simulasi yang berlabel "Simulasi", hanya untuk demo. |

Setelah mengubah `.env`: `docker compose up -d` (hanya layanan yang berubah yang dibuat ulang).

## Troubleshooting
- **`unable to open database file` saat API start**: volume `/data` dimiliki root (dibuat versi lama, atau bind mount). Service `init` di compose memperbaikinya otomatis tiap `docker compose up -d`. Kalau kamu menjalankan API tanpa compose ini: `docker run --rm -v VOLUME:/data --user 0:0 --entrypoint chown IMAGE -R node:node /data`.
- Cek siapa pemilik folder: `docker compose run --rm --no-deps --entrypoint ls api -ld /data`.

## Update dan rollback
Rilis baru muncul sebagai image bertag semver (`0.3.0`, `0.3`, `0`, `latest`).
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
- Satu-satunya port yang dibuka adalah `WEB_PORT` untuk tunnelmu. **Tutup port itu dari internet dengan firewall** (atau ikat ke `127.0.0.1`); port itu berbicara HTTP biasa tanpa enkripsi dan hanya tunnel yang perlu menjangkaunya. API berjalan sebagai user biasa (bukan root).
- Server menolak start di produksi bila `JWT_SECRET` kosong, kurang dari 32 karakter, atau masih placeholder.
- HTTPS dan HSTS dari Cloudflare/nginx; header keamanan, CSP, dan `no-store` untuk respons API.
- Batas percobaan masuk/daftar per alamat IP asli: nginx memakai `CF-Connecting-IP` (diisi Cloudflare) **hanya jika koneksi datang dari alamat privat** (container tunnel), dan menimpa `X-Forwarded-For`. Klien dari IP publik yang menembak port langsung tidak dipercaya, jadi tidak bisa memalsukan IP. Pengecualian: perangkat di jaringan privat yang sama (LAN/jaringan Docker) dianggap tepercaya.
- Token Gmail disimpan terenkripsi (AES-256-GCM); isi email tidak disimpan.
- Opsional: batasi akses dengan **Cloudflare Access**. Kalau dipasang, kecualikan path `/api/*` supaya aplikasi Android dan callback Gmail (`/api/v1/gmail/callback`) tetap bisa dijangkau.

**Privasi**: karena Cloudflare memproksi lalu lintas, Cloudflare dapat melihat isi permintaan (termasuk data keuangan) sebagai bagian dari cara kerja layanannya. Pertimbangkan itu sesuai kebutuhanmu.

## Pemantauan sederhana
- `docker compose ps` menunjukkan status healthcheck; `docker compose logs -f api` untuk log.
- Pantau `https://DOMAIN-KAMU/health` dengan layanan uptime apa pun (atau Cloudflare Health Checks) (UptimeRobot, Healthchecks, dll).
- Perbarui host secara berkala (`apt upgrade`) dan tarik image terbaru untuk perbaikan keamanan.

## Batasan yang perlu kamu tahu
- Database SQLite di satu server: cocok untuk keluarga dan kelompok kecil, bukan untuk skala besar atau lebih dari satu replika API.
- Pengecekan Gmail berjalan di dalam proses API; jangan menjalankan lebih dari satu replika.
- Cloudflare membatasi ukuran badan permintaan (100 MB di paket gratis) dan waktu tunggu (100 detik); keduanya jauh di atas kebutuhan Catetin (foto struk ~1 MB, baca struk maksimal ~60 detik).
