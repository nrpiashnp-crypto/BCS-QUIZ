"""মাসিক লিয়ানার PDF (দ-৪১খ): `news/masik/YYYY-MM.json` + দিনের ফাইল থেকে ছাপার পাতা, তারপর Chrome দিয়ে PDF।

    python3 scripts/news/masik_pdf.py 2026-11      # news/masik/2026-11.pdf বানায় (Chrome/Chromium লাগে)
    python3 scripts/news/masik_pdf.py 2026-11 --html /tmp/m.html   # শুধু ছাপার HTML (PDF নয়)

AI নয়: লেখা সবই দিনের ফাইলের আমাদের নিজের লেখা (short, exam_point, facts) আর মূল লিংক।
Mac-এর বট মাসিক ফাইলের পরে `ensure()` ডাকে: মাসের JSON না বদলালে PDF আবার বানায় না (Chrome-এর PDF-এ
তারিখ ঢোকে, তাই প্রতিবার বানালে বটের কমিট মিছিমিছি বদলাত)। Chrome না পেলে কিছু না করে ফেরে, দিনের খবর আটকায় না।
PDF আর JSON-এর `pdf` ঘর দুটোই `news/`-এ, বটের রাস্তায় (PR-এ নয়)।
"""
from __future__ import annotations

import hashlib
import html
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import NEWS_DIR, ROOT, read_json  # noqa: E402

BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"]
SITE = "https://lyannabooks.com"
CHROMES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
]


def bn(x) -> str:
    return str(x).translate(BN)


def esc(s) -> str:
    return html.escape(str(s or ""), quote=True)


def dlabel(date: str) -> str:
    y, m, d = date.split("-")
    return f"{bn(int(d))} {MONTHS[int(m) - 1]}"


def mlabel(ym: str) -> str:
    return f"{MONTHS[int(ym[5:]) - 1]} {bn(ym[:4])}"


def src_hash(data: dict) -> str:
    """মাসের JSON-এর ছাপ (pdf ঘর বাদে): এটা না বদলালে PDF-ও বদলায় না।"""
    d = {k: v for k, v in data.items() if k != "pdf"}
    return hashlib.sha256(json.dumps(d, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]


def day_items(news_dir: Path, ym: str) -> dict:
    out = {}
    for f in sorted((news_dir / "day").glob(f"{ym}-*.json")):
        day = read_json(f) or {}
        for it in [*day.get("top", []), *day.get("more", [])]:
            out[(day.get("date") or f.stem, it.get("id"))] = it
    return out


CSS = """
@page{size:A4;margin:16mm 14mm 16mm}
*{box-sizing:border-box}
body{font-family:'Anek Bangla',sans-serif;color:#1d1f21;font-size:10.5pt;line-height:1.5;margin:0}
a{color:#13294b;text-decoration:none}
.cv{background:#13294b;color:#fff;padding:22px 20px;border-radius:3px;margin:0 0 14px}
.cv small{display:block;color:#f3cbd8;font-size:11pt}
.cv b{display:block;font-size:26pt;font-weight:600;line-height:1.2;margin:2px 0 4px}
.cv p{margin:0;color:#e4e8f0}
.tc{border:1.4px solid #13294b;border-radius:3px;background:#fffdf7;padding:8px 14px;margin:0 0 14px}
.tc h2{font-size:12pt;margin:0 0 4px;color:#13294b}
.tc li{margin:1px 0}
h2.s{font-size:15pt;color:#13294b;border-bottom:3px double #13294b;padding-bottom:3px;margin:16px 0 6px;break-after:avoid}
.it{border-top:1px dashed rgba(200,50,106,.45);padding:7px 0;break-inside:avoid}
.it small{color:#5d5a55;font-size:9pt}
.it h3{font-size:11.5pt;margin:1px 0 2px;color:#13294b;font-weight:600}
.it p{margin:2px 0}
.it .ep{background:#fdf1f5;border-left:3px solid #c8326a;padding:3px 7px}
.it table{border-collapse:collapse;margin:4px 0;font-size:9.5pt;width:100%}
.it td{border:1px solid #e6d3d9;padding:2px 6px;vertical-align:top}
.it td:first-child{width:38%;color:#5d5a55}
.it .sr{font-size:8.5pt;color:#5d5a55}
.ft{margin-top:18px;border-top:1px solid #e6d3d9;padding-top:6px;font-size:9pt;color:#5d5a55}
"""


def print_html(data: dict, news_dir: Path | None = None, font_dir: Path | None = None) -> str:
    nd = news_dir or NEWS_DIR
    fd = (font_dir or ROOT / "fonts").resolve()
    ym = data["month"]
    items = day_items(nd, ym)
    fonts = "".join(f"@font-face{{font-family:'Anek Bangla';font-weight:100 900;src:url('{(fd / f).as_uri()}') format('woff2')}}"
                    for f in ("AnekBangla-bengali.woff2", "AnekBangla-latin.woff2") if (fd / f).exists())
    subs = [s for s in data.get("subjects", []) if s.get("news")]
    secs = [(s["key"], s["name"], s["news"]) for s in subs]
    if data.get("special"):
        secs.append(("special", "মাসের বিশেষ তথ্য: সূচক ও পুরস্কার", data["special"]))
    jobs = data.get("jobs") or {}
    h = [f'<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>মাসিক লিয়ানা: {esc(mlabel(ym))}</title>'
         f"<style>{fonts}{CSS}</style></head><body>\n",
         f'<div class="cv"><small>লিয়ানা বুকস · মাসিক লিয়ানা</small><b>{esc(mlabel(ym))}</b>'
         f'<p>চাকরিপ্রার্থীদের জন্য মাসের সব গুরুত্বপূর্ণ সংবাদ, বিষয় ধরে। {bn(data.get("news_total", 0))}টি সংবাদ, '
         f'{bn(data.get("days", 0))} দিনের খবর'
         + (f'; নতুন নিয়োগ বিজ্ঞপ্তি {bn(jobs["count"])}টি ({bn(jobs.get("posts", 0))} পদ)' if jobs.get("count") else "")
         + "।</p></div>\n",
         '<div class="tc"><h2>সূচি</h2><ol>'
         + "".join(f'<li><a href="#{esc(k)}">{esc(n)}</a> ({bn(len(xs))}টি)</li>' for k, n, xs in secs)
         + "</ol></div>\n"]
    for key, name, xs in secs:
        h.append(f'<h2 class="s" id="{esc(key)}">{esc(name)}</h2>\n')
        for x in xs:
            it = items.get((x["date"], x["id"]), {})
            facts = it.get("facts") or []
            srcs = it.get("sources") or []
            h.append('<div class="it">'
                     f'<small>{esc(dlabel(x["date"]))}</small>'
                     f'<h3><a href="{esc(SITE + x["href"])}">{esc(x["title"])}</a></h3>'
                     + (f'<p>{esc(it["short"])}</p>' if it.get("short") else "")
                     + (f'<p class="ep"><b>পরীক্ষার জন্য গুরুত্বপূর্ণ:</b> {esc(x["exam_point"])}</p>' if x.get("exam_point") else "")
                     + ("<table>" + "".join(f'<tr><td>{esc(f.get("label"))}</td><td>{esc(f.get("value"))}</td></tr>' for f in facts[:6])
                        + "</table>" if facts else "")
                     + ('<p class="sr">তথ্যসূত্র: ' + ", ".join(f'<a href="{esc(s.get("url"))}">{esc(s.get("name"))}</a>' for s in srcs[:3])
                        + "</p>" if srcs else "")
                     + "</div>\n")
    h.append(f'<p class="ft">সংবাদগুলো লিয়ানা বুকসের নিজের ভাষায় লেখা; নাম আর সংখ্যা মূল সূত্রে মিলিয়ে দেখা। '
             f'প্রতিটি সংবাদের পূর্ণ লেখা আর প্রশ্ন: <a href="{SITE}/news/masik/{ym}/">lyannabooks.com/news/masik/{ym}/</a></p>\n'
             "</body></html>\n")
    return "".join(h)


def find_chrome() -> str | None:
    env = os.environ.get("LYANNA_CHROME")
    if env and Path(env).exists():
        return env
    for p in CHROMES:
        if Path(p).exists():
            return p
    for n in ("google-chrome", "chromium", "chromium-browser", "chrome"):
        w = shutil.which(n)
        if w:
            return w
    return None


def render(html_text: str, out: Path, chrome: str | None = None) -> bool:
    chrome = chrome or find_chrome()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "masik.html"
        src.write_text(html_text, encoding="utf-8")
        if chrome:
            cmd = [chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer",
                   "--allow-file-access-from-files", f"--user-data-dir={td}/prof",
                   f"--print-to-pdf={out}", src.as_uri()]
            try:
                subprocess.run(cmd, check=True, timeout=180, capture_output=True)
                return out.exists() and out.stat().st_size > 1000
            except (OSError, subprocess.SubprocessError):
                return False
        try:                                       # Chrome নেই: Python-এর playwright থাকলে সেটা
            from playwright.sync_api import sync_playwright
        except ImportError:
            return False
        try:
            with sync_playwright() as p:
                b = p.chromium.launch()
                pg = b.new_page()
                pg.goto(src.as_uri(), wait_until="networkidle")
                pg.pdf(path=str(out), format="A4", print_background=True, prefer_css_page_size=True)
                b.close()
        except Exception:  # noqa: BLE001
            return False
        return out.exists() and out.stat().st_size > 1000


def ensure(ym: str, news_dir: Path | None = None, renderer=render) -> list[str]:
    """মাসের JSON থাকলে আর বদলালে PDF বানায় আর JSON-এর `pdf` ঘর বসায়। ফল: বদলানো ফাইল (রিপো-মূল থেকে)।"""
    nd = news_dir or NEWS_DIR
    jp = nd / "masik" / f"{ym}.json"
    data = read_json(jp) if jp.exists() else None
    if not data:
        return []
    pp = nd / "masik" / f"{ym}.pdf"
    h = src_hash(data)
    old = data.get("pdf") or {}
    if isinstance(old, dict) and old.get("src") == h and pp.exists():
        return []
    if not renderer(print_html(data, nd), pp):
        return []
    data["pdf"] = {"path": f"/news/masik/{ym}.pdf", "src": h, "kb": max(1, pp.stat().st_size // 1024)}
    jp.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return [f"news/masik/{ym}.json", f"news/masik/{ym}.pdf"]


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print("ব্যবহার: masik_pdf.py YYYY-MM [--html পথ]")
        sys.exit(2)
    ym = args[0]
    if "--html" in sys.argv:
        data = read_json(NEWS_DIR / "masik" / f"{ym}.json")
        Path(sys.argv[sys.argv.index("--html") + 1]).write_text(print_html(data), encoding="utf-8")
        sys.exit(0)
    got = ensure(ym)
    print("লেখা হলো: " + ", ".join(got) if got else f"{ym}: PDF বদলায়নি (মাসের ফাইল নেই, বদলায়নি, বা Chrome পাওয়া যায়নি)")
