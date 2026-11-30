"""দৈনিক লিয়ানার SSD-ঘর (দ-১০৩; পরিকল্পনা: claude.ai প্রজেক্টের claude/dainik/SSD-PLAN.md)।

Mac-এর ভেতরের ডিস্ক প্রায় ভরা, তাই বটের নতুন জিনিস (ঘণ্টার ভাণ্ডার, লগ, অনুমোদন-সারি, Chrome-প্রোফাইল)
থাকে কাজের SSD-তে: /Volumes/LyannaKaj/lyanna-news/।

- SSD-র ঘরের পথ লেখা থাকে ~/.lyanna/ssd.path-এ (এক লাইন)। ফাইল না থাকলে ধরা হয় /Volumes/LyannaKaj/lyanna-news।
- SSD লাগানো না থাকলে root() দেয় None, লগে এক লাইন আর Mac-এ বার্তা (দিনে একবার)। ভেতরের ডিস্কে বিকল্প
  ঘর কখনো বানায় না: তাহলে দুই জায়গায় আলাদা কপি হয়ে যেত।
- কিছু মোছে না।

চালানো (Mac-এ):  python3 ssd.py        # পথ আর খালি জায়গা ছাপে, ঘরগুলো বানায়
"""
from __future__ import annotations

import datetime as dt
import json
import os
import shutil
import subprocess
from pathlib import Path

HOME = Path.home()
PATH_FILE = HOME / ".lyanna" / "ssd.path"
DEFAULT = Path("/Volumes/LyannaKaj/lyanna-news")
ROOMS = ("pool", "logs", "review", "chrome-profile")
WARN_FILE = HOME / ".lyanna" / "ssd-warned.txt"


def configured(path_file: Path = PATH_FILE) -> Path:
    """ঘরের পথ: ssd.path-এর প্রথম লাইন, নইলে DEFAULT।"""
    try:
        line = path_file.read_text(encoding="utf-8").strip().splitlines()[0].strip()
        if line:
            return Path(os.path.expanduser(line))
    except (OSError, IndexError):
        pass
    return DEFAULT


def volume_of(p: Path) -> Path | None:
    """/Volumes/<নাম>/... হলে /Volumes/<নাম>; নইলে None (ভেতরের ডিস্ক)।"""
    parts = p.parts
    if len(parts) >= 3 and parts[0] == "/" and parts[1] == "Volumes":
        return Path("/", "Volumes", parts[2])
    return None


def _warn(msg: str, log=print, notify=None, warn_file: Path = WARN_FILE) -> None:
    log(msg)
    today = dt.date.today().isoformat()
    try:
        if warn_file.exists() and warn_file.read_text(encoding="utf-8").strip() == today:
            return
        warn_file.parent.mkdir(parents=True, exist_ok=True)
        warn_file.write_text(today, encoding="utf-8")
    except OSError:
        pass
    if notify is None:
        notify = _mac_notify
    notify("দৈনিক লিয়ানা", msg)


def _mac_notify(title: str, text: str) -> None:
    script = f"display notification {json.dumps(text)} with title {json.dumps(title)}"
    try:
        subprocess.run(["osascript", "-e", script], capture_output=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        pass


def root(path_file: Path = PATH_FILE, log=print, notify=None, warn_file: Path = WARN_FILE,
         make: bool = True) -> Path | None:
    """SSD-র ঘর (ROOMS-সহ বানানো); SSD লাগানো না থাকলে None।"""
    base = configured(path_file)
    vol = volume_of(base)
    if vol is not None and not vol.is_dir():
        _warn(f"SSD ({vol.name}) লাগানো নেই; SSD-র কাজ এবার বাদ ({base})", log, notify, warn_file)
        return None
    if vol is None and not base.parent.is_dir():
        _warn(f"SSD-র ঘরের পথ পাওয়া যাচ্ছে না: {base}", log, notify, warn_file)
        return None
    if make:
        try:
            for r in ROOMS:
                (base / r).mkdir(parents=True, exist_ok=True)
        except OSError as e:
            _warn(f"SSD-তে ঘর বানানো গেল না ({e.__class__.__name__}): {base}", log, notify, warn_file)
            return None
    return base


def room(name: str, **kw) -> Path | None:
    """একটা ঘর (pool, logs, review, chrome-profile); SSD না থাকলে None।"""
    if name not in ROOMS:
        raise ValueError(f"অজানা ঘর: {name}")
    base = root(**kw)
    return None if base is None else base / name


def free_gb(p: Path) -> float:
    return round(shutil.disk_usage(p).free / 1e9, 1)


def main() -> int:
    base = root()
    if base is None:
        print("✗ SSD পাওয়া যায়নি")
        return 1
    print(f"✓ {base} · খালি {free_gb(base)} GB · ঘর: {', '.join(ROOMS)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
