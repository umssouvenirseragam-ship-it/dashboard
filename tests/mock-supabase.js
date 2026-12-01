// Supabase TIRUAN (subset Auth + PostgREST) untuk tes. Bukan server asli.
const http = require('http');
exports.EMAIL = 'toko@example.com'; exports.PASS = 'sandi-benar';
exports.start = function start(port) {
  const st = { rows: new Map(), down: false, refreshOk: true, logoutCalls: 0, last: 0, TOK: 'tok-' + Math.random() };
  const ts = () => { st.last = Math.max(st.last + 1, Date.now()); return new Date(st.last).toISOString(); };
  st.live = () => [...st.rows.values()].filter((x) => !x.deleted);
  st.server = http.createServer((q, r) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (st.down) { q.socket.destroy(); return; }
    if (q.method === 'OPTIONS') { r.writeHead(204, cors); return r.end(); }
    let body = ''; q.on('data', (d) => (body += d)); q.on('end', () => {
      const u = new URL(q.url, 'http://x'), send = (c, o) => { r.writeHead(c, { ...cors, 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
      if (!q.headers.apikey) return send(401, { message: 'No API key' });
      if (u.pathname === '/auth/v1/logout') { st.logoutCalls++; r.writeHead(204, cors); return r.end(); }
      if (u.pathname === '/auth/v1/token') {
        const b = JSON.parse(body || '{}');
        if (u.searchParams.get('grant_type') === 'password') return (b.email === exports.EMAIL && b.password === exports.PASS) ? send(200, { access_token: st.TOK, refresh_token: 'ref', expires_in: 3600 }) : send(400, { error: 'invalid_grant' });
        return (st.refreshOk && b.refresh_token === 'ref') ? send(200, { access_token: st.TOK, refresh_token: 'ref', expires_in: 3600 }) : send(400, { error: 'invalid_grant' });
      }
      if (u.pathname === '/rest/v1/ums_records') {
        if (q.headers.authorization !== 'Bearer ' + st.TOK) return send(401, { message: 'JWT invalid' });
        if (q.method === 'GET') {
          const gt = (u.searchParams.get('updated_at') || '').replace(/^gt\./, ''), lim = +u.searchParams.get('limit') || 1000;
          return send(200, [...st.rows.values()].filter((x) => !gt || x.updated_at > gt).sort((a, b) => (a.updated_at < b.updated_at ? -1 : 1)).slice(0, lim));
        }
        if (q.method === 'POST') { JSON.parse(body).forEach((x) => st.rows.set(x.collection + ':' + x.id, { collection: x.collection, id: x.id, data: x.data, deleted: !!x.deleted, updated_at: ts() })); r.writeHead(201, cors); return r.end(); }
      }
      send(404, { message: 'not found' });
    });
  }).listen(port);
  return st;
};
// Sajikan index.html dengan konfigurasi Supabase diarahkan ke server tiruan (url+key tertanam, email kosong)
exports.serveApp = function serveApp(port, mockUrl) {
  const fs = require('fs'), path = require('path');
  return http.createServer((q, r) => {
    const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8').replace(/window\.__SBCFG__=\{[^;]*\};/, `window.__SBCFG__=${JSON.stringify({ url: mockUrl, key: 'anon-key', email: '' })};`);
    r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html);
  }).listen(port);
};
