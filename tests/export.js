// Uji ekspor Excel (.xlsx), filter/sortir tanggal & status bayar. Jalankan: node tests/export.js [outDir]
// File hasil divalidasi oleh tests/check_xlsx.py (openpyxl) bila tersedia.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { start, serveApp, EMAIL, PASS } = require('./mock-supabase');
(async () => {
  const out = process.argv[2] || fs.mkdtempSync(path.join(require('os').tmpdir(), 'xl-')); fs.mkdirSync(out, { recursive: true });
  const sb = start(8098), srv = serveApp(8099, 'http://localhost:8098');
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|net::|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto('http://localhost:8099/'); await p.fill('#lgEmail', EMAIL); await p.fill('#lgPass', PASS); await p.click('button[type=submit]'); await p.waitForSelector('.kpis');
  await p.evaluate(() => location.hash = 'pengaturan'); await p.waitForTimeout(150);
  await p.click('[data-tab=system]'); await p.click('#loadSample'); await p.click('[data-ok]'); await p.waitForTimeout(300);
  const ok = (c, m) => { if (!c) throw new Error('GAGAL: ' + m); console.log('ok', m); };
  const dl = async (page, name) => { await p.evaluate(h => location.hash = h, page); await p.waitForTimeout(250); await p.click('#repMenu summary'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#repMenu [data-rep=xlsx]')]); const f = path.join(out, name + '.xlsx'); await d.saveAs(f); console.log('unduh', d.suggestedFilename()); return f; };
  const names = (list) => list; const files = {};
  // --- ringkasan order: sortir tanggal + rentang
  await p.evaluate(() => location.hash = 'orders'); await p.waitForTimeout(250);
  const dates = async () => p.$$eval('#orderTable tbody tr .sub-t:first-of-type', a => a.map(x => x.parentElement.querySelector('.sub-t').textContent));
  const ordDates = () => p.evaluate(() => { const U = window.__UMS__; return U.db.orders.length; });
  const iso = async () => p.evaluate(() => [...document.querySelectorAll('#orderTable tbody tr')].length);
  const n0 = await iso();
  await p.selectOption('#osort', 'asc'); await p.waitForTimeout(100);
  const firstAsc = await p.textContent('#orderTable tbody tr:first-child .spk'); await p.selectOption('#osort', 'desc'); await p.waitForTimeout(100);
  const firstDesc = await p.textContent('#orderTable tbody tr:first-child .spk');
  ok(firstAsc !== firstDesc, 'sortir tanggal order terlama/terbaru berbeda');
  files.orders = await dl('orders', 'orders');
  const mid = await p.evaluate(() => { const o = window.__UMS__.db.orders.map(x => x.date).sort(); return o[Math.floor(o.length / 2)]; });
  await p.fill('#ofrom', mid); await p.dispatchEvent('#ofrom', 'change'); await p.waitForTimeout(100);
  const n1 = await iso(); ok(n1 > 0 && n1 < n0, `rentang tanggal menyaring (${n0} -> ${n1})`);
  files.ordersFiltered = await dl('orders', 'orders-filtered');
  // --- invoice: filter status bayar
  await p.evaluate(() => location.hash = 'invoice'); await p.waitForTimeout(250);
  const cnt = async () => p.$$eval('#invPick button[data-id]', a => a.length);
  const all = await cnt();
  const per = {}; for (const k of ['DP', 'Belum', 'Lunas']) { await p.selectOption('#invPaySel', k); await p.waitForTimeout(100); per[k] = await cnt(); const bad = await p.$$eval('#invPick .badge', a => a.map(x => x.textContent)); const lab = { DP: 'DP / Cicil', Belum: 'Belum Bayar', Lunas: 'Lunas' }[k]; ok(bad.every(x => x === lab), `filter ${k}: ${per[k]} invoice, semua berlabel ${lab}`); }
  ok(per.DP + per.Belum + per.Lunas === all, 'jumlah per status = total invoice');
  await p.selectOption('#invPaySel', 'DP'); await p.selectOption('#invSort', 'asc'); await p.waitForTimeout(100);
  files.invoices = await dl('invoice', 'invoices-dp');
  await p.selectOption('#invPaySel', ''); await p.waitForTimeout(100);
  files.invoicesAll = await dl('invoice', 'invoices-all');
  files.prod = await dl('produksi', 'produksi');
  await p.evaluate(() => location.hash = 'pengeluaran'); await p.waitForTimeout(200); await p.selectOption('#emo', ''); await p.waitForTimeout(200);
  files.exp = await dl('pengeluaran', 'pengeluaran');
  // cetak laporan: root cetak berisi tabel
  await p.evaluate(() => { window.print = () => { window.__printed = document.getElementById('printRoot').innerHTML; }; });
  await p.click('#repMenu summary'); await p.click('#repMenu [data-rep=print]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => /class="rpt"/.test(window.__printed || '') && /<table>/.test(window.__printed)), 'cetak laporan menyusun tabel');
  // mobile
  await p.setViewportSize({ width: 390, height: 844 });
  for (const h of ['orders', 'invoice', 'produksi', 'pengeluaran']) { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(200); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log('mobile overflow', h, ov); if (ov > 0) errs.push('overflow ' + h); }
  console.log('JS errors:', errs.length ? errs : 'none');
  await b.close(); srv.close(); sb.server.close();
  const chk = cp.spawnSync('python3', [path.join(__dirname, 'check_xlsx.py'), out], { stdio: 'inherit' });
  if (errs.length || chk.status) process.exit(1);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
