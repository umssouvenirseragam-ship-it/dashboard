# Pembukuan Souvenir & Seragam

Aplikasi web pembukuan untuk usaha souvenir & seragam. Satu file `index.html`, tanpa server, tanpa instalasi.

## Fitur
- **Login = akun Supabase (email + kata sandi)**, sama di semua komputer/browser. Judul dan teks halaman login bisa diatur di Pengaturan → Halaman Login.
- **Dashboard**: omzet, uang masuk, pengeluaran, saldo kas, piutang, grafik 6 bulan, status produksi, tenggat terdekat, piutang terbesar.
- **Ringkasan Order**: SPK/Tanggal, Nama Customer, Keterangan, Qty, Jumlah, Status, Pembayaran, Sisa. Filter (status, pembayaran, bulan, rentang tanggal), **sortir tanggal** terbaru/terlama, pencarian, total, **ekspor/cetak Excel**, DP & cicilan.
- **Invoice Pembayaran**: dibuat otomatis per order, stempel LUNAS/DP/BELUM BAYAR, rekening, tombol **Cetak** (A4 / simpan PDF); daftar invoice bisa **disortir tanggal** dan **difilter status bayar** (DP/Cicil, Belum Bayar, Lunas) + rentang tanggal; **ekspor/cetak Excel** daftar invoice & riwayat pembayaran.
- **Order Produksi**: papan kanban (Antrian → Desain → Produksi → Finishing → Selesai → Diambil), geser kartu, cetak SPK untuk tim produksi (tanpa harga); **ekspor/cetak Excel** daftar order produksi.
- **Pengeluaran**: per kategori, filter bulan, **ekspor/cetak Excel** (+ ringkasan per kategori).
- **Ekspor Excel**: tombol "Excel / Cetak" di Ringkasan Order, Invoice, Order Produksi, Pengeluaran → file `.xlsx` asli (header berwarna, lebar kolom pas, format Rp & tanggal, baris total dengan rumus SUBTOTAL yang ikut filter, filter otomatis, judul beku, siap cetak A4 landscape). Mengikuti filter/sortir yang sedang aktif. "Cetak laporan" mencetak tabel yang sama (landscape).
- **Sinkronisasi otomatis Supabase**: data sama di semua komputer/browser (lihat bagian di bawah).
- **Backup Cloud (Google Drive)** + backup/pulihkan file lokal JSON.

## Cara pakai
1. Siapkan Supabase sekali saja (bagian "Login & sinkronisasi" di bawah), lalu buka `index.html` (sebaiknya lewat hosting).
2. Masuk dengan **email + kata sandi** akun Supabase. Tidak ada login lain di aplikasi.
3. Database baru dimulai kosong. Untuk mencoba fitur: Pengaturan → Sistem → "Isi data contoh".

## Agar backup Google Drive bisa jalan
Login Google tidak berfungsi dari `file://`. Jalankan lewat alamat http:
- Lokal: di folder ini jalankan `python -m http.server 8080` lalu buka `http://localhost:8080`
- Online: upload `index.html` ke hosting statis (Netlify, Vercel, GitHub Pages, cPanel, dll.)

Lalu ikuti langkah "Cara membuat Client ID" di menu **Backup Cloud** (Google Cloud Console → aktifkan Drive API → OAuth client ID tipe Web → isi alamat aplikasi di *Authorized JavaScript origins*).

## Login & sinkronisasi (Supabase)
Setup sekali (±5 menit):
1. Buat proyek di supabase.com. Salin **Project URL** dan **anon/publishable key** (Project Settings → API).
2. **SQL Editor** → tempel isi `supabase/schema.sql` (juga tampil di menu Backup Cloud) → Run.
3. **Authentication → Users → Add user**: buat akun (email + sandi, centang auto-confirm) untuk setiap orang yang boleh masuk. Semua akun punya akses penuh; mencabut akses = hapus akun di sini.
4. Salin `supabase/config.example.json` menjadi `supabase/config.json` (isi `url`, `key`; `email` boleh kosong), jalankan `python3 build.py`, lalu unggah `index.html` ke hosting statis (Netlify/GitHub Pages/dsb.). Tanpa `config.json`, halaman login juga menampilkan kolom URL & kunci.

Pemakaian: di komputer/browser mana pun buka alamat aplikasi → isi **email + kata sandi** → data langsung dimuat dari cloud (tanpa impor). Sesi diingat di browser itu sampai menekan **Keluar**. **Keluar** mencabut sesi dan menghapus salinan data dari perangkat itu (data di cloud tetap aman).

Cara kerja: tiap perubahan dikirim otomatis (±1,5 dtk), dicek tiap 30 dtk dan saat tab dibuka lagi. Offline tetap bisa bekerja; perubahan terkirim saat online. Jika dua perangkat mengubah record yang sama, **yang terakhir diubah menang**. Penghapusan ikut tersinkron. Chip status di bagian atas menunjukkan kondisi sinkron.

Keamanan: tabel dilindungi RLS, hanya akun Supabase yang login yang bisa baca/tulis (anon ditolak). Kunci publishable boleh ada di file aplikasi; **jangan pernah memakai service_role key**. Kata sandi tidak disimpan (hanya refresh token sesi). Jika browser ditutup tanpa menekan Keluar, salinan data tetap ada di perangkat itu — selalu tekan Keluar di komputer bersama.

Batasan: order yang dibuat bersamaan di 2 perangkat offline bisa mendapat No. SPK sama (aplikasi memperingatkan). Pembaruan antar perangkat bukan real-time (maks ±30 dtk, atau klik chip status untuk sinkron instan).

## Penting tentang data
- Data utama ada di Supabase; localStorage hanya salinan kerja/offline selama sesi masuk.
- Lakukan backup berkala (Google Drive atau file JSON) di menu Backup Cloud.

## Untuk pengembang
- Sumber: `src/styles.css`, `src/app.js`, `src/index.template.html`, logo di `assets/`.
- Build: `python3 build.py` → `index.html` (dan `dist/artifact.html` untuk pratinjau; folder `dist/` dibuat otomatis).
- Uji: `node tests/smoke.js [folder_screenshot]` dan `node tests/sync.js` (login + sinkronisasi 2 perangkat vs server Supabase tiruan di `tests/mock-supabase.js`; butuh Playwright + Chromium).
- Sinkronisasi: `src/sync.js` (disisipkan ke `app.js` pada penanda `//__SYNC__` oleh build.py), skema di `supabase/schema.sql`.
