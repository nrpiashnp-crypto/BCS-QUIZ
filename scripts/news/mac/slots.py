"""খেপ-ফটক (দ-১০৬, দৈনিক লিয়ানা বার্তাকক্ষ, ৩০/১১/২০২৬)।

বট প্রতি ঘণ্টায় Mac-এ কাজ জমায়; সাইটে (GitHub main → Cloudflare) যায় শুধু দিনের নির্দিষ্ট খেপে।
- খেপ (ঢাকার সময়): ৬, ১৪, ২২টা — ৮ ঘণ্টা পরপর, দিনে ৩ বার (পিয়াস ১/১২/২০২৬; আগে ৫ বার: ৭, ৯, ১৪, ১৮, ২২)।
  একটা খেপের জানালা পরের খেপ শুরু পর্যন্ত (২২টার খেপ রাত ১২টা পর্যন্ত)।
- প্রতি খেপে সর্বোচ্চ একবার push। জমা কিছু না থাকলে খেপ খরচ হয় না, জানালার ভেতরে পরের চালানোয় আবার দেখা।
- খাতা: `<বট>/ship-ledger.jsonl` (শুধু বাড়ে): {"ts","slot","month","result","where"}।
- মাসের push গোনা: খাতা আর GitHub-এর main-এর `--first-parent` কমিট (এ মাসের), দুটোর বড়টা।
  বটের কপি অগভীর (`--depth 20`), তাই ইতিহাস মাসের শুরু পর্যন্ত না পৌঁছালে git-এর সংখ্যা "অন্তত এতটা" ধরা হয়।
- সিঁড়ি (মাসে ৫০০ বিল্ডের সীমা): ৪২০ পেরোলে দিনে ১ খেপ (৬), ৪৭০-এ থামা।

চালানো:  python3 slots.py status   ·   python3 slots.py flush   (run.sh-এর শেষে; দ-১০৭ থেকে)
AI নেই; শুধু স্ক্রিপ্ট।
"""
from __future__ import annotations

import datetime as dt
import json
import os
import subprocess
import sys
from pathlib import Path

DHAKA = dt.timezone(dt.timedelta(hours=6))
SLOTS = (6, 14, 22)
LADDER = ((470, ()), (420, (6,)))   # (মাসে push ≥ এত, তখন চালু খেপ)
MONTH_LIMIT = 500
BOT = Path(os.environ.get("LYANNA_NEWS_BOT", Path.home() / "Lyanna-Backup" / "news-bot"))
LEDGER = BOT / "ship-ledger.jsonl"


def allowed_slots(month_pushes: int) -> tuple[int, ...]:
    """মাসের push-সংখ্যা দেখে কোন খেপগুলো চালু।"""
    for floor, slots in LADDER:
        if month_pushes >= floor:
            return slots
    return SLOTS


def slot_of(now: dt.datetime, slots: tuple[int, ...] = SLOTS) -> str | None:
    """এখন কোন খেপের জানালা: "YYYY-MM-DD@HH"। প্রথম খেপের আগে (বা খেপ বন্ধ থাকলে) None।"""
    now = now.astimezone(DHAKA)
    past = [h for h in slots if h <= now.hour]
    if not past:
        return None
    return f"{now.date().isoformat()}@{max(past):02d}"


def read_ledger(path: Path = LEDGER) -> list[dict]:
    rows = []
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return rows
    for ln in lines:
        try:
            rows.append(json.loads(ln))
        except ValueError:
            continue          # আধা-লেখা সারি বাদ, খাতা ভাঙে না
    return rows


def write_ledger(row: dict, path: Path = LEDGER) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def ledger_pushes(rows: list[dict], month: str) -> int:
    return sum(1 for r in rows if r.get("month") == month and r.get("result") == "push")


def git_pushes(repo: Path | None, month_start: dt.datetime) -> tuple[int, bool]:
    """GitHub main-এ এ মাসের প্রথম-অভিভাবক কমিট (≈ push/মার্জ = বিল্ড)। ফেরত (সংখ্যা, পুরো ইতিহাস দেখা গেল কি না)।
    অগভীর কপিতে সবচেয়ে পুরোনো আনা কমিট মাসের শুরুর পরে হলে সংখ্যা শুধু "অন্তত"।"""
    if repo is None or not (repo / ".git").exists():
        return 0, False

    def g(*a: str) -> str:
        r = subprocess.run(["git", "-C", str(repo), *a], capture_output=True, text=True, timeout=60)
        return r.stdout.strip() if r.returncode == 0 else ""

    since = month_start.isoformat()
    lines = [x for x in g("log", "origin/main", "--first-parent", f"--since={since}", "--format=%ct").splitlines() if x]
    shallow = g("rev-parse", "--is-shallow-repository") == "true"
    complete = True
    if shallow:
        oldest = g("log", "origin/main", "--first-parent", "--format=%ct", "--reverse").splitlines()[:1]
        complete = bool(oldest) and int(oldest[0]) < month_start.timestamp()
    return len(lines), complete


def month_count(now: dt.datetime, rows: list[dict], repo: Path | None = None) -> tuple[int, bool]:
    """এ মাসের push: খাতা আর git-এর বড়টা। ফেরত (সংখ্যা, নিশ্চিত কি না)।"""
    now = now.astimezone(DHAKA)
    month = now.strftime("%Y-%m")
    start = dt.datetime(now.year, now.month, 1, tzinfo=DHAKA)
    led = ledger_pushes(rows, month)
    gc, complete = git_pushes(repo, start)
    return max(led, gc), complete


def due(now: dt.datetime, rows: list[dict], month_pushes: int) -> str | None:
    """এখন push চলে কি না: চলে হলে খেপের নাম, নইলে None।"""
    slot = slot_of(now, allowed_slots(month_pushes))
    if slot is None or month_pushes >= MONTH_LIMIT:
        return None
    if any(r.get("slot") == slot and r.get("result") == "push" for r in rows):
        return None
    return slot


def flush(now: dt.datetime, has_pending, ship, repo: Path | None = None, path: Path = LEDGER, log=print) -> str:
    """খেপ হলে আর জমা থাকলে একবার ship()। ship() ফেরত দেয় কোথায় গেল; ব্যর্থ হলে Exception।
    ফেরত: কী হলো (লগের এক লাইন)।"""
    rows = read_ledger(path)
    count, sure = month_count(now, rows, repo)
    slot = due(now, rows, count)
    if slot is None:
        return f"খেপ নয় (এ মাসে push {count}{'' if sure else '+'}/{MONTH_LIMIT})"
    if not has_pending():
        return f"খেপ {slot}: জমা কিছু নেই, বাদ"
    month = now.astimezone(DHAKA).strftime("%Y-%m")
    row = {"ts": now.astimezone(DHAKA).isoformat(timespec="seconds"), "slot": slot, "month": month}
    try:
        where = ship()
    except Exception as e:  # noqa: BLE001
        write_ledger({**row, "result": "fail", "where": str(e)[:200]}, path)
        log(f"খেপ {slot}: পাঠানো গেল না: {e}")
        _beat("সাইটে খেপ " + slot, 0, False, "পাঠানো গেল না")
        return f"খেপ {slot}: ব্যর্থ"
    write_ledger({**row, "result": "push", "where": str(where)[:200]}, path)
    _beat("সাইটে খেপ " + slot, 1, True, f"এ মাসে {count + 1}/{MONTH_LIMIT}")
    return f"খেপ {slot}: push ✓ ({where}); এ মাসে {count + 1}/{MONTH_LIMIT}"


def _beat(where: str, n: int, ok: bool, note: str = "") -> None:
    """দ-১৩৯: প্রকাশকের খাতা (beat.py); কোনো ভুলে খেপ থামে না।"""
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import beat  # noqa: E402
        beat.safe("prokashok", where, n, ok, note)
    except Exception:  # noqa: BLE001
        pass


def flush_repo(repo: Path, now: dt.datetime | None = None, path: Path = LEDGER, log=print) -> str:
    """বটের কপির জন্য flush: জমা দেখা আর push দুটোই scripts/bot_lane.py দিয়ে (lane.ship শুধু এখান থেকে)।"""
    lane = _bot_lane(repo)
    return flush(now or dt.datetime.now(DHAKA), lambda: lane.pending(repo), lambda: lane.ship(repo, log=log),
                 repo, path=path, log=log)


def _bot_lane(repo: Path):
    sys.path.insert(0, str(repo / "scripts"))
    import bot_lane  # noqa: E402
    return bot_lane


def main() -> int:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    repo = BOT / "BCS-QUIZ"
    now = dt.datetime.now(DHAKA)
    rows = read_ledger()
    if cmd == "status":
        count, sure = month_count(now, rows, repo)
        print(f"এ মাসে push: {count}{'' if sure else '+ (অগভীর কপি, অন্তত)'} / {MONTH_LIMIT}")
        print("চালু খেপ:", ", ".join(f"{h}টা" for h in allowed_slots(count)) or "নেই (থামা)")
        print("এখন:", due(now, rows, count) or "খেপ নয় / এই খেপে পাঠানো হয়ে গেছে")
        return 0
    if cmd == "flush":
        print(now.strftime("%Y-%m-%d %H:%M:%S"), flush_repo(repo, now))
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
