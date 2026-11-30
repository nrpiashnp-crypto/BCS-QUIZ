"""রিপোর্টার-খাতা (দ-১৩৭; বার্তাকক্ষের নির্দেশ, পিয়াস ৩০/১১): প্রতিটা বট চালানোর শেষে এক লাইন —
কে (reporters.json-এর id), কখন, কোথায় গেল, কত আনল, ঠিক/ভুল। খাতা SSD-র `lyanna-news/logs/beats.jsonl`।

- শুধু সংখ্যা আর ছোট বাংলা টীকা; কোনো খবর/ফেসবুক/ভিডিওর লেখা নয় (টীকা ৮০ অক্ষরে কাটা, লিংক বাদ)।
- SSD না থাকলে চুপচাপ কিছু লেখে না (বট থামে না)। কিছু মোছে না। AI নয়।
- `summary()` পিক্সেল বার্তাকক্ষের (দ-১৪১) জন্য: প্রতি রিপোর্টারের শেষ অবস্থা আর আজকের মোট।

চালানো:  python3 beat.py status        # প্রতি রিপোর্টারের শেষ লাইন
          python3 beat.py log <id> <কোথায়> <কত> [ok|fail] [টীকা]
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPORTERS = HERE.parent / "reporters.json"
DHAKA = dt.timezone(dt.timedelta(hours=6))
URL = re.compile(r"https?://\S+|www\.\S+")


def reporters(path: Path = REPORTERS) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    return {r["id"]: r for r in data["reporters"]}


def ledger(root: Path | None = None) -> Path | None:
    env = os.environ.get("LYANNA_BEATS")                 # "off" = লেখা নয় (পরীক্ষায়); অন্য কিছু = সেই ফাইল
    if env:
        return None if env == "off" else Path(env)
    if root is None:
        sys.path.insert(0, str(HERE))
        try:
            import ssd  # noqa: E402
            root = ssd.root()
        except Exception:  # noqa: BLE001
            root = None
    return (Path(root) / "logs" / "beats.jsonl") if root else None


def clean(note: str) -> str:
    return URL.sub("", str(note or "")).replace("\n", " ").strip()[:80]


def record(rid: str, where: str, count: int, ok: bool = True, note: str = "", *,
           started: dt.datetime | None = None, now: dt.datetime | None = None,
           path: Path | None = None, known: dict | None = None) -> dict | None:
    """এক লাইন লেখে; ফেরত লেখা সারি, বা None (খাতার জায়গা নেই)। অচেনা id হলে ValueError।"""
    known = known if known is not None else reporters()
    if rid not in known:
        raise ValueError(f"অচেনা রিপোর্টার: {rid}")
    path = path or ledger()
    if path is None:
        return None
    now = now or dt.datetime.now(DHAKA)
    row = {"id": rid, "at": now.isoformat(timespec="seconds"), "where": clean(where)[:60],
           "n": max(0, int(count or 0)), "ok": bool(ok)}
    if started:
        row["sec"] = max(0, int((now - started).total_seconds()))
    if note:
        row["note"] = clean(note)
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    except OSError:
        return None
    return row


def split(by_src: dict, known: dict | None = None) -> dict:
    """দ-১৩৯: উৎস ধরে নতুন সারির গোনা → রিপোর্টার ধরে। যে রিপোর্টারের `feeds`-এ উৎসের নাম, সে পায়; বাকি সব রাশেদ।
    নাসরিন শুধু তখন থাকে যখন তার উৎস থেকে নতুন কিছু এল।"""
    known = known if known is not None else reporters()
    owner = {f: rid for rid, r in known.items() for f in r.get("feeds", [])}
    out = {"rashed": 0}
    for src, n in (by_src or {}).items():
        rid = owner.get(src, "rashed")
        out[rid] = out.get(rid, 0) + int(n or 0)
    return out


def safe(rid: str, *a, **k) -> None:
    """বটের ভেতর থেকে ডাকার জন্য: কোনো ভুলে বট থামে না।"""
    try:
        record(rid, *a, **k)
    except Exception:  # noqa: BLE001
        pass


def read(path: Path | None) -> list[dict]:
    if not path or not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out


def summary(rows: list[dict], known: dict, today: str) -> list[dict]:
    """প্রতি রিপোর্টার: নাম, ভূমিকা, শেষ কখন, কোথায়, ঠিক/ভুল, আজ মোট কত আনল (শুধু নিরাপদ ঘর)।"""
    last, tot = {}, {}
    for r in rows:
        rid = r.get("id")
        if rid not in known:
            continue
        last[rid] = r
        if str(r.get("at", "")).startswith(today) and r.get("ok"):
            tot[rid] = tot.get(rid, 0) + int(r.get("n", 0))
    out = []
    for rid, rep in known.items():
        l = last.get(rid, {})
        out.append({"id": rid, "name": rep["name"], "role": rep["role"], "kind": rep.get("kind", "reporter"),
                    "active": rep.get("active", True), "last": l.get("at"), "where": l.get("where"),
                    "ok": l.get("ok"), "today": tot.get(rid, 0)})
    return out


def main() -> int:
    a = sys.argv[1:]
    if a and a[0] == "log" and len(a) >= 4:
        r = record(a[1], a[2], int(a[3]), (a[4] if len(a) > 4 else "ok") == "ok", " ".join(a[5:]))
        print(r or "খাতার জায়গা নেই (SSD?)")
        return 0
    if not a or a[0] == "status":
        known = reporters()
        p = ledger()
        today = dt.datetime.now(DHAKA).date().isoformat()
        for s in summary(read(p), known, today):
            mark = "—" if s["last"] is None else ("✓" if s["ok"] else "✗")
            print(f"{mark} {s['name']} ({s['role']}): শেষ {s['last'] or 'কখনো নয়'} · {s['where'] or ''} · আজ {s['today']}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
