"""দৈনিক লিয়ানার পাহারা (দ-১৩১; বার্তাকক্ষের নির্দেশ দফা ১০): বট থেমে গেলে ২ ঘণ্টার মধ্যে Mac-এর বার্তা।

- প্রতিটা কাজ চালানোর সময় হৃদস্পন্দন-ফাইল ছোঁয়: SSD-র `lyanna-news/logs/heartbeat/<নাম>` (run.sh → `news`)।
  ফাইল না থাকলে পুরোনো চিহ্ন দেখা হয় (বটের `news-bot.log`-এর বদলের সময়), যাতে পুরোনো run.sh-এও চলে।
- launchd (`com.lyanna.dainik-pahara`, ৩০ মিনিটে একবার) এটা চালায়: কোনো কাজের শেষ স্পন্দন ২ ঘণ্টার বেশি পুরোনো
  হলে **একবার** বার্তা (থামা যতক্ষণ চলে, আর নয়); আবার চালু হলে "আবার চলছে" একবার।
- অনুমোদন-সারির পাতা (127.0.0.1:8765) সাড়া না দিলেও একই নিয়মে বার্তা।
- অবস্থা `logs/pahara.json`-এ; লগ `logs/pahara.log`। AI নয়, টাকা নয়, কিছু মোছে না।
- `python3 pahara.py`          একবার দেখা
  `python3 pahara.py status`   সব কাজের শেষ স্পন্দন ছাপে
"""
from __future__ import annotations

import datetime as dt
import json
import socket
import subprocess
import sys
from pathlib import Path

LIMIT = dt.timedelta(hours=2)
# নাম → (বাংলা নাম, হৃদস্পন্দন না থাকলে যে ফাইলের বদলের সময় দেখা হবে; SSD-র lyanna-news থেকে)
JOBS = {
    "news": ("খবর আর নিয়োগের বট", "news-bot/news-bot.log"),
}
PORTS = {"review": ("অনুমোদন-সারির পাতা", 8765)}


def base() -> Path | None:
    sys.path.insert(0, str(Path(__file__).parent))
    import ssd  # noqa: E402
    return ssd.root()


def last_beat(root: Path, name: str) -> dt.datetime | None:
    for p in (root / "logs" / "heartbeat" / name, root / JOBS.get(name, ("", ""))[1]):
        try:
            if p.is_file():
                return dt.datetime.fromtimestamp(p.stat().st_mtime)
        except OSError:
            continue
    return None


def port_ok(port: int, host: str = "127.0.0.1", timeout: float = 3) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def mac_notify(text: str) -> None:
    subprocess.run(["osascript", "-e", f'display notification "{text}" with title "দৈনিক লিয়ানা: পাহারা"'],
                   check=False, capture_output=True)


def check(root: Path, now: dt.datetime | None = None, notify=mac_notify, port_check=port_ok) -> list[str]:
    """একবার দেখা; ফেরত: এবার যে বার্তা গেল।"""
    now = now or dt.datetime.now()
    sp = root / "logs" / "pahara.json"
    try:
        state = json.loads(sp.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        state = {}
    sent, status = [], {}
    for name, (label, _) in JOBS.items():
        t = last_beat(root, name)
        status[name] = (t is not None and now - t <= LIMIT, label,
                        f"শেষ চলেছে {t:%d/%m %H:%M}" if t else "কখনো চলেনি")
    for name, (label, port) in PORTS.items():
        status[name] = (port_check(port), label, f"১২৭.০.০.১:{port} সাড়া দেয় না")
    for name, (ok, label, why) in status.items():
        was_down = state.get(name) == "down"
        if not ok and not was_down:
            msg = f"{label} থেমে আছে ({why})"
            notify(msg)
            sent.append(msg)
            state[name] = "down"
        elif ok and was_down:
            msg = f"{label} আবার চলছে"
            notify(msg)
            sent.append(msg)
            state[name] = "up"
        elif ok:
            state[name] = "up"
    state["checked"] = now.isoformat(timespec="seconds")
    (root / "logs").mkdir(parents=True, exist_ok=True)
    sp.write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")
    hb = root / "logs" / "heartbeat"
    hb.mkdir(parents=True, exist_ok=True)
    (hb / "pahara").write_text(now.isoformat(timespec="seconds"), encoding="utf-8")
    if sent:
        with open(root / "logs" / "pahara.log", "a", encoding="utf-8") as f:
            for m in sent:
                f.write(f"{now:%Y-%m-%d %H:%M} {m}\n")
    return sent


def main(argv) -> int:
    root = base()
    if root is None:
        mac_notify("SSD (LyannaKaj) লাগানো নেই; পাহারা দেখতে পারছে না")
        return 0
    if argv[:1] == ["status"]:
        for name, (label, _) in JOBS.items():
            t = last_beat(root, name)
            print(f"{label}: {t:%Y-%m-%d %H:%M}" if t else f"{label}: কখনো চলেনি")
        for name, (label, port) in PORTS.items():
            print(f"{label}: {'চলছে' if port_ok(port) else 'সাড়া নেই'}")
        return 0
    for m in check(root):
        print(m)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
