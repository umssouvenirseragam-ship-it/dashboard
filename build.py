#!/usr/bin/env python3
"""Gabungkan src/ + assets/ menjadi satu file mandiri.

Hasil:
  index.html              -> file aplikasi lengkap (buka di browser / upload ke hosting)
  dist/artifact.html      -> versi tanpa <!doctype>/<html> untuk pratinjau Artifact Claude
Jalankan:  python3 build.py
"""
import base64, json, pathlib

ROOT = pathlib.Path(__file__).parent
src = ROOT / "src"

def data_uri(p):
    return "data:image/png;base64," + base64.b64encode((ROOT / p).read_bytes()).decode()

body = (src / "index.template.html").read_text(encoding="utf-8")
app_js = (src / "app.js").read_text(encoding="utf-8").replace("//__SYNC__", (src / "sync.js").read_text(encoding="utf-8")).replace("//__EXPORT__", (src / "export.js").read_text(encoding="utf-8"))
sql = json.dumps((ROOT / "supabase" / "schema.sql").read_text(encoding="utf-8")).replace("</", "<\\/")
cfgp = ROOT / "supabase" / "config.json"
cfg = {}
if cfgp.exists():
    c = json.loads(cfgp.read_text(encoding="utf-8"))
    cfg = {k: str(c.get(k, "")).strip() for k in ("url", "key", "email")}   # sandi tidak pernah ikut
    if not (cfg["url"] and cfg["key"]): cfg = {}
cfgjs = json.dumps(cfg).replace("</", "<\\/")
body = (body.replace("/*__CSS__*/", (src / "styles.css").read_text(encoding="utf-8"))
            .replace("/*__JS__*/", app_js)
            .replace('"/*__SQL__*/"', sql)
            .replace('"/*__SBCFG__*/"', cfgjs)
            .replace("/*__LOGO__*/", data_uri("assets/logo.png"))
            .replace("/*__MARK__*/", data_uri("assets/logo-mark.png")))

full = ('<!doctype html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        f'<link rel="icon" href="{data_uri("assets/logo-mark.png")}">\n'
        + body.replace('<div id="root">', '</head>\n<body>\n<div id="root">', 1)
        + '</body>\n</html>\n')
(ROOT / "index.html").write_text(full, encoding="utf-8")
(ROOT / "dist").mkdir(exist_ok=True)
(ROOT / "dist" / "artifact.html").write_text(body, encoding="utf-8")
print("OK  index.html", len(full) // 1024, "KB  |  dist/artifact.html", len(body) // 1024, "KB")
