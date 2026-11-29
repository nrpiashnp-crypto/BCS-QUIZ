"""দৈনিক লিয়ানার "চলমান নিয়োগের প্রস্তুতি" (দ-৩১; চুক্তি ISSUE.md §২.৬)। AI নয়, স্ক্রিপ্টে।

উৎস: LY Course-এর যৌথ কোর্সের রুটিন, Lyanna_data `pilot/combined-dec-2026/routines/merito-*.json` — **শুধু পড়া**।
প্রতিটা ফাইলে `batch` (নাম), `start`, `end`, আর `exams` (প্রতিদিনের কাজ: date, no, title, kind)।
ফোল্ডার খোঁজা হয়: পরিবেশ-চলক `LYANNA_DATA` (রিপোর মূল) → BCS-QUIZ-এর পাশের `Lyanna_data`/`lyanna_data`।
না পেলে প্রস্তুতি খালি (পাতায় বাক্স লুকানো); সংখ্যা তবু বের হয়।

সারি: কোর্স চলছে → আজকের কাজ ("টাস্ক n, <টপিক>"); শুরুর আগে শুধু সাইটে ফ্রি কোর্সের পাতা থাকলে (ব্যাচের তারিখ
পাতায় দেখানো হয় না: ব্যাচ মেরিটোর, তার ঘোষণা আমাদের কাজ নয়); শেষ হলে বাদ।
লিংক: সাইটে কোর্সের পাতা থাকলে সেটা, নইলে /running/ (চলমান নিয়োগের সব প্রস্তুতি)।
"""
from __future__ import annotations

import datetime as dt
import json
import os
from pathlib import Path

ROUTINES = Path("pilot") / "combined-dec-2026" / "routines"
SOON_DAYS = 30
# রুটিনের ফাইল-নাম → সাইটে সেই কোর্সের পাতা (থাকলে)। পাতা না থাকলে /running/।
SITE_PAGE = {"pb2": "running/petrobangla", "sr": "running/sub-registrar"}
KIND_BN = {"revision": "রিভিশন", "model": "মডেল টেস্ট", "bench-start": "শুরুর যাচাই", "bench-end": "শেষ যাচাই"}


def routines_dir(root: Path) -> Path | None:
    cands = []
    if os.environ.get("LYANNA_DATA"):
        cands.append(Path(os.environ["LYANNA_DATA"]))
    cands += [root.parent / "Lyanna_data", root.parent / "lyanna_data"]
    for c in cands:
        if (c / ROUTINES).is_dir():
            return c / ROUTINES
    return None


def _read(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def section_prep(date: str, root: Path, src: Path | None = None) -> list[dict]:
    """`date` = সংখ্যার তারিখ। ফল: [{exam, key, start, end, days_left, today?, href}] শুরুর তারিখ ধরে।"""
    src = src or routines_dir(root)
    if not src:
        return []
    d = dt.date.fromisoformat(date)
    out = []
    for f in sorted(src.glob("merito-*.json")):
        r = _read(f)
        if not isinstance(r, dict) or not r.get("batch") or not r.get("start") or not r.get("end"):
            continue
        key = f.stem.removeprefix("merito-")
        start, end = dt.date.fromisoformat(r["start"][:10]), dt.date.fromisoformat(r["end"][:10])
        if d > end or (start - d).days > SOON_DAYS:
            continue
        page = SITE_PAGE.get(key)
        href = f"/{page}/" if page and (root / page / "index.html").exists() else "/running/"
        row = {"exam": r["batch"], "key": key, "start": start.isoformat(), "end": end.isoformat(),
               "days_left": max(0, (start - d).days), "href": href}
        if start > d and href == "/running/":
            continue
        if start <= d:
            ex = next((e for e in r.get("exams", []) if e.get("date") == date and e.get("title")), None)
            if ex:
                row["today"] = {"no": ex.get("no"), "title": ex["title"], "kind": ex.get("kind", "study")}
        out.append(row)
    return sorted(out, key=lambda x: (x["start"], x["exam"]))
