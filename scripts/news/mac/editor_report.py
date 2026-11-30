"""প্রধান সম্পাদকের রোজের প্রতিবেদন (দ-১২২; বার্তাকক্ষের নির্দেশ): আগের দিনের হিসাব এক পাতায়, Mac-এর ভেতরে।

- কত শিরোনাম এল (ভাণ্ডার, pool.sqlite), কত ছাপা হলো (news/day/<দিন>.json), কত আটকে (অনুমোদন-সারির
  khobor.jsonl, ওই দিনের), কোন ফিড বন্ধ (ওই দিনে একবারও সফল নয়), কয় খেপে push (ship-ledger.jsonl),
  "এ মাসে n/৫০০", AI-ডাক (ai-calls.jsonl), SSD-র খালি জায়গা।
- ফল SSD-র `lyanna-news/logs/reports/<দিন>.html` আর `.json`; সাইটে বা রিপোতে কিছু যায় না।
- `python3 editor_report.py [YYYY-MM-DD]`  ওই দিনের (না দিলে গতকালের) প্রতিবেদন লেখে
  `python3 editor_report.py --if-due`      সকাল ৭টার পরে গতকালেরটা না থাকলে লেখে + Mac-এর বার্তা (mac_daily ডাকে)
- শুধু পড়া আর নতুন ফাইল লেখা; AI নয়, টাকা নয়, কিছু মোছে না।
"""
from __future__ import annotations

import datetime as dt
import html
import json
import os
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

DHAKA = dt.timezone(dt.timedelta(hours=6))
REPORT_HOUR = 7
BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def bn(x) -> str:
    return str(x).translate(BN)


def _jsonl(p: Path | None) -> list[dict]:
    rows = []
    if p is None:
        return rows
    try:
        lines = p.read_text(encoding="utf-8").splitlines()
    except OSError:
        return rows
    for ln in lines:
        try:
            rows.append(json.loads(ln))
        except ValueError:
            continue
    return rows


def pool_counts(db_path: Path | None, ds: str) -> dict:
    """ওই দিনে প্রথম দেখা শিরোনাম (উৎস ধরে) আর বন্ধ ফিড।"""
    out = {"headlines": 0, "by_src": {}, "feeds_total": 0, "feeds_down": [], "pool_ok": False}
    if db_path is None or not Path(db_path).exists():
        return out
    db = sqlite3.connect(str(db_path), timeout=30)
    try:
        rows = db.execute("SELECT src, COUNT(*) FROM items WHERE substr(first_seen,1,10)=? GROUP BY src", (ds,)).fetchall()
        out["by_src"] = {str(s or "?"): n for s, n in rows}
        out["headlines"] = sum(out["by_src"].values())
        feeds = db.execute("SELECT name, last_ok, last_try, last_error FROM feeds").fetchall()
        out["feeds_total"] = len(feeds)
        end = (dt.date.fromisoformat(ds) + dt.timedelta(days=1)).isoformat()
        for name, last_ok, last_try, err in feeds:
            ok_on_day = bool(last_ok) and str(last_ok)[:10] == ds
            ok_later = bool(last_ok) and str(last_ok)[:10] >= end    # পরে সফল হলেও ওই দিন সফল ছিল কি না জানা নেই
            if not ok_on_day and not ok_later:
                out["feeds_down"].append({"name": name, "last_ok": last_ok, "error": (err or "")[:120]})
        out["feeds_down"].sort(key=lambda f: f["name"])
        out["pool_ok"] = True
    finally:
        db.close()
    return out


def printed_count(repo: Path | None, ds: str) -> int | None:
    if repo is None:
        return None
    try:
        day = json.loads((repo / "news" / "day" / f"{ds}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return len(day.get("top") or []) + len(day.get("more") or [])


def gather(ds: str, *, pool_db: Path | None, repo: Path | None, logs: Path | None, review: Path | None,
           ledger: Path | None, ssd_root: Path | None, now: dt.datetime | None = None) -> dict:
    import slots  # noqa: E402
    now = (now or dt.datetime.now(DHAKA)).astimezone(DHAKA)
    pc = pool_counts(pool_db, ds)
    held = [r for r in _jsonl(review / "khobor.jsonl" if review else None) if r.get("date") == ds]
    ledger_rows = slots.read_ledger(ledger) if ledger else []
    day_rows = [r for r in ledger_rows if str(r.get("ts", "")).startswith(ds)]
    pushes = [r for r in day_rows if r.get("result") == "push"]
    fails = [r for r in day_rows if r.get("result") == "fail"]
    month_n, sure = slots.month_count(now, ledger_rows, repo)
    ai = [r for r in _jsonl(logs / "ai-calls.jsonl" if logs else None) if str(r.get("ts", "")).startswith(ds)]
    free = None
    if ssd_root is not None and Path(ssd_root).exists():
        import ssd  # noqa: E402
        free = round(ssd.free_gb(Path(ssd_root)), 1)
    return {
        "date": ds, "made": now.isoformat(timespec="seconds"),
        "headlines": pc["headlines"], "by_src": pc["by_src"], "pool_ok": pc["pool_ok"],
        "printed": printed_count(repo, ds), "held": len(held),
        "held_titles": [str(r.get("title", ""))[:120] for r in held[:10]],
        "feeds_total": pc["feeds_total"], "feeds_down": pc["feeds_down"],
        "pushes": len(pushes), "push_slots": [r.get("slot") for r in pushes], "push_fails": len(fails),
        "month_pushes": month_n, "month_sure": sure, "month_limit": slots.MONTH_LIMIT,
        "ai_calls": len(ai), "ssd_free_gb": free,
    }


def render(r: dict) -> str:
    e = html.escape
    d = dt.date.fromisoformat(r["date"])
    months = "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর".split()
    title = f"{bn(d.day)} {months[d.month - 1]} {bn(d.year)}"

    def row(k, v, warn=False):
        return f'<tr{" class=warn" if warn else ""}><th>{e(k)}</th><td>{v}</td></tr>'

    printed = "—" if r["printed"] is None else bn(r["printed"])
    month = f'{bn(r["month_pushes"])}{"" if r["month_sure"] else "+"}/{bn(r["month_limit"])}'
    free = "—" if r["ssd_free_gb"] is None else f'{bn(r["ssd_free_gb"])} GB'
    rows = [
        row("শিরোনাম এল", bn(r["headlines"]) if r["pool_ok"] else "— (ভাণ্ডার পাওয়া যায়নি)", not r["pool_ok"]),
        row("ছাপা হলো", printed, r["printed"] in (None, 0)),
        row("আটকে (অনুমোদন-সারিতে)", bn(r["held"])),
        row("বন্ধ ফিড", f'{bn(len(r["feeds_down"]))}/{bn(r["feeds_total"])}', len(r["feeds_down"]) > 6),
        row("সাইটে খেপ", bn(r["pushes"]) + (f' (ব্যর্থ {bn(r["push_fails"])})' if r["push_fails"] else ""),
            r["push_fails"] > 0),
        row("এ মাসে push", month, r["month_pushes"] >= 350),
        row("AI-ডাক", bn(r["ai_calls"])),
        row("SSD খালি", free, r["ssd_free_gb"] is not None and r["ssd_free_gb"] < 20),
    ]
    down = "".join(f'<li>{e(f["name"])}<small> · {e(f["error"] or "সফল নয়")}</small></li>' for f in r["feeds_down"])
    held = "".join(f"<li>{e(t)}</li>" for t in r["held_titles"])
    src = "".join(f"<li>{e(k)}: {bn(v)}</li>" for k, v in sorted(r["by_src"].items(), key=lambda x: -x[1])[:15])
    return f"""<!doctype html><html lang="bn"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>প্রধান সম্পাদকের প্রতিবেদন · {title}</title>
<style>body{{margin:0;background:#f8f5ee;color:#13294b;font:16px/1.5 "Anek Bangla",system-ui,sans-serif}}
main{{max-width:720px;margin:0 auto;padding:16px}}h1{{font-size:22px;margin:8px 0}}p.s{{color:#5d5a55;margin:0 0 12px}}
table{{width:100%;border-collapse:collapse;background:#fffdf7}}th,td{{text-align:left;padding:10px;border-bottom:1px solid #e6d3d9}}
td{{text-align:right;font-weight:700}}tr.warn td{{color:#b3261e}}h2{{font-size:17px;margin:18px 0 6px;color:#c8326a}}
li small{{color:#5d5a55}}</style></head><body><main>
<h1>দৈনিক লিয়ানা · প্রধান সম্পাদকের প্রতিবেদন</h1><p class=s>{title} · শুধু Mac-এর ভেতরে</p>
<table>{''.join(rows)}</table>
<h2>বন্ধ ফিড</h2><ul>{down or '<li>নেই</li>'}</ul>
<h2>আটকে থাকা খবর</h2><ul>{held or '<li>নেই</li>'}</ul>
<h2>উৎস ধরে শিরোনাম</h2><ul>{src or '<li>নেই</li>'}</ul>
</main></body></html>
"""


def write(r: dict, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"{r['date']}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
    p = out_dir / f"{r['date']}.html"
    p.write_text(render(r), encoding="utf-8")
    return p


def line(r: dict) -> str:
    """বার্তার এক লাইন।"""
    p = "?" if r["printed"] is None else r["printed"]
    return (f"{r['date']}: শিরোনাম {r['headlines']}, ছাপা {p}, আটকে {r['held']}, বন্ধ ফিড {len(r['feeds_down'])}, "
            f"খেপ {r['pushes']}, মাসে {r['month_pushes']}/{r['month_limit']}")


def _paths() -> dict:
    import ssd  # noqa: E402
    root = ssd.root()
    bot = Path(os.environ.get("LYANNA_NEWS_BOT", Path.home() / "Lyanna-Backup" / "news-bot"))
    repo = bot / "BCS-QUIZ"
    return {
        "pool_db": (root / "pool" / "pool.sqlite") if root else None,
        "repo": repo if (repo / ".git").exists() else None,
        "logs": (root / "logs") if root else None,
        "review": (root / "review") if root else None,
        "ledger": bot / "ship-ledger.jsonl",
        "ssd_root": root,
    }


def due(now: dt.datetime, out_dir: Path) -> str | None:
    """সকাল ৭টার পরে গতকালের প্রতিবেদন না থাকলে সেই দিন, নইলে None।"""
    now = now.astimezone(DHAKA)
    if now.hour < REPORT_HOUR:
        return None
    ds = (now.date() - dt.timedelta(days=1)).isoformat()
    return None if (out_dir / f"{ds}.html").exists() else ds


def main(argv: list[str]) -> int:
    paths = _paths()
    if paths["logs"] is None:
        print("✗ SSD নেই; প্রতিবেদন লেখা হলো না")
        return 1
    out_dir = paths["logs"] / "reports"
    now = dt.datetime.now(DHAKA)
    if "--if-due" in argv:
        ds = due(now, out_dir)
        if ds is None:
            return 0
    else:
        args = [a for a in argv[1:] if not a.startswith("-")]
        ds = args[0] if args else (now.date() - dt.timedelta(days=1)).isoformat()
    r = gather(ds, now=now, **paths)
    p = write(r, out_dir)
    print(f"✓ {p}\n{line(r)}")
    if "--if-due" in argv:
        import ssd  # noqa: E402
        ssd._mac_notify("দৈনিক লিয়ানা · প্রতিবেদন", line(r))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
