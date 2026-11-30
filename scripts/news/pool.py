"""ঘণ্টার ভাণ্ডার (দ-১০৮, দৈনিক লিয়ানা বার্তাকক্ষ, ৩০/১১/২০২৬)।

প্রতি ঘণ্টায় collect() → SQLite-এ শুধু নতুন শিরোনাম। AI নেই।
- একই খবর চেনা হয় "ঠিকানার ছাপ" দিয়ে: লিংকের http/https, www., #ভাগ, শেষের /, আর খোঁজ-চিহ্ন
  (utm_*, fbclid, gclid…) বাদ দিয়ে, বাকি ?query সাজিয়ে sha1 (কিছু সরকারি সাইটে ?id= দিয়েই খবর আলাদা)।
  (শিরোনাম পরে বদলালেও একই খবর; দ্বিতীয়বার এলে নতুন সারি নয়, শুধু last_seen বদলায়।)
- প্রতিটা ফিডের শেষ সফল সময়, শেষ চেষ্টা, শেষ ভুল (`feeds` ছক)।
- ভাণ্ডারের জায়গা: কাজের SSD-র `lyanna-news/pool/pool.sqlite` (mac/ssd.py), বা `LYANNA_POOL` চলক।
  SSD না থাকলে কিছু লেখে না (ভেতরের ডিস্ক প্রায় ভরা)।

চালানো:  python3 scripts/news/pool.py collect   ·   python3 scripts/news/pool.py status
পরের ধাপ (দ-১০৯): `run_daily.py --update` এখান থেকে আজকের নতুন সারি নেবে (`items_between`)।
"""
from __future__ import annotations

import datetime as dt
import hashlib
import os
import sqlite3
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

DHAKA = dt.timezone(dt.timedelta(hours=6))
TRACK = {"fbclid", "gclid", "ref", "ref_src", "cmpid", "s", "amp"}
WINDOW_H = 6          # প্রতি চালানোয় ফিডের গত কত ঘণ্টা দেখা (ঘণ্টায় চলে; ফাঁক পড়লেও ধরে)

SCHEMA = """
CREATE TABLE IF NOT EXISTS items (
  urlkey TEXT PRIMARY KEY, id TEXT, src TEXT, kind TEXT, lang TEXT, title TEXT, desc TEXT, url TEXT,
  time TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS items_first ON items(first_seen);
CREATE INDEX IF NOT EXISTS items_day ON items(day);
CREATE TABLE IF NOT EXISTS feeds (
  name TEXT PRIMARY KEY, last_ok TEXT, last_try TEXT, last_n INTEGER, last_error TEXT
);
"""


def urlkey(url: str) -> str:
    """ঠিকানার ছাপ: একই খবরের নানা রূপের লিংক এক ছাপে।"""
    u = urllib.parse.urlsplit((url or "").strip())
    host = u.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    path = urllib.parse.unquote(u.path).rstrip("/") or "/"
    q = sorted((k, v) for k, v in urllib.parse.parse_qsl(u.query, keep_blank_values=True)
               if not (k.lower().startswith("utm_") or k.lower() in TRACK))
    qs = urllib.parse.urlencode(q)
    return hashlib.sha1(f"{host}{path}?{qs}".encode()).hexdigest()[:16]


def default_path() -> Path | None:
    env = os.environ.get("LYANNA_POOL")
    if env:
        return Path(env)
    sys.path.insert(0, str(Path(__file__).parent / "mac"))
    import ssd  # noqa: E402
    room = ssd.room("pool")
    return room / "pool.sqlite" if room else None


def connect(path: Path) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(path), timeout=30)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def ingest(db: sqlite3.Connection, items: list[dict], health: list[dict], now: dt.datetime,
           by_src: dict | None = None) -> int:
    """collect()-এর ফল ভাণ্ডারে। ফেরত: কয়টা নতুন সারি। `by_src` দিলে তাতে উৎস ধরে নতুন সারি গোনা (দ-১৩৯)।"""
    ts = now.astimezone(DHAKA).isoformat(timespec="seconds")
    new = 0
    with db:
        for it in items:
            k = urlkey(it.get("url", ""))
            t = it.get("time")
            day = (dt.datetime.fromisoformat(t).astimezone(DHAKA).date() if t else now.astimezone(DHAKA).date()).isoformat()
            cur = db.execute(
                "INSERT OR IGNORE INTO items(urlkey,id,src,kind,lang,title,desc,url,time,first_seen,last_seen,day)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (k, it.get("id"), it.get("src"), it.get("kind"), it.get("lang"), it.get("title"), it.get("desc"),
                 it.get("url"), t, ts, ts, day))
            if cur.rowcount:
                new += 1
                if by_src is not None:
                    by_src[it.get("src") or ""] = by_src.get(it.get("src") or "", 0) + 1
            else:
                db.execute("UPDATE items SET last_seen=? WHERE urlkey=?", (ts, k))
        for h in health:
            if h.get("ok"):
                db.execute("INSERT INTO feeds(name,last_ok,last_try,last_n,last_error) VALUES(?,?,?,?,NULL)"
                           " ON CONFLICT(name) DO UPDATE SET last_ok=excluded.last_ok, last_try=excluded.last_try,"
                           " last_n=excluded.last_n, last_error=NULL", (h["name"], ts, ts, h.get("n", 0)))
            else:
                db.execute("INSERT INTO feeds(name,last_try,last_error) VALUES(?,?,?)"
                           " ON CONFLICT(name) DO UPDATE SET last_try=excluded.last_try, last_error=excluded.last_error",
                           (h["name"], ts, str(h.get("error") or "")[:300]))
    return new


def items_between(db: sqlite3.Connection, since: dt.datetime, until: dt.datetime | None = None) -> list[dict]:
    """এই সময়ের মধ্যে প্রথম দেখা সারি (collect()-এর ছাঁচে; দ-১০৯ এটা নেবে)।"""
    q = "SELECT * FROM items WHERE first_seen >= ?"
    args: list = [since.astimezone(DHAKA).isoformat(timespec="seconds")]
    if until is not None:
        q += " AND first_seen < ?"
        args.append(until.astimezone(DHAKA).isoformat(timespec="seconds"))
    rows = db.execute(q + " ORDER BY first_seen, urlkey", args).fetchall()
    return [{k: r[k] for k in ("id", "src", "kind", "lang", "title", "desc", "url", "time")} | {"urlkey": r["urlkey"]}
            for r in rows]


def stats(db: sqlite3.Connection) -> dict:
    n = db.execute("SELECT COUNT(*) FROM items").fetchone()[0]
    today = dt.datetime.now(DHAKA).date().isoformat()
    t = db.execute("SELECT COUNT(*) FROM items WHERE day=?", (today,)).fetchone()[0]
    feeds = [dict(r) for r in db.execute("SELECT * FROM feeds ORDER BY name")]
    return {"items": n, "today": t, "feeds": feeds}


def run(now: dt.datetime | None = None, path: Path | None = None, hours: int = WINDOW_H) -> tuple[int, int] | None:
    """একবার সংগ্রহ। ফেরত (নতুন সারি, মোট শিরোনাম) বা None (ভাণ্ডারের জায়গা নেই)।"""
    now = now or dt.datetime.now(DHAKA)
    path = path or default_path()
    if path is None:
        print("ভাণ্ডারের জায়গা নেই (SSD লাগানো নেই?); কিছু লেখা হলো না")
        return None
    import collect  # noqa: E402
    items, health = collect.collect(now, hours=hours)
    run.by_src = {}
    db = connect(path)
    try:
        return ingest(db, items, health, now, run.by_src), len(items)
    finally:
        db.close()


def main() -> int:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "collect":
        r = run()
        if r is None:
            return 1
        print(f"{dt.datetime.now(DHAKA):%Y-%m-%d %H:%M} ভাণ্ডার: নতুন {r[0]}টা (ফিডে এসেছে {r[1]}টা)")
        try:                                             # দ-১৩৭: রিপোর্টার রাশেদের খাতা
            sys.path.insert(0, str(Path(__file__).resolve().parent / "mac"))
            import beat  # noqa: E402
            per = beat.split(getattr(run, "by_src", {}))      # দ-১৩৯: নাসরিনের উৎসগুলো আলাদা
            beat.safe("rashed", "খবরের ফিড", per.get("rashed", 0), True, f"ফিডে এসেছে {r[1]}টা")
            if "nasrin" in per:
                beat.safe("nasrin", "সরকারি ও আন্তর্জাতিক সংস্থা", per["nasrin"], True)
        except Exception:  # noqa: BLE001
            pass
        return 0
    if cmd == "status":
        path = default_path()
        if path is None or not path.exists():
            print("ভাণ্ডার এখনো নেই")
            return 0
        db = connect(path)
        s = stats(db)
        db.close()
        bad = [f["name"] for f in s["feeds"] if f["last_error"]]
        print(f"{path} · মোট {s['items']} · আজ {s['today']} · ফিড {len(s['feeds'])} (শেষ চেষ্টায় বন্ধ {len(bad)})")
        for f in s["feeds"]:
            print(f"  {'✗' if f['last_error'] else '✓'} {f['name']}: শেষ সফল {f['last_ok'] or '—'}, n={f['last_n']}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
