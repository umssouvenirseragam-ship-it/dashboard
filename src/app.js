/* =========================================================
   Pembukuan Souvenir & Seragam — aplikasi satu halaman
   Data disimpan di localStorage browser (kunci: ums_db_v1)
   ========================================================= */
(function () {
'use strict';

const DB_KEY = 'ums_db_v1';
const STATUSES = ['Antrian', 'Desain', 'Produksi', 'Finishing', 'Selesai', 'Diambil'];
const STATUS_COLOR = { Antrian: 'var(--soft)', Desain: 'var(--sky)', Produksi: 'var(--orange)', Finishing: 'var(--teal)', Selesai: 'var(--good)', Diambil: 'var(--ink)' };
const EXP_CATS = ['Bahan Baku', 'Vendor / Maklun', 'Gaji & Upah', 'Operasional', 'Ongkir', 'Marketing', 'Lain-lain'];
const CAT_COLOR = ['var(--crimson)', 'var(--orange)', 'var(--navy)', 'var(--teal)', 'var(--sky)', 'var(--yellow)', 'var(--tan)'];
const PAY_METHODS = ['Transfer', 'Tunai', 'QRIS', 'Lainnya'];
const LOGO = window.__LOGO__ || '';
const MARK = window.__MARK__ || '';

/* ---------- utils ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const rpShort = (n) => { n = Number(n) || 0; const a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(1).replace('.', ',') + ' M'; if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' jt'; if (a >= 1e3) return Math.round(n / 1e3) + ' rb'; return String(n); };
const num = (v) => { const n = Number(String(v).replace(/[^\d-]/g, '')); return isNaN(n) ? 0 : n; };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtDate = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-'); return `${+d} ${BULAN[+m - 1].slice(0, 3)} ${y}`; };
const fmtDateLong = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-'); return `${+d} ${BULAN[+m - 1]} ${y}`; };
const ym = (s) => (s || '').slice(0, 7);
const monthLabel = (k) => { const [y, m] = k.split('-'); return BULAN[+m - 1] + ' ' + y; };
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);

/* ---------- store ---------- */
let db = null;
/* data versi lama: hapus daftar pengguna aplikasi (login kini lewat Supabase) */
function sanitizeDB(d) { delete d.users; if (d.settings && d.settings.login) delete d.settings.login.showHint; return d; }
function load() {
  try { const raw = localStorage.getItem(DB_KEY); if (raw) db = JSON.parse(raw); } catch (e) { db = null; }
  if (db) sanitizeDB(db);
  return db;
}
let forceStamp = false;
function save() {
  db.meta.updatedAt = new Date().toISOString();
  syncTrack(forceStamp); forceStamp = false;
  persist(); syncSoon();
}
async function freshDB(withSample = true) {
  const d = {
    meta: { version: 1, createdAt: new Date().toISOString(), updatedAt: '', sample: withSample },
    settings: {
      company: {
        name: 'Souvenir & Seragam', tagline: 'Unique. Merchandise. Shop',
        address: 'Jl. Contoh Raya No. 12, Kota Anda', phone: '0812-0000-0000', email: 'halo@souvenirseragam.id',
        bank: 'BCA 123 456 7890 a.n. Souvenir & Seragam\nMandiri 123 00 0000000 0 a.n. Souvenir & Seragam',
        invoiceNote: 'Pembayaran DP minimal 50% sebelum produksi. Barang yang sudah dipesan tidak dapat dibatalkan. Terima kasih atas kepercayaan Anda.',
        signer: 'Admin Keuangan'
      },
      login: { title: 'Selamat datang kembali', subtitle: 'Masuk untuk mengelola order, produksi, dan keuangan toko.', heroTitle: 'Pembukuan rapi, produksi lancar.', heroText: 'Catat SPK, pantau pembayaran DP sampai lunas, dan cetak invoice langsung dari satu tempat.' },
      prefix: { spk: 'SPK', invoice: 'INV' },
      dueSoonDays: 3,
      gdrive: { clientId: '', folderName: 'Backup Pembukuan Souvenir', lastBackup: '' }
    },
    counters: { spk: 0 },
    orders: [], expenses: []
  };
  if (withSample) seedSample(d);
  return d;
}
function seedSample(d) {
  const t = today();
  const custs = [
    ['Panitia Reuni Akbar Angkatan 2010', '0813-1111-2020', 'Kaos sablon DTF + totebag kanvas', [['Kaos Combed 30s Sablon DTF', 150, 65000], ['Totebag Kanvas Sablon', 150, 28000]], 'Diambil', [1, 1]],
    ['PT Arunika Mandiri', '0812-3434-5656', 'Seragam PDH karyawan, bordir logo dada', [['Kemeja PDH American Drill', 80, 185000], ['Bordir Logo Dada + Lengan', 80, 15000]], 'Selesai', [0.5, 0.5]],
    ['Komunitas Lari Senja', '0857-2222-1919', 'Jersey dry-fit full print event 10K', [['Jersey Dry-fit Printing Sublim', 220, 95000]], 'Finishing', [0.5]],
    ['Klinik Sehat Sentosa', '0821-7777-8899', 'Tumbler grafir nama untuk ulang tahun klinik', [['Tumbler Stainless 500ml Grafir', 60, 78000], ['Box Hampers + Kartu', 60, 12000]], 'Produksi', [0.5]],
    ['CV Kopi Tepian', '0819-5555-1212', 'Apron + topi bordir barista', [['Apron Kanvas Bordir', 24, 95000], ['Topi Baseball Bordir', 24, 55000]], 'Desain', [0.3]],
    ['SD Tunas Harapan', '0838-1010-2323', 'Lanyard + ID card siswa baru', [['Lanyard Printing 2cm', 300, 9500], ['ID Card PVC 2 Sisi', 300, 6500]], 'Antrian', []],
    ['Bank Sampah Melati', '0822-4545-6767', 'Polo shirt bordir pengurus', [['Polo Shirt Lacoste Bordir', 35, 120000]], 'Diambil', [1]],
    ['Wedding Dinda & Raka', '0812-9898-7676', 'Souvenir mug custom foto pasangan', [['Mug Keramik Custom Print', 400, 18500]], 'Selesai', [1]],
    ['Himpunan Mahasiswa Teknik', '0896-3131-4242', 'Jaket varsity bordir angkatan', [['Jaket Varsity Bordir Punggung', 45, 245000]], 'Produksi', [0.5]],
    ['PT Laju Logistik', '0811-2323-4545', 'Plakat akrilik penghargaan driver', [['Plakat Akrilik 15x20 Grafir', 12, 175000]], 'Diambil', [1]],
    ['Toko Batik Sekar', '0813-6060-7070', 'Paper bag custom logo', [['Paper Bag Ivory 25x30 Sablon', 500, 7800]], 'Diambil', [0.5, 0.5]],
    ['Karang Taruna RW 05', '0857-8080-9090', 'Kaos 17-an sablon plastisol', [['Kaos Cotton 24s Sablon 2 Warna', 120, 52000]], 'Antrian', [0.25]]
  ];
  const offsets = [-150, -118, -14, -9, -5, -2, -95, -62, -11, -40, -26, -1];
  custs.forEach((c, i) => {
    const date = addDays(t, offsets[i]);
    d.counters.spk++;
    const items = c[3].map(([name, qty, price]) => ({ id: uid(), name, qty, price }));
    const total = items.reduce((a, it) => a + it.qty * it.price, 0);
    const payments = c[5].map((p, k) => ({ id: uid(), date: addDays(date, k === 0 ? 0 : 12), amount: Math.round(total * p / 1000) * 1000, method: k === 0 ? 'Transfer' : 'Tunai', note: k === 0 ? (p >= 1 ? 'Lunas' : 'DP') : 'Pelunasan' }));
    if (c[5].length === 2) payments[1].amount = total - payments[0].amount;
    if (c[5].length === 1 && c[5][0] >= 1) payments[0].amount = total;
    d.orders.push({ id: uid(), spk: `${d.settings.prefix.spk}-${String(d.counters.spk).padStart(4, '0')}`, date, deadline: addDays(date, 14), customer: c[0], phone: c[1], note: c[2], items, discount: 0, status: c[4], payments, pic: ['Rudi', 'Sari', 'Bayu'][i % 3], priority: i === 3 || i === 2 ? 'Urgent' : 'Normal', createdAt: new Date().toISOString() });
  });
  const exp = [
    [-150, 'Bahan Baku', 'Kaos combed 30s 160 pcs', 4200000], [-140, 'Vendor / Maklun', 'Maklun sablon DTF', 1800000], [-120, 'Gaji & Upah', 'Gaji staf produksi', 6500000],
    [-112, 'Bahan Baku', 'Kain American Drill 120 m', 5400000], [-95, 'Operasional', 'Listrik & internet', 1150000], [-90, 'Gaji & Upah', 'Gaji staf produksi', 6500000],
    [-64, 'Bahan Baku', 'Mug keramik 420 pcs', 3150000], [-60, 'Gaji & Upah', 'Gaji staf produksi', 6500000], [-41, 'Vendor / Maklun', 'Grafir laser plakat', 900000],
    [-30, 'Gaji & Upah', 'Gaji staf produksi', 6500000], [-28, 'Marketing', 'Iklan Instagram', 750000], [-25, 'Bahan Baku', 'Paper bag ivory 520 pcs', 2100000],
    [-12, 'Bahan Baku', 'Kain dry-fit 240 m', 7200000], [-10, 'Ongkir', 'Ekspedisi kirim ke Bandung', 380000], [-8, 'Bahan Baku', 'Tumbler stainless 60 pcs', 2700000],
    [-4, 'Operasional', 'Listrik & internet', 1180000], [-3, 'Vendor / Maklun', 'Bordir jaket varsity', 1350000], [-1, 'Lain-lain', 'Konsumsi lembur', 220000]
  ];
  exp.forEach(([o, category, desc, amount]) => d.expenses.push({ id: uid(), date: addDays(t, o), category, desc, amount, method: 'Transfer' }));
}

/* ---------- derived ---------- */
const orderQty = (o) => o.items.reduce((a, it) => a + (+it.qty || 0), 0);
const orderSubtotal = (o) => o.items.reduce((a, it) => a + (+it.qty || 0) * (+it.price || 0), 0);
const orderTotal = (o) => Math.max(0, orderSubtotal(o) - (+o.discount || 0));
const orderPaid = (o) => o.payments.reduce((a, p) => a + (+p.amount || 0), 0);
const orderSisa = (o) => Math.max(0, orderTotal(o) - orderPaid(o));
const payStatus = (o) => { const p = orderPaid(o); if (p <= 0) return 'Belum'; if (p >= orderTotal(o)) return 'Lunas'; return 'DP'; };
const payLabel = { Belum: 'Belum Bayar', DP: 'DP / Cicil', Lunas: 'Lunas' };
const invNo = (o) => `${db.settings.prefix.invoice}/${o.date.slice(0, 4)}${o.date.slice(5, 7)}/${o.spk.split('-').pop()}`;
const isDone = (o) => o.status === 'Selesai' || o.status === 'Diambil';

/* ---------- session ---------- */
let me = null;   // pengguna yang sedang masuk (akun Supabase); semua akun punya akses penuh
function meFrom(email) { const n = String(email || '').split('@')[0] || 'Pengguna'; return { id: 'sb', email: email || '', name: n.charAt(0).toUpperCase() + n.slice(1), role: 'admin' }; }
const isAdmin = () => !!me;

/* ---------- icons ---------- */
const I = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z"/>',
  orders: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
  invoice: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6M9 9h2"/>',
  prod: '<path d="M2 20h20M4 20V9l5 3V9l5 3V5l6 4v11"/>',
  exp: '<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h4"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/><path d="M12 12v6M9.5 14.5 12 12l2.5 2.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.6-.6-3-1.6M12 6v2M12 16v2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>', up: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'
};
const ic = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${I[n]}</svg>`;

/* ---------- toasts / modal ---------- */
function toast(msg, err) {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
function modal({ title, body, foot, size = '', onMount }) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(title)}</h3><button class="btn-icon" data-close aria-label="Tutup">${ic('x', 'width="18" height="18"')}</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
  bg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  const m = bg.querySelector('.modal');
  if (onMount) onMount(m, close);
  const f = m.querySelector('input:not([disabled]),select,textarea'); if (f) f.focus();
  return { el: m, close };
}
function confirmBox(message, okText = 'Hapus', danger = true) {
  return new Promise((resolve) => {
    let done = false;
    modal({
      title: 'Konfirmasi', size: 'sm', body: `<p class="mt0">${message}</p>`,
      foot: `<button class="btn btn-ghost" data-close>Batal</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okText)}</button>`,
      onMount: (m, close) => {
        m.querySelector('[data-ok]').onclick = () => { done = true; close(); resolve(true); };
        const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); if (!done) resolve(false); } });
        obs.observe(document.body, { childList: true });
      }
    });
  });
}

/* ---------- theme ---------- */
function applyTheme() { let t = null; try { t = localStorage.getItem('ums_theme'); } catch (e) { } if (t) document.documentElement.setAttribute('data-theme', t); }
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('ums_theme', next); } catch (e) { }
}

/* =========================================================
   LOGIN
   ========================================================= */
function loginBrand() {
  const c = jget('ums_brand', null) || {};
  return { company: { ...db.settings.company, ...(c.company || {}) }, login: { ...db.settings.login, ...(c.login || {}) } };
}
function cacheBrand() { try { localStorage.setItem('ums_brand', JSON.stringify({ company: { name: db.settings.company.name, tagline: db.settings.company.tagline }, login: db.settings.login })); } catch (e) { } }
function renderLogin(err = '', keep = {}) {
  const B = loginBrand(), L = B.login, C = B.company;
  const pal = ['var(--navy)', 'var(--yellow)', 'var(--crimson)', 'var(--orange)', 'var(--teal)', 'var(--tan)', 'var(--sky)'];
  const shapes = ['m-qc', 'm-half', 'm-tri', 'm-tri2', 'm-pill', 'm-qc2', '', 'm-half'];
  let tiles = '';
  for (let i = 0; i < 24; i++) tiles += `<i class="${shapes[(i * 5) % shapes.length]}" style="background:${pal[(i * 3 + 1) % pal.length]}"></i>`;
  const needCfg = !PRESET && !(SC && SC.url);
  const email0 = keep.email !== undefined ? keep.email : ((SC && SC.email) || (PRESET && PRESET.email) || '');
  document.getElementById('root').innerHTML = `
  <div class="login">
    <section class="login-art" aria-hidden="true">
      <div class="mosaic">${tiles}</div>
      <span class="tag">${esc(C.tagline || '')}</span>
      <div class="copy"><h2>${esc(L.heroTitle)}</h2><p>${esc(L.heroText)}</p></div>
    </section>
    <section class="login-form">
      <form class="login-card" id="loginForm" autocomplete="on">
        ${LOGO ? `<img class="logo" src="${LOGO}" alt="${esc(C.name)}">` : `<h2>${esc(C.name)}</h2>`}
        <div><h1>${esc(L.title)}</h1><div class="sub">${esc(L.subtitle)}</div></div>
        ${err ? `<div class="login-err" role="alert">${esc(err)}</div>` : ''}
        ${needCfg ? `<div class="field"><label for="sbUrl">Alamat proyek Supabase</label><input class="input mono" id="sbUrl" value="${esc(keep.url || '')}" placeholder="https://xxxx.supabase.co" autocomplete="off" required></div>
        <div class="field"><label for="sbKey">Kunci anon / publishable</label><input class="input mono" id="sbKey" value="${esc(keep.key || '')}" placeholder="sb_publishable_…" autocomplete="off" required></div>` : ''}
        <div class="field"><label for="lgEmail">Email</label><input class="input" id="lgEmail" name="email" type="email" value="${esc(email0)}" autocomplete="username" required></div>
        <div class="field"><label for="lgPass">Kata sandi</label><input class="input" id="lgPass" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn btn-primary" type="submit" id="lgGo" style="padding:12px">Masuk</button>
      </form>
    </section>
  </div>`;
  $(email0 ? '#lgPass' : '#lgEmail').focus();
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#lgGo'), f = { email: $('#lgEmail').value, password: $('#lgPass').value, url: $('#sbUrl') ? $('#sbUrl').value : '', key: $('#sbKey') ? $('#sbKey').value : '' };
    btn.disabled = true; btn.textContent = 'Memeriksa…';
    try {
      const ok = await sbLogin(f);
      if (!ok) { btn.disabled = false; btn.textContent = 'Masuk'; return; }
      me = meFrom(SC.email); cacheBrand(); renderShell(); route();
    } catch (er) { renderLogin(er.message, { email: f.email.trim(), url: f.url, key: f.key }); }
  });
}

/* =========================================================
   SHELL + ROUTER
   ========================================================= */
const PAGES = {
  dashboard: { title: 'Dashboard', icon: 'dash', render: pageDashboard },
  orders: { title: 'Ringkasan Order', icon: 'orders', render: pageOrders },
  invoice: { title: 'Invoice Pembayaran', icon: 'invoice', render: pageInvoice },
  produksi: { title: 'Order Produksi', icon: 'prod', render: pageProduksi },
  pengeluaran: { title: 'Pengeluaran', icon: 'exp', render: pageExpenses },
  backup: { title: 'Backup Cloud', icon: 'cloud', render: pageBackup, admin: true },
  pengaturan: { title: 'Pengaturan', icon: 'gear', render: pageSettings, admin: true }
};
let current = 'dashboard';
let pageState = {};

function renderShell() {
  const nav = (k) => { const p = PAGES[k]; if (p.admin && !isAdmin()) return ''; return `<a href="#${k}" data-nav="${k}">${ic(p.icon)}<span>${p.title}</span></a>`; };
  document.getElementById('root').innerHTML = `
  <div class="app" id="app">
    <aside class="side">
      <div class="brand">${MARK ? `<img src="${MARK}" alt="">` : ''}<div><b>${esc(db.settings.company.name)}</b><small>Pembukuan</small></div></div>
      <nav class="nav">
        <div class="nav-label">Utama</div>${nav('dashboard')}${nav('orders')}${nav('invoice')}
        <div class="nav-label">Operasional</div>${nav('produksi')}${nav('pengeluaran')}
        ${isAdmin() ? `<div class="nav-label">Sistem</div>${nav('backup')}${nav('pengaturan')}` : ''}
      </nav>
      <div class="side-foot">
        <div class="me"><div class="avatar">${esc(me.name.charAt(0).toUpperCase())}</div><div><b>${esc(me.name)}</b><small>${esc(me.email)}</small></div></div>
        <div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" id="btnTheme" style="flex:1">${ic('moon')}Tema</button><button class="btn btn-ghost btn-sm" id="btnOut" style="flex:1">${ic('out')}Keluar</button></div>
      </div>
    </aside>
    <main class="main">
      <header class="topbar"><button class="btn-icon menu-btn" id="btnMenu" aria-label="Menu">${ic('menu', 'width="20" height="20"')}</button><div><div class="crumb" id="crumb"></div><h1 id="pageTitle"></h1></div><div class="grow"></div>${syncChipHTML()}<div class="toolbar" id="topActions"></div></header>
      <div class="content" id="content"></div>
    </main>
  </div>`;
  bindChip();
  $('#btnOut').onclick = () => logout();
  $('#btnTheme').onclick = () => { toggleTheme(); if (current === 'dashboard') route(); };
  $('#btnMenu').onclick = () => $('#app').classList.toggle('nav-open');
  $('#app').addEventListener('click', (e) => { if (e.target.closest('[data-nav]')) $('#app').classList.remove('nav-open'); if (e.target.id === 'app') $('#app').classList.remove('nav-open'); });
}
function route() {
  if (!me) return;
  let k = (location.hash || '#dashboard').slice(1);
  if (!PAGES[k] || (PAGES[k].admin && !isAdmin())) k = 'dashboard';
  current = k;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === k));
  $('#pageTitle').textContent = PAGES[k].title;
  const d = new Date(); $('#crumb').textContent = `${['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()]}, ${fmtDateLong(today())}`;
  $('#topActions').innerHTML = '';
  PAGES[k].render($('#content'));
  window.scrollTo(0, 0);
}
function sampleBanner() {
  if (!db.meta.sample) return '';
  return `<div class="banner"><div class="grow"><b>Ini data contoh.</b> Order dan pengeluaran di bawah hanya peragaan agar Anda bisa mencoba semua fitur.</div>${isAdmin() ? `<button class="btn btn-sm btn-primary" id="btnClearSample">Hapus data contoh</button>` : ''}</div>`;
}
function bindSampleBanner() {
  const b = $('#btnClearSample'); if (!b) return;
  b.onclick = async () => { if (await confirmBox('Hapus semua order & pengeluaran contoh? Pengaturan dan akun tetap disimpan.', 'Hapus data contoh')) { db.orders = []; db.expenses = []; db.counters.spk = 0; db.meta.sample = false; save(); toast('Data contoh dihapus. Siap dipakai.'); route(); } };
}

/* =========================================================
   DASHBOARD
   ========================================================= */
function pageDashboard(el) {
  const months = [...new Set([today(), ...db.orders.map((o) => o.date), ...db.expenses.map((x) => x.date)].map(ym))].sort().reverse();
  const sel = pageState.dashMonth && months.includes(pageState.dashMonth) ? pageState.dashMonth : ym(today());
  $('#topActions').innerHTML = `<select class="input" id="dashMonth" aria-label="Pilih bulan">${months.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select><a class="btn btn-primary" href="#orders" id="dashNew">${ic('plus')}Order baru</a>`;
  $('#dashMonth').onchange = (e) => { pageState.dashMonth = e.target.value; route(); };
  $('#dashNew').onclick = (e) => { e.preventDefault(); location.hash = '#orders'; setTimeout(() => openOrderForm(), 50); };

  const mOrders = db.orders.filter((o) => ym(o.date) === sel);
  const omzet = mOrders.reduce((a, o) => a + orderTotal(o), 0);
  const masuk = db.orders.reduce((a, o) => a + o.payments.filter((p) => ym(p.date) === sel).reduce((s, p) => s + +p.amount, 0), 0);
  const keluar = db.expenses.filter((x) => ym(x.date) === sel).reduce((a, x) => a + +x.amount, 0);
  const piutang = db.orders.reduce((a, o) => a + orderSisa(o), 0);
  const piutangN = db.orders.filter((o) => orderSisa(o) > 0).length;
  const laba = masuk - keluar;

  // 6 bulan terakhir s.d. bulan terpilih
  const series = []; { const [y, m] = sel.split('-').map(Number); for (let i = 5; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1); series.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); } }
  const chartData = series.map((k) => ({ k, omzet: db.orders.filter((o) => ym(o.date) === k).reduce((a, o) => a + orderTotal(o), 0), keluar: db.expenses.filter((x) => ym(x.date) === k).reduce((a, x) => a + +x.amount, 0) }));

  const active = db.orders.filter((o) => !isDone(o));
  const counts = STATUSES.map((s) => ({ s, n: db.orders.filter((o) => o.status === s).length }));
  const totalN = db.orders.length || 1;
  const upcoming = [...active].sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9')).slice(0, 6);
  const topDebt = [...db.orders].filter((o) => orderSisa(o) > 0).sort((a, b) => orderSisa(b) - orderSisa(a)).slice(0, 5);

  const shape = (cls, color) => `<svg class="shape" viewBox="0 0 46 46">${cls === 'qc' ? `<path d="M46 0v46A46 46 0 0 1 0 0z" fill="${color}"/>` : cls === 'tri' ? `<path d="M46 0 0 0 46 46z" fill="${color}"/>` : cls === 'half' ? `<path d="M0 0h46a23 23 0 0 1-46 0z" fill="${color}"/>` : `<rect x="10" y="0" width="36" height="36" rx="0" fill="${color}"/>`}</svg>`;
  el.innerHTML = `
  ${sampleBanner()}
  <div class="kpis">
    <div class="card kpi">${shape('qc', 'var(--yellow)')}<small>Omzet order ${BULAN[+sel.slice(5) - 1]}</small><b>${rp(omzet)}</b><span>${mOrders.length} SPK masuk</span></div>
    <div class="card kpi">${shape('tri', 'var(--teal)')}<small>Uang masuk</small><b>${rp(masuk)}</b><span>DP & pelunasan bulan ini</span></div>
    <div class="card kpi">${shape('half', 'var(--crimson)')}<small>Pengeluaran</small><b>${rp(keluar)}</b><span>${db.expenses.filter((x) => ym(x.date) === sel).length} transaksi</span></div>
    <div class="card kpi">${shape('sq', laba >= 0 ? 'var(--sky)' : 'var(--orange)')}<small>Saldo kas bersih</small><b style="color:${laba >= 0 ? 'var(--good)' : 'var(--bad)'}">${rp(laba)}</b><span>Uang masuk − pengeluaran</span></div>
    <div class="card kpi">${shape('qc', 'var(--orange)')}<small>Total piutang customer</small><b>${rp(piutang)}</b><span>${piutangN} order belum lunas</span></div>
  </div>
  <div class="dash-grid">
    <div class="card"><div class="card-h"><h3>Omzet vs Pengeluaran</h3><div class="grow"></div><div class="legend"><span><i style="background:var(--ink)"></i>Omzet order</span><span><i style="background:var(--crimson)"></i>Pengeluaran</span></div></div>
      <div class="card-b chart">${barChart(chartData, sel)}</div></div>
    <div class="card"><div class="card-h"><h3>Status Produksi</h3><div class="grow"></div><a class="btn btn-sm btn-ghost" href="#produksi">Lihat papan</a></div>
      <div class="card-b"><div class="pipe">${counts.map((c) => c.n ? `<span style="width:${(c.n / totalN) * 100}%;background:${STATUS_COLOR[c.s]}" title="${c.s}: ${c.n}"></span>` : '').join('')}</div>
      <div class="pipe-list">${counts.map((c) => `<div><span class="badge st-${c.s}"><i></i>${c.s}</span><b class="num">${c.n}</b></div>`).join('')}</div>
      <div style="margin-top:16px" class="sub-t">${active.length} order sedang berjalan · ${db.orders.filter(o => !isDone(o) && o.deadline && o.deadline < today()).length} lewat tenggat</div></div></div>
  </div>
  <div class="dash-grid">
    <div class="card"><div class="card-h"><h3>Tenggat Terdekat</h3><div class="grow"></div><span class="sub-t">Order yang belum selesai</span></div>
      <div class="card-b"><div class="list">${upcoming.length ? upcoming.map((o) => `<div class="list-row"><span class="badge st-${o.status}"><i></i>${o.status}</span><div class="grow"><b>${esc(o.customer)}</b><span class="sub-t">${esc(o.spk)} · ${orderQty(o)} pcs · ${esc(o.note)}</span></div>${dueChip(o)}</div>`).join('') : '<div class="empty"><b>Semua order selesai</b>Tidak ada order yang sedang diproduksi.</div>'}</div></div></div>
    <div class="card"><div class="card-h"><h3>Piutang Terbesar</h3><div class="grow"></div><a class="btn btn-sm btn-ghost" href="#orders" id="seeDebt">Semua</a></div>
      <div class="card-b"><div class="list">${topDebt.length ? topDebt.map((o) => `<div class="list-row"><div class="grow"><b>${esc(o.customer)}</b><span class="sub-t">${esc(o.spk)} · dibayar ${rp(orderPaid(o))}</span></div><b class="num sisa-due">${rp(orderSisa(o))}</b></div>`).join('') : '<div class="empty"><b>Tidak ada piutang</b>Semua order sudah lunas.</div>'}</div></div></div>
  </div>`;
  bindSampleBanner();
  const sd = $('#seeDebt'); if (sd) sd.onclick = () => { pageState.ordPay = 'unpaid'; };
}
function dueChip(o) {
  if (!o.deadline) return '';
  const d = daysBetween(today(), o.deadline);
  if (isDone(o)) return `<span class="due due-ok">${fmtDate(o.deadline)}</span>`;
  if (d < 0) return `<span class="due due-late">Telat ${-d} hari</span>`;
  if (d <= db.settings.dueSoonDays) return `<span class="due due-soon">${d === 0 ? 'Hari ini' : d + ' hari lagi'}</span>`;
  return `<span class="due due-ok">${fmtDate(o.deadline)}</span>`;
}
function barChart(data, sel) {
  const W = 640, H = 260, pl = 54, pr = 10, pt = 14, pb = 34;
  const max = Math.max(1, ...data.flatMap((d) => [d.omzet, d.keluar]));
  const step = niceStep(max / 4); const top = Math.ceil(max / step) * step;
  const y = (v) => pt + (H - pt - pb) * (1 - v / top);
  const gw = (W - pl - pr) / data.length, bw = Math.min(26, gw / 3.2);
  let g = '';
  for (let v = 0; v <= top + 1; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="${v ? '3 4' : ''}"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${rpShort(v)}</text>`;
  data.forEach((d, i) => {
    const cx = pl + gw * i + gw / 2; const on = d.k === sel;
    const r = (x, v, c) => { const h = Math.max(0, y(0) - y(v)); return `<rect x="${x}" y="${y(v)}" width="${bw}" height="${h}" rx="4" fill="${c}" opacity="${on ? 1 : .55}"><title>${rp(v)}</title></rect>`; };
    g += r(cx - bw - 2, d.omzet, 'var(--ink)') + r(cx + 2, d.keluar, 'var(--crimson)');
    g += `<text x="${cx}" y="${H - 12}" text-anchor="middle" style="${on ? 'font-weight:800;fill:var(--fg)' : ''}">${BULAN[+d.k.slice(5) - 1].slice(0, 3)} ${d.k.slice(2, 4)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik omzet dan pengeluaran 6 bulan">${g}</svg>`;
}
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x || 1))); const f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

/* =========================================================
   RINGKASAN ORDER
   ========================================================= */
function filteredOrders() {
  const q = (pageState.ordQ || '').toLowerCase(), st = pageState.ordSt || '', pay = pageState.ordPay || '', mo = pageState.ordMonth || '', from = pageState.ordFrom || '', to = pageState.ordTo || '', asc = pageState.ordSort === 'asc';
  return db.orders.filter((o) => {
    if (q && !(o.spk + ' ' + o.customer + ' ' + o.note + ' ' + o.items.map((i) => i.name).join(' ')).toLowerCase().includes(q)) return false;
    if (st && o.status !== st) return false;
    if (pay === 'unpaid' && orderSisa(o) <= 0) return false;
    if (pay && pay !== 'unpaid' && payStatus(o) !== pay) return false;
    if (mo && ym(o.date) !== mo) return false;
    if (from && o.date < from) return false;
    if (to && o.date > to) return false;
    return true;
  }).sort((a, b) => (asc ? 1 : -1) * (a.date.localeCompare(b.date) || a.spk.localeCompare(b.spk)));
}
function ordersReport() {
  const list = filteredOrders(), P = pageState;
  const meta = repMeta([P.ordMonth && 'Bulan: ' + monthLabel(P.ordMonth), (P.ordFrom || P.ordTo) && `Tanggal: ${P.ordFrom ? fmtDate(P.ordFrom) : '…'} s/d ${P.ordTo ? fmtDate(P.ordTo) : '…'}`, P.ordSt && 'Status: ' + P.ordSt, P.ordPay && 'Pembayaran: ' + (P.ordPay === 'unpaid' ? 'Masih ada sisa' : payLabel[P.ordPay]), P.ordQ && 'Cari: "' + P.ordQ + '"', 'Urut: tanggal ' + (P.ordSort === 'asc' ? 'terlama' : 'terbaru')]);
  const items = []; list.forEach((o) => o.items.forEach((it) => items.push([o.spk, o.date, o.customer, it.name, +it.qty || 0, +it.price || 0, (+it.qty || 0) * (+it.price || 0)])));
  return {
    file: `ringkasan-order-${today()}`,
    sheets: [
      { name: 'Ringkasan Order', title: 'RINGKASAN ORDER', meta, total: { label: `TOTAL (${list.length} order)`, sum: [5, 6, 8, 10] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'No. SPK', w: 15 }, { h: 'Tanggal', w: 13, t: 'date' }, { h: 'Nama Customer', w: 24 }, { h: 'Keterangan / Produk', w: 40 }, { h: 'Qty', w: 8, t: 'int' }, { h: 'Jumlah', w: 16, t: 'money' }, { h: 'Status Produksi', w: 14, t: 'center' }, { h: 'Sudah Dibayar', w: 16, t: 'money' }, { h: 'Status Bayar', w: 14, t: 'center', cf: [['Lunas', 'good'], ['Belum Bayar', 'bad'], ['DP / Cicil', 'warn']] }, { h: 'Sisa Tagihan', w: 16, t: 'money' }],
        rows: repNo(list.map((o) => [o.spk, o.date, o.customer, [o.note, o.items.map((i) => i.name).join(', ')].filter(Boolean).join('\n'), orderQty(o), orderTotal(o), o.status, orderPaid(o), payLabel[payStatus(o)], orderSisa(o)])) },
      { name: 'Rincian Item', title: 'RINCIAN ITEM ORDER', meta, total: { label: 'TOTAL', sum: [5, 7] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'No. SPK', w: 15 }, { h: 'Tanggal', w: 13, t: 'date' }, { h: 'Nama Customer', w: 24 }, { h: 'Produk / Jasa', w: 36 }, { h: 'Qty', w: 8, t: 'int' }, { h: 'Harga Satuan', w: 16, t: 'money' }, { h: 'Subtotal', w: 16, t: 'money' }],
        rows: repNo(items) }
    ]
  };
}
function pageOrders(el) {
  $('#topActions').innerHTML = `${reportMenu()}<button class="btn btn-primary" id="btnNewOrder">${ic('plus')}Order baru</button>`;
  $('#btnNewOrder').onclick = () => openOrderForm();
  bindReportMenu(ordersReport);
  const months = [...new Set(db.orders.map((o) => ym(o.date)))].sort().reverse();
  el.innerHTML = `${sampleBanner()}
  <div class="card">
    <div class="card-h" style="padding-bottom:14px">
      <div class="toolbar" style="flex:1">
        <div class="search">${ic('search')}<input class="input" id="oq" placeholder="Cari SPK, customer, keterangan, produk…" value="${esc(pageState.ordQ || '')}"></div>
        <select class="input" id="ost" aria-label="Status"><option value="">Semua status</option>${STATUSES.map((s) => `<option ${pageState.ordSt === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <select class="input" id="opay" aria-label="Pembayaran"><option value="">Semua pembayaran</option><option value="unpaid" ${pageState.ordPay === 'unpaid' ? 'selected' : ''}>Masih ada sisa</option>${['Belum', 'DP', 'Lunas'].map((s) => `<option value="${s}" ${pageState.ordPay === s ? 'selected' : ''}>${payLabel[s]}</option>`).join('')}</select>
        <select class="input" id="omo" aria-label="Bulan"><option value="">Semua bulan</option>${months.map((m) => `<option value="${m}" ${pageState.ordMonth === m ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <select class="input" id="osort" aria-label="Urutan tanggal"><option value="desc">Tanggal: terbaru dulu</option><option value="asc" ${pageState.ordSort === 'asc' ? 'selected' : ''}>Tanggal: terlama dulu</option></select>
        <label class="dr">Dari <input class="input" type="date" id="ofrom" value="${esc(pageState.ordFrom || '')}"></label>
        <label class="dr">Sampai <input class="input" type="date" id="oto" value="${esc(pageState.ordTo || '')}"></label>
        <button class="btn btn-ghost btn-sm" id="oreset" type="button">Reset</button>
      </div>
    </div>
    <div class="table-wrap" id="orderTable"></div>
  </div>`;
  bindSampleBanner();
  const upd = () => { pageState.ordQ = $('#oq').value; pageState.ordSt = $('#ost').value; pageState.ordPay = $('#opay').value; pageState.ordMonth = $('#omo').value; pageState.ordSort = $('#osort').value; pageState.ordFrom = $('#ofrom').value; pageState.ordTo = $('#oto').value; drawOrderTable(); };
  $('#oq').oninput = upd; ['#ost', '#opay', '#omo', '#osort', '#ofrom', '#oto'].forEach((s) => ($(s).onchange = upd));
  $('#oreset').onclick = () => { ['ordQ', 'ordSt', 'ordPay', 'ordMonth', 'ordSort', 'ordFrom', 'ordTo'].forEach((k) => delete pageState[k]); route(); };
  drawOrderTable();
}
function drawOrderTable() {
  const list = filteredOrders();
  const tot = list.reduce((a, o) => ({ qty: a.qty + orderQty(o), jml: a.jml + orderTotal(o), paid: a.paid + orderPaid(o), sisa: a.sisa + orderSisa(o) }), { qty: 0, jml: 0, paid: 0, sisa: 0 });
  $('#orderTable').innerHTML = list.length ? `<table class="t">
    <thead><tr><th>SPK / Tanggal</th><th>Nama Customer</th><th>Keterangan</th><th class="r">Qty</th><th class="r">Jumlah</th><th>Status</th><th class="r">Pembayaran</th><th class="r">Sisa</th><th class="r">Aksi</th></tr></thead>
    <tbody>${list.map((o) => { const ps = payStatus(o); return `<tr>
      <td><div class="spk">${esc(o.spk)}</div><div class="sub-t">${fmtDate(o.date)}</div></td>
      <td><b>${esc(o.customer)}</b>${o.phone ? `<div class="sub-t">${esc(o.phone)}</div>` : ''}</td>
      <td style="max-width:260px">${esc(o.note)}<div class="sub-t">${o.items.map((i) => esc(i.name)).join(', ')}</div></td>
      <td class="r num">${orderQty(o).toLocaleString('id-ID')}</td>
      <td class="r num"><b>${rp(orderTotal(o))}</b></td>
      <td><span class="badge st-${o.status}"><i></i>${o.status}</span><div style="margin-top:4px">${dueChip(o)}</div></td>
      <td class="r"><div class="num">${rp(orderPaid(o))}</div><span class="badge pay-${ps}" style="margin-top:4px">${payLabel[ps]}</span></td>
      <td class="r num ${orderSisa(o) > 0 ? 'sisa-due' : 'sisa-zero'}">${orderSisa(o) > 0 ? rp(orderSisa(o)) : 'Lunas'}</td>
      <td><div class="actions">
        <button class="btn btn-sm btn-accent" data-pay="${o.id}" title="Catat pembayaran" ${orderSisa(o) <= 0 ? 'disabled' : ''}>${ic('money')}Bayar</button>
        <button class="btn-icon" data-inv="${o.id}" title="Invoice">${ic('invoice', 'width="16" height="16"')}</button>
        <button class="btn-icon" data-edit="${o.id}" title="Ubah">${ic('edit', 'width="16" height="16"')}</button>
        ${isAdmin() ? `<button class="btn-icon" data-del="${o.id}" title="Hapus">${ic('trash', 'width="16" height="16"')}</button>` : ''}
      </div></td></tr>`; }).join('')}</tbody>
    <tfoot><tr><td colspan="3">${list.length} order</td><td class="r num">${tot.qty.toLocaleString('id-ID')}</td><td class="r num">${rp(tot.jml)}</td><td></td><td class="r num">${rp(tot.paid)}</td><td class="r num">${rp(tot.sisa)}</td><td></td></tr></tfoot>
  </table>` : `<div class="empty"><b>Belum ada order${db.orders.length ? ' yang cocok' : ''}</b>${db.orders.length ? 'Ubah kata kunci atau filter.' : 'Klik "Order baru" untuk membuat SPK pertama.'}</div>`;
  const t = $('#orderTable');
  t.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pay) openPaymentForm(b.dataset.pay);
    if (b.dataset.edit) openOrderForm(b.dataset.edit);
    if (b.dataset.inv) { pageState.invId = b.dataset.inv; location.hash = '#invoice'; }
    if (b.dataset.del) { const o = db.orders.find((x) => x.id === b.dataset.del); if (await confirmBox(`Hapus order <b>${esc(o.spk)}</b> – ${esc(o.customer)}? Riwayat pembayarannya ikut terhapus.`)) { db.orders = db.orders.filter((x) => x.id !== o.id); save(); toast('Order dihapus'); drawOrderTable(); } }
  };
}
function nextSpk() { db.counters.spk = (db.counters.spk || 0) + 1; return `${db.settings.prefix.spk}-${String(db.counters.spk).padStart(4, '0')}`; }
function openOrderForm(id) {
  const ex = id ? db.orders.find((o) => o.id === id) : null;
  const o = ex ? JSON.parse(JSON.stringify(ex)) : { id: uid(), spk: '(otomatis)', date: today(), deadline: addDays(today(), 14), customer: '', phone: '', note: '', items: [{ id: uid(), name: '', qty: 1, price: 0 }], discount: 0, status: 'Antrian', payments: [], pic: '', priority: 'Normal' };
  const itemRow = (it) => `<div class="item-row" data-id="${it.id}"><input class="input" data-k="name" placeholder="Nama produk / jasa" value="${esc(it.name)}" aria-label="Produk"><input class="input num" data-k="qty" type="number" min="0" value="${it.qty}" aria-label="Qty"><input class="input num" data-k="price" inputmode="numeric" placeholder="Harga satuan" value="${it.price ? Number(it.price).toLocaleString('id-ID') : ''}" aria-label="Harga"><div class="tot">${rp(it.qty * it.price)}</div><button class="btn-icon" data-rm title="Hapus baris">${ic('x', 'width="16" height="16"')}</button></div>`;
  const firstPay = !ex ? `<div class="grid-3"><div class="field"><label for="fDp">Bayar di awal (DP)</label><input class="input num" id="fDp" inputmode="numeric" placeholder="0"></div><div class="field"><label for="fDpM">Metode</label><select class="input" id="fDpM">${PAY_METHODS.map((m) => `<option>${m}</option>`).join('')}</select></div><div></div></div>` : '';
  modal({
    title: ex ? `Ubah Order ${o.spk}` : 'Order Baru',
    body: `
      <div class="grid-3">
        <div class="field"><label>No. SPK</label><input class="input" value="${esc(o.spk)}" disabled></div>
        <div class="field"><label for="fDate">Tanggal order</label><input class="input" id="fDate" type="date" value="${o.date}"></div>
        <div class="field"><label for="fDl">Tenggat selesai</label><input class="input" id="fDl" type="date" value="${o.deadline || ''}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="fCust">Nama customer</label><input class="input" id="fCust" value="${esc(o.customer)}" placeholder="Mis. PT Maju Jaya / Panitia Reuni" list="custList"><datalist id="custList">${[...new Set(db.orders.map((x) => x.customer))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label for="fPhone">No. HP / WhatsApp</label><input class="input" id="fPhone" value="${esc(o.phone)}" placeholder="08xx"></div>
      </div>
      <div class="field"><label for="fNote">Keterangan</label><input class="input" id="fNote" value="${esc(o.note)}" placeholder="Mis. kaos sablon DTF depan-belakang, warna navy"></div>
      <div class="field"><label>Rincian produk</label><div class="items-ed" id="items">${o.items.map(itemRow).join('')}</div><div><button class="btn btn-sm btn-ghost" id="addItem" type="button">${ic('plus')}Tambah baris</button></div></div>
      <div class="grid-3">
        <div class="field"><label for="fStatus">Status produksi</label><select class="input" id="fStatus">${STATUSES.map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label for="fPic">PIC produksi</label><input class="input" id="fPic" value="${esc(o.pic || '')}" placeholder="Nama penanggung jawab"></div>
        <div class="field"><label for="fPrio">Prioritas</label><select class="input" id="fPrio">${['Normal', 'Urgent'].map((p) => `<option ${o.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      </div>
      ${firstPay}
      <div class="grid-2"><div class="field"><label for="fDisc">Diskon (Rp)</label><input class="input num" id="fDisc" inputmode="numeric" value="${o.discount ? Number(o.discount).toLocaleString('id-ID') : ''}" placeholder="0"></div><div class="sumbox" id="sumbox"></div></div>`,
    foot: `<button class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary" id="saveOrder">${ex ? 'Simpan perubahan' : 'Simpan order'}</button>`,
    onMount: (m, close) => {
      const readItems = () => $$('.item-row', m).map((r) => ({ id: r.dataset.id, name: $('[data-k=name]', r).value.trim(), qty: num($('[data-k=qty]', r).value), price: num($('[data-k=price]', r).value) }));
      const recalc = () => {
        const items = readItems(); const sub = items.reduce((a, i) => a + i.qty * i.price, 0); const disc = num($('#fDisc', m).value); const total = Math.max(0, sub - disc);
        const paid = ex ? orderPaid(ex) : num(($('#fDp', m) || {}).value || 0);
        $$('.item-row', m).forEach((r, i) => ($('.tot', r).textContent = rp(items[i].qty * items[i].price)));
        $('#sumbox', m).innerHTML = `<div><span>Subtotal (${items.reduce((a, i) => a + i.qty, 0)} pcs)</span><span class="num">${rp(sub)}</span></div><div><span>Diskon</span><span class="num">− ${rp(disc)}</span></div><div class="big"><span>Jumlah</span><span class="num">${rp(total)}</span></div><div><span>${ex ? 'Sudah dibayar' : 'DP'}</span><span class="num">${rp(paid)}</span></div><div><b>Sisa</b><b class="num">${rp(Math.max(0, total - paid))}</b></div>`;
      };
      const fmtMoney = (inp) => { const v = num(inp.value); inp.value = v ? v.toLocaleString('id-ID') : ''; };
      m.addEventListener('input', (e) => { if (e.target.matches('[data-k=price],#fDisc,#fDp')) fmtMoney(e.target); recalc(); });
      $('#items', m).addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { if ($$('.item-row', m).length > 1) e.target.closest('.item-row').remove(); recalc(); } });
      $('#addItem', m).onclick = () => { $('#items', m).insertAdjacentHTML('beforeend', itemRow({ id: uid(), name: '', qty: 1, price: 0 })); $$('.item-row [data-k=name]', m).pop().focus(); };
      recalc();
      $('#saveOrder', m).onclick = () => {
        const items = readItems().filter((i) => i.name || i.price);
        const cust = $('#fCust', m).value.trim();
        if (!cust) { toast('Isi nama customer dulu', true); $('#fCust', m).focus(); return; }
        if (!items.length) { toast('Tambahkan minimal satu produk', true); return; }
        Object.assign(o, { date: $('#fDate', m).value || today(), deadline: $('#fDl', m).value, customer: cust, phone: $('#fPhone', m).value.trim(), note: $('#fNote', m).value.trim(), items, discount: num($('#fDisc', m).value), status: $('#fStatus', m).value, pic: $('#fPic', m).value.trim(), priority: $('#fPrio', m).value });
        if (ex) { Object.assign(ex, o); toast(`Order ${ex.spk} diperbarui`); }
        else {
          o.spk = nextSpk(); o.createdAt = new Date().toISOString();
          const dp = num(($('#fDp', m) || {}).value || 0);
          if (dp > 0) o.payments.push({ id: uid(), date: o.date, amount: Math.min(dp, orderTotal(o)), method: $('#fDpM', m).value, note: dp >= orderTotal(o) ? 'Lunas' : 'DP' });
          db.orders.push(o); toast(`Order ${o.spk} tersimpan`);
        }
        save(); close(); route();
      };
    }
  });
}
function openPaymentForm(id) {
  const o = db.orders.find((x) => x.id === id);
  const sisa = orderSisa(o);
  modal({
    title: `Pembayaran ${o.spk}`, size: 'sm',
    body: `<div class="sumbox"><div><span>${esc(o.customer)}</span></div><div><span>Jumlah</span><b class="num">${rp(orderTotal(o))}</b></div><div><span>Sudah dibayar</span><span class="num">${rp(orderPaid(o))}</span></div><div class="big"><span>Sisa</span><span class="num" style="color:var(--bad)">${rp(sisa)}</span></div></div>
      ${o.payments.length ? `<div class="field"><label>Riwayat pembayaran</label><div class="pay-hist">${o.payments.map((p) => `<div><span class="grow">${fmtDate(p.date)} · ${esc(p.method)}${p.note ? ' · ' + esc(p.note) : ''}</span><b class="num">${rp(p.amount)}</b>${isAdmin() ? `<button class="btn-icon" data-delpay="${p.id}" title="Hapus pembayaran">${ic('trash', 'width="14" height="14"')}</button>` : ''}</div>`).join('')}</div></div>` : ''}
      <div class="grid-2"><div class="field"><label for="pAmt">Nominal</label><input class="input num" id="pAmt" inputmode="numeric" value="${sisa.toLocaleString('id-ID')}"></div><div class="field"><label for="pDate">Tanggal</label><input class="input" id="pDate" type="date" value="${today()}"></div></div>
      <div class="grid-2"><div class="field"><label for="pMet">Metode</label><select class="input" id="pMet">${PAY_METHODS.map((m) => `<option>${m}</option>`).join('')}</select></div><div class="field"><label for="pNote">Catatan</label><input class="input" id="pNote" placeholder="DP / Pelunasan"></div></div>`,
    foot: `<button class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary" id="savePay">Simpan pembayaran</button>`,
    onMount: (m, close) => {
      $('#pAmt', m).oninput = (e) => { const v = num(e.target.value); e.target.value = v ? v.toLocaleString('id-ID') : ''; };
      m.addEventListener('click', async (e) => { const b = e.target.closest('[data-delpay]'); if (!b) return; o.payments = o.payments.filter((p) => p.id !== b.dataset.delpay); save(); close(); toast('Pembayaran dihapus'); route(); });
      $('#savePay', m).onclick = () => {
        const amt = num($('#pAmt', m).value); if (amt <= 0) { toast('Nominal harus lebih dari 0', true); return; }
        if (amt > sisa && sisa > 0) { toast('Nominal melebihi sisa tagihan ' + rp(sisa), true); return; }
        o.payments.push({ id: uid(), date: $('#pDate', m).value || today(), amount: amt, method: $('#pMet', m).value, note: $('#pNote', m).value.trim() || (amt >= sisa ? 'Pelunasan' : 'Cicilan') });
        save(); close(); toast(orderSisa(o) <= 0 ? `${o.spk} lunas` : `Pembayaran ${rp(amt)} tercatat`); route();
      };
    }
  });
}
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
//__EXPORT__

/* =========================================================
   INVOICE
   ========================================================= */
function invoiceList() {
  const P = pageState, q = (P.invQ || '').toLowerCase(), f = P.invPay || '', from = P.invFrom || '', to = P.invTo || '', asc = P.invSort === 'asc';
  return db.orders.filter((o) => (!q || (o.spk + ' ' + o.customer + ' ' + invNo(o)).toLowerCase().includes(q)) && (!f || payStatus(o) === f) && (!from || o.date >= from) && (!to || o.date <= to))
    .sort((a, b) => (asc ? 1 : -1) * (a.date.localeCompare(b.date) || a.spk.localeCompare(b.spk)));
}
function invoicesReport() {
  const list = invoiceList(), P = pageState;
  const meta = repMeta([P.invPay && 'Status: ' + payLabel[P.invPay], (P.invFrom || P.invTo) && `Tanggal: ${P.invFrom ? fmtDate(P.invFrom) : '…'} s/d ${P.invTo ? fmtDate(P.invTo) : '…'}`, P.invQ && 'Cari: "' + P.invQ + '"', 'Urut: tanggal ' + (P.invSort === 'asc' ? 'terlama' : 'terbaru')]);
  const pays = []; list.forEach((o) => o.payments.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((p) => pays.push([invNo(o), o.spk, o.customer, p.date, p.method, p.note || '', +p.amount || 0])));
  return {
    file: `invoice-pembayaran-${today()}`,
    sheets: [
      { name: 'Daftar Invoice', title: 'DAFTAR INVOICE PEMBAYARAN', meta, total: { label: `TOTAL (${list.length} invoice)`, sum: [6, 7, 8] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'No. Invoice', w: 22 }, { h: 'No. SPK', w: 15 }, { h: 'Tanggal', w: 13, t: 'date' }, { h: 'Jatuh Tempo', w: 13, t: 'date' }, { h: 'Nama Customer', w: 26 }, { h: 'Total Tagihan', w: 16, t: 'money' }, { h: 'Sudah Dibayar', w: 16, t: 'money' }, { h: 'Sisa Tagihan', w: 16, t: 'money' }, { h: 'Status Bayar', w: 14, t: 'center', cf: [['Lunas', 'good'], ['Belum Bayar', 'bad'], ['DP / Cicil', 'warn']] }],
        rows: repNo(list.map((o) => [invNo(o), o.spk, o.date, o.deadline || o.date, o.customer, orderTotal(o), orderPaid(o), orderSisa(o), payLabel[payStatus(o)]])) },
      { name: 'Riwayat Pembayaran', title: 'RIWAYAT PEMBAYARAN', meta, total: { label: 'TOTAL', sum: [7] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'No. Invoice', w: 22 }, { h: 'No. SPK', w: 15 }, { h: 'Nama Customer', w: 26 }, { h: 'Tanggal Bayar', w: 14, t: 'date' }, { h: 'Metode', w: 12, t: 'center' }, { h: 'Keterangan', w: 30 }, { h: 'Jumlah', w: 16, t: 'money' }],
        rows: repNo(pays) }
    ]
  };
}
function pageInvoice(el) {
  const list = [...db.orders].sort((a, b) => b.date.localeCompare(a.date));
  if (!pageState.invId || !db.orders.find((o) => o.id === pageState.invId)) pageState.invId = list[0] && list[0].id;
  $('#topActions').innerHTML = pageState.invId ? `${reportMenu()}<button class="btn btn-ghost" id="invPay">${ic('money')}Catat pembayaran</button><button class="btn btn-primary" id="invPrint">${ic('print')}Cetak invoice</button>` : '';
  if (!list.length) { el.innerHTML = `<div class="card empty"><b>Belum ada order</b>Invoice dibuat otomatis dari setiap order. Buat order dulu di Ringkasan Order.</div>`; return; }
  el.innerHTML = `<div class="inv-layout">
    <div class="card"><div class="card-h" style="padding-bottom:12px;display:grid;gap:8px">
      <div class="search">${ic('search')}<input class="input" id="invQ" placeholder="Cari order…" value="${esc(pageState.invQ || '')}"></div>
      <select class="input" id="invPaySel" aria-label="Status bayar"><option value="">Semua status bayar</option>${['DP', 'Belum', 'Lunas'].map((k) => `<option value="${k}" ${pageState.invPay === k ? 'selected' : ''}>${payLabel[k]}</option>`).join('')}</select>
      <select class="input" id="invSort" aria-label="Urutan tanggal"><option value="desc">Tanggal: terbaru dulu</option><option value="asc" ${pageState.invSort === 'asc' ? 'selected' : ''}>Tanggal: terlama dulu</option></select>
      <div class="dr2"><label class="dr">Dari <input class="input" type="date" id="invFrom" value="${esc(pageState.invFrom || '')}"></label><label class="dr">Sampai <input class="input" type="date" id="invTo" value="${esc(pageState.invTo || '')}"></label></div>
      <div class="sub-t" id="invCount" style="display:flex;justify-content:space-between;align-items:center"><span></span><button class="btn btn-ghost btn-sm" id="invReset" type="button">Reset</button></div>
    </div><div class="pick" id="invPick"></div></div>
    <div class="paper-wrap"><div class="paper" id="invPaper"></div></div>
  </div>`;
  const drawPick = () => {
    const fl = invoiceList(); $('#invCount span').textContent = `${fl.length} dari ${db.orders.length} invoice`;
    $('#invPick').innerHTML = fl.map((o) => { const ps = payStatus(o); return `<button data-id="${o.id}" class="${o.id === pageState.invId ? 'on' : ''}"><div class="grow"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o.customer)}</b><span class="sub-t">${esc(o.spk)} · ${fmtDate(o.date)}</span></div><span class="badge pay-${ps}">${payLabel[ps]}</span></button>`; }).join('') || '<div class="empty">Tidak ditemukan</div>';
  };
  const drawPaper = () => { const o = db.orders.find((x) => x.id === pageState.invId); $('#invPaper').innerHTML = invoiceHTML(o); };
  const upd = () => { pageState.invQ = $('#invQ').value; pageState.invPay = $('#invPaySel').value; pageState.invSort = $('#invSort').value; pageState.invFrom = $('#invFrom').value; pageState.invTo = $('#invTo').value; drawPick(); };
  $('#invQ').oninput = upd; ['#invPaySel', '#invSort', '#invFrom', '#invTo'].forEach((x) => ($(x).onchange = upd));
  $('#invReset').onclick = () => { ['invQ', 'invPay', 'invSort', 'invFrom', 'invTo'].forEach((k) => delete pageState[k]); route(); };
  bindReportMenu(invoicesReport);
  $('#invPick').onclick = (e) => { const b = e.target.closest('button[data-id]'); if (!b) return; pageState.invId = b.dataset.id; drawPick(); drawPaper(); };
  drawPick(); drawPaper();
  $('#invPrint').onclick = () => printDoc(invoiceHTML(db.orders.find((x) => x.id === pageState.invId)), 'Invoice ' + db.orders.find((x) => x.id === pageState.invId).spk);
  $('#invPay').onclick = () => { const o = db.orders.find((x) => x.id === pageState.invId); if (orderSisa(o) <= 0) { toast('Order ini sudah lunas'); return; } openPaymentForm(o.id); };
}
function docStrip() { return `<div class="strip"><span style="background:#13254F"></span><span style="background:#F4C20D"></span><span style="background:#C8173F"></span><span style="background:#EC6A0C"></span><span style="background:#0E8A98"></span><span style="background:#CDB27A"></span><span style="background:#3E95D6"></span></div>`; }
function docHead(title, rows) {
  const c = db.settings.company;
  return `<div class="doc-head"><div>${LOGO ? `<img src="${LOGO}" alt="">` : `<h2>${esc(c.name)}</h2>`}<div class="co">${esc(c.address)}<br>Telp/WA ${esc(c.phone)} · ${esc(c.email)}</div></div>
    <div class="doc-title"><h2>${title}</h2><table>${rows.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table></div></div>`;
}
function invoiceHTML(o) {
  const c = db.settings.company; const ps = payStatus(o);
  return `<div class="doc">${docStrip()}
    ${docHead('INVOICE', [['No. Invoice', esc(invNo(o))], ['No. SPK', esc(o.spk)], ['Tanggal', fmtDateLong(o.date)], ['Jatuh tempo', fmtDateLong(o.deadline || o.date)]])}
    <div class="doc-meta has-stamp"><div><h4>Ditagihkan kepada</h4><p><b style="font-size:14px">${esc(o.customer)}</b>${o.phone ? '<br>' + esc(o.phone) : ''}</p></div><div><h4>Keterangan pesanan</h4><p>${esc(o.note) || '-'}</p></div><span class="stamp stamp-${ps.toLowerCase()}">${ps === 'Lunas' ? 'LUNAS' : ps === 'DP' ? 'DP' : 'BELUM BAYAR'}</span></div>
    <table class="items"><thead><tr><th style="width:36px">No</th><th>Produk / Jasa</th><th class="r" style="width:70px">Qty</th><th class="r" style="width:130px">Harga Satuan</th><th class="r" style="width:140px">Total</th></tr></thead>
    <tbody>${o.items.map((it, i) => `<tr><td class="c">${i + 1}</td><td>${esc(it.name)}</td><td class="r">${(+it.qty).toLocaleString('id-ID')}</td><td class="r">${rp(it.price)}</td><td class="r">${rp(it.qty * it.price)}</td></tr>`).join('')}</tbody></table>
    <div class="doc-sum">
      <div style="display:grid;gap:10px">
        <div><h4 style="font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#8C93A8;margin-bottom:6px;font-family:var(--f-body)">Riwayat pembayaran</h4>
        ${o.payments.length ? `<table style="border-collapse:collapse;font-size:12px">${o.payments.map((p) => `<tr><td style="padding:2px 12px 2px 0">${fmtDate(p.date)}</td><td style="padding:2px 12px 2px 0">${esc(p.method)}${p.note ? ' · ' + esc(p.note) : ''}</td><td style="padding:2px 0;text-align:right;font-variant-numeric:tabular-nums">${rp(p.amount)}</td></tr>`).join('')}</table>` : '<span style="color:#5E6782">Belum ada pembayaran</span>'}</div>
        <div class="bank"><b>Pembayaran transfer ke:</b>\n${esc(c.bank)}</div>
      </div>
      <table>
        <tr><td>Subtotal (${orderQty(o).toLocaleString('id-ID')} pcs)</td><td class="r">${rp(orderSubtotal(o))}</td></tr>
        ${+o.discount ? `<tr><td>Diskon</td><td class="r">− ${rp(o.discount)}</td></tr>` : ''}
        <tr class="tot"><td>Jumlah</td><td class="r">${rp(orderTotal(o))}</td></tr>
        <tr><td>Sudah dibayar</td><td class="r">${rp(orderPaid(o))}</td></tr>
        <tr class="sisa"><td>Sisa tagihan</td><td class="r">${rp(orderSisa(o))}</td></tr>
      </table>
    </div>
    <div class="doc-foot"><div style="max-width:380px;color:#5E6782;font-size:11.5px">${esc(c.invoiceNote)}</div><div class="sign">Hormat kami,<div></div><b>${esc(c.signer)}</b><br><span style="color:#5E6782">${esc(c.name)}</span></div></div>
  </div>`;
}
function printDoc(html, title) {
  let root = $('#printRoot'); if (!root) { root = document.createElement('div'); root.id = 'printRoot'; document.body.appendChild(root); }
  root.innerHTML = `<div class="paper">${html}</div>`;
  const old = document.title; document.title = title || old;
  const imgs = $$('img', root); let pending = imgs.filter((i) => !i.complete).length;
  const go = () => { try { window.print(); } catch (e) { toast('Browser ini tidak mengizinkan cetak dari sini. Buka aplikasi dari file index.html.', true); } setTimeout(() => { document.title = old; }, 500); };
  if (!pending) go(); else imgs.forEach((i) => (i.onload = i.onerror = () => { if (--pending === 0) go(); }));
}

/* =========================================================
   ORDER PRODUKSI (KANBAN)
   ========================================================= */
function productionReport(showDone) {
  const list = db.orders.filter((o) => showDone || o.status !== 'Diambil').sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || (b.priority === 'Urgent') - (a.priority === 'Urgent') || (a.deadline || '9').localeCompare(b.deadline || '9'));
  const meta = repMeta([showDone ? 'Termasuk yang sudah diambil' : 'Tidak termasuk status Diambil', 'Urut: tahap produksi, urgent, tenggat']);
  const stages = STATUSES.filter((s) => showDone || s !== 'Diambil').map((s) => { const g = list.filter((o) => o.status === s); return [s, g.length, g.reduce((a, o) => a + orderQty(o), 0)]; });
  return {
    file: `order-produksi-${today()}`,
    sheets: [
      { name: 'Order Produksi', title: 'DAFTAR ORDER PRODUKSI', meta, total: { label: `TOTAL (${list.length} order)`, sum: [5] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'No. SPK', w: 15 }, { h: 'Tgl Order', w: 13, t: 'date' }, { h: 'Nama Customer', w: 24 }, { h: 'Produk', w: 40 }, { h: 'Qty', w: 8, t: 'int' }, { h: 'Status Produksi', w: 15, t: 'center' }, { h: 'Prioritas', w: 11, t: 'center', cf: [['Urgent', 'bad']] }, { h: 'PIC', w: 14 }, { h: 'Tenggat', w: 13, t: 'date' }, { h: 'Status Bayar', w: 14, t: 'center', cf: [['Lunas', 'good'], ['Belum Bayar', 'bad'], ['DP / Cicil', 'warn']] }],
        rows: repNo(list.map((o) => [o.spk, o.date, o.customer, o.items.map((i) => `${i.name} × ${(+i.qty || 0).toLocaleString('id-ID')}`).join('\n'), orderQty(o), o.status, o.priority || 'Normal', o.pic || '', o.deadline || '', payLabel[payStatus(o)]])) },
      { name: 'Ringkasan Tahap', title: 'RINGKASAN PER TAHAP PRODUKSI', meta, total: { label: 'TOTAL', sum: [1, 2] },
        cols: [{ h: 'Tahap Produksi', w: 22 }, { h: 'Jumlah Order', w: 16, t: 'int' }, { h: 'Total Qty', w: 14, t: 'int' }], rows: stages, landscape: false }
    ]
  };
}
function pageProduksi(el) {
  const showDone = !!pageState.prodShowDone;
  $('#topActions').innerHTML = `<label class="switch"><input type="checkbox" id="prodDone" ${showDone ? 'checked' : ''}> Tampilkan yang sudah diambil</label>${reportMenu()}<button class="btn btn-primary" id="prodNew">${ic('plus')}Order baru</button>`;
  $('#prodDone').onchange = (e) => { pageState.prodShowDone = e.target.checked; route(); };
  $('#prodNew').onclick = () => openOrderForm();
  bindReportMenu(() => productionReport(showDone));
  const cols = showDone ? STATUSES : STATUSES.filter((s) => s !== 'Diambil');
  el.innerHTML = `<div class="sub-t">Geser kartu ke kolom lain atau pakai tombol panah untuk memindahkan tahap produksi. Klik "SPK" untuk mencetak surat perintah kerja.</div>
  <div class="kanban" style="grid-template-columns:repeat(${cols.length},minmax(250px,1fr))">${cols.map((s) => {
    const jobs = db.orders.filter((o) => o.status === s).sort((a, b) => (b.priority === 'Urgent') - (a.priority === 'Urgent') || (a.deadline || '9').localeCompare(b.deadline || '9'));
    return `<section class="col" data-col="${s}"><div class="col-h"><span class="badge st-${s}"><i></i>${s}</span><span class="count">${jobs.length}</span></div><div class="col-b">${jobs.map(jobCard).join('') || '<div class="sub-t" style="text-align:center;padding:20px 0">Kosong</div>'}</div></section>`;
  }).join('')}</div>`;
  const kb = $('.kanban', el);
  kb.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const o = db.orders.find((x) => x.id === b.dataset.id); if (!o) return;
    if (b.dataset.mv) { const i = STATUSES.indexOf(o.status) + +b.dataset.mv; if (i >= 0 && i < STATUSES.length) { o.status = STATUSES[i]; save(); toast(`${o.spk} → ${o.status}`); route(); } }
    if (b.dataset.spk) printDoc(spkHTML(o), 'SPK ' + o.spk);
    if (b.dataset.ed) openOrderForm(o.id);
  });
  let dragId = null;
  kb.addEventListener('dragstart', (e) => { const j = e.target.closest('.job'); if (!j) return; dragId = j.dataset.id; j.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (err) { } });
  kb.addEventListener('dragend', (e) => { const j = e.target.closest('.job'); if (j) j.classList.remove('dragging'); $$('.col', kb).forEach((c) => c.classList.remove('drag-over')); });
  $$('.col', kb).forEach((c) => {
    c.addEventListener('dragover', (e) => { e.preventDefault(); c.classList.add('drag-over'); });
    c.addEventListener('dragleave', (e) => { if (!c.contains(e.relatedTarget)) c.classList.remove('drag-over'); });
    c.addEventListener('drop', (e) => { e.preventDefault(); const o = db.orders.find((x) => x.id === dragId); if (o && o.status !== c.dataset.col) { o.status = c.dataset.col; save(); toast(`${o.spk} → ${o.status}`); route(); } });
  });
}
function jobCard(o) {
  const i = STATUSES.indexOf(o.status);
  return `<article class="job" draggable="true" data-id="${o.id}">
    <div class="job-top"><div><div class="spk">${esc(o.spk)}</div><b style="font-size:13.5px">${esc(o.customer)}</b></div>${o.priority === 'Urgent' ? '<span class="prio">Urgent</span>' : ''}</div>
    <ul>${o.items.slice(0, 3).map((it) => `<li>${esc(it.name)} × ${(+it.qty).toLocaleString('id-ID')}</li>`).join('')}${o.items.length > 3 ? `<li>+${o.items.length - 3} lainnya</li>` : ''}</ul>
    <div class="job-foot">${dueChip(o)}<span class="sub-t">${o.pic ? 'PIC ' + esc(o.pic) : ''}</span><div class="grow"></div><span class="badge pay-${payStatus(o)}">${payLabel[payStatus(o)]}</span></div>
    <div class="job-foot">
      <button class="btn-icon" data-mv="-1" data-id="${o.id}" title="Tahap sebelumnya" ${i === 0 ? 'disabled' : ''}>${ic('left', 'width="15" height="15"')}</button>
      <button class="btn-icon" data-mv="1" data-id="${o.id}" title="Tahap berikutnya" ${i === STATUSES.length - 1 ? 'disabled' : ''}>${ic('right', 'width="15" height="15"')}</button>
      <div class="grow"></div>
      <button class="btn btn-sm btn-ghost" data-spk="1" data-id="${o.id}">${ic('print')}SPK</button>
      <button class="btn-icon" data-ed="1" data-id="${o.id}" title="Ubah">${ic('edit', 'width="15" height="15"')}</button>
    </div></article>`;
}
function spkHTML(o) {
  return `<div class="doc">${docStrip()}
    ${docHead('SURAT PERINTAH KERJA', [['No. SPK', esc(o.spk)], ['Tanggal order', fmtDateLong(o.date)], ['Tenggat', `<span style="color:#C8173F">${fmtDateLong(o.deadline)}</span>`], ['Prioritas', esc(o.priority || 'Normal')]])}
    <div class="doc-meta"><div><h4>Customer</h4><p><b style="font-size:14px">${esc(o.customer)}</b>${o.phone ? '<br>' + esc(o.phone) : ''}</p></div><div><h4>PIC Produksi</h4><p><b>${esc(o.pic || '-')}</b></p></div></div>
    <div class="doc-meta" style="grid-template-columns:1fr;margin-top:0"><div><h4>Keterangan / Spesifikasi</h4><p style="font-size:13px">${esc(o.note) || '-'}</p></div></div>
    <table class="items"><thead><tr><th style="width:36px">No</th><th>Produk</th><th class="r" style="width:90px">Qty</th><th style="width:220px">Catatan produksi</th></tr></thead>
    <tbody>${o.items.map((it, i) => `<tr><td class="c">${i + 1}</td><td>${esc(it.name)}</td><td class="r"><b>${(+it.qty).toLocaleString('id-ID')}</b></td><td style="border-left:1px solid #E2E6EF"></td></tr>`).join('')}
    <tr><td></td><td><b>Total</b></td><td class="r"><b>${orderQty(o).toLocaleString('id-ID')} pcs</b></td><td></td></tr></tbody></table>
    <div style="margin-top:20px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;font-size:12px">${STATUSES.slice(0, 5).map((s) => `<div style="border:1px solid #CBD1DE;border-radius:6px;padding:8px"><span class="chk"></span>${s}<div style="color:#8C93A8;margin-top:14px;font-size:10.5px">Tgl / paraf</div></div>`).join('')}</div>
    <div class="doc-foot"><div class="sign">Dibuat oleh,<div></div><b>${esc(me ? me.name : '')}</b></div><div class="sign">Diterima produksi,<div></div><b>${esc(o.pic || '(..................)')}</b></div><div class="sign">QC,<div></div><b>(..................)</b></div></div>
    <div class="note">Dokumen internal produksi — tidak memuat informasi harga.</div>
  </div>`;
}

/* =========================================================
   PENGELUARAN
   ========================================================= */
function pageExpenses(el) {
  const months = [...new Set([today(), ...db.expenses.map((x) => x.date)].map(ym))].sort().reverse();
  const sel = pageState.expMonth !== undefined ? pageState.expMonth : ym(today());
  $('#topActions').innerHTML = `${reportMenu()}<button class="btn btn-primary" id="expNew">${ic('plus')}Catat pengeluaran</button>`;
  const list = db.expenses.filter((x) => (!sel || ym(x.date) === sel) && (!pageState.expCat || x.category === pageState.expCat) && (!pageState.expQ || x.desc.toLowerCase().includes(pageState.expQ.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date));
  const total = list.reduce((a, x) => a + +x.amount, 0);
  const byCat = EXP_CATS.map((c, i) => ({ c, color: CAT_COLOR[i], v: list.filter((x) => x.category === c).reduce((a, x) => a + +x.amount, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const maxCat = Math.max(1, ...byCat.map((x) => x.v));
  const masuk = db.orders.reduce((a, o) => a + o.payments.filter((p) => !sel || ym(p.date) === sel).reduce((s, p) => s + +p.amount, 0), 0);
  el.innerHTML = `${sampleBanner()}
  <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
    <div class="card kpi"><small>Total pengeluaran ${sel ? monthLabel(sel) : 'semua waktu'}</small><b style="color:var(--bad)">${rp(total)}</b><span>${list.length} transaksi</span></div>
    <div class="card kpi"><small>Uang masuk periode sama</small><b style="color:var(--good)">${rp(masuk)}</b><span>Dari pembayaran order</span></div>
    <div class="card kpi"><small>Saldo kas bersih</small><b>${rp(masuk - total)}</b><span>Masuk − keluar</span></div>
  </div>
  <div class="dash-grid">
    <div class="card"><div class="card-h" style="padding-bottom:14px"><div class="toolbar" style="flex:1">
      <div class="search">${ic('search')}<input class="input" id="eq" placeholder="Cari keterangan…" value="${esc(pageState.expQ || '')}"></div>
      <select class="input" id="emo" aria-label="Bulan"><option value="">Semua bulan</option>${months.map((m) => `<option value="${m}" ${sel === m ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
      <select class="input" id="ecat" aria-label="Kategori"><option value="">Semua kategori</option>${EXP_CATS.map((c) => `<option ${pageState.expCat === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
    </div></div>
    <div class="table-wrap">${list.length ? `<table class="t" style="min-width:600px"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Keterangan</th><th>Metode</th><th class="r">Nominal</th><th class="r">Aksi</th></tr></thead><tbody>
      ${list.map((x) => `<tr><td class="num">${fmtDate(x.date)}</td><td><span class="badge" style="background:color-mix(in srgb,${CAT_COLOR[EXP_CATS.indexOf(x.category)] || 'var(--soft)'} 16%,transparent)"><i style="background:${CAT_COLOR[EXP_CATS.indexOf(x.category)] || 'var(--soft)'};border-radius:2px"></i>${esc(x.category)}</span></td><td>${esc(x.desc)}</td><td class="sub-t">${esc(x.method || '')}</td><td class="r num"><b>${rp(x.amount)}</b></td><td><div class="actions"><button class="btn-icon" data-eed="${x.id}" title="Ubah">${ic('edit', 'width="16" height="16"')}</button>${isAdmin() ? `<button class="btn-icon" data-edel="${x.id}" title="Hapus">${ic('trash', 'width="16" height="16"')}</button>` : ''}</div></td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4">Total</td><td class="r num">${rp(total)}</td><td></td></tr></tfoot></table>` : '<div class="empty"><b>Belum ada pengeluaran</b>Catat belanja bahan, gaji, ongkir, dan biaya lain di sini.</div>'}</div></div>
    <div class="card"><div class="card-h"><h3>Per Kategori</h3></div><div class="card-b"><div class="cat-bar">${byCat.length ? byCat.map((x) => `<div class="row"><span>${esc(x.c)}</span><div class="track"><span style="width:${(x.v / maxCat) * 100}%;background:${x.color}"></span></div><b class="num" style="text-align:right">${rpShort(x.v)}</b></div>`).join('') : '<div class="sub-t">Belum ada data.</div>'}</div></div></div>
  </div>`;
  bindSampleBanner();
  $('#emo').onchange = (e) => { pageState.expMonth = e.target.value; route(); };
  $('#ecat').onchange = (e) => { pageState.expCat = e.target.value; route(); };
  $('#eq').onchange = (e) => { pageState.expQ = e.target.value; route(); };
  $('#expNew').onclick = () => openExpenseForm();
  bindReportMenu(() => {
    const meta = repMeta([sel ? 'Bulan: ' + monthLabel(sel) : 'Semua bulan', pageState.expCat && 'Kategori: ' + pageState.expCat, pageState.expQ && 'Cari: "' + pageState.expQ + '"']);
    return { file: `pengeluaran-${sel || 'semua'}`, sheets: [
      { name: 'Pengeluaran', title: 'LAPORAN PENGELUARAN', meta, total: { label: `TOTAL (${list.length} transaksi)`, sum: [5] },
        cols: [{ h: 'No', w: 5, t: 'center' }, { h: 'Tanggal', w: 13, t: 'date' }, { h: 'Kategori', w: 20 }, { h: 'Keterangan', w: 44 }, { h: 'Metode', w: 12, t: 'center' }, { h: 'Nominal', w: 16, t: 'money' }],
        rows: repNo(list.map((x) => [x.date, x.category, x.desc, x.method || '', +x.amount || 0])), landscape: false },
      { name: 'Per Kategori', title: 'PENGELUARAN PER KATEGORI', meta, total: { label: 'TOTAL', sum: [1, 2] },
        cols: [{ h: 'Kategori', w: 24 }, { h: 'Jumlah Transaksi', w: 18, t: 'int' }, { h: 'Total', w: 18, t: 'money' }],
        rows: byCat.map((x) => [x.c, list.filter((y) => y.category === x.c).length, x.v]), landscape: false }
    ] };
  });
  el.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.eed) openExpenseForm(b.dataset.eed);
    if (b.dataset.edel) { const x = db.expenses.find((y) => y.id === b.dataset.edel); if (await confirmBox(`Hapus pengeluaran "${esc(x.desc)}" sebesar ${rp(x.amount)}?`)) { db.expenses = db.expenses.filter((y) => y.id !== x.id); save(); toast('Pengeluaran dihapus'); route(); } }
  };
}
function openExpenseForm(id) {
  const ex = id ? db.expenses.find((x) => x.id === id) : null;
  const x = ex || { date: today(), category: EXP_CATS[0], desc: '', amount: 0, method: 'Transfer' };
  modal({
    title: ex ? 'Ubah Pengeluaran' : 'Catat Pengeluaran', size: 'sm',
    body: `<div class="grid-2"><div class="field"><label for="xDate">Tanggal</label><input class="input" id="xDate" type="date" value="${x.date}"></div><div class="field"><label for="xCat">Kategori</label><select class="input" id="xCat">${EXP_CATS.map((c) => `<option ${x.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
      <div class="field"><label for="xDesc">Keterangan</label><input class="input" id="xDesc" value="${esc(x.desc)}" placeholder="Mis. Beli kain combed 30s 50 kg"></div>
      <div class="grid-2"><div class="field"><label for="xAmt">Nominal</label><input class="input num" id="xAmt" inputmode="numeric" value="${x.amount ? Number(x.amount).toLocaleString('id-ID') : ''}" placeholder="0"></div><div class="field"><label for="xMet">Metode</label><select class="input" id="xMet">${PAY_METHODS.map((m) => `<option ${x.method === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div>`,
    foot: `<button class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary" id="saveExp">Simpan</button>`,
    onMount: (m, close) => {
      $('#xAmt', m).oninput = (e) => { const v = num(e.target.value); e.target.value = v ? v.toLocaleString('id-ID') : ''; };
      $('#saveExp', m).onclick = () => {
        const amount = num($('#xAmt', m).value), desc = $('#xDesc', m).value.trim();
        if (!desc) { toast('Isi keterangan pengeluaran', true); return; } if (amount <= 0) { toast('Nominal harus lebih dari 0', true); return; }
        const data = { date: $('#xDate', m).value || today(), category: $('#xCat', m).value, desc, amount, method: $('#xMet', m).value };
        if (ex) Object.assign(ex, data); else db.expenses.push({ id: uid(), ...data });
        save(); close(); toast('Pengeluaran tersimpan'); route();
      };
    }
  });
}

/* =========================================================
   BACKUP CLOUD (GOOGLE DRIVE)
   ========================================================= */
const G = { token: null, exp: 0, client: null, folderId: null, files: [], loading: false };
const DRIVE = 'https://www.googleapis.com/drive/v3';
function loadGis() {
  return new Promise((res, rej) => {
    if (window.google && google.accounts && google.accounts.oauth2) return res();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('Tidak bisa memuat layanan login Google. Periksa koneksi internet.'));
    document.head.appendChild(s);
  });
}
async function gConnect() {
  const cid = db.settings.gdrive.clientId.trim();
  if (!cid) throw new Error('Isi Google OAuth Client ID terlebih dahulu.');
  if (location.protocol === 'file:') throw new Error('Login Google tidak bisa dari file lokal (file://). Jalankan lewat http://localhost atau hosting — lihat README.');
  await loadGis();
  return new Promise((res, rej) => {
    G.client = google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (r) => { if (r.error) return rej(new Error(r.error_description || r.error)); G.token = r.access_token; G.exp = Date.now() + (r.expires_in - 60) * 1000; res(); },
      error_callback: (e) => rej(new Error(e.message || 'Login Google dibatalkan'))
    });
    G.client.requestAccessToken({ prompt: G.token ? '' : 'consent' });
  });
}
const gReady = () => G.token && Date.now() < G.exp;
async function gFetch(url, opt = {}) {
  if (!gReady()) await gConnect();
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + G.token, ...(opt.headers || {}) } });
  if (r.status === 401) { G.token = null; throw new Error('Sesi Google berakhir. Hubungkan ulang.'); }
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).error.message; } catch (e) { } throw new Error('Google Drive: ' + m); }
  return r;
}
async function gFolder() {
  if (G.folderId) return G.folderId;
  const name = db.settings.gdrive.folderName.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const r = await (await gFetch(`${DRIVE}/files?q=${q}&fields=files(id,name)&spaces=drive`)).json();
  if (r.files && r.files.length) return (G.folderId = r.files[0].id);
  const c = await (await gFetch(`${DRIVE}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: db.settings.gdrive.folderName, mimeType: 'application/vnd.google-apps.folder' }) })).json();
  return (G.folderId = c.id);
}
async function gList() {
  const fid = await gFolder();
  const q = encodeURIComponent(`'${fid}' in parents and trashed=false`);
  const r = await (await gFetch(`${DRIVE}/files?q=${q}&orderBy=createdTime desc&fields=files(id,name,size,createdTime)&pageSize=50`)).json();
  G.files = r.files || [];
}
async function gUpload() {
  const fid = await gFolder();
  const stamp = new Date(); const name = `backup-pembukuan-${today()}_${String(stamp.getHours()).padStart(2, '0')}${String(stamp.getMinutes()).padStart(2, '0')}.json`;
  const boundary = 'ums' + uid();
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [fid], mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(exportPayload())}\r\n--${boundary}--`;
  await gFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
  db.settings.gdrive.lastBackup = new Date().toISOString(); save();
  return name;
}
function exportPayload() { return { app: 'pembukuan-souvenir', exportedAt: new Date().toISOString(), data: db }; }
function validBackup(obj) { const d = obj && obj.data ? obj.data : obj; return d && Array.isArray(d.orders) && Array.isArray(d.expenses) && d.settings ? sanitizeDB(d) : null; }
async function restoreFrom(obj, label) {
  const d = validBackup(obj); if (!d) { toast('File bukan backup aplikasi ini', true); return; }
  if (!(await confirmBox(`Pulihkan data dari <b>${esc(label)}</b>? Data saat ini (${db.orders.length} order, ${db.expenses.length} pengeluaran) akan diganti dengan isi backup (${d.orders.length} order, ${d.expenses.length} pengeluaran).`, 'Pulihkan', false))) return;
  const keepG = db.settings.gdrive; db = d; db.settings.gdrive = { ...keepG, ...(d.settings.gdrive || {}), clientId: keepG.clientId || (d.settings.gdrive || {}).clientId || '' };
  forceStamp = true; save();
  toast('Data berhasil dipulihkan'); renderShell(); route();
}
function pageBackup(el) {
  const g = db.settings.gdrive; const conn = gReady();
  el.innerHTML = `
  <div class="dash-grid">
    <div class="card"><div class="card-h"><h3>Google Drive</h3><div class="grow"></div><span class="conn ${conn ? 'on' : ''}"><i></i>${conn ? 'Terhubung' : 'Belum terhubung'}</span></div>
      <div class="card-b" style="display:grid;gap:14px">
        <div class="grid-2"><div class="field"><label for="gCid">Google OAuth Client ID</label><input class="input mono" id="gCid" value="${esc(g.clientId)}" placeholder="xxxxxxxx.apps.googleusercontent.com"></div><div class="field"><label for="gFolder">Nama folder di Drive</label><input class="input" id="gFolder" value="${esc(g.folderName)}"></div></div>
        <div class="toolbar"><button class="btn btn-ghost" id="gSave">Simpan pengaturan</button><button class="btn btn-primary" id="gConn">${ic('cloud')}${conn ? 'Muat ulang daftar' : 'Hubungkan Google Drive'}</button><button class="btn btn-accent" id="gUp" ${conn ? '' : 'disabled'}>${ic('up')}Backup sekarang</button></div>
        <div class="sub-t">Backup terakhir ke Drive: <b>${g.lastBackup ? new Date(g.lastBackup).toLocaleString('id-ID') : 'belum pernah'}</b>. Aplikasi hanya bisa melihat file yang dibuatnya sendiri (izin <span class="mono">drive.file</span>).</div>
        <div id="gList">${conn ? driveListHTML() : ''}</div>
      </div></div>
    <div class="card"><div class="card-h"><h3>Backup lokal</h3></div><div class="card-b" style="display:grid;gap:12px">
      <p class="muted mt0">Simpan salinan data sebagai file JSON di komputer, atau pulihkan dari file backup (termasuk file yang diunduh dari Drive).</p>
      <button class="btn btn-primary" id="lDown">${ic('down')}Unduh file backup</button>
      <label class="btn btn-ghost" for="lFile" style="cursor:pointer">${ic('file')}Pulihkan dari file…</label><input type="file" id="lFile" accept=".json,application/json" hidden>
      <div class="sub-t">Data tersimpan: ${db.orders.length} order · ${db.expenses.length} pengeluaran</div>
    </div></div>
  </div>
  <div class="card"><div class="card-h"><h3>Cara membuat Client ID (sekali saja)</h3></div><div class="card-b"><ol class="steps">
    <li>Buka <b>console.cloud.google.com</b>, buat project baru (mis. "Pembukuan Souvenir").</li>
    <li>Menu <b>APIs &amp; Services → Library</b>, cari <b>Google Drive API</b>, klik <b>Enable</b>.</li>
    <li>Menu <b>OAuth consent screen</b>: pilih <i>External</i>, isi nama aplikasi & email, lalu tambahkan email Anda di <b>Test users</b>.</li>
    <li>Menu <b>Credentials → Create credentials → OAuth client ID</b>, tipe <b>Web application</b>.</li>
    <li>Di <b>Authorized JavaScript origins</b> isi alamat aplikasi ini: <code>${esc(location.origin && location.origin !== 'null' ? location.origin : 'http://localhost:8080')}</code></li>
    <li>Salin <b>Client ID</b> ke kolom di atas, klik <b>Simpan pengaturan</b>, lalu <b>Hubungkan Google Drive</b>.</li>
  </ol></div></div>`;
  el.prepend(syncCardEl());
  $('#gSave').onclick = () => { g.clientId = $('#gCid').value.trim(); g.folderName = $('#gFolder').value.trim() || 'Backup Pembukuan Souvenir'; G.folderId = null; save(); toast('Pengaturan Drive disimpan'); };
  $('#gConn').onclick = async () => {
    g.clientId = $('#gCid').value.trim(); g.folderName = $('#gFolder').value.trim() || g.folderName; save();
    const b = $('#gConn'); b.disabled = true; b.textContent = 'Menghubungkan…';
    try { await gConnect(); await gList(); toast('Google Drive terhubung'); } catch (e) { toast(e.message, true); }
    if (current === 'backup') route();
  };
  $('#gUp').onclick = async () => { const b = $('#gUp'); b.disabled = true; b.textContent = 'Mengunggah…'; try { const n = await gUpload(); await gList(); toast('Backup tersimpan: ' + n); } catch (e) { toast(e.message, true); } if (current === 'backup') route(); };
  $('#lDown').onclick = () => { downloadFile(`backup-pembukuan-${today()}.json`, JSON.stringify(exportPayload(), null, 1), 'application/json'); toast('File backup diunduh'); };
  $('#lFile').onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { restoreFrom(JSON.parse(rd.result), f.name); } catch (err) { toast('File tidak bisa dibaca: ' + err.message, true); } }; rd.readAsText(f); e.target.value = ''; };
  const gl = $('#gList');
  gl.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const f = G.files.find((x) => x.id === b.dataset.id); if (!f) return;
    try {
      if (b.dataset.act === 'restore') { const obj = await (await gFetch(`${DRIVE}/files/${f.id}?alt=media`)).json(); await restoreFrom(obj, f.name); }
      if (b.dataset.act === 'del' && (await confirmBox(`Hapus backup <b>${esc(f.name)}</b> dari Google Drive?`))) { await gFetch(`${DRIVE}/files/${f.id}`, { method: 'DELETE' }); await gList(); toast('Backup dihapus dari Drive'); route(); }
    } catch (err) { toast(err.message, true); }
  };
}
function driveListHTML() {
  if (!G.files.length) return '<div class="empty" style="padding:20px"><b>Belum ada backup di Drive</b>Klik "Backup sekarang" untuk membuat yang pertama.</div>';
  return `<div class="list">${G.files.map((f) => `<div class="list-row"><div class="grow"><b>${esc(f.name)}</b><span class="sub-t">${new Date(f.createdTime).toLocaleString('id-ID')} · ${(f.size / 1024).toFixed(1)} KB</span></div><button class="btn btn-sm btn-ghost" data-act="restore" data-id="${f.id}">Pulihkan</button><button class="btn-icon" data-act="del" data-id="${f.id}" title="Hapus">${ic('trash', 'width="15" height="15"')}</button></div>`).join('')}</div>`;
}

/* =========================================================
   PENGATURAN
   ========================================================= */
function pageSettings(el) {
  const tab = pageState.setTab || 'company';
  const c = db.settings.company, L = db.settings.login;
  const tabs = [['company', 'Profil & Invoice'], ['login', 'Halaman Login'], ['system', 'Sistem']];
  let body = '';
  if (tab === 'company') body = `
    <div class="grid-2"><div class="field"><label for="sName">Nama usaha</label><input class="input" id="sName" value="${esc(c.name)}"></div><div class="field"><label for="sTag">Slogan</label><input class="input" id="sTag" value="${esc(c.tagline)}"></div></div>
    <div class="field"><label for="sAddr">Alamat</label><input class="input" id="sAddr" value="${esc(c.address)}"></div>
    <div class="grid-2"><div class="field"><label for="sPhone">Telepon / WA</label><input class="input" id="sPhone" value="${esc(c.phone)}"></div><div class="field"><label for="sMail">Email</label><input class="input" id="sMail" value="${esc(c.email)}"></div></div>
    <div class="field"><label for="sBank">Rekening pembayaran (tampil di invoice)</label><textarea class="input" id="sBank" rows="3">${esc(c.bank)}</textarea></div>
    <div class="field"><label for="sNote">Catatan kaki invoice</label><textarea class="input" id="sNote" rows="3">${esc(c.invoiceNote)}</textarea></div>
    <div class="grid-3"><div class="field"><label for="sSigner">Penanda tangan invoice</label><input class="input" id="sSigner" value="${esc(c.signer)}"></div><div class="field"><label for="sPSpk">Awalan No. SPK</label><input class="input" id="sPSpk" value="${esc(db.settings.prefix.spk)}"></div><div class="field"><label for="sPInv">Awalan No. Invoice</label><input class="input" id="sPInv" value="${esc(db.settings.prefix.invoice)}"></div></div>
    <div class="field" style="max-width:260px"><label for="sDue">Tandai "segera" bila tenggat ≤ (hari)</label><input class="input" id="sDue" type="number" min="0" value="${db.settings.dueSoonDays}"></div>
    <div><button class="btn btn-primary" id="saveCo">Simpan profil</button></div>`;
  if (tab === 'login') body = `
    <div class="grid-2"><div class="field"><label for="lTitle">Judul form login</label><input class="input" id="lTitle" value="${esc(L.title)}"></div><div class="field"><label for="lSub">Subjudul</label><input class="input" id="lSub" value="${esc(L.subtitle)}"></div></div>
    <div class="grid-2"><div class="field"><label for="lHero">Judul panel kiri</label><input class="input" id="lHero" value="${esc(L.heroTitle)}"></div><div class="field"><label for="lHeroT">Teks panel kiri</label><input class="input" id="lHeroT" value="${esc(L.heroText)}"></div></div>
    <div class="toolbar"><button class="btn btn-primary" id="saveLogin">Simpan</button><button class="btn btn-ghost" id="previewLogin">${ic('eye')}Lihat halaman login</button></div>`;
  if (tab === 'system') body = `
    <p class="muted mt0">Data utama tersimpan di cloud (Supabase) dan disalin ke browser ini untuk kerja offline. Tetap lakukan backup berkala ke Google Drive atau file.</p>
    <div class="toolbar"><button class="btn btn-ghost" id="loadSample">Isi data contoh</button><button class="btn btn-danger" id="resetAll">${ic('trash')}Kosongkan semua order & pengeluaran</button></div>
    <p class="sub-t">Versi data: ${db.meta.version} · Diperbarui: ${db.meta.updatedAt ? new Date(db.meta.updatedAt).toLocaleString('id-ID') : '-'}</p>`;
  el.innerHTML = `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="card"><div class="card-b" style="display:grid;gap:14px">${body}</div></div>`;
  $('.tabs', el).onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { pageState.setTab = b.dataset.tab; route(); } };
  const on = (s, f) => { const n = $(s, el); if (n) n.onclick = f; };
  on('#saveCo', () => { Object.assign(c, { name: $('#sName').value.trim() || c.name, tagline: $('#sTag').value.trim(), address: $('#sAddr').value.trim(), phone: $('#sPhone').value.trim(), email: $('#sMail').value.trim(), bank: $('#sBank').value, invoiceNote: $('#sNote').value, signer: $('#sSigner').value.trim() }); db.settings.prefix.spk = $('#sPSpk').value.trim() || 'SPK'; db.settings.prefix.invoice = $('#sPInv').value.trim() || 'INV'; db.settings.dueSoonDays = Math.max(0, +$('#sDue').value || 0); save(); toast('Profil disimpan'); renderShell(); route(); });
  on('#saveLogin', () => { Object.assign(L, { title: $('#lTitle').value.trim(), subtitle: $('#lSub').value.trim(), heroTitle: $('#lHero').value.trim(), heroText: $('#lHeroT').value.trim() }); save(); cacheBrand(); toast('Halaman login disimpan'); });
  on('#previewLogin', () => { const keep = me; me = null; renderLogin(); const back = document.createElement('button'); back.className = 'btn btn-accent'; back.textContent = '← Kembali ke pengaturan'; back.style.cssText = 'position:fixed;top:calc(16px + env(safe-area-inset-top,0px));right:max(16px,env(safe-area-inset-right,0px));z-index:10'; back.onclick = () => { me = keep; renderShell(); route(); }; document.getElementById('root').appendChild(back); });
  on('#loadSample', async () => { if (await confirmBox('Tambahkan order & pengeluaran contoh ke data saat ini?', 'Tambahkan', false)) { seedSample(db); db.meta.sample = true; save(); toast('Data contoh ditambahkan'); route(); } });
  on('#resetAll', async () => { if (await confirmBox('Hapus <b>semua</b> order dan pengeluaran? Tindakan ini tidak bisa dibatalkan kecuali Anda punya backup.', 'Kosongkan')) { db.orders = []; db.expenses = []; db.counters.spk = 0; db.meta.sample = false; save(); toast('Data dikosongkan'); route(); } });
}
//__SYNC__

/* =========================================================
   BOOT
   ========================================================= */
async function boot() {
  applyTheme();
  if (!load()) { db = await freshDB(false); save(); }
  if (syncOn()) { me = meFrom(SC.email); renderShell(); route(); syncNow(); } else renderLogin();
  window.addEventListener('hashchange', route);
}
window.__UMS__ = { get db() { return db; }, get me() { return me; }, logout, orderTotal, orderPaid, orderSisa, payStatus, syncNow, syncOn, pendingCount, save, get sync() { return SS; } };
boot();
})();
