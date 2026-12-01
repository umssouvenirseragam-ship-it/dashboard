# TASKS
## Selesai
- [x] ~~Login multi-user admin/staf~~ → digantikan login Supabase email+sandi (CP-5); halaman login tetap bisa diatur (Pengaturan → Halaman Login)
- [x] Dashboard (KPI, grafik 6 bulan SVG, status produksi, tenggat, piutang)
- [x] Ringkasan Order (kolom sesuai permintaan, multi-item, diskon, DP/cicilan, filter, Excel)
- [x] Invoice + cetak (print CSS A4), stempel status bayar
- [x] Order Produksi kanban + drag & drop + cetak SPK
- [x] Pengeluaran + kategori + Excel
- [x] Backup Google Drive (hubungkan, backup, daftar, pulihkan, hapus) + backup file lokal
- [x] Tema gelap/terang, responsif ponsel
- [x] Uji asap Playwright

- [x] Sinkronisasi otomatis Supabase antar komputer/browser (CP-2): REST+Auth, LWW per record, tombstone, offline queue, koneksi dari halaman login, chip status, SQL+RLS, tes `tests/sync.js` (server tiruan)

- [x] Konfigurasi Supabase bawaan (`supabase/config.json` → build) sehingga perangkat baru hanya isi sandi (CP-3), diisi proyek pemilik (CP-4)

- [x] Hapus login pengguna aplikasi; login = Supabase email+sandi; Keluar menghapus data lokal (CP-5)

- [x] Ganti ekspor CSV → ekspor/cetak Excel (.xlsx rapi) di Ringkasan Order, Invoice, Order Produksi, Pengeluaran; sortir tanggal (Order & Invoice) + filter DP/Cicil/Belum/Lunas (Invoice) (CP-6)

## Berikutnya (prioritas)
1. **Uji Supabase ASLI** (pemilik): jalankan `supabase/schema.sql`, buat user di Authentication → Users, masuk dari 2 browser; catat hasil di CHECKPOINTS
1b. Opsional: ganti kata sandi dari dalam aplikasi (PUT /auth/v1/user) dan hosting statis
2. Uji Google Drive dengan Client ID asli di hosting/localhost
3. Penomoran SPK aman dari duplikat saat multi-perangkat (mis. awalan per perangkat atau RPC server)
4. Opsional: Supabase Realtime (update instan) & backup otomatis berkala ke Drive
5. Laporan laba-rugi bulanan (mesin ekspor Excel sudah ada di src/export.js — tinggal definisikan laporan)
6. Kirim invoice via tautan WhatsApp (wa.me) dari halaman invoice
7. (Opsional) Inisialisasi Git untuk proyek ini (belum ada repo)
8. Uji .xlsx di Microsoft Excel asli (diuji: openpyxl + LibreOffice) dan cetak fisik laporan
