"""আজকের গুরুত্বপূর্ণ সংবাদ — PIASH-এর Mac-এ চলা (GitHub Actions-এ ভারী নিয়মিত কাজ নিষেধ, ২০২৬-১১-০৫)।

launchd প্রতি ঘণ্টায় এটা চালায় (Mac চালু থাকলে)। প্রতিবার:
1. কোন দিনটা বাকি দেখে: সন্ধ্যা ৬টার পরে আজ, তার আগে গতকাল (সাইটে না থাকলে)।
2. দিনটা আগে তৈরি না হলে run_daily.py চালিয়ে খসড়া বানায় (Gemini চাবি ~/.lyanna/gemini.key থেকে, রিপোর বাইরে)।
3. **নিজে থেকে প্রকাশ** (PIASH, ২০২৬-১১-০৭): যাচাই পেরোনো খবর সাইটে যায়; দুই উৎসে না মেলা খবর
   আটকে থাকে, সেগুলোর কথা Mac-এর বিজ্ঞপ্তিতে আর drafts/<দিন>/preview.html-এ।
4. প্রকাশ মানে: রিপোর কপিতে এক কমিট (Mac-এ জমা) → খেপে (slots.py, দ-১০৭: ৬/১৪/২২টা) scripts/bot_lane.py
   GitHub-এর সর্বশেষ main-এর ওপর শুধু news/ আর circular/ বসিয়ে push (PR-এর সঙ্গে conflict অসম্ভব; PIASH, ২০২৬-১১-১৫),
   Cloudflare সেখান থেকে নিজে তোলে। GitHub না গেলে
   কাজ Mac-এ জমা থাকে, পরের চালানোয় যায়। Mac থেকে সরাসরি Cloudflare-এ তোলা আর নেই (১৩/১১-এর মতো পুরোনো সাইট
   ওঠার ভয় নেই)।
5. GitHub থেকে নতুন কোড আনা না গেলে Mac-এর কপি দিয়েই চলে (আটকে যায় না)।

নিরাপত্তা (LY Sites-এর নির্দেশনা, ২০২৬-১১-১০):
- প্রকাশের আগে quality.check_day(): JSON, প্রতিটা সংবাদে শিরোনাম, সারাংশ, "পরীক্ষার জন্য গুরুত্বপূর্ণ", ৩-৬ সারির ছক,
  দুটো তথ্যসূত্র, বানান-ধাপ। কিছু না মিললে বা পাতা বানানো মাঝপথে ভাঙলে কিছুই প্রকাশ হয় না: news/ আগের অবস্থায়
  ফেরে, সাইটে আগের দিনের পাতা থাকে, আর লগ + Mac-এর বার্তায় জানায়।
- সকাল ১১টার পরেও গতকালের সংবাদ সাইটে না থাকলে দিনে একবার বার্তা।
- নতুন নিয়মের প্রথম ৩টা দিন "পরীক্ষামূলক": বট খসড়া বানিয়ে পুরো সারাংশ খোলে, PIASH দেখে "প্রকাশ করুন" চাপলে তবেই
  সাইটে (state.json-এর "_trial")। ৩ দিন পার হলে আবার নিজে থেকে।
- ৫-৯ নভেম্বর আবার চেষ্টা ("_backfill"): সেদিনের আটকে থাকা খবরের লিংক থেকে, দিনে একটা করে।

হাতে অনুমোদন চাইলে: approve.command (পুরোনো পথ, এখনো চলে)। নিজে থেকে প্রকাশ বন্ধ করতে:
~/Lyanna-Backup/news-bot/manual নামে একটা ফাঁকা ফাইল রাখলেই আগের মতো প্রতিদিন জিজ্ঞেস করবে।

ফোল্ডার: ~/Lyanna-Backup/news-bot/ — আলাদা কপি BCS-QUIZ/ (PIASH-এর নিজের কপিতে হাত দেয় না), drafts/, state.json, news-bot.log।
"""
from __future__ import annotations

import datetime as dt
import fcntl
import html
import json
import os
import re
import select
import shutil
import subprocess
import sys
from pathlib import Path

HOME = Path.home()
BOT = Path(os.environ.get("LYANNA_NEWS_BOT", HOME / "Lyanna-Backup" / "news-bot"))
REPO = BOT / "BCS-QUIZ"
DRAFTS = BOT / "drafts"
STATE = BOT / "state.json"
KEYFILE = HOME / ".lyanna" / "gemini.key"
MANUAL = BOT / "manual"          # এই ফাইল থাকলে নিজে থেকে প্রকাশ নয়, আগের মতো জিজ্ঞেস
REMOTE = os.environ.get("LYANNA_NEWS_REMOTE", "https://github.com/nrpiashnp-crypto/BCS-QUIZ.git")
PAGES_PROJECT = os.environ.get("LYANNA_PAGES_PROJECT", "bcs-quiz")   # lyannabooks.com
DHAKA = dt.timezone(dt.timedelta(hours=6))
EVENING = 18                 # এর পরে আজকের দিন, আগে গতকাল
FIRST_DAY = dt.date(2026, 11, 5)
ASK_WAIT = 3000              # প্রশ্নের জানালা কতক্ষণ খোলা থাকবে (সেকেন্ড); পরের চালানো ১ ঘণ্টা পরে
TRIAL_DAYS = 3               # নতুন নিয়মের প্রথম কত দিন হাতে দেখে প্রকাশ
ALERT_HOUR = 11              # এর পরেও গতকালের সংবাদ না থাকলে বার্তা
BACKFILL = ["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09"]
RETRY_EMPTY_H = 3            # কিছু না পেলে কত ঘণ্টা পরে আবার চেষ্টা
ARCHIVE_FROM = dt.date(2026, 1, 1)   # পুরোনো দিন আর্কাইভ থেকে এই তারিখ পর্যন্ত (PIASH, ২০২৬-১১-১৯)
ARCHIVE_PER_RUN = 4          # প্রতি খেপে কতটা পুরোনো দিন (২০/১১: ২ → ৪, Gemma-র সীমা অনেক)
ARCHIVE_TRIES = 2            # একটা পুরোনো দিনে সর্বোচ্চ কতবার চেষ্টা
ARCHIVE_ENV = {"NEWS_PICK_MODEL": "gemma-4-31b*", "NEWS_WRITE_MODEL": "gemma-4-31b*"}   # Gemini-র দৈনিক সীমা আজকের জন্য থাকুক
QUEUED = "Mac-এ জমা; পরের খেপে সাইটে (slots.py)"   # দ-১০৭: push শুধু খেপ-ফটক দিয়ে
HOURLY_FROM = 6              # দ-১১০: সকাল ৬টা থেকে প্রতি ঘণ্টায় আজকের দিনে নতুন খবর জোড়া (রাত ১২টার পরে দিন বন্ধ)
LOOKBACK = 3                 # সাইটে না থাকা কত দিন পেছন পর্যন্ত খোঁজা (Mac বন্ধ বা বট আটকে থাকার দিন)
if not os.environ.get("LYANNA_DATA") and (HOME / "Lyanna_data" / ".git").exists():
    os.environ["LYANNA_DATA"] = str(HOME / "Lyanna_data")   # প্রস্তুতির বাক্স (prep.py) যৌথ রুটিন এখান থেকে শুধু পড়ে (দ-১৪)


def log(*a):
    print(dt.datetime.now(DHAKA).strftime("%F %T"), *a, flush=True)


def sh(*cmd, cwd=None, check=True, env=None, timeout=None):
    try:
        r = subprocess.run(cmd, cwd=cwd, env=env, text=True, capture_output=True, timeout=timeout)
    except FileNotFoundError:
        if check:
            raise RuntimeError(f"{cmd[0]} নেই") from None
        return subprocess.CompletedProcess(cmd, 127, "", f"{cmd[0]} নেই")
    except subprocess.TimeoutExpired:
        if check:
            raise RuntimeError(f"{cmd[0]}: সময় শেষ") from None
        return subprocess.CompletedProcess(cmd, 124, "", "সময় শেষ")
    if check and r.returncode:
        raise RuntimeError(f"{' '.join(cmd[:3])}: {r.stderr.strip()[:400]}")
    return r


def notify(title: str, text: str) -> None:
    script = f'display notification {json.dumps(text)} with title {json.dumps(title)}'
    sh("osascript", "-e", script, check=False)


def ask(title: str, text: str) -> str:
    """macOS-এর প্রশ্নের জানালা। ফেরত: 'publish' | 'reject' | 'later'।"""
    script = (f'display dialog {json.dumps(text)} with title {json.dumps(title)} '
              f'buttons {{"বাদ দিন", "পরে", "প্রকাশ করুন"}} default button "প্রকাশ করুন" '
              f'giving up after {ASK_WAIT}')
    r = sh("osascript", "-e", script, check=False)
    out = r.stdout or ""
    if r.returncode and sys.stdin.isatty():
        # জানালা খুলল না → Terminal-এ লিখে উত্তর
        print("\n" + text + "\n")
        # কিবোর্ড বদলাতে না হয়: ইংরেজি y/n/l আগে দেখানো; বাংলা হ/ব/প-ও চলে, বড় হাতের অক্ষরও
        print("প্রকাশ করবেন? হ্যাঁ = y , পরে = l , বাদ = n  (বাংলায় হ/প/ব-ও চলবে) — লিখে Enter: ", end="", flush=True)
        # উত্তর না এলে চিরকাল অপেক্ষা নয় (১০/১১: খোলা জানালা সারাদিন নিয়োগ-বট আটকে রেখেছিল)
        ready, _, _ = select.select([sys.stdin], [], [], ASK_WAIT)
        if not ready:
            print("\nউত্তর আসেনি — পরে আবার জিজ্ঞেস করবে।")
            return "later"
        ans = sys.stdin.readline().strip().lower()
        return {"y": "publish", "হ": "publish", "h": "publish",
                "n": "reject", "ন": "reject", "ব": "reject", "b": "reject"}.get(ans[:1], "later")
    if "gave up:true" in out or r.returncode:
        return "later"
    if "প্রকাশ করুন" in out:
        return "publish"
    if "বাদ দিন" in out:
        return "reject"
    return "later"


def load_state() -> dict:
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def save_state(s: dict) -> None:
    STATE.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")


def _lane():
    if str(REPO / "scripts") not in sys.path:
        sys.path.insert(0, str(REPO / "scripts"))
    import bot_lane  # noqa: E402  (রিপোর নিজের কোড: বটের আলাদা রাস্তা)
    return bot_lane


def sync_repo() -> None:
    """বটের কপি GitHub-এর সর্বশেষ main-এ (scripts/bot_lane.py-র fresh; PIASH, ২০২৬-১১-১৫)।

    rebase বা merge নেই, তাই PR-এর সঙ্গে conflict-ও নেই। না-পাঠানো খবর/বিজ্ঞপ্তি থাকলে সেটুকু ওপরে বসানো থাকে।
    GitHub না পেলে বটের কপি যেমন আছে তেমন দিয়েই চলে।
    """
    if not (REPO / ".git").exists():
        log("রিপোর কপি নামানো হচ্ছে…")
        sh("git", "clone", "-q", "--depth", "20", REMOTE, str(REPO))
    sh("git", "config", "user.name", "lyanna-news-bot", cwd=REPO)
    sh("git", "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com", cwd=REPO)
    lane = _lane()
    try:
        lane.fresh(REPO, log=log)
    except lane.LaneError as e:
        log(f"বটের কপি মেলানো গেল না: {e}")


def targets(now: dt.datetime, state: dict) -> list[str]:
    today = now.date()
    days = [today - dt.timedelta(days=k) for k in range(LOOKBACK, 0, -1)]
    if now.hour >= EVENING:
        days.append(today)
    out = []
    for d in days:
        ds = d.isoformat()
        if d < FIRST_DAY or (REPO / "news" / "day" / f"{ds}.json").exists():
            continue
        st = state.get(ds, {})
        if st.get("status") in ("published", "rejected"):
            continue
        if st.get("status") == "empty":
            last = dt.datetime.fromisoformat(st["at"])
            if st.get("tries", 1) >= 3 or now - last < dt.timedelta(hours=RETRY_EMPTY_H):
                continue
        # গতকালের খসড়া সন্ধ্যার আগে বানানো হলে (অসম্পূর্ণ দিন) সন্ধ্যার পরে নতুন করে নয়; একবারই
        out.append(ds)
    return out


def archive_next(now: dt.datetime, state: dict, n: int) -> list[str]:
    """আর্কাইভ থেকে বানানোর পুরোনো দিন: সাম্প্রতিক থেকে পেছনে, সাইটে নেই এমন, চেষ্টা বাকি আছে এমন।"""
    out, d = [], now.date() - dt.timedelta(days=LOOKBACK + 1)
    while d >= ARCHIVE_FROM and len(out) < n:
        ds = d.isoformat()
        st = state.get(ds, {})
        if not (REPO / "news" / "day" / f"{ds}.json").exists() and st.get("status") not in ("published", "rejected", "draft") \
                and st.get("archive_tries", 0) < ARCHIVE_TRIES:
            out.append(ds)
        d -= dt.timedelta(days=1)
    return out


def make_draft(ds: str, state: dict, backfill: bool = False, archive: bool = False) -> bool:
    """run_daily.py চালিয়ে খসড়া drafts/<দিন>/-এ। True = প্রকাশযোগ্য কিছু আছে।
    backfill: পুরোনো দিন — প্রথম চালানোর আটকে থাকা লিংক (summary-first.md) থেকে আবার চেষ্টা, আগের সংবাদ রেখে।"""
    d = DRAFTS / ds
    d.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, GEMINI_API_KEY=KEYFILE.read_text().strip(), **(ARCHIVE_ENV if archive else {}))
    log(f"{ds}: খসড়া তৈরি শুরু" + (" (পুরোনো দিন, আটকে থাকা খবর আবার)" if backfill else ""))
    extra = []
    if backfill:
        first = d / "summary-first.md"
        if not first.exists() and (d / "summary.md").exists():
            shutil.copy2(d / "summary.md", first)
        if (d / "day.json").exists():
            shutil.copy2(d / "day.json", d / "day-first.json")
        extra = ["--from-summary", str(first)]
    if archive:
        extra = ["--archive"]
    r = sh(sys.executable, str(REPO / "scripts/news/run_daily.py"), "--date", ds, "--summary", str(d / "summary.md"),
           *extra, cwd=REPO, env=env, check=False)
    (d / "run.log").write_text((r.stdout or "") + "\n" + (r.stderr or ""), encoding="utf-8")
    day = REPO / "news" / "day" / f"{ds}.json"
    ok = day.exists()
    if ok:
        shutil.copy2(day, d / "day.json")
    sh("git", "checkout", "-q", "--", "news", cwd=REPO, check=False)
    sh("git", "clean", "-qfd", "news", cwd=REPO, check=False)
    if not ok and r.returncode == 3:                 # run_daily.NO_NET: Mac-এর ইন্টারনেট নেই, চেষ্টা গোনা নয়
        log(f"{ds}: ইন্টারনেট পাওয়া যায়নি; পরের ঘণ্টায় আবার (চেষ্টা গোনা হলো না)")
        return False
    if not ok:
        prev = state.get(ds, {})
        state[ds] = {"status": "empty", "at": dt.datetime.now(DHAKA).isoformat(), "tries": prev.get("tries", 0) + (0 if archive else 1),
                     **({"archive_tries": prev.get("archive_tries", 0) + 1} if archive or prev.get("archive_tries") else {})}
        log(f"{ds}: প্রকাশযোগ্য কিছু পাওয়া যায়নি (দেখুন {d / 'run.log'})")
        notify("খবরের বট", f"{ds}: যাচাই পেরোনো ঘটনা পাওয়া যায়নি। কয়েক ঘণ্টা পরে আবার চেষ্টা করবে।")
        return False
    state[ds] = {"status": "draft", "at": dt.datetime.now(DHAKA).isoformat(), **({"backfill": True} if backfill else {}),
                 **({"archive": True} if archive else {})}
    return True


def _day_file(ds: str) -> Path:
    return REPO / "news" / "day" / f"{ds}.json"


def _read_day(ds: str) -> dict:
    try:
        return json.loads(_day_file(ds).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _news_dirty() -> bool:
    r = sh("git", "status", "--porcelain", "--", "news", cwd=REPO, check=False)
    return bool((r.stdout or "").strip())


def _commit_news(msg: str) -> bool:
    sh("git", "add", "news", cwd=REPO)
    r = sh("git", "commit", "-q", "-m", msg, cwd=REPO, check=False)
    return r.returncode == 0


def run_update(ds: str) -> int:
    """run_daily.py --update (দ-১০৯খ) চালানো; ফেরত তার শেষ-কোড। খাতা SSD-তে, চাবি ফাইল থেকে।"""
    env = dict(os.environ, GEMINI_API_KEY=KEYFILE.read_text().strip())
    d = DRAFTS / ds
    d.mkdir(parents=True, exist_ok=True)
    r = sh(sys.executable, str(REPO / "scripts/news/run_daily.py"), "--update", "--date", ds,
           "--summary", str(d / "update-summary.md"), cwd=REPO, env=env, check=False, timeout=1800)
    with open(d / "update.log", "a", encoding="utf-8") as f:
        f.write(f"\n--- {dt.datetime.now(DHAKA).isoformat(timespec='minutes')} · শেষ-কোড {r.returncode}\n"
                + (r.stdout or "")[-3000:] + "\n" + (r.stderr or "")[-3000:])
    return r.returncode


def _beat(rid: str, where: str, n: int, ok: bool = True, note: str = "") -> None:
    """দ-১৩৭: রিপোর্টার-খাতায় এক লাইন (SSD-র logs/beats.jsonl); কোনো ভুলে বট থামে না।"""
    try:
        here = str(Path(__file__).resolve().parent)
        if here not in sys.path:
            sys.path.insert(0, here)
        import beat  # noqa: E402
        beat.safe(rid, where, n, ok, note)
    except Exception:  # noqa: BLE001
        pass


def collect_pool() -> None:
    """দ-১৪৪: ঘণ্টার ভাণ্ডারে নতুন শিরোনাম তোলা (pool.py collect; রিপোর্টার রাশেদ; AI নেই)।
    দ-১১০-এ এই ডাক বাদ পড়েছিল — ভাণ্ডার শুধু হাতে চালালে ভরত, তাই ১/১২-এ ০২:০৯-এর পরে নতুন খবর আসেনি।
    কোনো ভুলে হালনাগাদ থামে না (ভাণ্ডারে আগে যা আছে তা দিয়েই চলে)।"""
    try:
        r = sh(sys.executable, str(REPO / "scripts/news/pool.py"), "collect", cwd=REPO, check=False, timeout=900)
        line = ((r.stdout or "").strip().splitlines() or [""])[-1]
        if r.returncode != 0:
            log(f"ভাণ্ডারে তোলা গেল না (শেষ-কোড {r.returncode}); আগের শিরোনাম দিয়েই হালনাগাদ")
        elif line:
            log(line)
    except Exception as e:  # noqa: BLE001
        log(f"ভাণ্ডারে তোলা গেল না: {e.__class__.__name__}")


def hourly_update(now: dt.datetime, state: dict) -> bool:
    """দ-১১০: সকাল থেকে প্রতি ঘণ্টায় আজকের দিনে শুধু নতুন খবর জোড়া → যাচাই → Mac-এ কমিট (push নয়; খেপ-ফটক পাঠায়)।
    True = নতুন কমিট হলো। হাতে বানানো দিন, খসড়া-অপেক্ষার দিন বা MANUAL থাকলে কিছু নয়।"""
    if now.hour < HOURLY_FROM or MANUAL.exists():
        return False
    ds = now.date().isoformat()
    st = state.get(ds, {})
    if st.get("status") in ("draft", "rejected"):
        return False
    collect_pool()                                       # দ-১৪৪: আগে ভাণ্ডার ভরা, তারপর হালনাগাদ
    if _news_dirty():
        reset_news()                                     # আগের ভাঙা চালানোর আধা-লেখা কিছু যেন কমিটে না ঢোকে
    code = run_update(ds)
    if code != 0 or not _news_dirty():
        _beat("sompadok", "ঘণ্টার হালনাগাদ", 0, code == 0, "নতুন খবর নেই" if code == 0 else f"শেষ-কোড {code}")
        if code not in (0,):
            log(f"{ds}: ঘণ্টার হালনাগাদ চলল না (শেষ-কোড {code}; দেখুন {DRAFTS / ds / 'update.log'})")
        reset_news()
        return False
    day = _read_day(ds)
    try:
        errs = day_errors(day)
        if errs:
            raise RuntimeError("যাচাই পেরোয়নি: " + "; ".join(errs[:5]))
        build_site(ds, day, with_issue=False)
    except Exception as e:  # noqa: BLE001
        reset_news()
        _beat("sompadok", "ঘণ্টার হালনাগাদ", 0, False, "যাচাই পেরোয়নি")
        log(f"{ds}: ঘণ্টার হালনাগাদ বাতিল ({e.__class__.__name__}: {str(e)[:160]}); সাইটে আগেরটা থাকে")
        return False
    n = len(day.get("top", [])) + len(day.get("more", []))
    if not _commit_news(f"news: হালনাগাদ {ds} {now:%H:%M} (Mac, ঘণ্টার; মোট {n}টা)"):
        reset_news()
        return False
    state[ds] = {**st, "status": st.get("status") or "hourly", "at": now.isoformat(),
                 "updates": st.get("updates", 0) + 1, "where": QUEUED}
    log(f"{ds}: ঘণ্টার হালনাগাদ কমিট (মোট {n}টা খবর) — {QUEUED}")
    _beat("sompadok", "ঘণ্টার হালনাগাদ", n, True, "Mac-এ কমিট")
    return True


def close_days(now: dt.datetime, state: dict) -> list[str]:
    """দ-১১০: মধ্যরাতের পরে আগের দিন(গুলো) বন্ধ — শেষবার হালনাগাদ, `partial` সরানো, দিনের সংখ্যা বানানো, কমিট।
    Mac বন্ধ থাকলে পরে চালু হওয়ার প্রথম খেপে LOOKBACK দিন পর্যন্ত বন্ধ করে।"""
    closed = []
    for k in range(LOOKBACK, 0, -1):
        ds = (now.date() - dt.timedelta(days=k)).isoformat()
        if not _day_file(ds).exists() or not _read_day(ds).get("partial"):
            continue
        if k == 1 and not MANUAL.exists():
            if _news_dirty():
                reset_news()
            if run_update(ds) != 0 or (_news_dirty() and day_errors(_read_day(ds))):
                reset_news()                             # শেষ হালনাগাদ না হলেও দিন বন্ধ হবে, আগের লেখা দিয়ে
        day = _read_day(ds)
        day.pop("partial", None)
        day["closed"] = now.isoformat(timespec="minutes")
        try:
            errs = day_errors(day)
            if errs:
                raise RuntimeError("যাচাই পেরোয়নি: " + "; ".join(errs[:5]))
            from common import write_json  # noqa: E402  (রিপোর নিজের কোড; day_errors পথ জুড়েছে)
            write_json(_day_file(ds), day)
            build_site(ds, day, with_issue=True)
        except Exception as e:  # noqa: BLE001
            reset_news()
            log(f"{ds}: দিন বন্ধ করা গেল না ({e.__class__.__name__}: {str(e)[:160]}); পরের খেপে আবার")
            continue
        if _commit_news(f"news: দিন বন্ধ {ds} (Mac; মোট {len(day.get('top', [])) + len(day.get('more', []))}টা)"):
            st = state.get(ds, {})
            state[ds] = {**st, "status": "published", "at": now.isoformat(), "where": QUEUED, "closed": True}
            closed.append(ds)
            log(f"{ds}: দিন বন্ধ ✓ ({QUEUED})")
    return closed


def held_count(ds: str) -> int:
    """দুই উৎসে না মেলায় আটকে থাকা খবরের সংখ্যা (run_daily-এর সারাংশ থেকে)।"""
    p = DRAFTS / ds / "summary.md"
    m = re.search(r"অ্যাডমিনের কাছে: \*\*(\d+)টা", p.read_text(encoding="utf-8")) if p.exists() else None
    return int(m.group(1)) if m else 0


def preview(ds: str) -> Path:
    """পুরো সারাংশের একটা পাতা (Mac-এর ভেতরেই, কোথাও পাঠানো হয় না)।"""
    d = DRAFTS / ds
    day = json.loads((d / "day.json").read_text(encoding="utf-8"))
    summary = (d / "summary.md").read_text(encoding="utf-8") if (d / "summary.md").exists() else ""
    e = html.escape
    errs = day_errors(day)
    checks = "সব ঠিক আছে ✓" if not errs else "সমস্যা: " + "; ".join(errs[:6])

    def card(it, star):
        facts = "".join(f"<li><b>{e(f['label'])}:</b> {e(f['value'])}</li>" for f in it.get("facts", []))
        src = " · ".join(f'<a href="{e(s["url"])}">{e(s["name"])}</a>' for s in it.get("sources", []))
        return (f'<div class="c"><div class="t">{"⭐ " if star else ""}{e(it["title"])}'
                f'<span>{e(it.get("section_bn", ""))} · মান {it["score"]}</span></div>'
                f'<p class="s">{e(it["short"])}</p><p>{e(it["detail"])}</p>'
                f'<p class="w"><b>পরীক্ষার জন্য গুরুত্বপূর্ণ:</b> {e(it.get("exam_point", ""))}</p>'
                f'<p class="w"><b>যা পরীক্ষায় লাগে:</b></p><ul>{facts}</ul><p class="src">তথ্যসূত্র: {src}</p></div>')

    body = "".join(card(it, True) for it in day["top"]) + "".join(card(it, False) for it in day["more"])
    page = f"""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>খসড়া {ds}</title><style>
body{{font:16px/1.6 'Noto Sans Bengali',system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;background:#f8f5ee;color:#1d1d1f}}
h1{{font-size:22px}} .c{{background:#fff;border-left:4px solid #1E5B4A;padding:10px 14px;margin:14px 0}}
.t{{font-weight:700;font-size:18px}} .t span{{font-weight:400;font-size:13px;color:#666;margin-left:8px}}
.s{{font-weight:600}} .w,.src{{font-size:14px;color:#444}} pre{{white-space:pre-wrap;background:#fff;padding:12px;font-size:14px}}
</style><h1>আজকের গুরুত্বপূর্ণ সংবাদ — {ds}</h1>
<p><b>প্রকাশের আগের যাচাই:</b> {e(checks)}</p>
<p>হোমে ⭐ দেওয়া {len(day["top"])}টা, দিনের পাতায় আরও {len(day["more"])}টা। নিচে আটকে থাকা খবর (দুই উৎসে মেলেনি)।</p>
{body}<h2>বটের বিবরণ (অ্যাডমিনের কাছে থাকা খবর, উৎসের অবস্থা)</h2><pre>{e(summary)}</pre>"""
    out = d / "preview.html"
    out.write_text(page, encoding="utf-8")
    return out


def deploy_cloudflare() -> tuple[bool, str]:
    """সাইটে তোলার অনুরোধ (দ-১০৭, ৩০/১১/২০২৬): এখান থেকে আর সরাসরি push নয়।
    কাজ রিপোর কপিতে কমিট হয়ে Mac-এ জমা থাকে; GitHub-এ (→ Cloudflare) যায় শুধু খেপ-ফটক দিয়ে
    (`slots.py flush`: ঢাকার ৬, ১৪, ২২টা, প্রতি খেপে একবার; মাসে ৫০০ বিল্ডের সীমা)।
    নাম পুরোনোই রাখা হলো, কারণ mac_jobs.py-ও এটা ডাকে। ফেরত: (True, কোথায় আছে)।"""
    return True, QUEUED


def advice_pages() -> None:
    """দ-১৩০: ✅ পাওয়া পরামর্শ → news/poramorsho.json → পাতা → Mac-এ কমিট (push খেপ-ফটকে)।
    news/-এ আগে থেকে অকমিট বদল থাকলে কিছু নয় (অন্যের আধা-কাজ যেন এই কমিটে না ঢোকে)।"""
    try:
        if _news_dirty():
            return
        r = sh(sys.executable, str(REPO / "scripts/news/advice.py"), "--export", str(REPO / "news/poramorsho.json"),
               cwd=REPO, check=False, timeout=120)
        if "বদলাল" not in (r.stdout or ""):
            return
        b = sh(sys.executable, str(REPO / "scripts/news/build_pages.py"), cwd=REPO, check=False, timeout=300)
        if b.returncode != 0:
            log("পরামর্শের পাতা বানানো গেল না; ফেরত")
            reset_news()
            return
        if _commit_news("দৈনিক লিয়ানা: ক্যাডারদের পরামর্শ হালনাগাদ (✅ পাওয়া কার্ড)"):
            log("পরামর্শের পাতা: Mac-এ কমিট (push পরের খেপে)")
    except Exception as e:  # noqa: BLE001
        log(f"পরামর্শের পাতা হলো না: {e.__class__.__name__}: {str(e)[:120]}")


def ship_stock() -> None:
    """খেপ-ফটক দিয়ে জমা কাজ পাঠানো। run.sh নিজে শেষে `slots.py flush` চালালে (LYANNA_SLOTS_BY_RUNSH=1)
    এখানে কিছু নয়, যাতে খবর আর নিয়োগ এক খেপে এক push-এ যায়। পুরোনো run.sh হলে এখান থেকেই ফটক।"""
    if os.environ.get("LYANNA_SLOTS_BY_RUNSH") == "1":
        return
    try:
        sys.path.insert(0, str(REPO / "scripts/news/mac"))
        import slots  # noqa: E402  (রিপোর নিজের কোড)
        log(slots.flush_repo(REPO, log=log))
    except Exception as e:  # noqa: BLE001
        log(f"খেপ-ফটক চালানো গেল না: {e.__class__.__name__}: {str(e)[:160]}")


def day_errors(day) -> list[str]:
    """রিপোর quality.check_day() দিয়ে দিনের ফাইল যাচাই।"""
    if str(REPO / "scripts/news") not in sys.path:
        sys.path.insert(0, str(REPO / "scripts/news"))
    import quality  # noqa: E402  (রিপোর নিজের কোড)
    return quality.check_day(day)


def reset_news() -> None:
    """news/-এর কমিট না হওয়া সব বদল ফেলে দেওয়া — আধা-তৈরি পাতা যেন কোথাও না যায়।"""
    sh("git", "checkout", "-q", "--", "news", cwd=REPO, check=False)
    sh("git", "clean", "-qfd", "news", cwd=REPO, check=False)


def build_site(ds: str, day: dict, with_issue: bool = True) -> None:
    """রিপোর news/day/<দিন>.json থেকে মাস, সূচি, মাসিক, সংখ্যা আর পাতা বানানো। ভাঙলে Exception (ডাকনেওয়ালা reset_news)।
    with_issue=False: ঘণ্টার হালনাগাদ (দ-১১০) — দিনের সংখ্যা বানানো হয় দিন বন্ধের সময়, অসম্পূর্ণ দিন থেকে নয়।"""
    import build  # noqa: E402  (রিপোর নিজের কোড; day_errors পথ জুড়েছে)
    build.update_month(day)
    build.update_index(day)
    build.rebuild_all()                           # পুরোনো দিন বদলালেও সূচি আর মাস ঠিক থাকে
    try:                                          # মাসিক লিয়ানা: আগের মাসের সংখ্যা (দ-৪১); ভাঙলে দিনের খবর আটকায় না
        import masik  # noqa: E402
        for f in masik.ensure_all(dt.datetime.now(DHAKA).date()):   # সব শেষ হওয়া মাস + ত্রৈমাসিক + বাৎসরিক (দ-৪২)
            log(f"মাসিক/ত্রৈমাসিক/বাৎসরিক লিয়ানা: {f}")
        import masik_pdf  # noqa: E402  (দ-৪১খ: Chrome দিয়ে PDF; JSON না বদলালে আবার নয়)
        for f in masik_pdf.ensure(masik.prev_month(dt.datetime.now(DHAKA).date())):
            log(f"মাসিক লিয়ানার PDF: {f}")
    except Exception as e:  # noqa: BLE001
        log(f"মাসিক লিয়ানা বানানো গেল না ({e.__class__.__name__}: {str(e)[:120]}); দিনের খবর চলবে")
    try:                                          # দৈনিক লিয়ানা: এই দিনের খবরের সংখ্যা = পরের দিনের তারিখে (দ-১২/১৩)
        import issue  # noqa: E402
        for f in ([] if not with_issue else issue.ensure(dt.date.fromisoformat(ds) + dt.timedelta(days=1))):
            log(f"দৈনিক লিয়ানা: {f}")
    except Exception as e:  # noqa: BLE001
        log(f"দৈনিক লিয়ানার সংখ্যা বানানো গেল না ({e.__class__.__name__}: {str(e)[:120]}); দিনের খবর চলবে")
    import build_pages  # noqa: E402
    build_pages.build_all()
    try:                                          # ই-পেপারের PDF (দ-১৩৬খ): পাতা না বদলালে আবার নয়; ভাঙলে খবর আটকায় না
        import epaper_pdf  # noqa: E402
        got = epaper_pdf.ensure()
        if got:
            log(f"ই-পেপারের PDF: {got[0]}")
            build_pages.build_all()               # এবার পাতায় "PDF নামান" বোতাম
    except Exception as e:  # noqa: BLE001
        log(f"ই-পেপারের PDF বানানো গেল না ({e.__class__.__name__}: {str(e)[:120]}); দিনের খবর চলবে")
    y, m, dd = ds.split("-")
    page = REPO / "news" / y / m / dd / "index.html"
    listed = {x["date"] for x in json.loads((REPO / "news" / "index.json").read_text(encoding="utf-8")).get("days", [])}
    if not page.exists() or ds not in listed:
        raise RuntimeError("দিনের পাতা বা সূচি তৈরি হয়নি")


def publish(ds: str, ship: bool = True) -> str:
    """খসড়া রিপোর কপিতে কমিট → GitHub (পারলে) + Cloudflare (সরাসরি)। ফেরত: কোথায় গেল।
    যেকোনো ধাপ ভাঙলে RuntimeError, আর news/ আগের অবস্থায় (সাইটে কিছু যায় না)।"""
    sync_repo()
    try:
        day = json.loads((DRAFTS / ds / "day.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        raise RuntimeError(f"খসড়ার JSON ভাঙা: {e}") from None
    errs = day_errors(day)
    if errs:
        raise RuntimeError("প্রকাশের আগের যাচাই পেরোয়নি: " + "; ".join(errs[:5]))
    day_path = REPO / "news" / "day" / f"{ds}.json"
    try:
        shutil.copy2(DRAFTS / ds / "day.json", day_path)
        build_site(ds, day)
    except Exception as e:  # noqa: BLE001
        reset_news()
        raise RuntimeError(f"পাতা বানানো মাঝপথে ভাঙল ({e.__class__.__name__}: {str(e)[:160]}); কিছু প্রকাশ হয়নি") from None
    sh("git", "add", "news", cwd=REPO)
    sh("git", "commit", "-q", "-m", f"news: আজকের গুরুত্বপূর্ণ সংবাদ {ds} (Mac থেকে" + ("" if ship else ", আর্কাইভ") + ")",
       cwd=REPO, check=False)
    if not ship:
        return "Mac-এ জমা (পুরোনো দিন; খেপে একসঙ্গে সাইটে যায়)"
    ok, where = deploy_cloudflare()
    if not ok:
        log(f"{ds}: সাইটে তোলা থামানো হলো: {where}")
        raise RuntimeError(f"সাইটে তোলা হলো না (দুই দিক মেলেনি): {where[:200]}")
    return where


def do_publish(ds: str, state: dict, auto: bool, ship: bool = True) -> bool:
    try:
        where = publish(ds, ship=ship)
    except RuntimeError as e:
        log(f"{ds}: প্রকাশ হলো না: {e}")
        notify("খবরের বট", f"{ds}: প্রকাশ হলো না; সাইটে আগের পাতা আছে। কারণ: {str(e)[:120]}")
        state.setdefault(ds, {})["last_error"] = str(e)[:300]
        return False
    was = state.get(ds, {})
    state[ds] = {"status": "published", "at": dt.datetime.now(DHAKA).isoformat(), "where": where,
                 "auto": auto, **({"backfill": True} if was.get("backfill") else {}),
                 **({"archive": True} if was.get("archive") else {})}
    tr = state.get("_trial", {})
    if not auto and not was.get("backfill") and tr.get("left", 0) > 0:
        tr["left"] -= 1
        tr.setdefault("days", []).append(ds)
        state["_trial"] = tr
        log(f"পরীক্ষামূলক চালানো: {ds} হাতে দেখে প্রকাশ; বাকি {tr['left']} দিন")
    held = held_count(ds)
    msg = f"{ds}: প্রকাশ হয়েছে ✓ ({where})"
    if held:
        msg += f" · {held}টা খবর দুই উৎসে মেলেনি, আটকে আছে"
    notify("খবরের বট", msg)
    log(f"{ds}: প্রকাশ → {where}" + (f"; আটকে {held}টা" if held else ""))
    return True


def approve(state: dict) -> None:
    """খসড়া হয়ে থাকা দিনগুলোর জন্য সারাংশ খুলে PIASH-কে জিজ্ঞেস করা (Terminal থেকে চলে, তাই জানালা খোলে)।"""
    pending = sorted(ds for ds, st in state.items()
                     if st.get("status") == "draft" and (DRAFTS / ds / "day.json").exists())
    if not pending:
        print("অনুমোদনের অপেক্ষায় কোনো খসড়া নেই।")
    for ds in pending:
        page = preview(ds)
        sh("open", str(page), check=False)
        day = json.loads((DRAFTS / ds / "day.json").read_text(encoding="utf-8"))
        titles = "\n".join(f"• {it['title']}" for it in day["top"])
        trial = state.get("_trial", {}).get("left", 0)
        tag = " (পুরোনো দিন, আবার বানানো)" if state[ds].get("backfill") else (
            f" (পরীক্ষামূলক: আর {trial} দিন হাতে দেখবেন)" if trial else "")
        errs = day_errors(day)
        choice = ask("আজকের গুরুত্বপূর্ণ সংবাদ — প্রকাশ করবেন?",
                     f"{ds}{tag}: হোমে {len(day['top'])}টা, দিনের পাতায় আরও {len(day['more'])}টা।\n\n{titles}\n\n"
                     + ("যাচাই: সব ঠিক আছে ✓\n" if not errs else f"যাচাইয়ে সমস্যা ({len(errs)}টা) — প্রকাশ হবে না\n")
                     + "পুরো সারাংশ ব্রাউজারে খোলা হয়েছে।")
        lk = open(BOT / ".lock", "w")
        fcntl.flock(lk, fcntl.LOCK_EX)          # তালা শুধু প্রকাশ/বাদের সময়, মানুষের উত্তরের অপেক্ষায় নয়
        state.clear(); state.update(load_state())
        if state.get(ds, {}).get("status") != "draft":
            print(f"{ds}: এর মধ্যে আগেই মীমাংসা হয়ে গেছে।")
            lk.close()
            continue
        if choice == "publish":
            if do_publish(ds, state, auto=False):
                print(f"{ds}: প্রকাশ হয়েছে ✓")
            else:
                print(f"{ds}: প্রকাশ হলো না। পরের ঘণ্টায় আবার চেষ্টা করবে।")
        elif choice == "reject":
            state[ds] = {"status": "rejected", "at": dt.datetime.now(DHAKA).isoformat()}
            print(f"{ds}: বাদ দেওয়া হলো।")
            log(f"{ds}: বাদ")
        else:
            print(f"{ds}: পরে — এক ঘণ্টা পরে আবার জিজ্ঞেস করবে।")
            log(f"{ds}: পরে")
        save_state(state)
        lk.close()


def missing_alert(now: dt.datetime, state: dict) -> None:
    """সকাল ১১টার পরেও গতকালের সংবাদ সাইটে না থাকলে দিনে একবার জানানো (লগ + Mac-এর বার্তা)।"""
    y = (now.date() - dt.timedelta(days=1)).isoformat()
    if now.hour < ALERT_HOUR or y < FIRST_DAY.isoformat() or (REPO / "news" / "day" / f"{y}.json").exists():
        return
    al = state.get("_alert", {})
    if al.get("for") == y:
        return
    st = state.get(y, {})
    why = st.get("last_error") or {"empty": "যাচাই-পেরোনো সংবাদ পাওয়া যায়নি", "draft": "খসড়া অনুমোদনের অপেক্ষায়"}.get(
        st.get("status", ""), "বট চলেনি (Mac বন্ধ বা ঘুমিয়ে ছিল?)")
    log(f"সতর্কতা: {y}-এর সংবাদ এখনো প্রকাশ হয়নি — {why}")
    notify("খবরের বট", f"{y}-এর সংবাদ এখনো প্রকাশ হয়নি: {why[:120]}। সাইটে আগের দিনের পাতা আছে।")
    state["_alert"] = {"for": y, "at": now.isoformat()}
    save_state(state)


def morning_telegram(now: dt.datetime, state: dict) -> None:
    """দৈনিক লিয়ানা (দ-১৪): সকাল ৭টার পরে চ্যানেলে ৫ লাইন, ৭:৩০-এও সংখ্যা না উঠলে সতর্কবার্তা।
    ভাঙলে বাকি বট চলে।"""
    try:
        if str(REPO / "scripts/news") not in sys.path:
            sys.path.insert(0, str(REPO / "scripts/news"))
        import telegram  # noqa: E402  (রিপোর নিজের কোড)
        if telegram.morning(REPO, state, now, log=log, notify=notify):
            save_state(state)
    except Exception as e:  # noqa: BLE001
        log(f"টেলিগ্রামের ধাপ ভাঙল ({e.__class__.__name__}: {str(e)[:120]}); বাকি বট চলবে")


def main() -> int:
    approving = "--approve" in sys.argv
    BOT.mkdir(parents=True, exist_ok=True)
    if approving:                    # অনুমোদন তালা ধরে বসে থাকে না; প্রকাশের মুহূর্তে নেয় (approve দেখুন)
        approve(load_state())
        return 0
    lock = open(BOT / ".lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log("আগের চালানো এখনো চলছে, এবার বাদ")
        return 0
    if not KEYFILE.exists():
        notify("খবরের বট", "Gemini চাবি নেই। ~/Lyanna-Backup/খবরের-বট-চালু.command আবার চালান।")
        return 1
    state = load_state()
    now = dt.datetime.now(DHAKA)
    try:
        sync_repo()
    except RuntimeError as e:
        log(f"রিপোর কপি তৈরি হলো না: {e}")
        return 1
    for name in ("approve.command", "run.sh"):                # অনুমোদনের ফাইল আর run.sh সবসময় সর্বশেষ main-এর
        src = REPO / "scripts/news/mac" / name
        if src.exists():
            tmp = BOT / f".{name}.new"
            shutil.copy2(src, tmp)
            os.chmod(tmp, 0o755)
            os.replace(tmp, BOT / name)                        # চলমান run.sh-এর ক্ষতি নেই (নতুন ফাইল, পুরোনোটা খোলা থাকে)
    if "_trial" not in state:                                # নতুন নিয়ম চালুর পরে প্রথম ৩ দিন হাতে দেখে
        state["_trial"] = {"left": TRIAL_DAYS, "since": now.date().isoformat()}
        save_state(state)
    did = False
    for ds in targets(now, state):
        if state.get(ds, {}).get("status") == "draft" and (DRAFTS / ds / "day.json").exists():
            continue
        make_draft(ds, state)
        save_state(state)
        did = True
    if close_days(now, state):                              # দ-১১০: মধ্যরাতের পরে আগের দিন বন্ধ
        save_state(state)
    if hourly_update(now, state):                           # দ-১১০: আজকের দিনে ঘণ্টায় নতুন খবর
        save_state(state)
        did = True
    bf = state.setdefault("_backfill", {"days": [d for d in BACKFILL if (DRAFTS / d / "summary.md").exists()], "done": []})
    todo = [d for d in bf["days"] if d not in bf["done"] and state.get(d, {}).get("status") != "draft"]
    if todo and not did:                                     # পুরোনো দিন: খেপে একটা, নতুন দিনের কাজ না থাকলে
        make_draft(todo[0], state, backfill=True)
        bf["done"].append(todo[0])
        save_state(state)
    (BOT / "pdf").mkdir(exist_ok=True)                     # সাপ্তাহিক PDF রাখার জায়গা (PIASH ২০/১১)
    if any((BOT / "pdf").glob("*.pdf")):
        r = sh(sys.executable, str(REPO / "scripts/news/picker.py"), "extract", "--max", "4", cwd=REPO, check=False,
               env=dict(os.environ, GEMINI_API_KEY=KEYFILE.read_text().strip(), LYANNA_NEWS_BOT=str(BOT)), timeout=1800)
        for line in (r.stdout + "\n" + r.stderr).splitlines():
            if "PDF" in line:
                log(line.strip())
    if not MANUAL.exists():                                 # আর্কাইভ থেকে পুরোনো দিন (১ জানুয়ারি ২০২৬ পর্যন্ত)
        for ds in archive_next(now, state, ARCHIVE_PER_RUN):
            make_draft(ds, state, archive=True)
            save_state(state)
    missing_alert(now, state)
    morning_telegram(now, state)
    try:                                                     # দ-১২২: সকাল ৭টার পরে গতকালের প্রধান সম্পাদকের প্রতিবেদন (শুধু Mac-এ)
        r = sh(sys.executable, str(REPO / "scripts/news/mac/editor_report.py"), "--if-due", cwd=REPO, check=False, timeout=300)
        if (r.stdout or "").strip():
            log((r.stdout or "").strip().splitlines()[-1])
            _beat("prodhan", "দিনের প্রতিবেদন", 1, r.returncode == 0)
    except Exception as e:  # noqa: BLE001
        log(f"প্রতিবেদন লেখা গেল না: {e}")
    try:                                                     # দ-১২৭: ক্যাডারদের প্রকাশ্য পরামর্শ → অনুমোদন-সারি (ছাপা নয়)
        r = sh(sys.executable, str(REPO / "scripts/news/advice.py"), cwd=REPO, check=False, timeout=300)
        if (r.stdout or "").strip():
            log((r.stdout or "").strip().splitlines()[-1])
    except Exception as e:  # noqa: BLE001
        log(f"পরামর্শের সারি চলল না: {e}")
    try:                                                     # দ-১৩৮: তানভীর — ইউটিউবের শিরোনাম শুধু ভেতরের সূত্র (ছাপা নয়)
        r = sh(sys.executable, str(REPO / "scripts/news/youtube.py"), "collect", cwd=REPO, check=False, timeout=180)
        if (r.stdout or "").strip():
            log((r.stdout or "").strip().splitlines()[0])
    except Exception as e:  # noqa: BLE001
        log(f"ইউটিউব-সূত্র চলল না: {e}")
    advice_pages()
    pending = sorted(ds for ds, st in state.items()
                     if st.get("status") == "draft" and (DRAFTS / ds / "day.json").exists())
    if not pending:
        ship_stock()
        return 0
    if MANUAL.exists() or state.get("_trial", {}).get("left", 0) > 0:
        # PIASH হাতে অনুমোদন চেয়েছেন, বা নতুন নিয়মের পরীক্ষামূলক দিন: পেছনে চলা কাজ জানালা খুলতে পারে না, তাই Terminal-এ
        notify("খবরের বট", "খসড়া তৈরি। অনুমোদনের জানালা খুলছে।")
        sh("open", "-a", "Terminal", str(BOT / "approve.command"), check=False)
        return 0
    for ds in pending:                                     # নিজে থেকে প্রকাশ (PIASH, ২০২৬-১১-০৭)
        preview(ds)
        old = state.get(ds, {}).get("archive", False)
        do_publish(ds, state, auto=True, ship=not old)     # আজকের/সাম্প্রতিক দিন সঙ্গে সঙ্গে; পুরোনো দিন জমা থাকে
        save_state(state)
    ship_stock()
    return 0



if __name__ == "__main__":
    sys.exit(main())
