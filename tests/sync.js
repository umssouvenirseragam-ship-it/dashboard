// Uji login Supabase + sinkronisasi 2 perangkat memakai server Supabase TIRUAN (tests/mock-supabase.js).
// Jalankan: python3 build.py && node tests/sync.js   (butuh Playwright + Chromium)
const { chromium } = require('playwright');
const { start, serveApp, EMAIL, PASS } = require('./mock-supabase');
const assert = (c, m) => { if (!c) throw new Error('GAGAL: ' + m); console.log('ok  -', m); };
const sb = start(8098), app = serveApp(8099, 'http://localhost:8098');
const U = (p, f, ...a) => p.evaluate(f, ...a);
const sync = (p) => U(p, () => window.__UMS__.syncNow());
const settle = (p) => p.waitForFunction(() => window.__UMS__.pendingCount() === 0 && window.__UMS__.sync.state === 'ok', null, { timeout: 8000 });
(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (init) => { const c = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await c.newPage(); if (init) await p.addInitScript(init); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_|net::|Failed to load resource/.test(m.text())) errs.push(m.text()); }); await p.goto('http://localhost:8099/'); await p.waitForSelector('#loginForm'); return p; };
  const login = async (p, pass = PASS) => { await p.fill('#lgEmail', EMAIL); await p.fill('#lgPass', pass); await p.click('#lgGo'); };
  const loginOk = async (p) => { await login(p); await p.waitForSelector('#pageTitle'); };
  const newOrder = async (p, cust) => { await U(p, () => (location.hash = 'orders')); await p.waitForSelector('#btnNewOrder'); await p.click('#btnNewOrder'); await p.fill('#fCust', cust); await p.fill('.item-row [data-k=name]', 'Kaos'); await p.fill('.item-row [data-k=qty]', '10'); await p.fill('.item-row [data-k=price]', '50000'); await p.fill('#fDp', '100000'); await p.click('#saveOrder'); await settle(p); };
  const A = await mk(), B = await mk();

  // 1. Halaman login: hanya email + sandi (URL/kunci tertanam)
  assert(!(await A.$('#sbUrl')) && !(await A.$('#sbKey')) && !!(await A.$('#lgEmail')) && !!(await A.$('#lgPass')), 'login hanya meminta email & kata sandi');
  assert(!(await A.$('#lgUser')) && !(await A.textContent('body')).includes('admin123'), 'tidak ada login pengguna lama / petunjuk admin123');
  await login(A, 'salah'); await A.waitForSelector('.login-err');
  assert(!!(await A.$('#loginForm')) && !(await A.$('.kpis')) && sb.live().length === 0, 'sandi salah ditolak: tetap di halaman login');
  assert((await A.inputValue('#lgEmail')) === EMAIL, 'email tetap terisi setelah gagal login');
  await login(A); await A.waitForSelector('.kpis');
  assert((await U(A, () => window.__UMS__.me.email)) === EMAIL && (await A.textContent('.side-foot')).includes(EMAIL), 'masuk sebagai akun Supabase (email tampil di sidebar)');
  assert((await A.$$eval('[data-nav]', (a) => a.map((x) => x.dataset.nav))).includes('pengaturan'), 'semua akun punya menu Pengaturan');
  await U(A, () => (location.hash = 'pengaturan')); await A.waitForSelector('.tabs');
  assert(!(await A.$('[data-tab=users]')), 'tab "Pengguna" sudah dihapus dari Pengaturan');
  assert((await U(A, () => window.__UMS__.db.users)) === undefined, 'tidak ada daftar pengguna di data');
  await newOrder(A, 'Sinkron A');
  assert(sb.live().some((x) => x.collection === 'orders' && x.data.customer === 'Sinkron A') && sb.live().some((x) => x.collection === 'settings'), 'order & pengaturan A otomatis terunggah');
  assert(!sb.live().some((x) => x.collection === 'users'), 'tidak ada record "users" di cloud');

  // 2. B baru: cukup email+sandi -> data cloud langsung dimuat (tanpa impor / pertanyaan)
  await loginOk(B);
  assert(await U(B, () => window.__UMS__.db.orders.some((o) => o.customer === 'Sinkron A')), 'komputer B langsung memuat data cloud setelah login');
  assert(!(await B.$('.modal-bg')), 'tanpa dialog pilihan impor/gabung');
  const sameIds = await Promise.all([A, B].map((p) => U(p, () => window.__UMS__.db.orders.map((o) => o.id).sort().join())));
  assert(sameIds[0] === sameIds[1], 'order di A dan B sama');
  const oid = await U(B, () => window.__UMS__.db.orders.find((o) => o.customer === 'Sinkron A').id);

  // 3. B bayar -> A menerima
  await U(B, (id) => { const x = window.__UMS__; x.db.orders.find((o) => o.id === id).payments.push({ id: 'pay-b', date: '2026-11-30', amount: 400000, method: 'Tunai', note: 'Pelunasan' }); x.save(); }, oid);
  await settle(B); await sync(A);
  assert((await U(A, (id) => window.__UMS__.payStatus(window.__UMS__.db.orders.find((x) => x.id === id)), oid)) === 'Lunas', 'pelunasan dari B tampil Lunas di A');

  // 4. Hapus di A -> hilang di B
  await U(A, (id) => { const x = window.__UMS__; x.db.orders = x.db.orders.filter((o) => o.id !== id); x.save(); }, oid);
  await settle(A); await sync(B);
  assert(!(await U(B, (id) => window.__UMS__.db.orders.some((o) => o.id === id), oid)), 'penghapusan di A ikut terhapus di B');
  await newOrder(A, 'Order dua'); await sync(B);

  // 5. Offline: perubahan antre lalu terkirim
  sb.down = true;
  await U(A, () => { const x = window.__UMS__; x.db.expenses.push({ id: 'exp-off', date: '2026-11-30', category: 'Lain-lain', desc: 'Dibuat offline', amount: 77000, method: 'Tunai' }); x.save(); });
  await sync(A);
  assert((await U(A, () => window.__UMS__.sync.state)) === 'offline' && (await U(A, () => window.__UMS__.pendingCount())) > 0, 'saat offline status "offline" & perubahan antre');
  sb.down = false; await sync(A); await sync(B);
  assert(await U(B, () => window.__UMS__.db.expenses.some((e) => e.id === 'exp-off')), 'perubahan offline sampai ke B setelah online');

  // 6. Konflik: yang terakhir diubah menang
  const id2 = await U(A, () => window.__UMS__.db.orders[0].id); await sync(B);
  sb.down = true;
  await U(A, (id) => { const x = window.__UMS__; x.db.orders.find((o) => o.id === id).note = 'versi A'; x.save(); }, id2);
  await A.waitForTimeout(30);
  await U(B, (id) => { const x = window.__UMS__; x.db.orders.find((o) => o.id === id).note = 'versi B (lebih baru)'; x.save(); }, id2);
  sb.down = false; await sync(A); await sync(B); await sync(A);
  const notes = await Promise.all([A, B].map((p) => U(p, (id) => window.__UMS__.db.orders.find((o) => o.id === id).note, id2)));
  assert(notes[0] === 'versi B (lebih baru)' && notes[1] === notes[0], 'konflik: edit terbaru menang di kedua perangkat');

  // 7. Reload: tetap masuk (sesi diingat), token basi diperbarui lewat refresh token, sandi tidak tersimpan
  await U(A, () => { const c = JSON.parse(localStorage.getItem('ums_sync_cfg')); c.exp = 0; c.access = 'basi'; localStorage.setItem('ums_sync_cfg', JSON.stringify(c)); });
  await A.reload(); await A.waitForSelector('#pageTitle, #loginForm');
  assert(!!(await A.$('#pageTitle')) && !(await A.$('#loginForm')), 'setelah reload tetap masuk tanpa mengetik ulang');
  await A.waitForFunction(() => window.__UMS__.sync.state === 'ok', null, { timeout: 8000 });
  assert(!(await U(A, (p) => Object.values(localStorage).some((v) => v.includes(p)), PASS)), 'kata sandi tidak tersimpan di browser');

  // 8. Keluar: salinan data dihapus, kembali ke login, masuk lagi -> data kembali dari cloud
  const nBefore = await U(A, () => window.__UMS__.db.orders.length);
  await A.click('#btnOut'); await A.waitForSelector('#loginForm');
  const left = await U(A, () => ({ db: JSON.parse(localStorage.getItem('ums_db_v1') || '{"orders":[]}'), cfg: JSON.parse(localStorage.getItem('ums_sync_cfg') || '{}') }));
  assert(left.db.orders.length === 0 && !left.cfg.refresh && !left.cfg.access, 'keluar menghapus data lokal & token sesi');
  assert(sb.logoutCalls === 1, 'sesi dicabut di server saat keluar');
  assert(sb.live().filter((x) => x.collection === 'orders').length === nBefore, 'data di cloud tetap utuh setelah keluar');
  await A.reload(); await A.waitForSelector('#loginForm');
  assert(!!(await A.$('#loginForm')), 'setelah keluar + reload tetap di halaman login');
  await loginOk(A);
  assert((await U(A, () => window.__UMS__.db.orders.length)) === nBefore, 'masuk lagi: semua order kembali dari cloud');

  // 9. Sesi dicabut -> otomatis ke halaman login dengan pesan
  sb.refreshOk = false;
  await U(B, () => { const c = JSON.parse(localStorage.getItem('ums_sync_cfg')); c.exp = 0; c.access = 'basi'; localStorage.setItem('ums_sync_cfg', JSON.stringify(c)); });
  await B.reload(); await B.waitForSelector('#loginForm', { timeout: 8000 });
  assert((await B.textContent('.login-err')).includes('Sesi berakhir'), 'sesi tidak valid -> kembali ke login dengan pesan');
  sb.refreshOk = true;

  // 10. Data versi lama (daftar pengguna lokal) dimigrasikan, record "users" di cloud diabaikan
  sb.rows.set('users:old', { collection: 'users', id: 'old', data: { id: 'old', username: 'admin' }, deleted: false, updated_at: new Date().toISOString() });
  const legacy = JSON.stringify({ meta: { version: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '', sample: false }, settings: { company: { name: 'Lama', tagline: '', address: '', phone: '', email: '', bank: '', invoiceNote: '', signer: '' }, login: { title: 'T', subtitle: 'S', heroTitle: 'H', heroText: 'X', showHint: true }, prefix: { spk: 'SPK', invoice: 'INV' }, dueSoonDays: 3, gdrive: { clientId: '', folderName: 'x', lastBackup: '' } }, users: [{ id: 'u1', username: 'admin', name: 'Administrator', role: 'admin', salt: 's', passHash: 'h' }], counters: { spk: 1 }, orders: [{ id: 'lama1', spk: 'SPK-0001', date: '2026-01-02', customer: 'Pelanggan Lama', phone: '', desc: '', items: [{ id: 'i', name: 'X', qty: 1, price: 1000 }], discount: 0, payments: [], status: 'Antrian', due: '2026-02-01', pic: '' }], expenses: [] });
  const L = await mk(`if(!localStorage.getItem('ums_db_v1')) localStorage.setItem('ums_db_v1', ${JSON.stringify(legacy)});`);
  await login(L); await L.waitForSelector('[data-m=merge]'); await L.click('[data-m=merge]'); await L.waitForSelector('#pageTitle');
  assert((await U(L, () => window.__UMS__.db.users)) === undefined && (await U(L, () => window.__UMS__.db.orders.some((o) => o.id === 'lama1'))), 'data lama: daftar pengguna dibuang, order lama tetap ada');
  await settle(L);
  assert(!sb.rows.get('users:old').deleted && sb.live().some((x) => x.collection === 'orders' && x.id === 'lama1'), 'record "users" lama di cloud tidak disentuh; order lama ikut terunggah');

  console.log('JS errors:', errs.length ? errs : 'none');
  await b.close(); sb.server.close(); app.close(); if (errs.length) process.exit(1);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
