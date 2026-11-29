"""মাসিক লিয়ানা: একটা মাসের সব দিনের সংবাদ বিষয় ধরে এক জায়গায় (দ-৪১; চুক্তি ISSUE.md §৫)।

    python3 scripts/news/masik.py 2026-11      # সেই মাসের news/masik/2026-11.json (শুধু দেখা: --dry)

AI নয়: সব ঘর দিনের ফাইল (news/day/), নিয়োগ-বটের ফাইল (circular/data/) থেকে গোনা আর সাজানো।
Mac-এর বট প্রতিবার প্রকাশের সময় `ensure()` ডাকে: আগের মাসের ফাইল বানায়/হালনাগাদ করে (একই ডেটা → একই ফাইল)।
পাতা বানায় build_pages.py (/news/masik/YYYY-MM/)।
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import NEWS_DIR, ROOT, read_json  # noqa: E402
from subjects import NAME, SUBJECTS, subject_of  # noqa: E402

SPECIAL_CATS = {"index", "award"}     # মাসের বিশেষ তথ্য: সূচক আর পুরস্কার


def _day_href(date: str, iid: str) -> str:
    y, m, d = date.split("-")
    return f"/news/{y}/{m}/{d}/#{iid}"


def month_items(ym: str, news_dir: Path) -> list[dict]:
    out = []
    for f in sorted((news_dir / "day").glob(f"{ym}-*.json")):
        day = read_json(f) or {}
        for it in [*day.get("top", []), *day.get("more", [])]:
            out.append({**it, "date": day.get("date") or f.stem})
    return out


def month_jobs(ym: str, root: Path) -> dict:
    n = posts = 0
    for f in sorted((root / "circular" / "data").glob(f"{ym}-*.json")):
        try:
            c = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if not str(c.get("published", "")).startswith(ym):
            continue
        n += 1
        posts += int(c.get("total_posts") or 0)
    return {"count": n, "posts": posts}


LIMIT = {"masik": None, "troimasik": 25, "batsorik": 30}   # বিষয়প্রতি খবর (চমক-মান ধরে); মাসিকে সব


def period_months(kind: str, key: str) -> list[str]:
    """masik 2026-11 → [2026-11]; troimasik 2026-q3 → [07,08,09]; batsorik 2026 → ১২ মাস।"""
    if kind == "masik":
        return [key]
    if kind == "troimasik":
        y, q = key.split("-q")
        return [f"{y}-{m:02d}" for m in range(3 * int(q) - 2, 3 * int(q) + 1)]
    return [f"{key}-{m:02d}" for m in range(1, 13)]


def build_period(kind: str, key: str, news_dir: Path | None = None, root: Path | None = None,
                 published: str | None = None) -> dict | None:
    nd = news_dir or NEWS_DIR
    rt = root or nd.parent
    months = period_months(kind, key)
    items = [x for ym in months for x in month_items(ym, nd)]
    if not items:
        return None
    lim = LIMIT[kind]
    rank = lambda x: (-int(x.get("score") or 0), x["date"], x.get("id", ""))
    subjects = []
    for skey, name, bank in SUBJECTS:
        got = sorted((x for x in items if subject_of(x) == skey), key=rank) if skey != "bangla_english" else []
        subjects.append({"key": skey, "name": name, "bank": [f"/subject/{b}/" for b in bank], "total": len(got),
                         "news": [{"id": x["id"], "date": x["date"], "title": x["title"],
                                   "href": _day_href(x["date"], x["id"]), "exam_point": x.get("exam_point", "")}
                                  for x in got[:lim]]})
    special = [{"id": x["id"], "date": x["date"], "title": x["title"], "href": _day_href(x["date"], x["id"]),
                "exam_point": x.get("exam_point", "")}
               for x in sorted((x for x in items if x.get("category") in SPECIAL_CATS), key=rank)][:8 if kind == "masik" else 12]
    days = sorted({x["date"] for x in items})
    jobs = [month_jobs(ym, rt) for ym in months]
    out = {"v": 1, "month": key, "published": published, "days": len(days), "first": days[0], "last": days[-1],
           "news_total": len(items), "subjects": subjects, "special": special,
           "jobs": {"count": sum(j["count"] for j in jobs), "posts": sum(j["posts"] for j in jobs)}, "quiz": [], "pdf": None}
    if kind != "masik":
        out = {"kind": kind, **out}
    else:
        for s in out["subjects"]:
            s.pop("total")
    return out


def build(ym: str, news_dir: Path | None = None, root: Path | None = None, published: str | None = None) -> dict | None:
    return build_period("masik", ym, news_dir, root, published)


def _write(nd: Path, kind: str, key: str, today: dt.date, root: Path | None) -> list[str]:
    path = nd / kind / f"{key}.json"
    old = read_json(path) if path.exists() else None
    data = build_period(kind, key, nd, root, published=(old or {}).get("published") or today.isoformat())
    if not data:
        return []
    data["pdf"] = (old or {}).get("pdf")            # PDF-এর ঘর masik_pdf.py বসায়; এখানে রেখে দেওয়া
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return []
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return [f"news/{kind}/{key}.json"]


def ensure_all(today: dt.date, news_dir: Path | None = None, root: Path | None = None) -> list[str]:
    """দ-৪২: শেষ হওয়া সব মাস, ত্রৈমাসিক (তিন মাসই শেষ) আর বছরের সংখ্যা। ফল: বদলানো ফাইল।"""
    nd = news_dir or NEWS_DIR
    cur = today.strftime("%Y-%m")
    have = sorted({f.stem[:7] for f in (nd / "day").glob("????-??-??.json")})
    done = [m for m in have if m < cur]
    out = []
    for m in done:
        out += _write(nd, "masik", m, today, root)
    for q in sorted({f"{m[:4]}-q{(int(m[5:]) - 1) // 3 + 1}" for m in done}):
        if max(period_months("troimasik", q)) < cur:
            out += _write(nd, "troimasik", q, today, root)
    for y in sorted({m[:4] for m in done}):
        if f"{y}-12" < cur:
            out += _write(nd, "batsorik", y, today, root)
    return out


def prev_month(today: dt.date) -> str:
    first = today.replace(day=1)
    return (first - dt.timedelta(days=1)).strftime("%Y-%m")


def ensure(today: dt.date, news_dir: Path | None = None, root: Path | None = None) -> list[str]:
    """আগের মাসের ফাইল বানায় বা হালনাগাদ করে। ফল: বদলানো ফাইল (রিপো-মূল থেকে)।"""
    return _write(news_dir or NEWS_DIR, "masik", prev_month(today), today, root)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    ym = args[0] if args else prev_month(dt.date.today())
    d = build(ym, published=dt.date.today().isoformat())
    if not d:
        print(f"{ym}: কোনো দিনের ফাইল নেই")
        sys.exit(1)
    print(f"{ym}: {d['days']} দিন, {d['news_total']} সংবাদ; "
          + ", ".join(f"{s['name']} {len(s['news'])}" for s in d["subjects"])
          + f"; বিশেষ {len(d['special'])}; নিয়োগ {d['jobs']['count']} ({d['jobs']['posts']} পদ)")
    if "--dry" not in sys.argv:
        p = NEWS_DIR / "masik" / f"{ym}.json"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"লেখা হলো: {p.relative_to(ROOT)}")
