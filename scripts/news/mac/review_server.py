"""অনুমোদন-সারি (দ-১২০; বার্তাকক্ষের নির্দেশ §৭): Mac-এর ভেতরে ছোট পাতা, পিয়াস ✅/❌ দেন।

- ঠিকানা শুধু http://127.0.0.1:8765 — বাইরে থেকে খোলে না (শুধু 127.0.0.1-এ বসে, আর Host-শিরোনাম
  127.0.0.1/localhost না হলে ফেরায়; প্রতিটা চাপে চালুর সময়ের গোপন চিহ্ন লাগে)।
- তিন তালিকা: পরামর্শ (poramorsho), আটকে থাকা খবর (khobor), নিয়োগের সূত্র (niyog)। অন্য স্ক্রিপ্ট
  (দ-১২১, দ-১২৪, দ-১২৭) SSD-র `lyanna-news/review/<তালিকা>.jsonl`-এ এক লাইনে এক সারি যোগ করে:
  {"id": "...", "title": "...", "url": "...", "note": "...", "summary": "..." (শুধু পরামর্শে)}।
- রায় জমে `review/decisions.jsonl`-এ (শুধু যোগ হয়, মোছা নয়): {"list","id","verdict":"yes"/"no","summary"?,"at"}।
  একই সারির শেষ রায়টাই গোনা।
- `python3 review_server.py`          পাতা চালানো (launchd: com.lyanna.dainik-review; ঘণ্টায় একবার notify দেখে)
  `python3 review_server.py notify`   অপেক্ষায় কিছু থাকলে দিনে একবার Mac-এর বার্তা
- Python-এর নিজের লাইব্রেরি; AI নয়, টাকা নয়, কিছু মোছে না।
"""
from __future__ import annotations

import datetime as dt
import html
import json
import secrets
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST, PORT = "127.0.0.1", 8765
LISTS = {"poramorsho": "পরামর্শ", "khobor": "আটকে থাকা খবর", "niyog": "নিয়োগের সূত্র"}
OK_HOSTS = {"127.0.0.1", "localhost"}


def review_dir() -> Path | None:
    sys.path.insert(0, str(Path(__file__).parent))
    import ssd  # noqa: E402
    return ssd.room("review")


def _read_jsonl(p: Path):
    out = []
    try:
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    continue
    except OSError:
        pass
    return out


def decisions(base: Path) -> dict:
    """(তালিকা, id) → শেষ রায়।"""
    d = {}
    for r in _read_jsonl(base / "decisions.jsonl"):
        if r.get("list") in LISTS and r.get("id") and r.get("verdict") in ("yes", "no"):
            d[(r["list"], str(r["id"]))] = r
    return d


def items(base: Path, name: str):
    seen, out = set(), []
    for r in _read_jsonl(base / f"{name}.jsonl"):
        i = str(r.get("id") or "")
        if i and i not in seen:
            seen.add(i)
            out.append(r)
    return out


def pending(base: Path, name: str):
    done = decisions(base)
    return [r for r in items(base, name) if (name, str(r["id"])) not in done]


def approved(base: Path, name: str):
    """অন্য স্ক্রিপ্টের জন্য: ✅ পাওয়া সারি (রায়ের summary থাকলে সেটা)।"""
    done = decisions(base)
    out = []
    for r in items(base, name):
        v = done.get((name, str(r["id"])))
        if v and v["verdict"] == "yes":
            out.append({**r, **({"summary": v["summary"]} if v.get("summary") else {})})
    return out


def rejected_ids(base: Path, name: str) -> set:
    return {i for (n, i), v in decisions(base).items() if n == name and v["verdict"] == "no"}


def decide(base: Path, name: str, item_id: str, verdict: str, summary: str | None = None, now=None):
    if name not in LISTS or verdict not in ("yes", "no") or not item_id:
        raise ValueError("ভুল রায়")
    if item_id not in {str(r["id"]) for r in items(base, name)}:
        raise ValueError("সারি নেই")
    row = {"list": name, "id": item_id, "verdict": verdict,
           "at": (now or dt.datetime.now()).isoformat(timespec="seconds")}
    if summary and name == "poramorsho":
        row["summary"] = " ".join(summary.split())[:600]
    base.mkdir(parents=True, exist_ok=True)
    with open(base / "decisions.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return row


# ---------- পাতা ----------

CSS = """body{font-family:'Anek Bangla',system-ui,sans-serif;background:#f8f5ee;color:#13294b;margin:0;padding:16px;max-width:820px;margin:auto}
h1{font-size:24px;margin:8px 0}h2{font-size:18px;color:#c8326a;border-bottom:1px solid #e6d3d9;padding-bottom:4px}
.c{background:#fffdf7;border:1px solid #e6d3d9;border-radius:8px;padding:10px 12px;margin:8px 0}
.n{color:#5d5a55;font-size:14px}textarea{width:100%;min-height:70px;font:inherit}
button{font:inherit;padding:8px 16px;margin:6px 8px 0 0;border-radius:6px;border:1px solid #13294b;background:#fff;min-height:44px}
.y{background:#1e7a46;color:#fff;border-color:#1e7a46}.x{background:#b3261e;color:#fff;border-color:#b3261e}"""


def page(base: Path, token: str) -> str:
    parts = [f"<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
             f"<title>অনুমোদন-সারি</title><style>{CSS}</style><h1>দৈনিক লিয়ানা · অনুমোদন-সারি</h1>"]
    total = 0
    for name, label in LISTS.items():
        rows = pending(base, name)
        total += len(rows)
        parts.append(f"<h2>{label} ({len(rows)})</h2>")
        if not rows:
            parts.append("<p class=n>অপেক্ষায় কিছু নেই।</p>")
        for r in rows:
            e = html.escape
            link = f" · <a href='{e(r['url'])}' target=_blank rel=noopener>মূল →</a>" if str(r.get("url", "")).startswith("http") else ""
            summ = (f"<textarea name=summary>{e(str(r.get('summary', '')))}</textarea>" if name == "poramorsho" else "")
            parts.append(f"<form class=c method=post action=/decide><b>{e(str(r.get('title', '')))}</b>"
                         f"<div class=n>{e(str(r.get('note', '')))}{link}</div>{summ}"
                         f"<input type=hidden name=list value='{name}'><input type=hidden name=id value='{e(str(r['id']))}'>"
                         f"<input type=hidden name=t value='{token}'>"
                         f"<button class=y name=verdict value=yes>✅ হ্যাঁ</button><button class=x name=verdict value=no>❌ না</button></form>")
    if not total:
        parts.append("<p>সব দেখা হয়েছে।</p>")
    return "".join(parts)


def make_handler(base: Path, token: str):
    class H(BaseHTTPRequestHandler):
        def _host_ok(self):
            host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
            return host in OK_HOSTS

        def _send(self, code, body="", ctype="text/html; charset=utf-8", extra=None):
            b = body.encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(b)))
            self.send_header("X-Frame-Options", "DENY")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(b)

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, "শুধু এই Mac থেকে")
            if self.path.split("?")[0] != "/":
                return self._send(404, "নেই")
            self._send(200, page(base, token))

        def do_POST(self):
            if not self._host_ok():
                return self._send(403, "শুধু এই Mac থেকে")
            n = min(int(self.headers.get("Content-Length") or 0), 20000)
            form = {k: v[0] for k, v in urllib.parse.parse_qs(self.rfile.read(n).decode("utf-8", "replace")).items()}
            if self.path != "/decide" or not secrets.compare_digest(form.get("t", ""), token):
                return self._send(403, "চিহ্ন মেলেনি; পাতা আবার খুলুন")
            try:
                decide(base, form.get("list", ""), form.get("id", ""), form.get("verdict", ""), form.get("summary"))
            except ValueError as e:
                return self._send(400, str(e))
            self._send(303, "", extra={"Location": "/"})

        def log_message(self, *a):
            pass
    return H


def serve(base: Path, host: str = HOST, port: int = PORT):
    if host != HOST:
        raise ValueError("শুধু 127.0.0.1")
    return ThreadingHTTPServer((host, port), make_handler(base, secrets.token_urlsafe(16)))


def notify_once(base: Path, notify=None, today=None) -> int:
    """অপেক্ষায় কত; >০ হলে দিনে একবার Mac-এর বার্তা।"""
    n = sum(len(pending(base, x)) for x in LISTS)
    if not n:
        return 0
    stamp = base / "notified.txt"
    day = (today or dt.date.today()).isoformat()
    try:
        if stamp.read_text(encoding="utf-8").strip() == day:
            return n
    except OSError:
        pass
    if notify is None:
        import ssd
        notify = ssd._mac_notify
    notify("দৈনিক লিয়ানা", f"অনুমোদন-সারিতে {n}টা অপেক্ষায়: http://127.0.0.1:{PORT}")
    stamp.write_text(day, encoding="utf-8")
    return n


def main(argv) -> int:
    base = review_dir()
    if base is None:
        print("✗ SSD নেই; অনুমোদন-সারি বন্ধ")
        return 1
    if argv[1:2] == ["notify"]:
        print(f"অপেক্ষায়: {notify_once(base)}")
        return 0
    srv = serve(base)
    print(f"✓ http://{HOST}:{PORT} · খাতা {base}")

    def tick():                                   # ঘণ্টায় একবার দেখা; বার্তা দিনে একবারই
        import threading
        try:
            notify_once(base)
        except Exception:  # noqa: BLE001
            pass
        threading.Timer(3600, tick).start()
    tick()
    srv.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
