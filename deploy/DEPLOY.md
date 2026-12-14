# Deployment Catetin

Satu server dengan Docker sudah cukup, dan **tidak perlu membuka port apa pun**: akses dari internet lewat Cloudflare Tunnel.

```
Internet ──HTTPS──> Cloudflare ══tunnel══> cloudflared ──> web (nginx: aplikasi + proxy /api) ──> api (Node + SQLite di volume)
                                                                                                 └─ backup (snapshot harian)
```

`cloudflared` menghubungi Cloudflare dari dalam server (koneksi keluar), jadi tidak ada port masuk yang terbuka dan sertifikat HTTPS diurus Cloudflare. Hanya `cloudflared` yang bisa menjangkau `web`, dan hanya `web` yang bisa menjangkau `api` (jaringan internal Docker).

Image diambil dari GitHub Container Registry yang dipublikasikan CI saat rilis: `ghcr.io/mistersupri/catetin-api` dan `-web`.

## Yang kamu butuhkan
- Server Linux dengan Docker dan Docker Compose v2 (RAM 512 MB cukup untuk pemakaian keluarga). Firewall boleh menutup semua port masuk.
- Domain yang DNS-nya dikelola Cloudflare (akun gratis cukup).
- Kalau image di GHCR bersifat privat: `docker login ghcr.io` dengan token yang punya izin `read:packages`.

## Siapkan tunnel di Cloudflare (sekali)
1. Buka **Zero Trust** (one.dash.cloudflare.com) > **Networks** > **Tunnels** > **Create a tunnel** > pilih **Cloudflared**, beri nama (mis. `catetin`).
2. Pada langkah instalasi, **salin token** (string panjang setelah `--token`). Jangan jalankan perintah instalasinya; compose di sini yang menjalankan `cloudflared`.
3. Tab **Public Hostname** > **Add**: isi domain/subdomain (mis. `catetin.contoh.id`), **Service type = HTTP**, **URL = `web:80`**. (`web` adalah nama layanan di jaringan Docker; ini bekerja karena `cloudflared` satu jaringan dengan `web`.)
4. Di Cloudflare dashboard domain, aktifkan **SSL/TLS > Edge Certificates > Always Use HTTPS**. Opsional: aktifkan HSTS di sana juga.

## Pasang
```bash
# di server
mkdir catetin && cd catetin
# salin isi folder deploy/ dari repo ini (docker-compose.yml, .env.example)
cp .env.example .env
```
Isi `.env`: `CATETIN_DOMAIN` (hostname yang tadi kamu buat), `CLOUDFLARE_TUNNEL_TOKEN`, dan `JWT_SECRET` (`openssl rand -hex 32`). Isi juga `ENCRYPTION_KEY` (nilai acak lain) kalau memakai Gmail, lalu simpan kedua rahasia itu di tempat aman: `JWT_SECRET` yang berubah membuat semua orang keluar, `ENCRYPTION_KEY` yang berubah membuat semua sambungan Gmail harus diulang.

```bash
docker compose up -d
docker compose ps          # semua harus "healthy" / "running"
docker compose logs cloudflared | tail   # cari "Registered tunnel connection"
curl -fsS https://DOMAIN-KAMU/health
```
Buka `https://DOMAIN-KAMU`, daftar, selesai.

## Fitur opsional
| Fitur | Yang diisi di `.env` |
|---|---|
| Foto struk | `GEMINI_API_KEY` (Google AI Studio). Foto dikirim ke Gemini lewat server; tanpa kunci, fitur menampilkan pesan belum aktif. |
| Gmail | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Di Google Cloud: aktifkan Gmail API, buat OAuth client (Web), tambahkan redirect URI `https://DOMAIN-KAMU/api/v1/gmail/callback`. Scope `gmail.readonly` berstatus terbatas: selama aplikasi OAuth "Testing", daftarkan akun pengguna sebagai test user. |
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
- Tidak ada port masuk yang terbuka di server; API berjalan sebagai user biasa (bukan root) dan hanya terjangkau dari `web`.
- Server menolak start di produksi bila `JWT_SECRET` kosong, kurang dari 32 karakter, atau masih placeholder.
- HTTPS dan HSTS dari Cloudflare/nginx; header keamanan, CSP, dan `no-store` untuk respons API.
- Batas percobaan masuk/daftar per alamat IP asli: nginx mengambil IP dari `CF-Connecting-IP` (diisi Cloudflare, tidak bisa dipalsukan klien) dan **menimpa** `X-Forwarded-For`, jadi header palsu dari klien tidak sampai ke API. Ini aman karena `web` tidak dipublikasikan ke jaringan luar; **jangan menambahkan `ports:` ke `web` atau `api`**, karena `CF-Connecting-IP` baru tepercaya kalau hanya `cloudflared` yang bisa menjangkau nginx.
- Token Gmail disimpan terenkripsi (AES-256-GCM); isi email tidak disimpan.
- Opsional: batasi siapa yang boleh membuka aplikasi dengan **Cloudflare Access** (Zero Trust > Access > Applications). Hati-hati: aplikasi Android dan callback Gmail (`/api/v1/gmail/callback`) harus tetap bisa dijangkau, jadi kalau Access dipasang, kecualikan path `/api/*` atau pakai service token.

**Privasi**: karena Cloudflare memproksi lalu lintas, Cloudflare dapat melihat isi permintaan (termasuk data keuangan yang lewat) sebagai bagian dari cara kerja layanannya. Pertimbangkan itu sesuai kebutuhanmu.

## Pemantauan sederhana
- `docker compose ps` menunjukkan status healthcheck; `docker compose logs -f api` untuk log.
- Pantau `https://DOMAIN-KAMU/health` dengan layanan uptime apa pun (atau Cloudflare Health Checks) (UptimeRobot, Healthchecks, dll).
- Perbarui host secara berkala (`apt upgrade`) dan tarik image terbaru untuk perbaikan keamanan.

## Batasan yang perlu kamu tahu
- Database SQLite di satu server: cocok untuk keluarga dan kelompok kecil, bukan untuk skala besar atau lebih dari satu replika API.
- Pengecekan Gmail berjalan di dalam proses API; jangan menjalankan lebih dari satu replika.
- Cloudflare membatasi ukuran badan permintaan (100 MB di paket gratis) dan waktu tunggu (100 detik); keduanya jauh di atas kebutuhan Catetin (foto struk ~1 MB, baca struk maksimal ~60 detik).
