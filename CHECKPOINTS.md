# CHECKPOINTS

## CP-1 — 2026-11-30 17:57 WIB — v1 lengkap
- **Tujuan:** bangun aplikasi pembukuan sesuai permintaan awal.
- **File dibuat:** src/styles.css, src/app.js, src/index.template.html, build.py, assets/logo.png, assets/logo-mark.png, tests/smoke.js, index.html, dist/artifact.html, README.md, PROJECT_STATE.md, TASKS.md, DECISIONS.md, HANDOFF.md, CHECKPOINTS.md
- **Perintah:** `python3 build.py` (OK, index.html ±168 KB); `node tests/smoke.js` (lulus 5/5; overflow mobile 0 px; 0 error JS)
- **Perbaikan selama sesi:** overflow grid di layar sempit (minmax(0,1fr)), stempel invoice menimpa tanggal, kontras grafik di mode gelap, race fokus modal saat mengetik cepat, toast menghalangi klik.
- **Kondisi:** berfungsi. Drive belum diuji end-to-end (butuh kredensial).
- **Langkah berikutnya:** lihat TASKS.md bagian "Berikutnya".

## CP-2 — 2026-11-30 — Sinkronisasi otomatis Supabase
- **Tujuan:** data otomatis sama saat pindah komputer/browser (permintaan pemilik; TASKS "Berikutnya" #5).
- **Verifikasi awal:** catatan cocok dengan kode; `python3 build.py` OK; smoke lulus. Temuan: bukan repo Git; `dist/` belum ada (dibuat build.py).
- **File dibuat:** src/sync.js, supabase/schema.sql, tests/sync.js
- **File diubah:** src/app.js (save() memakai syncTrack/persist/syncSoon; restoreFrom memaksa stempel ulang; chip status di topbar; tautan "Sinkronkan dari cloud" di login; kartu sinkronisasi di Backup Cloud; marker `//__SYNC__`; boot memanggil syncNow; `__UMS__` menambah syncNow/syncOn/pendingCount/save/sync), src/styles.css (chip & pre.sql), src/index.template.html (`window.__SQL__`), build.py (sisip sync.js + SQL), README.md, PROJECT_STATE.md, DECISIONS.md, TASKS.md, HANDOFF.md, index.html & dist/artifact.html (hasil build)
- **Perintah/hasil:** `python3 build.py` OK (index.html 190 KB); `node tests/smoke.js` lulus, 0 error JS, overflow mobile 0; `node tests/sync.js` lulus: sandi salah ditolak, unggah awal (cloud kosong), perangkat baru ambil data cloud, order/pembayaran/hapus tersinkron A↔B, offline→antre→terkirim, konflik LWW, refresh token, reload.
- **Kondisi:** berfungsi. Sinkron hanya diuji ke server tiruan (subset Auth+PostgREST), bukan Supabase asli.
- **Keputusan:** lihat DECISIONS 9–13.
- **Langkah berikutnya:** 1) pemilik uji dengan proyek Supabase asli (README → Sinkronisasi); 2) uji Google Drive asli; 3) backup otomatis berkala; 4) laporan laba-rugi + Excel; 5) tautan WhatsApp di invoice; 6) opsional Realtime & penomoran SPK aman dari duplikat.

## CP-3 — 2026-11-30 — Konfigurasi bawaan agar perangkat baru cukup isi sandi
- **Tujuan:** jawab pertanyaan pemilik ("kenapa tiap komputer/browser harus login Supabase, tidak bisa sekali setting?"). Penyebab: `ums_sync_cfg` di localStorage per-browser. Tanpa login sama sekali tidak aman (RLS authenticated-only).
- **Verifikasi awal:** catatan cocok dengan kode; bukan repo Git; build + smoke + sync lulus sebelum perubahan.
- **File diubah:** src/sync.js (PRESET, syncFormFields, teks modal), src/index.template.html (`__SBCFG__`), build.py (baca config.json, tanpa sandi), README.md, DECISIONS.md (14), TASKS.md, PROJECT_STATE.md, HANDOFF.md, index.html & dist/artifact.html (hasil build). **Dibuat:** supabase/config.example.json
- **Perintah/hasil:** build dengan config uji → `__SBCFG__` berisi url/key/email, sandi tidak ikut; tanpa file → `{}`. Playwright: modal hanya menampilkan email+sandi (url/key tersembunyi), 0 error JS. `node tests/smoke.js` lulus; `node tests/sync.js` 16 ok, 0 error JS.
- **Kondisi:** berfungsi. Belum diuji ke Supabase asli & belum ada tes otomatis khusus preset (hanya skrip sekali pakai).
- **Langkah berikutnya:** 1) pemilik buat config.json + hosting + uji Supabase asli; 2) tes otomatis preset di tests/sync.js; 3) Drive asli; 4) SPK anti-duplikat; 5) laba-rugi/Excel; 6) WhatsApp invoice.

## CP-4 — 2026-12-01 — config.json diisi proyek Supabase pemilik
- **Tujuan:** pemilik memberi URL + publishable key; user baru cukup email + sandi.
- **File dibuat:** supabase/config.json (url, key publishable [kunci publik by design], email kosong; tanpa sandi). **Diubah:** src/sync.js (PRESET tanpa email tetap menampilkan kolom email + sandi), index.html & dist/artifact.html (build).
- **Hasil:** build OK; Playwright: URL/key tersembunyi, email kosong & sandi tampil, 0 error JS; smoke & sync lulus.
- **Kondisi:** berfungsi. Belum diuji ke Supabase asli (perlu SQL dijalankan + user Auth dibuat oleh pemilik).
- **Langkah berikutnya:** pemilik jalankan supabase/schema.sql di SQL Editor, buat user Auth, buka index.html, uji 2 browser; lalu hosting.
- **Perbaikan tes:** tests/sync.js kini mengisi #sbUrl/#sbKey lewat $eval (kolom tersembunyi saat config.json ada). Hasil: tests/sync.js lulus, smoke lulus.

## CP-5 — 2026-12-01 — Login pengguna aplikasi dihapus; login hanya Supabase (email + sandi)
- **Tujuan:** permintaan pemilik: hapus fitur login pengguna (admin/staf), ganti dengan login Supabase email+sandi saja.
- **Verifikasi awal:** catatan CP-4 cocok dengan kode; build/smoke/sync lulus sebelum perubahan.
- **Perubahan perilaku:** halaman login = email + sandi Supabase (URL/kunci dari config.json tertanam; bila config tidak ada, kolom URL & kunci muncul). Sesi (refresh token) diingat per browser → reload tetap masuk. **Keluar** mencabut sesi di server, menghapus salinan data lokal (DB, snapshot, tombstone, token; menjaga url/key/email & cache tampilan login `ums_brand`) dan meminta konfirmasi bila ada perubahan belum terkirim. Login pertama di perangkat kosong: data cloud dimuat otomatis tanpa dialog (dialog cloud/gabung/timpa hanya bila ada data lokal). Semua akun Supabase = akses penuh (tanpa peran). Sesi dicabut/kedaluwarsa → kembali ke login dengan pesan, data lokal dipertahankan.
- **Dihapus:** daftar pengguna (`db.users`, collection `users` di sinkron), tab Pengaturan→Pengguna, form pengguna, hash sandi (hashPass/checkPass/cyrb53), session lokal `ums_session`, "Tetap masuk", petunjuk admin/admin123, tautan "Sinkronkan dari cloud", modal koneksi, tombol Putuskan/Masuk ulang. Data lama dimigrasi (`sanitizeDB`); record `users` lama di cloud diabaikan (tidak dihapus).
- **File diubah:** src/app.js, src/sync.js, src/styles.css, tests/sync.js (ditulis ulang), tests/smoke.js; **dibuat:** tests/mock-supabase.js; README.md, DECISIONS.md (16–18), TASKS.md, PROJECT_STATE.md, HANDOFF.md; index.html & dist/artifact.html (build).
- **Perintah/hasil:** `python3 build.py` OK; `node tests/smoke.js` lulus (0 error JS, overflow mobile 0); `node tests/sync.js` lulus 21 pernyataan, 0 error JS (login, sandi salah, B memuat cloud tanpa dialog, sinkron, offline, konflik, reload tetap masuk, keluar+hapus lokal, sesi dicabut, migrasi data lama).
- **Kondisi:** berfungsi (terhadap server TIRUAN). Belum diuji ke Supabase asli (SQL + user Auth harus dibuat pemilik).
- **Catatan keamanan:** data lokal terhapus saat Keluar, tetapi jika browser ditutup tanpa Keluar, salinan data tetap ada di perangkat itu. Semua akun Supabase bisa melihat semua data (RLS authenticated-only).
- **Langkah berikutnya:** 1) pemilik: jalankan SQL, buat user Auth, uji 2 browser, hosting; 2) fitur ganti kata sandi dari dalam aplikasi (PUT /auth/v1/user) bila diinginkan; 3) Drive asli; 4) SPK anti-duplikat; 5) laba-rugi/Excel; 6) WhatsApp invoice.

## CP-6 — 2026-12-01 — Ekspor/cetak Excel, sortir tanggal, filter status bayar
- **Tujuan:** ganti ekspor CSV → Excel rapi di Ringkasan Order, Invoice, Order Produksi, Pengeluaran; sortir tanggal di Order & Invoice; sortir/filter DP-Cicil, Belum Bayar, Lunas di Invoice.
- **Verifikasi awal:** catatan CP-5 cocok dengan kode (bukan repo Git); build + smoke lulus sebelum perubahan.
- **File dibuat:** src/export.js, tests/export.js, tests/check_xlsx.py. **Diubah:** src/app.js (hapus csvCell/exportOrdersCsv/tombol CSV; `ordersReport`, `invoiceList`, `invoicesReport`, `productionReport`, laporan pengeluaran; kontrol sortir/rentang tanggal/status bayar), src/styles.css (menu, rentang tanggal, `.rpt` cetak landscape), build.py (marker `//__EXPORT__`), README.md, DECISIONS.md (19–20), TASKS.md, PROJECT_STATE.md, HANDOFF.md; index.html & dist/artifact.html (build).
- **Perilaku:** menu "Excel / Cetak" → .xlsx (judul perusahaan, filter aktif, header navy, zebra, format Rp/tanggal, status berwarna [Lunas hijau/DP kuning/Belum merah], baris total SUBTOTAL, autofilter, freeze header, A4 landscape fit-width + ulang header + nomor halaman) atau cetak laporan. Sheet 2: Rincian Item (order), Riwayat Pembayaran (invoice), Ringkasan Tahap (produksi), Per Kategori (pengeluaran). Order: urutan tanggal, Dari/Sampai, Reset. Invoice: pencarian, status bayar, urutan tanggal, Dari/Sampai, Reset, penghitung.
- **Perintah/hasil:** `python3 build.py` OK (index 211 KB); `node tests/smoke.js` lulus 0 error JS; `node tests/sync.js` lulus; `node tests/export.js` lulus (12 file/sheet valid openpyxl, freeze/filter/total cocok; filter DP 5+Belum 1+Lunas 6=12; mobile overflow 0). LibreOffice → PDF/CSV: tampilan rapi & total terhitung ulang benar (99.515.000 / 68.853.000 / 30.662.000).
- **Bug tertangkap saat uji:** indeks kolom total bergeser 1 (kolom No) → diperbaiki + dicek otomatis di check_xlsx.py.
- **Kondisi:** berfungsi. Belum dibuka di Microsoft Excel asli; cetak fisik belum dicoba.
- **Langkah berikutnya:** 1) pemilik uji Supabase asli; 2) buka .xlsx di Excel asli; 3) laba-rugi bulanan memakai mesin export.js; 4) Drive asli; 5) SPK anti-duplikat; 6) WhatsApp invoice.
