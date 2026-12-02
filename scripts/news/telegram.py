"""দৈনিক লিয়ানা → টেলিগ্রাম চ্যানেল (দ-১৪; ISSUE.md §৬)। AI নয়: সংখ্যার `glance` থেকে ছাঁচে ৫ লাইন।

Mac-এর বট (mac/mac_daily.py) প্রতি ঘণ্টার খেপে `morning()` ডাকে:
- সকাল ৭টার পরের প্রথম খেপে আজকের সংখ্যা সাইটে উঠে থাকলে চ্যানেলে একবার বার্তা।
- সকাল ৭:৩০-এর পরেও আজকের সংখ্যা সাইটে না উঠলে দিনে একবার Mac-এর সতর্কবার্তা (আর লগ)।
"উঠেছে" মানে https://lyannabooks.com/news/issue/<দিন>.json খোলে (Cloudflare GitHub-এর main থেকে তোলে)।

চাবি রিপোর বাইরে, Mac-এ: ~/.lyanna/telegram.token (BotFather-এর টোকেন) আর ~/.lyanna/telegram.chat
(চ্যানেলের @নাম, যেমন @lyannabooks)। চাবি না থাকলে বার্তা যায় না, শুধু লগে দিনে এক লাইন; বাকি বট চলে।
হাতে পরখ (কিছু পাঠায় না): python3 scripts/news/telegram.py 2026-11-30
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import issue  # noqa: E402

SITE = "https://lyannabooks.com"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) LyannaNewsBot/1.0"
KEYDIR = Path(os.environ.get("LYANNA_KEYDIR", Path.home() / ".lyanna"))
SEND_AT = (7, 0)        # এর পরের প্রথম খেপে পাঠানো
ALERT_AT = (7, 30)      # এর পরেও সংখ্যা না উঠলে সতর্কবার্তা
LINES_MAX = 5


def message(d: dict) -> str:
    """৫ লাইন: মাথা, এক নজরের ২-৩ লাইন (কম হলে প্রধান খবরের শিরোনাম), সংখ্যার লিংক।"""
    body = [g["text"] for g in d.get("glance", []) if g.get("text")]
    for t in d.get("top", []):
        if len(body) >= 2:
            break
        if t.get("title") and t["title"] not in body:
            body.append(t["title"])
    body = body[:LINES_MAX - 2]
    head = f"দৈনিক লিয়ানা · {issue.bn_date(d['date'])}"
    link = f"{SITE}/news/sonkhya/{d['date']}/"        # তারিখের স্থায়ী লিংক: পুরোনো বার্তাও সেই দিনের সংখ্যা খোলে
    return "\n".join([head, *[f"• {x}" for x in body], link])


def _keys() -> tuple[str, str] | None:
    try:
        tok = (KEYDIR / "telegram.token").read_text(encoding="utf-8").strip()
        chat = (KEYDIR / "telegram.chat").read_text(encoding="utf-8").strip()
    except OSError:
        return None
    return (tok, chat) if tok and chat else None


def send(text: str, token: str, chat: str, timeout: int = 20) -> tuple[bool, str]:
    data = urllib.parse.urlencode({"chat_id": chat, "text": text}).encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=data)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            ok = json.loads(r.read().decode("utf-8")).get("ok", False)
            return bool(ok), "পাঠানো হলো" if ok else "টেলিগ্রাম ok দেয়নি"
    except Exception as e:  # noqa: BLE001  (টোকেন লগে যায় না: শুধু ভুলের ধরন)
        return False, f"{e.__class__.__name__}: {getattr(e, 'code', '')}"


def live(date: str, timeout: int = 15) -> bool:
    try:
        # ০২/১২/২০২৬: Cloudflare "Python-urllib" পরিচয়ে 403 দেয় → বট ভাবত সংখ্যা ওঠেনি (ভুল সতর্কতা, বার্তা যেত না)
        req = urllib.request.Request(f"{SITE}/news/issue/{date}.json", headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status == 200 and json.loads(r.read().decode("utf-8")).get("date") == date
    except Exception:  # noqa: BLE001
        return False


def morning(repo: Path, state: dict, now: dt.datetime, log=print, notify=None,
            is_live=live, sender=send, keys=_keys) -> bool:
    """ফেরত: state বদলাল কি না (তাহলে ডাকার জায়গা save করবে)।"""
    today = now.date().isoformat()
    hm = (now.hour, now.minute)
    tg = state.setdefault("_tg", {})
    if hm < SEND_AT or today in (tg.get("sent"), tg.get("nokey")):   # আজ পাঠানো হয়ে গেছে, বা উঠেছে কিন্তু চাবি নেই
        return False
    up = is_live(today)
    changed = False
    if up and tg.get("sent") != today:
        path = repo / "news" / "issue" / f"{today}.json"
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            d = None
        k = keys()
        if not d:
            log(f"টেলিগ্রাম: {today}-এর সংখ্যা সাইটে আছে, কিন্তু বটের কপিতে নেই; পরের খেপে")
        elif not k:
            if tg.get("nokey") != today:
                log("টেলিগ্রাম: চাবি নেই (~/.lyanna/telegram.token, telegram.chat); আজ বার্তা গেল না")
                tg["nokey"] = today
                changed = True
        else:
            ok, why = sender(message(d), *k)
            log(f"টেলিগ্রাম: {today}: {why}")
            if ok:
                tg["sent"] = today
                changed = True
    if not up and hm >= ALERT_AT and tg.get("alert") != today:
        log(f"সতর্কতা: সকাল ৭:৩০ পেরোল, {today}-এর দৈনিক লিয়ানা সাইটে ওঠেনি")
        if notify:
            notify("দৈনিক লিয়ানা", f"{today}-এর সংখ্যা এখনো সাইটে ওঠেনি। news-bot.log দেখুন।")
        tg["alert"] = today
        changed = True
    return changed


if __name__ == "__main__":
    date = sys.argv[1] if len(sys.argv) > 1 else dt.datetime.now(dt.timezone(dt.timedelta(hours=6))).date().isoformat()
    p = issue.NEWS_DIR / "issue" / f"{date}.json"
    d = json.loads(p.read_text(encoding="utf-8")) if p.exists() else issue.build(date)
    print(message(d) if d else f"{date}: সংখ্যা নেই")
