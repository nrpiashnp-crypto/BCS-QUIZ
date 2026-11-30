"""ইউটিউব-রিপোর্টার "তানভীর" (দ-১৩৮; বার্তাকক্ষের নির্দেশ, পিয়াস ৩০/১১)।

প্রকাশ্য সংবাদ/সরকারি চ্যানেলের নতুন ভিডিওর শুধু শিরোনাম, সময় আর লিংক তোলে চ্যানেলের নিজের RSS থেকে
(https://www.youtube.com/feeds/videos.xml?channel_id=…)। এগুলো **সূত্র** মাত্র, খবর নয়:

- ভিডিওর শিরোনাম বা লেখা কখনো সাইটে, টেলিগ্রামে বা রিপোর **কমিটে** যায় না; থাকে শুধু SSD-র
  `lyanna-news/pool/video.sqlite`-এ (ভেতরে)। বিবরণ (description) রাখাই হয় না।
- একটা সূত্র "মিলেছে" ধরা হয় তখনই, যখন একই দিনের ভাণ্ডারে (pool.sqlite) ক/খ স্তরের কোনো মূল উৎসের খবরে
  শিরোনামের যথেষ্ট শব্দ মেলে; ছাপা হয় সেই মূল খবর, ভিডিও নয়।
- চ্যানেলের তালিকা `sources.json`-এর "video" ঘরে (`kind: "video"`; `handle` দিলে channel_id নিজে খোঁজে)।
  collect.py শুধু "feeds" পড়ে, তাই এগুলো খবরের ফিডে মেশে না।
- AI নয়, Whisper নয় (দরকারে পরে, শুধু ভেতরে)। কিছু মোছে না। SSD না থাকলে চুপচাপ কিছু করে না।

চালানো:  python3 scripts/news/youtube.py collect   ·   python3 scripts/news/youtube.py status
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from collect import parse_feed  # noqa: E402
from common import http_get, read_json  # noqa: E402

DHAKA = dt.timezone(dt.timedelta(hours=6))
SOURCES = HERE / "sources.json"
RSS = "https://www.youtube.com/feeds/videos.xml?channel_id={}"
CHAN_ID = re.compile(r'"(?:externalId|channelId)":"(UC[0-9A-Za-z_-]{22})"')
CHAN_LINK = re.compile(r"feeds/videos\.xml\?channel_id=(UC[0-9A-Za-z_-]{22})")
WORD = re.compile(r"[0-9A-Za-zঀ-৿]+")
STOP = {"এর", "ও", "না", "কি", "কী", "যে", "এই", "সেই", "থেকে", "জন্য", "করে", "হয়", "হলো", "নিয়ে", "সঙ্গে",
        "news", "the", "a", "an", "of", "in", "on", "to", "and", "for", "live", "update", "bangla", "tv",
        "লাইভ", "সংবাদ", "খবর", "আজকের", "শিরোনাম", "সর্বশেষ", "ব্রেকিং"}
MONTHS = {"january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
          "november", "december", "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট",
          "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"}
DIGITS = re.compile(r"^[0-9০-৯]+$")
MIN_SHARED = 3              # কমপক্ষে এতগুলো অর্থবহ শব্দ মিললে "মিলেছে"
TIERS_OK = ("ক", "খ")

SCHEMA = """
CREATE TABLE IF NOT EXISTS leads(
  url TEXT PRIMARY KEY, channel TEXT, title TEXT, time TEXT, first_seen TEXT, day TEXT,
  match_url TEXT, match_src TEXT);
CREATE TABLE IF NOT EXISTS channels(
  name TEXT PRIMARY KEY, channel_id TEXT, last_ok TEXT, last_try TEXT, last_n INTEGER, last_error TEXT);
"""


def channels(path: Path = SOURCES) -> list[dict]:
    """sources.json-এর "video" ঘর; বন্ধ (`off: true`) বাদ।"""
    data = read_json(path) or {}
    return [c for c in data.get("video", []) if c.get("kind") == "video" and not c.get("off")]


def tiers(path: Path = SOURCES) -> dict:
    data = read_json(path) or {}
    return {f["name"]: f.get("tier") for f in data.get("feeds", [])}


def channel_id_from_page(html: str) -> str | None:
    m = CHAN_LINK.search(html) or CHAN_ID.search(html)
    return m.group(1) if m else None


def resolve(ch: dict, cache: dict, get=http_get) -> str | None:
    """channel_id: তালিকায় থাকলে সেটা, নইলে আগের খোঁজা (cache), নইলে @handle-এর পাতা থেকে।"""
    if ch.get("channel_id"):
        return ch["channel_id"]
    if cache.get(ch["name"]):
        return cache[ch["name"]]
    if not ch.get("handle"):
        return None
    html = get(f"https://www.youtube.com/@{ch['handle'].lstrip('@')}", timeout=20).decode("utf-8", "replace")
    return channel_id_from_page(html)


def headline(title: str) -> str:
    """ভিডিওর শিরোনামের আসল অংশ: প্রথম "|"-এর আগে, #ট্যাগ বাদ (অনুষ্ঠান-চ্যানেল-তারিখের লেজ মেলায় ধরা নয়)।"""
    return re.sub(r"#\S+", " ", (title or "").split("|")[0]).strip()


def words(title: str) -> set[str]:
    """অর্থবহ শব্দ: ছোট শব্দ, সাধারণ শব্দ, শুধু-সংখ্যা আর মাসের নাম বাদ (তারিখ মিলে ভুল মিল হতো, দ-১৩৮)।"""
    out = set()
    for w in WORD.findall(title or ""):
        w = w.lower()
        if len(w) > 1 and w not in STOP and w not in MONTHS and not DIGITS.match(w):
            out.add(w)
    return out


def corroborate(title: str, items: list[dict], tier_of: dict, need: int = MIN_SHARED) -> dict | None:
    """ক/খ স্তরের মূল খবরের মধ্যে সবচেয়ে বেশি শব্দ-মেলা যেটা (≥need), নইলে None।"""
    w = words(headline(title))
    if len(w) < need:
        return None
    best, score = None, 0
    for it in items:
        if tier_of.get(it.get("src")) not in TIERS_OK:
            continue
        s = len(w & words(it.get("title", "")))
        if s > score:
            best, score = it, s
    return best if score >= need else None


def connect(path: Path) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(path), timeout=30)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def default_path() -> Path | None:
    sys.path.insert(0, str(HERE / "mac"))
    import ssd  # noqa: E402
    room = ssd.room("pool")
    return room / "video.sqlite" if room else None


def pool_items(day: str) -> list[dict]:
    """একই দিনের ভাণ্ডারের খবর (শুধু শিরোনাম, উৎস, লিংক)।"""
    import pool
    p = pool.default_path()
    if not p or not Path(p).exists():
        return []
    db = sqlite3.connect(str(p), timeout=30)
    try:
        return [{"src": s, "title": t, "url": u}
                for s, t, u in db.execute("SELECT src,title,url FROM items WHERE day=?", (day,))]
    finally:
        db.close()


def collect(db: sqlite3.Connection, chans: list[dict], now: dt.datetime, get=http_get,
            hours: int = 48) -> tuple[int, int, list[str]]:
    """প্রতিটা চ্যানেলের RSS → leads। ফেরত (নতুন সূত্র, কয়টা চ্যানেল চলল, ভুলের তালিকা)।"""
    ts = now.astimezone(DHAKA).isoformat(timespec="seconds")
    cache = {r["name"]: r["channel_id"] for r in db.execute("SELECT name, channel_id FROM channels") if r["channel_id"]}
    since = now - dt.timedelta(hours=hours)
    new, ok, errs = 0, 0, []
    for ch in chans:
        name = ch["name"]
        try:
            cid = resolve(ch, cache, get)
            if not cid:
                raise ValueError("channel_id মেলেনি")
            entries = parse_feed(get(RSS.format(cid), timeout=20))
            n = 0
            with db:
                for e in entries:
                    t = e.get("time")
                    when = (t if isinstance(t, dt.datetime) else dt.datetime.fromisoformat(t)) if t else now
                    if when.tzinfo is None:
                        when = when.replace(tzinfo=dt.timezone.utc)
                    t = when.isoformat(timespec="seconds")
                    if when < since:
                        continue
                    day = when.astimezone(DHAKA).date().isoformat()
                    cur = db.execute("INSERT OR IGNORE INTO leads(url,channel,title,time,first_seen,day)"
                                     " VALUES(?,?,?,?,?,?)", (e["url"], name, e["title"][:300], t, ts, day))
                    n += cur.rowcount
                db.execute("INSERT INTO channels(name,channel_id,last_ok,last_try,last_n,last_error)"
                           " VALUES(?,?,?,?,?,NULL) ON CONFLICT(name) DO UPDATE SET channel_id=excluded.channel_id,"
                           " last_ok=excluded.last_ok, last_try=excluded.last_try, last_n=excluded.last_n,"
                           " last_error=NULL", (name, cid, ts, ts, len(entries)))
            new += n
            ok += 1
        except Exception as e:  # noqa: BLE001
            errs.append(f"{name}: {str(e)[:80]}")
            with db:
                db.execute("INSERT INTO channels(name,last_try,last_error) VALUES(?,?,?) ON CONFLICT(name)"
                           " DO UPDATE SET last_try=excluded.last_try, last_error=excluded.last_error",
                           (name, ts, str(e)[:300]))
    return new, ok, errs


def match_open(db: sqlite3.Connection, items_for_day, tier_of: dict) -> int:
    """এখনো না-মেলা সূত্রগুলো একই দিনের ক/খ খবরের সঙ্গে মেলানো। ফেরত: কয়টা নতুন মিলল।"""
    got = 0
    rows = db.execute("SELECT url, title, day FROM leads WHERE match_url IS NULL").fetchall()
    by_day: dict = {}
    with db:
        for r in rows:
            items = by_day.setdefault(r["day"], items_for_day(r["day"]))
            m = corroborate(r["title"], items, tier_of)
            if m:
                db.execute("UPDATE leads SET match_url=?, match_src=? WHERE url=?", (m["url"], m["src"], r["url"]))
                got += 1
    return got


def stats(db: sqlite3.Connection, day: str) -> dict:
    q = lambda s, *a: db.execute(s, a).fetchone()[0]  # noqa: E731
    return {"আজ সূত্র": q("SELECT COUNT(*) FROM leads WHERE day=?", day),
            "আজ মিলেছে": q("SELECT COUNT(*) FROM leads WHERE day=? AND match_url IS NOT NULL", day),
            "চ্যানেল চলে": q("SELECT COUNT(*) FROM channels WHERE last_error IS NULL AND last_ok IS NOT NULL"),
            "মোট সূত্র": q("SELECT COUNT(*) FROM leads")}


def _beat(n: int, ok: bool, note: str) -> None:
    try:
        sys.path.insert(0, str(HERE / "mac"))
        import beat  # noqa: E402
        beat.safe("tanvir", "ইউটিউব চ্যানেল", n, ok, note)
    except Exception:  # noqa: BLE001
        pass


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    cmd = argv[0] if argv else "status"
    path = default_path()
    if path is None:
        print("ইউটিউব: SSD নেই — কিছু করা হলো না")
        return 0
    now = dt.datetime.now(DHAKA)
    db = connect(path)
    try:
        if cmd == "collect":
            chans = channels()
            new, ok, errs = collect(db, chans, now)
            got = match_open(db, pool_items, tiers())
            _beat(new, ok > 0, f"{ok}/{len(chans)} চ্যানেল, মিলল {got}")
            for e in errs:
                print("  ভুল:", e)
            print(f"ইউটিউব: নতুন সূত্র {new}, চ্যানেল {ok}/{len(chans)}, মূল খবরে মিলল {got}")
        print(json.dumps(stats(db, now.date().isoformat()), ensure_ascii=False))
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
