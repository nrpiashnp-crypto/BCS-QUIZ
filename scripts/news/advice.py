"""পরামর্শের সারি (দ-১২৭; বার্তাকক্ষের নির্দেশ, পিয়াসের উত্তর ৪): ক্যাডারদের প্রকাশ্য পরামর্শ → অনুমোদন-সারি।

- পড়ে LY Data-র ফাইল `~/job-updates/out/poramorsho/<YYYY-MM-DD>.jsonl` (ঘর: `claude/dainik/ly-data-brief.md`
  "চাওয়া ২")। সারাংশ সেখানে আগেই Mac-এর Ollama-তে নিজের ভাষায় লেখা; মূল পোস্টের লেখা ফাইলে নেই।
- এখানে শুধু স্ক্রিপ্টের পাহারা (AI নয়, টাকা নয়):
  ১. `public` সত্য, গ্রুপ বন্ধ/অজানা নয়, লিংক স্থায়ী `https://www.facebook.com/.../posts/<id>` ধাঁচ।
  ২. লগইন ছাড়া (কুকি ছাড়া) লিংক খুলে আবার দেখা: লগইন-পাতা, "content isn't available" বা খালি এলে প্রকাশ্য নয়।
     নেট না পেলে এবার বাদ, পরের বার আবার দেখা হবে।
  ৩. নাম + ক্যাডার + পরিচয়ের ভিত্তি আছে; সারাংশ ≤৬০ শব্দ; মূলের সঙ্গে টানা মিল (`overlap8`) ৮ শব্দের কম।
- পাস করলে SSD-র `review/poramorsho.jsonl`-এ এক সারি (একবারই; আগে ❌ পাওয়া আর নয়)। নিজে কিছু ছাপে না —
  পিয়াস ✅ দিলে দ-১৩০ পাতায় তোলে।
- `python3 advice.py [--days 3] [--no-recheck]`  → "সারিতে n" বা "প্রকাশ্য পোস্ট নেই"
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

MAX_WORDS = 60
MAX_OVERLAP = 8                      # টানা ৮ শব্দ বা বেশি মিল চলবে না
TOPICS = {"strategy": "প্রস্তুতির কৌশল", "viva": "ভাইভা"}
BASIS = {"post": "পোস্টে নিজে লেখা", "profile": "প্রকাশ্য প্রোফাইল"}
BAD_QUERY = ("__cft__", "__tn__", "comment_id", "story_fbid", "mibextid", "rdid")
PERMALINK = re.compile(r"^https://www\.facebook\.com/(?:groups/)?[A-Za-z0-9.\-_]+/posts/[A-Za-z0-9]+/?$")
WALL = ("log in or sign up", "log into facebook", "you must log in", "content isn't available",
        "content is not available", "this page isn't available", "লগ ইন করুন", "লগইন করুন")


def src_dir() -> Path:
    env = os.environ.get("LYANNA_PORAMORSHO_DIR")
    return Path(env) if env else Path.home() / "job-updates" / "out" / "poramorsho"


def review_dir() -> Path | None:
    env = os.environ.get("LYANNA_REVIEW_DIR")
    if env:
        return Path(env)
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent / "mac"))
        import review_server  # noqa: E402
        return review_server.review_dir()
    except Exception:  # noqa: BLE001
        return None


def _jsonl(p: Path):
    try:
        lines = p.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    out = []
    for line in lines:
        line = line.strip()
        if line:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if isinstance(r, dict):
                out.append(r)
    return out


def load(days: int = 3, today: dt.date | None = None, base: Path | None = None):
    base = base or src_dir()
    today = today or dt.date.today()
    rows = []
    for k in range(days):
        rows += _jsonl(base / f"{(today - dt.timedelta(days=k)).isoformat()}.jsonl")
    return rows


def clean_permalink(url) -> str | None:
    """স্থায়ী লিংক কি না; web./m./ট্র্যাকিং-প্রশ্ন থাকলে None।"""
    if not isinstance(url, str):
        return None
    u = urllib.parse.urlsplit(url.strip())
    if u.query and any(b in u.query for b in BAD_QUERY):
        return None
    if u.query or u.fragment:
        return None
    s = f"{u.scheme}://{u.netloc}{u.path}"
    return s if PERMALINK.match(s) else None


def words(s: str):
    return re.findall(r"[\wঀ-৿]+", s or "")


def longest_run(a: str, b: str) -> int:
    """দুই লেখার টানা মিলের সবচেয়ে লম্বা শব্দ-সারি (LY Data-র `overlap8` আবার মাপতে, মূল হাতে থাকলে)।"""
    x, y = words(a), words(b)
    best, prev = 0, [0] * (len(y) + 1)
    for i in range(1, len(x) + 1):
        cur = [0] * (len(y) + 1)
        for j in range(1, len(y) + 1):
            if x[i - 1] == y[j - 1]:
                cur[j] = prev[j - 1] + 1
                best = max(best, cur[j])
        prev = cur
    return best


def problems(r: dict) -> list[str]:
    """সারিতে তোলার আগে স্ক্রিপ্টের শর্ত; খালি তালিকা = চলে।"""
    p = []
    if r.get("public") is not True:
        p.append("প্রকাশ্য নয়")
    if str(r.get("group_privacy", "public")).lower() != "public":
        p.append("বন্ধ বা অজানা গ্রুপ")
    if not clean_permalink(r.get("permalink")):
        p.append("স্থায়ী লিংক নয়")
    if not str(r.get("id") or "").strip():
        p.append("id নেই")
    if not str(r.get("speaker_name") or "").strip() or not str(r.get("speaker_role") or "").strip():
        p.append("নাম বা ক্যাডার নেই")
    if r.get("speaker_basis") not in BASIS:
        p.append("পরিচয়ের ভিত্তি নেই")
    if r.get("topic") not in TOPICS:
        p.append("বিষয় পরামর্শ নয়")
    summ = str(r.get("summary") or "").strip()
    if not summ:
        p.append("সারাংশ নেই")
    elif len(words(summ)) > MAX_WORDS:
        p.append(f"সারাংশ {MAX_WORDS} শব্দের বেশি")
    ov = r.get("overlap8")
    if not isinstance(ov, int) or isinstance(ov, bool) or ov >= MAX_OVERLAP:
        p.append("মূলের সঙ্গে টানা মিল মাপা নেই বা ৮ শব্দ ছুঁয়েছে")
    return p


def is_public(url: str, fetch=None, timeout: int = 20) -> bool:
    """লগইন ছাড়া (কুকি ছাড়া) খুলে দেখা। সন্দেহ হলে False।"""
    try:
        if fetch:
            status, final_url, body = fetch(url)
        else:
            req = urllib.request.Request(url, headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                              "(KHTML, like Gecko) Chrome/124 Safari/537.36",
                "Accept-Language": "en-US,en;q=0.8"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:      # noqa: S310 (শুধু facebook.com, ওপরে মেলানো)
                status, final_url = resp.status, resp.geturl()
                body = resp.read(600_000).decode("utf-8", "replace")
    except Exception:  # noqa: BLE001
        return False
    if status != 200 or "/login" in (final_url or "") or "checkpoint" in (final_url or ""):
        return False
    low = (body or "").lower()
    if any(w in low for w in WALL):
        return False
    return 'property="og:description"' in low or "property='og:description'" in low


def to_row(r: dict) -> dict:
    return {
        "id": "fb-" + str(r["id"]).strip(),
        "title": f"{str(r['speaker_name']).strip()} · {str(r['speaker_role']).strip()}",
        "url": clean_permalink(r["permalink"]),
        "note": f"{TOPICS[r['topic']]} · মূল পোস্ট {r.get('posted_on') or '?'} · পরিচয়: {BASIS[r['speaker_basis']]}",
        "summary": " ".join(str(r["summary"]).split()),
        "speaker_name": str(r["speaker_name"]).strip(),
        "speaker_role": str(r["speaker_role"]).strip(),
        "posted_on": r.get("posted_on"),
        "topic": r["topic"],
    }


def to_review(rows, base: Path | None, recheck: bool = True, fetch=None, log=print) -> int:
    """শর্ত মেলা সারি `poramorsho.jsonl`-এ (একবারই)। ফেরত: কয়টা নতুন।"""
    if base is None:
        log("পরামর্শ: অনুমোদন-সারির ঘর নেই (SSD লাগানো?)")
        return 0
    have = {str(x.get("id")) for x in _jsonl(base / "poramorsho.jsonl")}
    new, seen = [], set()
    for r in rows:
        bad = problems(r)
        if bad:
            log(f"পরামর্শ বাদ ({r.get('id')}): {', '.join(bad)}")
            continue
        row = to_row(r)
        if row["id"] in have or row["id"] in seen:
            continue
        if recheck and not is_public(row["url"], fetch=fetch):
            log(f"পরামর্শ বাদ ({r.get('id')}): লগইন ছাড়া খোলে না")
            continue
        seen.add(row["id"])
        new.append(row)
    if new:
        base.mkdir(parents=True, exist_ok=True)
        with open(base / "poramorsho.jsonl", "a", encoding="utf-8") as f:
            for row in new:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return len(new)


MIN_CARDS = 3                        # Fable-২ দফা ১১: ৩টার কম হলে পাতা আর দরজা দুটোই নেই
CARD_KEYS = ("id", "speaker_name", "speaker_role", "topic", "posted_on", "summary", "url")


def cards(approved_rows) -> list[dict]:
    """দ-১৩০: ✅ পাওয়া সারি → সাইটের কার্ড। শুধু নিরাপদ ঘর; শর্ত আবার দেখা (≤৬০ শব্দ, স্থায়ী লিংক, নাম-ক্যাডার)।
    নতুন পোস্ট আগে।"""
    out = []
    for r in approved_rows:
        url = clean_permalink(r.get("url"))
        summ = " ".join(str(r.get("summary") or "").split())
        if not (url and summ and r.get("speaker_name") and r.get("speaker_role")) or len(words(summ)) > MAX_WORDS:
            continue
        if r.get("topic") not in TOPICS:
            continue
        out.append({k: (url if k == "url" else summ if k == "summary" else r.get(k)) for k in CARD_KEYS})
    out.sort(key=lambda c: (str(c.get("posted_on") or ""), c["id"]), reverse=True)
    return out


def export(base: Path | None, out: Path, approved=None) -> bool:
    """✅ পাওয়া কার্ড `news/poramorsho.json`-এ (বটের রাস্তায়)। ফেরত: ফাইল বদলাল কি না।
    ৩টার কম কার্ড হলে ফাইলে খালি তালিকা (পাতা বানানো হয় না)। কিছু মোছে না।"""
    if approved is None:
        if base is None:
            return False
        sys.path.insert(0, str(Path(__file__).resolve().parent / "mac"))
        import review_server  # noqa: E402
        approved = review_server.approved(base, "poramorsho")
    got = cards(approved)
    data = {"cards": got if len(got) >= MIN_CARDS else []}
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    try:
        if out.read_text(encoding="utf-8") == text:
            return False
    except OSError:
        if not data["cards"]:
            return False                   # ফাইল নেই, কার্ডও নেই → নতুন খালি ফাইল নয়
    out.write_text(text, encoding="utf-8")
    return True


def main(argv) -> int:
    if "--export" in argv:                 # দ-১৩০: mac_daily ডাকে; বদলালে "বদলাল" ছাপে
        out = Path(argv[argv.index("--export") + 1])
        print("পরামর্শের পাতা: বদলাল" if export(review_dir(), out) else "পরামর্শের পাতা: বদল নেই")
        return 0
    days = 3
    if "--days" in argv:
        days = int(argv[argv.index("--days") + 1])
    rows = load(days)
    if not rows:
        print(f"প্রকাশ্য পোস্ট নেই ({src_dir()} -এ শেষ {days} দিনের ফাইল নেই বা খালি)")
        return 0
    n = to_review(rows, review_dir(), recheck="--no-recheck" not in argv)
    print(f"পরামর্শ: {len(rows)} প্রার্থী, সারিতে নতুন {n}" if n else "প্রকাশ্য পোস্ট নেই (শর্ত মেলেনি)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
