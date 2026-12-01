/* =========================================================
   EKSPOR EXCEL (.xlsx asli, tanpa library) + CETAK LAPORAN
   Satu "laporan" = { file, sheets:[sheet] }, sheet =
   { name, title, meta:[teks], cols:[{h,w,t,cf}], rows:[[nilai]], total:{label,sum:[indeks kolom]} }
   t: text | center | int | money | date(ISO yyyy-mm-dd); cf: [[teks, 'good'|'bad'|'warn']] = pewarnaan bersyarat.
   ========================================================= */
const XL = (() => {
  const enc = new TextEncoder();
  const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {   // ZIP tanpa kompresi (method 0), cukup untuk .xlsx
    const parts = [], central = []; let off = 0; const d = new Date();
    const dt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach((f) => {
      const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + data.length;
    });
    const csz = central.reduce((a, p) => a + p.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const X = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  const serial = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000) + 25569; };

  /* ---- gaya (indeks cellXfs) ---- */
  const S = { company: 1, title: 2, meta: 3, head: 4, totLabel: 15, totInt: 16, totMoney: 17 };
  const body = (type, zebra) => 5 + (zebra ? 5 : 0) + ['text', 'int', 'money', 'date', 'center'].indexOf(type === 'text' || !type ? 'text' : type);
  function stylesXml() {
    const bd = (c) => `<left style="thin"><color rgb="FF${c}"/></left><right style="thin"><color rgb="FF${c}"/></right><top style="thin"><color rgb="FF${c}"/></top><bottom style="thin"><color rgb="FF${c}"/></bottom><diagonal/>`;
    const xf = (num, font, fill, border, al) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${al}/></xf>`;
    const txt = 'vertical="top" wrapText="1"', num = 'vertical="top"', ctr = 'horizontal="center" vertical="top" wrapText="1"';
    let xfs = xf(0, 0, 0, 0, 'vertical="center"') + xf(0, 1, 0, 0, 'vertical="center"') + xf(0, 2, 0, 0, 'vertical="center"') + xf(0, 3, 0, 0, 'vertical="center"')
      + xf(0, 4, 2, 1, 'horizontal="center" vertical="center" wrapText="1"');
    [0, 1].forEach((z) => { const f = z ? 3 : 0; xfs += xf(0, 0, f, 1, txt) + xf(3, 0, f, 1, num) + xf(164, 0, f, 1, num) + xf(165, 0, f, 1, 'horizontal="center" vertical="top"') + xf(0, 0, f, 1, ctr); });
    xfs += xf(0, 5, 4, 2, 'vertical="center"') + xf(3, 5, 4, 2, 'vertical="center"') + xf(164, 5, 4, 2, 'vertical="center"');
    const dxf = (font, fill) => `<dxf><font><b/><color rgb="FF${font}"/></font><fill><patternFill><bgColor rgb="FF${fill}"/></patternFill></fill></dxf>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;Rp &quot;#,##0"/><numFmt numFmtId="165" formatCode="dd\\ mmm\\ yyyy"/></numFmts>`
      + `<fonts count="6"><font><sz val="10"/><color rgb="FF1B2336"/><name val="Arial"/></font><font><b/><sz val="16"/><color rgb="FF13254F"/><name val="Arial"/></font>`
      + `<font><b/><sz val="12"/><color rgb="FF1B2336"/><name val="Arial"/></font><font><i/><sz val="9"/><color rgb="FF5E6782"/><name val="Arial"/></font>`
      + `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF13254F"/><name val="Arial"/></font></fonts>`
      + `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>`
      + `<fill><patternFill patternType="solid"><fgColor rgb="FF13254F"/><bgColor indexed="64"/></patternFill></fill>`
      + `<fill><patternFill patternType="solid"><fgColor rgb="FFF3F5FA"/><bgColor indexed="64"/></patternFill></fill>`
      + `<fill><patternFill patternType="solid"><fgColor rgb="FFE8ECF5"/><bgColor indexed="64"/></patternFill></fill></fills>`
      + `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border>${bd('CBD1DE')}</border>`
      + `<border><left style="thin"><color rgb="FFCBD1DE"/></left><right style="thin"><color rgb="FFCBD1DE"/></right><top style="medium"><color rgb="FF13254F"/></top><bottom style="thin"><color rgb="FF13254F"/></bottom><diagonal/></border></borders>`
      + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="18">${xfs}</cellXfs>`
      + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>`
      + `<dxfs count="3">${dxf('0E7A4B', 'DDF3E8')}${dxf('C8173F', 'FBE3E8')}${dxf('9A5B00', 'FFF0CC')}</dxfs></styleSheet>`;
  }

  function sheetXml(sh, idx) {
    const n = sh.cols.length, last = col(n - 1), rows = [];
    const cell = (c, r, s, v, kind) => {
      const ref = col(c) + r;
      if (kind === 'f') return `<c r="${ref}" s="${s}"><f>${v.f}</f><v>${v.v}</v></c>`;
      if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${s}"/>`;
      if (kind === 'n') return `<c r="${ref}" s="${s}"><v>${+v || 0}</v></c>`;
      return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    };
    const row = (r, cells, ht) => rows.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`);
    let r = 1; const merges = [];
    row(r, cell(0, r, S.company, db.settings.company.name), 26); merges.push(`A${r}:${last}${r}`); r++;
    row(r, cell(0, r, S.title, sh.title), 20); merges.push(`A${r}:${last}${r}`); r++;
    (sh.meta || []).forEach((m) => { row(r, cell(0, r, S.meta, m), 14); merges.push(`A${r}:${last}${r}`); r++; });
    r++;
    const H = r; row(H, sh.cols.map((c, i) => cell(i, H, S.head, c.h)).join(''), 30); r++;
    const first = r;
    sh.rows.forEach((vals, ri) => {
      row(r, sh.cols.map((c, i) => {
        const t = c.t || 'text', s = body(t, ri % 2 === 1), v = vals[i];
        if (t === 'int' || t === 'money') return cell(i, r, s, v, 'n');
        if (t === 'date') return v ? `<c r="${col(i) + r}" s="${s}"><v>${serial(v)}</v></c>` : cell(i, r, s, '');
        return cell(i, r, s, v);
      }).join('')); r++;
    });
    const lastData = r - 1; let totalRow = 0;
    if (sh.total && sh.rows.length) {
      totalRow = r;
      row(r, sh.cols.map((c, i) => {
        if (i === 0) return cell(i, r, S.totLabel, sh.total.label);
        if ((sh.total.sum || []).includes(i)) return cell(i, r, c.t === 'money' ? S.totMoney : S.totInt, { f: `SUBTOTAL(109,${col(i)}${first}:${col(i)}${lastData})`, v: sh.rows.reduce((a, x) => a + (+x[i] || 0), 0) }, 'f');
        return cell(i, r, S.totLabel, '');
      }).join(''), 20); r++;
    }
    const cf = []; let pr = 1;
    sh.cols.forEach((c, i) => { if (c.cf && sh.rows.length) cf.push(`<conditionalFormatting sqref="${col(i)}${first}:${col(i)}${lastData}">${c.cf.map(([txt, k]) => `<cfRule type="cellIs" dxfId="${['good', 'bad', 'warn'].indexOf(k)}" priority="${pr++}" operator="equal"><formula>"${X(txt)}"</formula></cfRule>`).join('')}</conditionalFormatting>`); });
    const widths = sh.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 14}" customWidth="1"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${r - 1}"/>`
      + `<sheetViews><sheetView workbookViewId="0" showGridLines="0"${idx === 0 ? ' tabSelected="1"' : ''}><pane ySplit="${H}" topLeftCell="A${H + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${H + 1}" sqref="A${H + 1}"/></sheetView></sheetViews>`
      + `<sheetFormatPr defaultRowHeight="15"/><cols>${widths}</cols><sheetData>${rows.join('')}</sheetData>`
      + (sh.rows.length ? `<autoFilter ref="A${H}:${last}${lastData}"/>` : '')
      + `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>${cf.join('')}`
      + `<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>`
      + `<pageSetup paperSize="9" orientation="${sh.landscape === false ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/>`
      + `<headerFooter><oddFooter>&amp;L&amp;8${X(db.settings.company.name)}&amp;R&amp;8Hal. &amp;P dari &amp;N</oddFooter></headerFooter></worksheet>`;
  }
  function build(rep) {
    const sheets = rep.sheets.map((sh, i) => sheetXml(sh, i));
    const headRow = (sh) => 1 + 1 + (sh.meta || []).length + 1 + 1;
    const nm = (s) => X(s.name.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31));
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${rep.sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(rep.sheets[0].title)}</dc:title><dc:creator>${X(db.settings.company.name)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${rep.sheets.map((s, i) => `<sheet name="${nm(s)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${rep.sheets.map((s, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${nm(s)}'!$${headRow(s)}:$${headRow(s)}</definedName>`).join('')}</definedNames></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rep.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${rep.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: stylesXml() },
      ...sheets.map((x, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: x }))
    ];
    return zip(files);
  }
  return { build };
})();

/* ---- helper laporan (dipakai semua halaman) ---- */
const nowStamp = () => { const d = new Date(); return `${fmtDateLong(today())} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const repMeta = (parts) => [(parts.filter(Boolean).join('  ·  ') || 'Semua data'), 'Dicetak: ' + nowStamp()];
const repNo = (rows) => rows.map((r, i) => [i + 1, ...r]);
function exportXlsx(rep) {
  try { downloadFile(rep.file + '.xlsx', XL.build(rep), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast('File Excel diunduh'); }
  catch (e) { console.error(e); toast('Gagal membuat file Excel', true); }
}
function reportHTML(rep) {
  const cellV = (c, v) => c.t === 'int' ? (+v || 0).toLocaleString('id-ID') : c.t === 'money' ? rp(v) : c.t === 'date' ? fmtDate(v) : esc(v).replace(/\n/g, '<br>');
  const cls = (c) => (c.t === 'int' || c.t === 'money' ? 'r num' : c.t === 'center' || c.t === 'date' ? 'c' : '');
  return rep.sheets.map((sh, si) => `<div class="rpt" ${si ? 'style="break-before:page"' : ''}>
    <h2>${esc(db.settings.company.name)}</h2><h3>${esc(sh.title)}</h3>${(sh.meta || []).map((m) => `<div class="rm">${esc(m)}</div>`).join('')}
    <table><thead><tr>${sh.cols.map((c) => `<th class="${cls(c)}">${esc(c.h)}</th>`).join('')}</tr></thead>
    <tbody>${sh.rows.map((r) => `<tr>${sh.cols.map((c, i) => `<td class="${cls(c)}">${cellV(c, r[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${sh.cols.length}" class="c">Tidak ada data</td></tr>`}</tbody>
    ${sh.total && sh.rows.length ? `<tfoot><tr>${sh.cols.map((c, i) => i === 0 ? `<td>${esc(sh.total.label)}</td>` : (sh.total.sum || []).includes(i) ? `<td class="r num">${cellV(c, sh.rows.reduce((a, x) => a + (+x[i] || 0), 0))}</td>` : '<td></td>').join('')}</tr></tfoot>` : ''}</table></div>`).join('');
}
function printReport(rep) { printDoc(reportHTML(rep), rep.sheets[0].title); }
/* menu tombol "Laporan Excel" (Ekspor .xlsx / Cetak) di bilah atas */
function reportMenu() {
  return `<details class="menu" id="repMenu"><summary class="btn btn-ghost">${ic('down')}Excel / Cetak<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></summary>
    <div class="menu-pop"><button data-rep="xlsx">${ic('down', 'width="16" height="16"')}Ekspor ke Excel (.xlsx)</button><button data-rep="print">${ic('print', 'width="16" height="16"')}Cetak laporan</button></div></details>`;
}
function bindReportMenu(getRep) {
  const m = $('#repMenu'); if (!m) return;
  m.onclick = (e) => { const b = e.target.closest('button[data-rep]'); if (!b) return; m.open = false; const rep = getRep(); if (b.dataset.rep === 'xlsx') exportXlsx(rep); else printReport(rep); };
}
if (!window.__repMenuClose) { window.__repMenuClose = true; document.addEventListener('click', (e) => { const m = document.getElementById('repMenu'); if (m && m.open && !m.contains(e.target)) m.open = false; }); }
