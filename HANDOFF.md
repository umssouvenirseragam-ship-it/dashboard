# HANDOFF

> Continue this application from the repository state provided. First inspect the current files and Git status. Read this handoff and PROJECT_STATE.md. Treat the code as authoritative if it differs from these notes. Do not redo completed work without a reason. Run the listed verification commands, then continue with the next action.

## Ringkas
Aplikasi pembukuan satu halaman untuk toko Souvenir & Seragam. Edit **hanya di `src/`** (+ `supabase/schema.sql`), lalu `python3 build.py` menghasilkan `index.html` (jangan edit langsung). Folder ini **bukan repo Git**.

## Peta kode
- `src/app.js`: store (`freshDB`, `seedSample`, `load/save` → localStorage `ums_db_v1`; `save()` memanggil `syncTrack` → `persist` → `syncSoon`), turunan order, halaman (`pageDashboard`, `pageOrders`, `pageInvoice`, `pageProduksi`, `pageExpenses`, `pageBackup` [+kartu sinkronisasi, Drive], `pageSettings` [tab: Profil & Invoice, Halaman Login, Sistem]), router hash, `window.__UMS__` untuk tes. Penanda `//__SYNC__` diganti isi `src/sync.js` oleh build.py (satu closure, berbagi `db`, `me`, `modal`, dst).
- `src/export.js` (CP-6, disisipkan di marker `//__EXPORT__`): `XL.build(rep)` = penulis .xlsx (ZIP store + OOXML), `reportHTML/printReport`, `reportMenu/bindReportMenu`, `exportXlsx`. Laporan = `{file, sheets:[{name,title,meta,cols:[{h,w,t,cf}],rows,total:{label,sum:[indeks kolom TERMASUK kolom No]}}]}`; `t` = text|center|int|money|date(ISO). Hati-hati: indeks `sum` harus cocok kolom (pernah salah satu geser).
- `src/sync.js`: `recs/syncTrack/dirtyKeys` (pelacakan perubahan via hash + `_m`), `sbFetch/authGrant/ensureToken/pullRows/pushRows`, `applyRows` (LWW, tombstone, counters=max), `syncNow/syncSoon`, `firstSync/chooseMode/sbConnect/sbDisconnect`, UI (`syncCardEl`, `openConnectModal`, `renderChip`).
- `supabase/schema.sql`: tabel `ums_records`, trigger `updated_at` server, RLS authenticated-only. Isinya di-inline ke UI (`window.__SQL__`).
- Penting: `restoreFrom` mengatur `forceStamp=true` agar hasil pemulihan menimpa cloud.

- CP-3/4: `build.py` membaca `supabase/config.json` (url,key,email; sandi diabaikan) → `window.__SBCFG__` → `PRESET` di sync.js. File sudah berisi proyek pemilik.
- CP-5: login pengguna aplikasi DIHAPUS. `renderLogin` (app.js) = email+sandi → `sbLogin` (sync.js) → `firstSync`; `syncOn()` = punya refresh token; `logout()` kirim sisa perubahan, cabut sesi, `wipeLocal()`; `forceLogin()` bila sesi habis; `sanitizeDB` membuang `users` lama; `KNOWN` collections mengabaikan record `users` di cloud. `me = meFrom(email)` (admin penuh). Tes memakai tests/mock-supabase.js (serveApp mengganti `__SBCFG__` ke server tiruan).

## Verifikasi
```
python3 build.py
node tests/smoke.js /tmp/shots   # butuh playwright
node tests/sync.js               # 2 perangkat vs Supabase tiruan (port 8098/8099)
node tests/export.js /tmp/xl     # unduh semua .xlsx, sortir/filter, cetak; validasi lewat openpyxl
```
Terakhir: semua lulus (2026-12-01).

## Belum diverifikasi / catatan
- Sinkron ke **Supabase asli belum diuji** (tes memakai server tiruan subset Auth+PostgREST). Langkah pemilik ada di README → "Sinkronisasi".
- Tidak ada secret di repo. `supabase/config.json` berisi URL + publishable key (publik by design) milik pemilik; email Supabase disimpan di localStorage; sandi TIDAK pernah disimpan. Jangan pernah memakai service_role key di klien.
- Batasan diketahui: SPK ganda bila 2 perangkat offline membuat order bersamaan (hanya toast peringatan); tanpa Realtime.

## Langkah berikutnya
Lihat TASKS.md → "Berikutnya" (prioritas 1: uji Supabase asli oleh pemilik).

- CP-4: `supabase/config.json` sudah berisi proyek pemilik (url+publishable key, email kosong). Belum diuji ke Supabase asli.
