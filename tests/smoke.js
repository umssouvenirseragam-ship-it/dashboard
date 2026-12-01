// Uji asap: login Supabase (server tiruan), buka semua halaman, buat order + bayar, pengeluaran, cek tidak ada error JS.
// Jalankan: node tests/smoke.js  (butuh Playwright + Chromium)
const { chromium } = require('playwright');
const path = require('path');
const { start, serveApp, EMAIL, PASS } = require('./mock-supabase');
(async () => {
  const sb = start(8098), srv = serveApp(8099, 'http://localhost:8098');
  const shots = process.argv[2];
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|net::|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto('http://localhost:8099/');
  await p.waitForSelector('#loginForm');
  if (shots) await p.screenshot({ path: shots + '/login.png' });
  await p.fill('#lgEmail', EMAIL); await p.fill('#lgPass', 'salah'); await p.click('button[type=submit]');
  await p.waitForSelector('.login-err'); console.log('wrong pass rejected');
  await p.fill('#lgEmail', EMAIL); await p.fill('#lgPass', PASS); await p.click('button[type=submit]');
  await p.waitForSelector('.kpis'); console.log('login ok');
  // data contoh (database baru kosong)
  await p.evaluate(() => location.hash = 'pengaturan'); await p.waitForTimeout(150);
  await p.click('[data-tab=system]'); await p.click('#loadSample'); await p.click('[data-ok]'); await p.waitForTimeout(300);
  const tabs = await p.$$eval('[data-tab]', a => a.map(x => x.dataset.tab)); console.log('settings tabs', tabs.join(','));
  if (tabs.includes('users')) throw new Error('tab pengguna masih ada');
  await p.evaluate(() => location.hash = 'dashboard'); await p.waitForTimeout(150);
  for (const pg of ['dashboard', 'orders', 'invoice', 'produksi', 'pengeluaran', 'backup', 'pengaturan']) {
    await p.evaluate(h => location.hash = h, pg); await p.waitForTimeout(250);
    if (shots) await p.screenshot({ path: `${shots}/${pg}.png`, fullPage: true });
    console.log('page', pg, (await p.textContent('#pageTitle')));
  }
  // order baru
  await p.evaluate(() => location.hash = 'orders'); await p.waitForTimeout(200);
  const before = await p.evaluate(() => window.__UMS__.db.orders.length);
  await p.click('#btnNewOrder'); await p.fill('#fCust', 'Uji Customer');
  await p.fill('.item-row [data-k=name]', 'Kaos Uji'); await p.fill('.item-row [data-k=qty]', '10'); await p.fill('.item-row [data-k=price]', '50000');
  await p.fill('#fDp', '200000');
  if (shots) await p.screenshot({ path: shots + '/order-form.png' });
  await p.click('#saveOrder'); await p.waitForTimeout(200);
  const o = await p.evaluate(() => { const U = window.__UMS__; const o = U.db.orders.find(x => x.customer === 'Uji Customer'); return { n: U.db.orders.length, total: U.orderTotal(o), paid: U.orderPaid(o), sisa: U.orderSisa(o), st: U.payStatus(o), id: o.id }; });
  console.log('order created', before, '->', o.n, o);
  if (o.total !== 500000 || o.paid !== 200000 || o.sisa !== 300000 || o.st !== 'DP') throw new Error('hitungan order salah');
  await p.fill('#oq', 'Uji Customer'); await p.waitForTimeout(100);
  await p.click(`[data-pay="${o.id}"]`); await p.click('#savePay'); await p.waitForTimeout(200);
  const st = await p.evaluate(id => window.__UMS__.payStatus(window.__UMS__.db.orders.find(x => x.id === id)), o.id);
  console.log('after pelunasan:', st); if (st !== 'Lunas') throw new Error('pelunasan gagal');
  // invoice
  await p.click(`[data-inv="${o.id}"]`); await p.waitForTimeout(200);
  const inv = await p.textContent('#invPaper'); if (!inv.includes('Uji Customer') || !inv.includes('LUNAS')) throw new Error('invoice salah');
  console.log('invoice ok');
  // produksi move
  await p.evaluate(() => location.hash = 'produksi'); await p.waitForTimeout(200);
  await p.click(`.job[data-id="${o.id}"] [data-mv="1"]`); await p.waitForTimeout(150);
  console.log('status now', await p.evaluate(id => window.__UMS__.db.orders.find(x => x.id === id).status, o.id));
  // pengeluaran
  await p.evaluate(() => location.hash = 'pengeluaran'); await p.waitForTimeout(200);
  await p.click('#expNew'); await p.fill('#xDesc', 'Uji beli tinta'); await p.fill('#xAmt', '125000'); await p.click('#saveExp'); await p.waitForTimeout(150);
  console.log('expense added', await p.evaluate(() => window.__UMS__.db.expenses.some(x => x.desc === 'Uji beli tinta' && x.amount === 125000)));
  // keluar -> login lagi
  await p.click('#btnOut'); await p.waitForSelector('#loginForm');
  const cleared = await p.evaluate(() => JSON.parse(localStorage.getItem('ums_db_v1') || '{"orders":[]}').orders.length === 0); console.log('local data cleared on logout', cleared); if (!cleared) throw new Error('data lokal tidak terhapus saat keluar');
  await p.fill('#lgPass', PASS); await p.click('button[type=submit]'); await p.waitForSelector('.kpis');
  const back = await p.evaluate(() => window.__UMS__.db.orders.some(x => x.customer === 'Uji Customer')); console.log('data back from cloud after login', back); if (!back) throw new Error('data tidak kembali dari cloud');
  const navs = await p.$$eval('[data-nav]', a => a.map(x => x.dataset.nav)); console.log('nav', navs.join(','));
  // mobile + dark
  await p.setViewportSize({ width: 390, height: 844 }); await p.emulateMedia({ colorScheme: 'dark' });
  await p.evaluate(() => location.hash = 'orders'); await p.waitForTimeout(250);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log('mobile overflow px', ov);
  if (shots) { await p.screenshot({ path: shots + '/mobile-dark-orders.png' }); await p.evaluate(() => location.hash = 'dashboard'); await p.waitForTimeout(250); await p.screenshot({ path: shots + '/mobile-dark-dash.png', fullPage: true }); }
  console.log('JS errors:', errs.length ? errs : 'none');
  await b.close(); srv.close(); sb.server.close(); if (errs.length || ov > 0) process.exit(1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
