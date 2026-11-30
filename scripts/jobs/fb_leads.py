"""ফেসবুকের নিয়োগ-সূত্র (দ-১২৪; বার্তাকক্ষের নির্দেশ দফা ৪ক; পিয়াসের উত্তর ৩: ফেসবুক শুধু খোঁজার সূত্র)।

- পড়ে LY Data-র ফেসবুক-সংগ্রাহকের ফল, শুধু-পড়া:
  ১. `~/job-updates/out/bigyopti/<দিন>.jsonl` (নির্দেশনা `claude/dainik/ly-data-brief.md`), না থাকলে
  ২. `~/lyanna-fb-collector/fb.db` (`mode=ro`) — শুধু `post_entities`-এর প্রতিষ্ঠান-নাম আর গোনা।
- ফল শুধু প্রতিষ্ঠানের নাম + কয়টা আলাদা গ্রুপে এল + (থাকলে) সরকারি লিংক। পোস্টের লেখা, পোস্টদাতা, গ্রুপের নাম বা
  ফেসবুকের লিংক কখনো পড়া হয় না, তাই রিপো, সাইট বা খাতায় যাওয়ার পথও নেই।
- সূত্র ছাপার ভিত্তি নয়: শুধু jobs-review.html-এ "ফেসবুকের সূত্র" আর অনুমোদন-সারির `niyog` তালিকায় যায়;
  প্রকাশ আগের মতো শুধু প্রতিষ্ঠানের নিজের বিজ্ঞপ্তি থেকে।
- `python3 fb_leads.py [--days 2]`  সূত্রের তালিকা ছাপে (বা "আজ সূত্র নেই")
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import sys
from pathlib import Path

DHAKA = dt.timezone(dt.timedelta(hours=6))
HOME = Path.home()
OUT_DIR = Path(os.environ.get("LYANNA_FB_OUT", HOME / "job-updates" / "out" / "bigyopti"))
FB_DB = Path(os.environ.get("LYANNA_FB_DB", HOME / "lyanna-fb-collector" / "fb.db"))
SOURCES = Path(__file__).resolve().parent / "sources.json"
MIN_GROUPS = 2                       # একটা গ্রুপের একটা পোস্ট সূত্র নয়
KINDS = {"circular", "result", "admit", "exam_date", "cancel", "other"}
OFFICIAL = re.compile(r"^https?://([a-z0-9-]+\.)*(gov\.bd|teletalk\.com\.bd|[a-z0-9-]+\.org\.bd|bb\.org\.bd)(/|$)", re.I)


def _day_range(today: dt.date, days: int) -> list[str]:
    return [(today - dt.timedelta(days=i)).isoformat() for i in range(days)]


def from_out(out_dir: Path, days: list[str]) -> list[dict] | None:
    """LY Data-র ফাইল থেকে; একটাও ফাইল না থাকলে None (তখন fb.db)।"""
    files = [out_dir / f"{d}.jsonl" for d in days if (out_dir / f"{d}.jsonl").exists()]
    if not files:
        return None
    rows: dict[str, dict] = {}
    for f in files:
        for ln in f.read_text(encoding="utf-8").splitlines():
            try:
                r = json.loads(ln)
            except ValueError:
                continue
            org = str(r.get("org") or "").strip()
            if not org or r.get("past_ref"):
                continue
            url = r.get("official_url")
            lead = {"org": org, "org_name": str(r.get("org_name") or org)[:80],
                    "kind": r.get("kind") if r.get("kind") in KINDS else "other",
                    "groups": int(r.get("groups") or 0), "first_seen": r.get("first_seen"), "last_seen": r.get("last_seen"),
                    "official_url": url if isinstance(url, str) and OFFICIAL.match(url) else None,
                    "deadline": r.get("deadline") if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(r.get("deadline") or "")) else None,
                    "via": "out"}
            old = rows.get(org)
            if old is None or lead["groups"] > old["groups"]:
                rows[org] = lead
    return list(rows.values())


def from_db(db_path: Path, days: list[str]) -> list[dict]:
    """fb.db থেকে, শুধু-পড়া: প্রতিষ্ঠান-নাম আর আলাদা গ্রুপ গোনা। লেখার কোনো ঘর SELECT-এ নেই।"""
    if not db_path.exists():
        return []
    db = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=30)
    try:
        q = f"""SELECT e.canonical, COALESCE(g.name, e.canonical), COUNT(DISTINCT p.group_slug),
                       MIN(p.fetched_at), MAX(p.fetched_at)
                FROM post_entities e JOIN posts p ON p.post_id = e.post_id
                LEFT JOIN (SELECT canonical, MIN(name) AS name FROM gazetteer WHERE kind='org' GROUP BY canonical) g
                       ON g.canonical = e.canonical
                WHERE e.kind = 'org' AND COALESCE(p.is_ad, 0) = 0 AND COALESCE(p.promo, 0) = 0
                  AND COALESCE(p.is_past_reference, 0) = 0 AND p.dup_of IS NULL
                  AND COALESCE(p.topic, 'circular') = 'circular'
                  AND substr(p.fetched_at, 1, 10) IN ({','.join('?' * len(days))})
                GROUP BY e.canonical"""
        rows = db.execute(q, days).fetchall()
    except sqlite3.Error:
        return []
    finally:
        db.close()
    return [{"org": c, "org_name": str(n)[:80], "kind": "circular", "groups": g, "first_seen": a, "last_seen": b,
             "official_url": None, "deadline": None, "via": "fb.db"} for c, n, g, a, b in rows]


def known_names(path: Path = SOURCES) -> list[str]:
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [s.get("org", "") for s in d.get("sources", []) if s.get("org")]


def _norm(s: str) -> str:
    return re.sub(r"[\s,।\-()]+", "", s or "")


def in_sources(lead: dict, names: list[str]) -> bool:
    n = _norm(lead["org_name"])
    return bool(n) and any(n in _norm(x) or _norm(x) in n for x in names if _norm(x))


def leads(today: dt.date | None = None, days: int = 2, out_dir: Path = OUT_DIR, db_path: Path = FB_DB,
          min_groups: int = MIN_GROUPS, sources: Path = SOURCES) -> list[dict]:
    today = today or dt.datetime.now(DHAKA).date()
    ds = _day_range(today, days)
    got = from_out(out_dir, ds)
    if got is None:
        got = from_db(db_path, ds)
    names = known_names(sources)
    out = []
    for lead in got:
        if lead["groups"] < min_groups:
            continue
        lead["in_sources"] = in_sources(lead, names)
        out.append(lead)
    out.sort(key=lambda x: (x["in_sources"], -x["groups"], x["org"]))
    return out


def lead_id(lead: dict, day: str) -> str:
    return hashlib.sha1(f"{lead['org']}|{lead['kind']}|{day}".encode()).hexdigest()[:12]


def to_review(found: list[dict], base: Path | None, day: str) -> int:
    """অনুমোদন-সারির `niyog.jsonl`-এ যোগ (একই দিনের একই সূত্র একবারই)। ফেরত: কয়টা নতুন।"""
    if base is None or not found:
        return 0
    base.mkdir(parents=True, exist_ok=True)
    p = base / "niyog.jsonl"
    have = set()
    try:
        for ln in p.read_text(encoding="utf-8").splitlines():
            try:
                have.add(str(json.loads(ln).get("id")))
            except ValueError:
                continue
    except OSError:
        pass
    n = 0
    with p.open("a", encoding="utf-8") as f:
        for lead in found:
            i = lead_id(lead, day)
            if i in have:
                continue
            have.add(i)
            note = (f"ফেসবুকে {lead['groups']}টা গ্রুপে · "
                    + ("আমাদের উৎসে আছে" if lead["in_sources"] else "আমাদের উৎসে নেই — নিজের নোটিশ-পাতা খুঁজুন (দ-১২৫)"))
            f.write(json.dumps({"id": i, "date": day, "title": f"{lead['org_name']} ({lead['kind']})",
                                "url": lead.get("official_url") or "", "note": note, "org": lead["org"]},
                               ensure_ascii=False) + "\n")
            n += 1
    return n


def review_dir() -> Path | None:
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "news" / "mac"))
        import review_server  # noqa: E402
        env = os.environ.get("LYANNA_REVIEW_DIR")
        return Path(env) if env else review_server.review_dir()
    except Exception:  # noqa: BLE001
        return None


def main(argv: list[str]) -> int:
    days = int(argv[argv.index("--days") + 1]) if "--days" in argv else 2
    found = leads(days=days)
    if not found:
        print("আজ সূত্র নেই")
        return 0
    for x in found:
        print(f"{x['org_name']} · {x['kind']} · {x['groups']}টা গ্রুপ · "
              f"{'উৎসে আছে' if x['in_sources'] else 'উৎসে নেই'} · {x['via']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
