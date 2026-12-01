/* =========================================================
   SINKRONISASI SUPABASE (disisipkan ke app.js oleh build.py)
   - Tabel generik public.ums_records (lihat supabase/schema.sql), akses lewat REST + Supabase Auth
   - Per-record "terakhir ubah menang" (_m = waktu ubah di perangkat), penghapusan lewat tombstone
   - Pemicu: setelah save() (debounce), tiap 30 dtk, saat tab aktif lagi, saat online
   ========================================================= */
const CFG_KEY = 'ums_sync_cfg', SNAP_KEY = 'ums_sync_snap', TOMB_KEY = 'ums_sync_tomb';
const TABLE = '/rest/v1/ums_records';
const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
let SC = jget(CFG_KEY, null);           // {url,key,email,refresh,access,exp,cursor}
let SNAP = jget(SNAP_KEY, {});          // key -> {s: hash saat di-stempel, y: hash saat tersinkron}
let TOMB = jget(TOMB_KEY, {});          // key -> waktu hapus (menunggu dikirim)
[SNAP, TOMB].forEach((o) => Object.keys(o).forEach((k) => { if (k.startsWith('users:')) delete o[k]; }));   // sisa versi lama
const SS = { state: SC && SC.refresh ? 'idle' : 'off', msg: '', last: '', busy: false, again: false, timer: null, pendingRender: false };
const PRESET = (window.__SBCFG__ && window.__SBCFG__.url && window.__SBCFG__.key) ? window.__SBCFG__ : null;  // dari supabase/config.json saat build (tanpa sandi)
const syncOn = () => !!(SC && SC.url && SC.refresh);   // true = sudah masuk (punya sesi Supabase)
const KNOWN = ['orders', 'expenses', 'settings', 'counters'];
const nowISO = () => new Date().toISOString();
const hashOf = (o) => JSON.stringify(o, (k, v) => (k === '_m' ? undefined : v));
function persist() { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); if (me) cacheBrand(); } catch (e) { toast('Gagal menyimpan ke browser: ' + e.message, true); } }
function saveSnap() { jset(SNAP_KEY, SNAP); jset(TOMB_KEY, TOMB); }

function recs() {
  const m = new Map();
  ['orders', 'expenses'].forEach((c) => (db[c] || []).forEach((o) => m.set(c + ':' + o.id, { c, id: o.id, o })));
  m.set('settings:main', { c: 'settings', id: 'main', o: db.settings });
  m.set('counters:main', { c: 'counters', id: 'main', o: db.counters });
  return m;
}
/* dipanggil dari save(): beri cap waktu ubah pada record yang berubah + catat penghapusan */
function syncTrack(forceAll) {
  if (!syncOn()) return;
  const t = nowISO(), cur = recs();
  cur.forEach((r, k) => {
    const h = hashOf(r.o), s = SNAP[k] || (SNAP[k] = { s: null, y: null });
    if (forceAll || s.s !== h) { r.o._m = t; s.s = h; }
    else if (!r.o._m) r.o._m = db.meta.createdAt || t;
    if (TOMB[k]) delete TOMB[k];
  });
  Object.keys(SNAP).forEach((k) => { if (!cur.has(k)) { delete SNAP[k]; if (!k.endsWith(':main')) TOMB[k] = t; } });
  saveSnap();
}
const dirtyKeys = () => { const out = []; recs().forEach((r, k) => { const s = SNAP[k]; if (!s || s.y !== hashOf(r.o)) out.push(k); }); return out; };
const pendingCount = () => (syncOn() ? dirtyKeys().length + Object.keys(TOMB).length : 0);

/* ---------- HTTP ---------- */
class SyncErr extends Error { constructor(m, kind) { super(m); this.kind = kind; } }
async function sbFetch(path, opt = {}, needAuth = true) {
  if (needAuth) await ensureToken();
  const h = { apikey: SC.key, ...(opt.headers || {}) };
  if (needAuth) h.Authorization = 'Bearer ' + SC.access;
  let r;
  try { r = await fetch(SC.url + path, { ...opt, headers: h }); } catch (e) { throw new SyncErr('Tidak ada koneksi ke Supabase', 'offline'); }
  if (!r.ok) {
    let j = {}; try { j = await r.json(); } catch (e) { }
    const msg = j.message || j.msg || j.error_description || j.error || ('HTTP ' + r.status);
    if (r.status === 401) throw new SyncErr('Sesi berakhir, silakan masuk lagi', 'session');
    if (r.status === 403) throw new SyncErr('Akses ditolak (' + msg + '). Pastikan SQL skema sudah dijalankan dan akun ini terdaftar.', 'auth');
    if (r.status === 404 || j.code === 'PGRST205' || j.code === '42P01') throw new SyncErr('Tabel ums_records belum dibuat. Jalankan SQL skema di Supabase.', 'schema');
    throw new SyncErr(msg, 'http');
  }
  return r;
}
async function authGrant(grant, body) {
  let r;
  try { r = await fetch(SC.url + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: SC.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw new SyncErr('Tidak ada koneksi ke Supabase', 'offline'); }
  const j = await r.json().catch(() => ({}));
  if (r.status >= 500) throw new SyncErr('Supabase sedang bermasalah (HTTP ' + r.status + '). Coba lagi nanti.', 'http');
  if (!r.ok || !j.access_token) throw new SyncErr(grant === 'password' ? 'Email atau kata sandi salah' : 'Sesi berakhir, silakan masuk lagi', grant === 'password' ? 'auth' : 'session');
  SC.access = j.access_token; SC.refresh = j.refresh_token || SC.refresh; SC.exp = Date.now() + (j.expires_in || 3600) * 1000; jset(CFG_KEY, SC);
}
async function ensureToken() {
  if (SC.access && SC.exp > Date.now() + 60000) return;
  if (!SC.refresh) throw new SyncErr('Sesi berakhir, silakan masuk lagi', 'session');
  await authGrant('refresh_token', { refresh_token: SC.refresh });
}
async function pullRows(cursor) {
  const rows = []; let cur = cursor;
  for (let i = 0; i < 200; i++) {
    const q = `?select=collection,id,data,deleted,updated_at&order=updated_at.asc&limit=1000${cur ? '&updated_at=gt.' + encodeURIComponent(cur) : ''}`;
    const part = await (await sbFetch(TABLE + q)).json();
    rows.push(...part);
    if (part.length < 1000) break;
    cur = part[part.length - 1].updated_at;
  }
  return rows;
}
async function pushRows(rows) {
  for (let i = 0; i < rows.length; i += 200) {
    await sbFetch(TABLE + '?on_conflict=collection,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 200)) });
  }
}

/* ---------- gabung data ---------- */
function applyRows(rows) {
  let changed = false; const cur = recs();
  const setSnap = (k, o) => { const h = hashOf(o); SNAP[k] = { s: h, y: h }; };
  for (const row of rows) {
    if (!KNOWN.includes(row.collection)) continue;                      // mis. 'users' dari versi lama
    const k = row.collection + ':' + row.id, loc = cur.get(k), rm = (row.data && row.data._m) || row.updated_at || '';
    if (row.deleted) {
      if (loc && !k.endsWith(':main')) {
        if ((loc.o._m || '') <= rm) { db[row.collection] = db[row.collection].filter((x) => x.id !== row.id); delete SNAP[k]; changed = true; }
        else (SNAP[k] || (SNAP[k] = { s: null, y: null })).y = null;   // lokal lebih baru: kirim ulang
      } else if (TOMB[k]) delete TOMB[k];
      continue;
    }
    const d = row.data || {};
    if (TOMB[k] && TOMB[k] > rm) continue;                             // penghapusan lokal lebih baru
    delete TOMB[k];
    if (!loc) { db[row.collection].push(d); setSnap(k, d); changed = true; continue; }
    if (k === 'counters:main') {                                        // penghitung SPK: ambil yang terbesar
      const mx = Math.max(+loc.o.spk || 0, +d.spk || 0);
      if (mx !== (+d.spk || 0)) { loc.o.spk = mx; (SNAP[k] || (SNAP[k] = { s: null, y: null })).y = null; }
      else if ((+loc.o.spk || 0) !== mx || (d._m || '') > (loc.o._m || '')) { Object.assign(loc.o, d); setSnap(k, loc.o); changed = true; }
      continue;
    }
    const lm = loc.o._m || '';
    if (rm > lm && hashOf(d) !== hashOf(loc.o)) {
      if (k.endsWith(':main')) { Object.keys(loc.o).forEach((x) => delete loc.o[x]); Object.assign(loc.o, d); }
      else { const arr = db[row.collection]; arr[arr.findIndex((x) => x.id === row.id)] = d; }
      setSnap(k, d); changed = true;
    } else if (rm < lm) (SNAP[k] || (SNAP[k] = { s: null, y: null })).y = null;
    else if (hashOf(d) === hashOf(loc.o)) setSnap(k, loc.o);
  }
  return changed;
}
function fixCounters() {
  const mx = Math.max(0, ...db.orders.map((o) => +String(o.spk).split('-').pop() || 0));
  if ((+db.counters.spk || 0) < mx) { db.counters.spk = mx; db.counters._m = nowISO(); (SNAP['counters:main'] || (SNAP['counters:main'] = { s: null, y: null })).y = null; }
  const seen = {}; let dup = false; db.orders.forEach((o) => { if (seen[o.spk]) dup = true; seen[o.spk] = 1; });
  if (dup && !SS.dupWarned) { SS.dupWarned = true; toast('Ada No. SPK ganda (order dibuat bersamaan di 2 perangkat). Periksa di Ringkasan Order.', true); }
}
function buildPush(only) {
  const rows = [], mark = {}, cur = recs();
  (only || dirtyKeys()).forEach((k) => { const r = cur.get(k); if (!r) return; if (!r.o._m) r.o._m = nowISO(); rows.push({ collection: r.c, id: r.id, data: r.o, deleted: false }); mark[k] = hashOf(r.o); });
  const tk = Object.keys(TOMB).map((k) => { const [c, ...id] = k.split(':'); rows.push({ collection: c, id: id.join(':'), data: { _m: TOMB[k] }, deleted: true }); return k; });
  return { rows, mark, tk };
}
async function doPush(only) {
  const { rows, mark, tk } = buildPush(only);
  if (!rows.length) return 0;
  await pushRows(rows);
  Object.keys(mark).forEach((k) => { (SNAP[k] || (SNAP[k] = { s: mark[k], y: null })).y = mark[k]; });
  tk.forEach((k) => delete TOMB[k]); persist(); saveSnap();
  return rows.length;
}

/* ---------- siklus sinkronisasi ---------- */
function setState(state, msg) { SS.state = state; SS.msg = msg || ''; if (state === 'ok') SS.last = nowISO(); renderChip(); const c = $('#syncCard'); if (c && current === 'backup') c.replaceWith(syncCardEl()); }
async function syncNow(manual) {
  if (!syncOn()) return;
  if (SS.busy) { SS.again = true; return; }
  SS.busy = true; setState('syncing');
  try {
    syncTrack();
    const rows = await pullRows(SC.cursor);
    let changed = applyRows(rows);
    fixCounters();
    if (rows.length) SC.cursor = rows[rows.length - 1].updated_at;
    const n = await doPush();
    jset(CFG_KEY, SC); if (changed || n) persist(); saveSnap();
    if (changed) afterRemoteChange();
    setState('ok');
    if (manual) toast(changed ? 'Data terbaru dari cloud diterapkan' : 'Sudah tersinkron');
  } catch (e) {
    if (e.kind === 'session') { SS.busy = false; forceLogin('Sesi berakhir. Silakan masuk lagi.'); return; }
    setState(e.kind || 'error', e.message);
    if (manual) toast(e.message, true);
  }
  SS.busy = false;
  if (SS.again) { SS.again = false; syncSoon(800); }
}
function syncSoon(ms = 1500) { if (!syncOn()) return; clearTimeout(SS.timer); SS.timer = setTimeout(() => syncNow(), ms); }
function afterRemoteChange() {
  if (!me) return;
  const ae = document.activeElement;
  if ($('.modal-bg') || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $('#content') && $('#content').contains(ae))) { SS.pendingRender = true; return; }
  SS.pendingRender = false; renderShell(); route();
}
setInterval(() => { if (!syncOn() || document.hidden) return; if (SS.pendingRender) afterRemoteChange(); syncNow(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
window.addEventListener('online', () => syncNow());

/* ---------- koneksi pertama ---------- */
function countOf(rows, c) { return rows.filter((r) => r.collection === c && !r.deleted).length; }
function chooseMode(rows) {
  return new Promise((resolve) => {
    let done = false;
    const rc = `${countOf(rows, 'orders')} order · ${countOf(rows, 'expenses')} pengeluaran`;
    const lc = `${db.orders.length} order · ${db.expenses.length} pengeluaran${db.meta.sample ? ' (mungkin masih data contoh)' : ''}`;
    modal({
      title: 'Cloud sudah berisi data', size: 'sm',
      body: `<p class="mt0">Pilih data mana yang dipakai.</p><div class="sub-t">☁️ Cloud: <b>${rc}</b></div><div class="sub-t">💻 Perangkat ini: <b>${lc}</b></div>
      <div style="display:grid;gap:8px;margin-top:14px"><button class="btn btn-primary" data-m="cloud">Pakai data cloud (ganti data perangkat ini)</button><button class="btn btn-ghost" data-m="merge">Gabungkan keduanya</button><button class="btn btn-danger" data-m="local">Pakai data perangkat ini (ganti isi cloud)</button></div>`,
      foot: '<button class="btn btn-ghost" data-close>Batal</button>',
      onMount: (m, close) => {
        m.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { done = true; close(); resolve(b.dataset.m); }));
        const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); if (!done) resolve(null); } }); obs.observe(document.body, { childList: true });
      }
    });
  });
}
async function firstSync() {
  const rows = await pullRows(null);
  const live = rows.filter((r) => !r.deleted && KNOWN.includes(r.collection));
  const localEmpty = !db.orders.length && !db.expenses.length;
  let mode = live.length ? (localEmpty ? 'cloud' : await chooseMode(live)) : 'local';
  if (!mode) return false;
  const t = nowISO();
  if (mode === 'cloud') {
    const keep = db.meta; const nd = { meta: keep, settings: db.settings, counters: db.counters, orders: [], expenses: [] };
    db = nd; SNAP = {}; TOMB = {}; applyRows(live); db.meta.sample = false; fixCounters();
  } else if (mode === 'merge') {
    syncTrack(); applyRows(rows); fixCounters();
  } else {                                                   // local: timpa cloud
    syncTrack(true);
    const have = recs(); const del = live.filter((r) => !have.has(r.collection + ':' + r.id) && r.id !== 'main');
    del.forEach((r) => { TOMB[r.collection + ':' + r.id] = t; });
  }
  if (rows.length) SC.cursor = rows[rows.length - 1].updated_at;
  await doPush(mode === 'cloud' ? [] : undefined);
  jset(CFG_KEY, SC); persist(); saveSnap();
  return true;
}
async function sbLogin(f) {
  const url = String((PRESET && PRESET.url) || (SC && SC.url) || f.url || '').trim().replace(/\/+$/, '');
  const key = String((PRESET && PRESET.key) || (SC && SC.key) || f.key || '').trim();
  const email = String(f.email || '').trim();
  if (!/^https?:\/\/.+/.test(url)) throw new SyncErr('Alamat proyek Supabase tidak valid (contoh: https://abcd.supabase.co)', 'input');
  if (!key) throw new SyncErr('Kunci anon / publishable Supabase belum diisi', 'input');
  if (!email || !f.password) throw new SyncErr('Isi email dan kata sandi', 'input');
  const prev = SC;
  SC = { url, key, email, refresh: '', access: '', exp: 0, cursor: null };
  const rollback = () => { SC = prev; if (prev) jset(CFG_KEY, prev); else localStorage.removeItem(CFG_KEY); };
  try {
    await authGrant('password', { email, password: f.password });
    const ok = await firstSync();
    if (!ok) { rollback(); return false; }
  } catch (e) { rollback(); throw e; }
  setState('ok'); return true;
}
/* keluar: kirim sisa perubahan, hapus salinan data di perangkat ini + sesi Supabase */
async function logout() {
  if (syncOn() && pendingCount() > 0) {
    try { await syncNow(); } catch (e) { }
    if (pendingCount() > 0 && !(await confirmBox(`Ada ${pendingCount()} perubahan yang belum terkirim ke cloud (mungkin sedang offline). Jika keluar, perubahan itu hilang. Tetap keluar?`, 'Tetap keluar'))) return;
  }
  const token = SC && SC.access, url = SC && SC.url, key = SC && SC.key;
  if (token && url) { try { fetch(url + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + token } }).catch(() => { }); } catch (e) { } }
  await wipeLocal();
  me = null; renderLogin();
}
async function wipeLocal() {
  clearTimeout(SS.timer);
  [DB_KEY, SNAP_KEY, TOMB_KEY].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { } });
  SNAP = {}; TOMB = {};
  if (SC) { SC = { url: SC.url, key: SC.key, email: SC.email, refresh: '', access: '', exp: 0, cursor: null }; jset(CFG_KEY, SC); }
  SS.state = 'off'; SS.msg = ''; SS.last = '';
  db = await freshDB(false);
}
/* sesi habis/dicabut: kembali ke halaman login, data lokal dipertahankan (bisa ada perubahan belum terkirim) */
function forceLogin(msg) {
  if (SC) { SC = { ...SC, refresh: '', access: '', exp: 0 }; jset(CFG_KEY, SC); }
  SS.state = 'off'; me = null; renderLogin(msg);
}

/* ---------- UI ---------- */
function chipText() {
  const tm = SS.last ? new Date(SS.last).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  return { idle: 'Sinkron…', syncing: 'Menyinkronkan…', ok: 'Tersinkron ' + tm, offline: 'Offline — ' + pendingCount() + ' perubahan menunggu', auth: 'Akses ditolak', schema: 'Tabel belum dibuat', error: 'Gagal sinkron', http: 'Gagal sinkron' }[SS.state] || '';
}
function renderChip() {
  const el = $('#syncChip'); if (!el) return;
  if (!syncOn()) { el.hidden = true; return; }
  el.hidden = false; el.className = 'conn sync-chip ' + (SS.state === 'ok' ? 'on' : SS.state === 'syncing' || SS.state === 'idle' ? 'busy' : 'bad'); el.title = SS.msg || ''; el.innerHTML = '<i></i>' + esc(chipText());
}
function syncChipHTML() { return '<button class="conn sync-chip" id="syncChip" hidden type="button"></button>'; }
function bindChip() { const el = $('#syncChip'); if (!el) return; el.onclick = () => syncNow(true); renderChip(); }
function syncCardEl() {
  const d = document.createElement('div'); d.id = 'syncCard'; d.className = 'card';
  d.innerHTML = `<div class="card-h"><h3>Sinkronisasi cloud (Supabase)</h3><div class="grow"></div><span class="conn ${SS.state === 'ok' ? 'on' : ''}"><i></i>${esc(chipText())}</span></div>
  <div class="card-b" style="display:grid;gap:14px">
    <div class="sub-t">Masuk sebagai <b>${esc(SC ? SC.email : '')}</b> · ${esc(SC ? SC.url : '')}${SS.msg ? ` · <span style="color:var(--crimson)">${esc(SS.msg)}</span>` : ''}</div>
    <div class="toolbar"><button class="btn btn-primary" id="sbNow">${ic('cloud')}Sinkronkan sekarang</button></div>
    <div class="sub-t">Data disimpan di cloud dan dimuat otomatis di komputer/browser mana pun setelah masuk dengan email &amp; kata sandi. Perubahan dikirim otomatis (±1,5 dtk), dicek tiap 30 detik dan saat tab dibuka lagi; saat offline tetap bisa bekerja. Tombol <b>Keluar</b> menghapus salinan data dari perangkat ini.</div>
    <details><summary style="cursor:pointer;font-weight:700">Menyiapkan Supabase &amp; menambah pengguna</summary><ol class="steps" style="margin-top:10px">
      <li><b>SQL Editor</b> → tempel SQL di bawah → <b>Run</b> (sekali saja).</li>
      <li><b>Authentication → Users → Add user</b>: buat akun (email + sandi, centang auto-confirm) untuk setiap orang yang boleh masuk. Menonaktifkan akses = hapus akun di sini. Semua akun punya akses penuh.</li></ol>
      <pre class="sql" id="sbSql">${esc(window.__SQL__ || '')}</pre><button class="btn btn-sm btn-ghost" id="sbCopy">Salin SQL</button></details>
  </div>`;
  d.querySelector('#sbNow').onclick = () => syncNow(true);
  d.querySelector('#sbCopy').onclick = () => { try { navigator.clipboard.writeText(window.__SQL__ || ''); toast('SQL disalin'); } catch (e) { toast('Salin manual dari kotak SQL', true); } };
  return d;
}
