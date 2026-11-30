"""ই-পেপারের PDF (দ-১৩৬ ভাগ খ): বানানো ই-পেপার পাতা `news/epaper/<দিন>/index.html` → A4 PDF।

    python3 scripts/news/epaper_pdf.py              # সর্বশেষ সংখ্যার PDF (দরকার হলে)
    python3 scripts/news/epaper_pdf.py 2026-12-01   # নির্দিষ্ট দিনের

AI নয়: একই HTML (ছাপার CSS `@media print`, A4, ৩ কলাম) Mac-এর Chrome দিয়ে PDF; Chrome নিজেই ফন্টের
শুধু ব্যবহার করা অক্ষর বসায় (সাবসেট)। পাতা চলে রিপোর মূল থেকে 127.0.0.1-এর ছোট সার্ভারে, যাতে
`/fonts/` `/img/` ঠিক আসে; বাইরে কিছু খোলে না।
PDF আর ছাপ-ফাইল `pdf.json` দুটোই `news/epaper/<দিন>/`-এ, বটের রাস্তায় (PR-এ নয়)। পাতা না বদলালে
PDF আবার বানায় না (Chrome-এর PDF-এ সময় ঢোকে, প্রতিবার বানালে কমিট মিছিমিছি বদলাত)। শুধু সর্বশেষ
সংখ্যার PDF বানায় — পুরোনো দিনেরগুলো যেমন আছে তেমন থাকে (কিছু মোছা নয়)।
৩০০ KB-র বেশি হলে লগে সতর্কতা (রোজ রিপো বাড়ে; মাসে ~৯ MB পর্যন্ত চলবে)।
"""
from __future__ import annotations

import functools
import hashlib
import http.server
import json
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import NEWS_DIR  # noqa: E402
from masik_pdf import find_chrome  # noqa: E402

MAX_KB = 300
_PDF_LINK = re.compile(r'<a href="/news/epaper/[^"]+\.pdf" download>PDF নামান</a>')


def page_hash(html_text: str) -> str:
    """পাতার ছাপ, \"PDF নামান\" বোতাম বাদে (PDF হওয়ার পরে পাতায় বোতাম আসে; তাতে ছাপ বদলায় না)।"""
    return hashlib.sha256(_PDF_LINK.sub("", html_text).encode()).hexdigest()[:16]


FONTS = Path(__file__).resolve().parent / "pdf-fonts"
# পরিবর্তনশীল (variable) Anek Bangla Chrome-এর PDF-এ Type 3 হয়ে ৬০০ KB ছাড়ায়; তাই ছাপায় স্থির ৩ ওজন
# (fontTools-এর instancer দিয়ে একবার বানানো, `pdf-fonts/`-এ; OFL) — PDF ~১/৩।
_FACES = (("400", "100 500"), ("600", "501 650"), ("800", "651 900"))
PDF_CSS = "".join(
    f"@font-face{{font-family:'AnekPDF';font-weight:{rng};src:url(/_pdf/AnekBangla-{part}-{w}.woff2) format('woff2');"
    f"unicode-range:{ur}}}"
    for w, rng in _FACES
    for part, ur in (("bengali", "U+0951-0952,U+0964-0965,U+0980-09FE,U+200C-200D,U+25CC"),
                     ("latin", "U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2212"))
) + "*{font-family:'AnekPDF',sans-serif!important}"


class _Quiet(http.server.SimpleHTTPRequestHandler):
    """রিপোর মূল থেকে পাতা; `/_pdf/` ছাপার ফন্ট; ই-পেপার পাতায় ছাপার ফন্টের CSS জোড়া।"""
    page = ""

    def log_message(self, *a):  # noqa: D401
        pass

    def do_GET(self):  # noqa: N802
        path = self.path.split("?")[0]
        if path.startswith("/_pdf/") and "/" not in path[6:]:
            f = FONTS / path[6:]
            if f.is_file():
                return self._send(f.read_bytes(), "font/woff2")
        if self.page and path.rstrip("/").endswith(self.page):
            t = (Path(self.directory) / self.page.lstrip("/") / "index.html").read_text(encoding="utf-8")
            t = t.replace("</head>", f"<style>{PDF_CSS}</style>\n</head>", 1)
            return self._send(t.encode(), "text/html; charset=utf-8")
        return super().do_GET()

    def _send(self, b: bytes, ctype: str):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)


def _serve(root: Path, page: str = ""):
    h = functools.partial(type("_H", (_Quiet,), {"page": page}), directory=str(root))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def render(root: Path, date: str, out: Path, chrome: str | None = None) -> bool:
    """রিপোর মূল `root` থেকে ই-পেপার পাতা খুলে `out`-এ PDF। ফল: হলো কি না।"""
    chrome = chrome or find_chrome()
    out.parent.mkdir(parents=True, exist_ok=True)
    srv = _serve(root, f"/news/epaper/{date}")
    url = f"http://127.0.0.1:{srv.server_address[1]}/news/epaper/{date}/"
    try:
        if chrome:
            with tempfile.TemporaryDirectory() as td:
                cmd = [chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer",
                       "--no-first-run", f"--user-data-dir={td}/prof", "--virtual-time-budget=8000",
                       f"--print-to-pdf={out}", url]
                try:
                    subprocess.run(cmd, check=True, timeout=180, capture_output=True)
                except (OSError, subprocess.SubprocessError):
                    return False
            return out.exists() and out.stat().st_size > 1000
        try:                                       # Chrome নেই: Python-এর playwright থাকলে সেটা
            from playwright.sync_api import sync_playwright
        except ImportError:
            return False
        try:
            with sync_playwright() as p:
                b = p.chromium.launch()
                pg = b.new_page()
                pg.goto(url, wait_until="networkidle")
                pg.evaluate("document.fonts.ready")
                pg.pdf(path=str(out), format="A4", print_background=True, prefer_css_page_size=True)
                b.close()
        except Exception:  # noqa: BLE001
            return False
        return out.exists() and out.stat().st_size > 1000
    finally:
        srv.shutdown()
        srv.server_close()


def latest_date(news_dir: Path) -> str | None:
    got = sorted(p.parent.name for p in (news_dir / "epaper").glob("????-??-??/index.html"))
    return got[-1] if got else None


def ensure(date: str | None = None, news_dir: Path | None = None, renderer=render) -> list[str]:
    """ই-পেপার পাতা থাকলে আর বদলালে PDF বানায়। ফল: বদলানো ফাইল (রিপো-মূল থেকে)।
    PDF হলে ডাকনেওয়ালা পাতাগুলো আবার বানাবে (তখন \"PDF নামান\" বোতাম আসে)।"""
    nd = news_dir or NEWS_DIR
    date = date or latest_date(nd)
    if not date:
        return []
    d = nd / "epaper" / date
    page = d / "index.html"
    if not page.exists():
        return []
    h = page_hash(page.read_text(encoding="utf-8"))
    pp = d / f"dainik-lyanna-{date}.pdf"
    meta = d / "pdf.json"
    try:
        old = json.loads(meta.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        old = {}
    if old.get("src") == h and pp.exists():
        return []
    if not renderer(nd.parent, date, pp):
        return []
    kb = max(1, pp.stat().st_size // 1024)
    meta.write_text(json.dumps({"date": date, "src": h, "kb": kb}, ensure_ascii=False) + "\n", encoding="utf-8")
    rel = f"news/epaper/{date}"
    return [f"{rel}/dainik-lyanna-{date}.pdf", f"{rel}/pdf.json"]


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    got = ensure(args[0] if args else None)
    if got:
        kb = json.loads((NEWS_DIR.parent / got[1]).read_text(encoding="utf-8"))["kb"]
        print("লেখা হলো: " + ", ".join(got) + f" · {kb} KB" + (" · সতর্কতা: ৩০০ KB-র বেশি" if kb > MAX_KB else ""))
    else:
        print("PDF বদলায়নি (পাতা নেই, বদলায়নি, বা Chrome পাওয়া যায়নি)")
