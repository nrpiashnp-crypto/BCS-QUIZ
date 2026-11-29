"""দৈনিক লিয়ানার বিষয় ধরে ২টা প্রশ্ন (দ-২২; চুক্তি ISSUE.md §২.৫)। AI নয়, AI-বানানো প্রশ্নও নয়।

উৎস শুধু সাইটের প্রকাশিত প্রশ্নব্যাংক: `subject/idx/<বিষয়>.json` (টপিক) আর `subject/data/t/<টপিক>/<সেট>.json`।
নেওয়া হয় শুধু আগের পরীক্ষার প্রশ্ন (সেট b* = বিসিএস, x* = অন্য নিয়োগ পরীক্ষা), যার উৎস-চিহ্ন (`s`), উত্তর (`a`)
আর ব্যাখ্যা (`e`) আছে। টপিক বাছাই: খবরের শিরোনাম/তথ্যে টপিকের নামের শব্দ মিললে সেটা আগে; না মিললে দিন ধরে
সিলেবাস ঘুরিয়ে। ৯০ দিনে একই প্রশ্ন নয় (`news/issue/used.json`)। একই তারিখ → একই প্রশ্ন।
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
from pathlib import Path

from subjects import BANK

PER_SUBJECT = 2
NO_REPEAT_DAYS = 90
_STOP = {"ও", "এবং", "আর", "বা", "ও", "এর", "সম্পর্কিত", "বিষয়ক", "বিভিন্ন", "অন্যান্য", "গুরুত্বপূর্ণ", "পরিচয়",
         "বাংলাদেশ", "বাংলাদেশের", "আন্তর্জাতিক", "অর্থনীতি", "বিজ্ঞান", "নতুন", "পুরোনো", "প্রধান"}
_WORD = re.compile(r"[ঀ-৿A-Za-z]{3,}")


def _read(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def ref_key(r: dict) -> str:
    return f"{r['t']}/{r['s']}/{r['i']}"


def _h(*parts) -> str:
    return hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()


def banks_for(key: str, date: str) -> list[str]:
    b = BANK[key]
    if key == "bangla_english":                       # দিন পালা করে বাংলা, ইংরেজি
        return [b[dt.date.fromisoformat(date).toordinal() % 2]]
    return b


def topics(root: Path, bank: str) -> list[dict]:
    idx = _read(root / "subject" / "idx" / f"{bank}.json") or {}
    return [t for t in idx.get("t", []) if (t.get("b", 0) or 0) + (t.get("x", 0) or 0) > 0]


def _words(s: str) -> set[str]:
    return {w for w in _WORD.findall(s or "") if w not in _STOP}


def topic_order(tps: list[dict], news_text: str, date: str, key: str) -> list[dict]:
    """খবরের সঙ্গে নামের শব্দ মিলে যাওয়া টপিক আগে (বেশি মিল আগে); বাকিগুলো দিন ধরে ঘোরানো ক্রমে।"""
    nw = _words(news_text)
    hit = sorted(((len(_words(t["name"]) & nw), t) for t in tps), key=lambda x: -x[0])
    matched = [t for n, t in hit if n > 0]
    rest = [t for t in tps if t not in matched]
    if rest:
        k = (dt.date.fromisoformat(date).toordinal() + int(_h(key)[:4], 16)) % len(rest)
        rest = rest[k:] + rest[:k]
    return matched + rest


def good(q: dict) -> bool:
    o = q.get("o") or []
    a = q.get("a")
    return (bool(q.get("q")) and bool(str(q.get("s") or "").strip()) and bool(str(q.get("e") or "").strip())
            and isinstance(a, int) and 0 <= a < len(o) and len(o) >= 2)


def candidates(root: Path, tid: str) -> list[tuple[dict, dict]]:
    out = []
    folder = root / "subject" / "data" / "t" / tid
    for f in sorted(folder.glob("*.json")):
        if f.stem[:1] not in ("b", "x"):
            continue
        for i, q in enumerate(_read(f) or []):
            if isinstance(q, dict) and good(q):
                out.append(({"t": tid, "s": f.stem, "i": i}, q))
    return out


def pick(root: Path, key: str, date: str, news_text: str, used: dict) -> list[dict]:
    """একটা বিষয়ের ২টা প্রশ্ন: [{"ref": {t,s,i}, "src": "<উৎস-চিহ্ন>"}]। পাওয়া না গেলে কম।"""
    since = (dt.date.fromisoformat(date) - dt.timedelta(days=NO_REPEAT_DAYS)).isoformat()
    blocked = {k for k, d in used.items() if since <= d < date}
    got: list[dict] = []
    for bank in banks_for(key, date):
        for t in topic_order(topics(root, bank), news_text, date, key):
            pool = [(r, q) for r, q in candidates(root, t["id"]) if ref_key(r) not in blocked]
            pool.sort(key=lambda rq: _h(date, key, ref_key(rq[0])))
            for r, q in pool:
                if len(got) >= PER_SUBJECT:
                    break
                got.append({"ref": r, "src": " ".join(str(q["s"]).split())})
            if len(got) >= PER_SUBJECT:
                return got
    return got


def check(root: Path, item: dict) -> bool:
    """§৩: ref ফাইলে আছে, উত্তর আর ব্যাখ্যা আছে।"""
    r = item.get("ref") or {}
    data = _read(root / "subject" / "data" / "t" / str(r.get("t")) / f"{r.get('s')}.json")
    try:
        return isinstance(data, list) and good(data[int(r["i"])])
    except (KeyError, IndexError, TypeError, ValueError):
        return False
