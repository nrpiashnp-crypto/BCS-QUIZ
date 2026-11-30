"""দিনের হালনাগাদের হিসাব (দ-১০৯ক, দৈনিক লিয়ানা বার্তাকক্ষ, ৩০/১১/২০২৬)। AI নেই; শুধু স্ক্রিপ্ট।

`run_daily.py --update` (দ-১০৯খ) প্রতি ঘণ্টায় এটা দিয়ে ঠিক করবে কী নতুন আর AI ডাকা চলবে কি না:
- `known_keys(day)`: আজকের দিনের ফাইলে যা ছাপা হয়ে গেছে, তার সব তথ্যসূত্রের ঠিকানার ছাপ (pool.urlkey)।
- `fresh_items(items, day)`: ভাণ্ডারের সারি থেকে আগে ছাপা খবরের লিংক বাদ।
- `new_groups(groups, day)`: দলের কোনো সদস্য আগে ছাপা হলে বা শিরোনাম প্রায় এক হলে পুরো দল বাদ (একই ঘটনা দুবার নয়)।
- `Budget`: AI-ডাকের খাতা (`ai-calls.jsonl`, শুধু বাড়ে): ঘণ্টায় ≤৩, দিনে ≤৬০ (বিনা খরচের সীমার অনেক নিচে)।
"""
from __future__ import annotations

import datetime as dt
import json
import unicodedata
from pathlib import Path

from pool import DHAKA, urlkey

PER_HOUR = 3
PER_DAY = 60


def day_items(day: dict | None) -> list[dict]:
    return [*((day or {}).get("top") or []), *((day or {}).get("more") or [])]


def known_keys(day: dict | None) -> set[str]:
    keys = set()
    for it in day_items(day):
        for s in it.get("sources") or []:
            if s.get("url"):
                keys.add(urlkey(s["url"]))
    return keys


def _norm(t: str) -> str:
    """ছোট হাতের, যতিচিহ্ন বাদ (বাংলার কার-চিহ্ন অক্ষত: \\w সেগুলো ভাঙে, তাই unicodedata)।"""
    t = "".join(" " if unicodedata.category(c)[0] in "PSZ" else c for c in (t or "").lower())
    return " ".join(t.split())


def _words(t: str) -> set[str]:
    return {w for w in _norm(t).split() if len(w) > 2}


def same_story(a: str, b: str, cut: float = 0.6) -> bool:
    """শিরোনামের শব্দ মিলিয়ে একই ঘটনা কি না (Jaccard ≥ cut)।"""
    wa, wb = _words(a), _words(b)
    if not wa or not wb:
        return False
    return len(wa & wb) / len(wa | wb) >= cut


def fresh_items(items: list[dict], day: dict | None) -> list[dict]:
    known = known_keys(day)
    return [it for it in items if urlkey(it.get("url", "")) not in known]


def new_groups(groups: list[dict], day: dict | None) -> list[dict]:
    known = known_keys(day)
    titles = [it.get("title", "") for it in day_items(day)]
    out = []
    for g in groups:
        if any(urlkey(m.get("url", "")) in known for m in g.get("members", [])):
            continue
        heads = [g.get("topic", ""), *(m.get("title", "") for m in g.get("members", [])[:3])]
        if any(same_story(h, t) for h in heads for t in titles):
            continue
        out.append(g)
    return out


class Budget:
    """AI-ডাকের খাতা। প্রতিটা ডাক (বাছাই বা লেখা) আগে `take()`; False হলে ডাক নয়, পরের ঘণ্টায়।"""

    def __init__(self, path: Path, per_hour: int = PER_HOUR, per_day: int = PER_DAY):
        self.path, self.per_hour, self.per_day = Path(path), per_hour, per_day

    def _rows(self) -> list[dict]:
        try:
            lines = self.path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return []
        rows = []
        for ln in lines:
            try:
                rows.append(json.loads(ln))
            except ValueError:
                continue
        return rows

    def used(self, now: dt.datetime) -> tuple[int, int]:
        now = now.astimezone(DHAKA)
        d, h = now.date().isoformat(), now.strftime("%Y-%m-%dT%H")
        rows = self._rows()
        return (sum(1 for r in rows if str(r.get("ts", "")).startswith(h)),
                sum(1 for r in rows if str(r.get("ts", "")).startswith(d)))

    def left(self, now: dt.datetime) -> int:
        hour, day = self.used(now)
        return max(0, min(self.per_hour - hour, self.per_day - day))

    def take(self, now: dt.datetime, what: str) -> bool:
        if self.left(now) <= 0:
            return False
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"ts": now.astimezone(DHAKA).isoformat(timespec="seconds"), "what": what},
                               ensure_ascii=False) + "\n")
        return True
