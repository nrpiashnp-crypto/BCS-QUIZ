"""দৈনিক লিয়ানার সংখ্যা: গতকালের দিন-ফাইল + নিয়োগ-বটের ফাইল + নোটিশ থেকে `news/issue/YYYY-MM-DD.json` (দ-১২)।
চুক্তি: scripts/news/ISSUE.md §২-৪। AI নয়: সব লাইন ছাঁচে, সব সংখ্যা উৎস-ফাইলের ঘর থেকে গোনা।

    python3 scripts/news/issue.py 2026-11-28          # সেই তারিখের সংখ্যা দেখায় (--write দিলে ফাইলে লেখে)

বিষয়ের প্রশ্ন questions.py থেকে (দ-২২), প্রস্তুতি prep.py থেকে (দ-৩১)। লিয়ানায় আজ `data/lyanna-today.json` থেকে (দ-৩২খ; ফাইলটা LY Sites-এর)। এখনো খালি: যাচাই (দ-৫২)।
পাতা বানাবে build_pages.py (দ-১৩); Mac-এর বট `ensure()` ডাকবে (দ-১৪)।
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import NEWS_DIR, read_json  # noqa: E402
from subjects import SUBJECTS, subject_of  # noqa: E402
import questions as qbank  # noqa: E402
from prep import section_prep  # noqa: E402

_BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
GLANCE_MAX = 4
TOP_MAX = 3
SUBJECT_NEWS_MAX = 3
CLOSING_DAYS = 3
NOTICE_RECENT = 3          # নোটিশের তারিখ সংখ্যার কত দিনের মধ্যে হলে দেখানো
NOTICE_ORG_FIRST = ("পাবলিক সার্ভিস কমিশন", "পিএসসি", "বাংলাদেশ ব্যাংক", "জাতীয় নিরাপত্তা গোয়েন্দা")
KIND_BN = {"result": "ফল", "admit": "প্রবেশপত্র", "schedule": "সময়সূচি", "other": "নোটিশ"}


def bn(x) -> str:
    return str(x).translate(_BN)


def day_href(date: str, iid: str | None = None) -> str:
    y, m, d = date.split("-")
    return f"/news/{y}/{m}/{d}/" + (f"#{iid}" if iid else "")


def _score(x: dict) -> int:
    try:
        return int(x.get("score") or 0)
    except (TypeError, ValueError):
        return 0


def _rank(x: dict):
    return (-_score(x), x.get("id", ""))


def _read(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


# ---------- উৎস ----------

def day_items(news_dir: Path, date: str) -> list[dict]:
    day = read_json(news_dir / "day" / f"{date}.json") or {}
    return [x for x in [*day.get("top", []), *day.get("more", [])] if x.get("id") and x.get("title")]


def circulars(root: Path) -> list[dict]:
    out = []
    for f in sorted((root / "circular" / "data").glob("*.json")):
        if f.name == "open.json":
            continue
        c = _read(f)
        if c and c.get("id"):
            out.append(c)
    return out


def notice_files(root: Path) -> list[dict]:
    folder = root / "circular" / "data" / "notices"
    return [n for n in (_read(f) for f in sorted(folder.glob("*.json"))) if n and n.get("id")] if folder.is_dir() else []


# ---------- ভাগ ----------

def section_top(items: list[dict], date: str) -> list[dict]:
    return [{"id": x["id"], "title": x["title"], "subject": subject_of(x), "href": day_href(date, x["id"])}
            for x in sorted(items, key=_rank)[:TOP_MAX]]


def _job_row(c: dict) -> dict | None:
    if not c.get("notice"):                 # মূল প্রতিষ্ঠানের নোটিশ ছাড়া সারি নয়
        return None
    posts = c.get("posts") or []
    first = (posts[0].get("name") if posts and isinstance(posts[0], dict) else "") or ""
    post = first + (f" + আরও {bn(len(posts) - 1)}টা পদ" if len(posts) > 1 else "")
    try:
        total = int(c.get("total_posts") or 0)
    except (TypeError, ValueError):
        total = 0
    return {"id": c["id"], "org": c.get("org", ""), "post": post, "posts": total,
            "deadline": str(c.get("apply_end") or "")[:10] or None,
            "href": f"/circular/{c['id']}/", "notice": c["notice"]}


def section_jobs(cs: list[dict], date: str, news_date: str, root: Path) -> dict:
    end = (dt.date.fromisoformat(date) + dt.timedelta(days=CLOSING_DAYS)).isoformat()
    page_ok = lambda c: (root / "circular" / c["id"] / "index.html").exists()
    new, closing, open_total = [], [], 0
    for c in cs:
        dl = str(c.get("apply_end") or "")[:10]
        if dl and dl >= date:
            open_total += 1
        row = _job_row(c)
        if not row or not page_ok(c):
            continue
        if str(c.get("added") or "") == news_date:
            new.append(row)
        if dl and date <= dl <= end:
            closing.append(row)
    new.sort(key=lambda r: (-r["posts"], r["id"]))
    closing.sort(key=lambda r: (r["deadline"], -r["posts"], r["id"]))
    return {"new": new, "closing": closing, "open_total": open_total, "new_posts": sum(r["posts"] for r in new)}


def section_notices(ns: list[dict], date: str, news_date: str) -> list[dict]:
    since = (dt.date.fromisoformat(date) - dt.timedelta(days=NOTICE_RECENT)).isoformat()
    keep = [n for n in ns if n.get("notice") and n.get("title")
            and (str(n.get("added") or "") == news_date or since <= str(n.get("date") or "") <= date)
            and str(n.get("date") or "") <= date]
    first = lambda n: next((i for i, o in enumerate(NOTICE_ORG_FIRST) if o in (n.get("org") or "")), len(NOTICE_ORG_FIRST))
    keep.sort(key=lambda n: (first(n), -int(str(n.get("date", "0000-00-00")).replace("-", "")), n["id"]))
    return [{"id": n["id"], "org": n.get("org", ""), "title": n["title"], "kind": n.get("kind") or "other",
             "date": n.get("date"), "notice": n["notice"]} for n in keep]


def section_subjects(items: list[dict], date: str, issue_date: str | None = None, root: Path | None = None,
                     used: dict | None = None) -> list[dict]:
    out = []
    for key, name, _bank in SUBJECTS:
        got = [] if key == "bangla_english" else sorted((x for x in items if subject_of(x) == key), key=_rank)
        qs = []
        if root is not None:
            text = " ".join(f"{x.get('title', '')} {x.get('exam_point', '')}" for x in got)
            qs = [q for q in qbank.pick(root, key, issue_date or date, text, used or {}) if qbank.check(root, q)]
        out.append({"key": key, "name": name,
                    "news": [{"id": x["id"], "title": x["title"], "href": day_href(date, x["id"])}
                             for x in got[:SUBJECT_NEWS_MAX]],
                    "news_total": len(got),
                    "questions": qs,
                    "href": f"/news/bishoy/{key}/"})
    return out


TODAY_MAX = 3
TODAY_KINDS = ("live", "sheet", "book", "course", "quiz")


def section_lyanna_today(date: str, root: Path) -> list[dict]:
    """লিয়ানায় আজ (দ-৩২খ): সাইটের নিজের ছোট তালিকা `data/lyanna-today.json` (LY Sites/LY Course লেখে; এখানে শুধু পড়া)।
    গড়ন: {"items": [{"kind", "text", "href", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}]}; সংখ্যার তারিখ from-to-র মধ্যে
    হলে দেখায়। লিংক সাইটের ভেতরের হতে হবে (/…)। ফাইল না থাকলে খালি, বাক্স লুকানো।"""
    data = _read(root / "data" / "lyanna-today.json") or {}
    out = []
    for x in data.get("items", []) if isinstance(data, dict) else []:
        if not isinstance(x, dict) or x.get("kind") not in TODAY_KINDS or not x.get("text"):
            continue
        href = str(x.get("href") or "")
        if not href.startswith("/") or href.startswith("//"):
            continue
        if str(x.get("from") or "0000")[:10] <= date <= str(x.get("to") or "9999")[:10]:
            out.append({"kind": x["kind"], "text": str(x["text"])[:90], "href": href})
    return out[:TODAY_MAX]


def section_glance(jobs: dict, notices: list[dict], prep: list[dict], top: list[dict]) -> list[dict]:
    g = []
    if jobs["new"]:
        g.append({"kind": "jobs_new", "text": f"{bn(len(jobs['new']))}টা নতুন বিজ্ঞপ্তি, মোট পদ {bn(jobs['new_posts'])}",
                  "go": "নিয়োগ", "href": "#niyog"})
    if jobs["closing"]:
        g.append({"kind": "jobs_closing", "text": f"আবেদন শেষ ৩ দিনে: {bn(len(jobs['closing']))}টা বিজ্ঞপ্তি",
                  "go": "নিয়োগ", "href": "#niyog"})
    if notices:
        n = notices[0]
        g.append({"kind": "notice", "text": f"{n['org']}: {n['title']}", "go": KIND_BN.get(n["kind"], "নোটিশ"),
                  "href": "#notice"})
    p = next((x for x in prep if x.get("today")), None)      # চলমান কোর্সের আজকের কাজ (দ-৩১)
    if p:
        g.append({"kind": "prep", "text": f"{p['exam']}: আজ {prep_task(p['today'])}", "go": "প্রস্তুতি", "href": "#prep"})
    if not g and top:
        g.append({"kind": "news", "text": f"গতকালের প্রধান খবর: {top[0]['title']}", "go": "খবর", "href": top[0]["href"]})
    return g[:GLANCE_MAX]


def prep_task(t: dict) -> str:
    from prep import KIND_BN as PK
    return (f"টাস্ক {bn(t['no'])}, " if t.get("no") else "") + (t["title"] if t.get("kind", "study") == "study" else PK.get(t["kind"], t["title"]))


MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"]


def bn_date(iso: str) -> str:
    d = dt.date.fromisoformat(iso[:10])
    return f"{bn(d.day)} {MONTHS[d.month - 1]}"


def week_top(news_dir: Path, news_date: str, n: int = 5) -> list[dict]:
    end = dt.date.fromisoformat(news_date)
    pool = []
    for i in range(7):
        d = (end - dt.timedelta(days=i)).isoformat()
        pool += [{**x, "_d": d} for x in day_items(news_dir, d)]
    pool.sort(key=lambda x: (-_score(x), x["_d"], x["id"]))
    return [{"id": x["id"], "date": x["_d"], "title": x["title"], "subject": subject_of(x), "href": day_href(x["_d"], x["id"])}
            for x in pool[:n]]


# ---------- পরীক্ষা (ISSUE.md §৩) ----------

def _href_ok(h: str, root: Path) -> bool:
    if h.startswith("#") or h.startswith(("https://", "http://")):
        return True                          # মূল প্রতিষ্ঠানের লিংক (টেলিটকের অনেক নোটিশ এখনো http)
    if h.startswith("/news/bishoy/"):
        return True                          # দ-২৩-এ বানানো হবে; সংখ্যার পাতাই একে লুকিয়ে রাখবে ততদিন
    path = h.split("#", 1)[0].strip("/")
    if path.startswith("news/") and len(path.split("/")) == 4:      # দিনের পাতা: news/YYYY/MM/DD → day-ফাইল আছে কি না
        _, y, m, d = path.split("/")
        return (root / "news" / "day" / f"{y}-{m}-{d}.json").exists() or (root / path / "index.html").exists()
    return (root / path / "index.html").exists()


def _hrefs(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == "href" and isinstance(v, str):
                yield v
            elif k == "notice" and isinstance(v, str):
                yield v
            else:
                yield from _hrefs(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _hrefs(v)


def check(part, root: Path) -> list[str]:
    return [h for h in _hrefs(part) if not _href_ok(h, root)]


# ---------- মূল ----------

def build(date: str, news_dir: Path | None = None, root: Path | None = None, generated_at: str | None = None) -> dict | None:
    """`date` = সংখ্যার তারিখ; খবর আগের দিনের। খবর, নিয়োগ, নোটিশ — সব খালি হলে None।"""
    nd = news_dir or NEWS_DIR
    rt = root or nd.parent
    d = dt.date.fromisoformat(date)
    news_date = (d - dt.timedelta(days=1)).isoformat()
    weekday = (d.weekday() + 1) % 7              # 0=রবি … 6=শনি
    template = "weekend" if weekday in (6, 0) else "daily"
    items = day_items(nd, news_date)

    parts = {
        "top": section_top(items, news_date),
        "jobs": section_jobs(circulars(rt), date, news_date, rt),
        "notices": section_notices(notice_files(rt), date, news_date),
        "subjects": section_subjects(items, news_date, date, rt, _read(nd / "issue" / "used.json") or {}),
        "prep": section_prep(date, rt),
        "lyanna_today": section_lyanna_today(date, rt),
    }
    skipped = []
    for k in list(parts):
        bad = check(parts[k], rt)
        if bad:
            skipped.append({"part": k, "why": "লিংক নেই: " + ", ".join(bad[:3])})
            parts[k] = {"new": [], "closing": [], "open_total": parts[k]["open_total"], "new_posts": 0} if k == "jobs" else []
    for k, empty in (("top", not parts["top"]), ("notices", not parts["notices"]),
                     ("jobs", not (parts["jobs"]["new"] or parts["jobs"]["closing"]))):
        if empty and not any(s["part"] == k for s in skipped):
            skipped.append({"part": k, "why": "খালি"})
    if not items and not parts["jobs"]["new"] and not parts["jobs"]["closing"] and not parts["notices"]:
        return None

    out = {"v": 1, "date": date, "news_date": news_date, "weekday": weekday, "template": template,
           "generated_at": generated_at or dt.datetime.now(dt.timezone(dt.timedelta(hours=6))).isoformat(timespec="minutes"),
           "method": "script",
           "glance": section_glance(parts["jobs"], parts["notices"], parts["prep"], parts["top"]),
           **parts, "checks": [],
           "counts": {"news": len(items), "jobs_new": len(parts["jobs"]["new"]), "posts_new": parts["jobs"]["new_posts"],
                      "closing": len(parts["jobs"]["closing"]), "notices": len(parts["notices"]),
                      "questions": sum(len(x["questions"]) for x in parts["subjects"])},
           "skipped": skipped}
    if template == "weekend":
        out["week"] = {"top": week_top(nd, news_date), "quiz": []}     # কুইজ দ-২২
    return out


def ensure(today: dt.date, news_dir: Path | None = None, root: Path | None = None) -> list[str]:
    """আজকের সংখ্যা বানায় বা হালনাগাদ করে (বিষয়বস্তু একই থাকলে ছোঁয় না)। ফল: বদলানো ফাইল।"""
    nd = news_dir or NEWS_DIR
    date = today.isoformat()
    path = nd / "issue" / f"{date}.json"
    old = _read(path) if path.exists() else None
    data = build(date, nd, root)
    if not data:
        return []
    if old:
        data["generated_at"] = old.get("generated_at", data["generated_at"])
        if {**old, "generated_at": None} == {**data, "generated_at": None}:
            return []
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    used_path = nd / "issue" / "used.json"                 # ৯০ দিনে একই প্রশ্ন নয়: প্রশ্ন → প্রথম যে সংখ্যায় এল
    used = _read(used_path) or {}
    for sub in data["subjects"]:
        for q in sub["questions"]:
            used.setdefault(qbank.ref_key(q["ref"]), date)
    used_path.write_text(json.dumps(dict(sorted(used.items())), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    idx_path = nd / "issue" / "index.json"
    idx = _read(idx_path) or {"issues": []}
    dates = sorted({*idx.get("issues", []), date}, reverse=True)
    idx_path.write_text(json.dumps({"latest": dates[0], "issues": dates}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return [f"news/issue/{date}.json", "news/issue/index.json", "news/issue/used.json"]


def summary(d: dict) -> str:
    sub = ", ".join(f"{s['name']} {s['news_total']}" for s in d["subjects"] if s["key"] != "bangla_english")
    lines = [f"{d['date']} ({d['template']}; খবর {d['news_date']}): খবর {d['counts']['news']}, নতুন বিজ্ঞপ্তি "
             f"{d['counts']['jobs_new']} ({d['counts']['posts_new']} পদ), শেষ ৩ দিনে {d['counts']['closing']}, "
             f"নোটিশ {d['counts']['notices']}; {sub}"]
    lines += [f"  · {g['text']}" for g in d["glance"]]
    if d["skipped"]:
        lines.append("  বাদ: " + "; ".join(f"{s['part']} ({s['why']})" for s in d["skipped"]))
    return "\n".join(lines)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    date = args[0] if args else dt.datetime.now(dt.timezone(dt.timedelta(hours=6))).date().isoformat()
    data = build(date)
    if not data:
        print(f"{date}: খবর, নিয়োগ, নোটিশ কিছুই নেই; সংখ্যা নয়")
        sys.exit(1)
    print(summary(data))
    if "--write" in sys.argv:
        print("লেখা হলো:", ensure(dt.date.fromisoformat(date)))
    elif "--json" in sys.argv:
        print(json.dumps(data, ensure_ascii=False, indent=1))
