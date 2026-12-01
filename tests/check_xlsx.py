#!/usr/bin/env python3
"""Validasi struktur file .xlsx hasil ekspor (butuh openpyxl). Pemakaian: python3 tests/check_xlsx.py <folder>"""
import sys, glob, os
try: import openpyxl
except ImportError: print("openpyxl tidak ada: validasi isi dilewati"); sys.exit(0)
bad = 0
for f in sorted(glob.glob(os.path.join(sys.argv[1], "*.xlsx"))):
    wb = openpyxl.load_workbook(f); wbv = openpyxl.load_workbook(f, data_only=True)
    for ws in wb:
        hdr = next((r for r in range(1, 12) if ws.cell(r, 1).fill.fgColor.rgb in ("FF13254F", "0013254F")), None)
        last = max(r for r in range(1, ws.max_row + 1) if ws.cell(r, 1).value is not None)
        err = []
        if hdr is None: err.append("header tidak ditemukan")
        elif ws.freeze_panes != f"A{hdr+1}": err.append(f"freeze {ws.freeze_panes}")
        if hdr and ws.auto_filter.ref is None and ws.max_row > hdr + 1: err.append("tanpa autofilter")
        if ws.page_setup.fitToWidth != 1: err.append("fitToWidth")
        # total (rumus SUBTOTAL) harus sama dengan jumlah sel data, dan formula harus menunjuk kolom angka
        tr = last if str(ws.cell(last, 1).value).startswith("TOTAL") else None
        if tr and hdr:
            for c in range(2, ws.max_column + 1):
                v = ws.cell(tr, c).value
                if isinstance(v, str) and v.startswith("=SUBTOTAL"):
                    s = sum((ws.cell(r, c).value or 0) for r in range(hdr + 1, tr) if isinstance(ws.cell(r, c).value, (int, float)))
                    cached = wbv[ws.title].cell(tr, c).value
                    if s <= 0 or abs((cached or 0) - s) > 0.5: err.append(f"total kolom {c}: cache={cached} jumlah={s}")
            if not any(isinstance(ws.cell(tr, c).value, str) and ws.cell(tr, c).value.startswith("=SUBTOTAL") for c in range(2, ws.max_column + 1)): err.append("total tanpa rumus")
        print(f"{os.path.basename(f)} [{ws.title}] baris={ws.max_row} header={hdr} total='{ws.cell(last,1).value}' {'; '.join(err) or 'OK'}")
        bad += bool(err)
sys.exit(1 if bad else 0)
