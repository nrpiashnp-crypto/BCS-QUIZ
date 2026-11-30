"""Chrome দিয়ে তোলা (দ-১১৯, বার্তাকক্ষের দফা ৬): যে উৎসের ফিড বা sitemap চলে না, তার খবরের তালিকা-পাতা
headless Chrome-এ খুলে শিরোনাম-লিংক তোলা।

নিয়ম:
- শুধু `sources.json`-এ `"chrome": true` (বা `"chrome": [পাতার ঠিকানা…]`) দেওয়া উৎস, আর শুধু তখন যখন
  ফিড, alt আর নিজে-খোঁজা ঠিকানা সব ব্যর্থ (collect.py ঠিক করে)।
- প্রতিটা পাতা খোলার আগে সাইটের robots.txt দেখা; আমাদের বট (LyannaNewsBot) বা `*`-এর জন্য নিষেধ হলে খোলা নয়।
  robots.txt 401/403 দিলে পুরো সাইট নিষেধ ধরা হয়; 404 হলে খোলা।
- Chrome-এর আলাদা প্রোফাইল: কাজের SSD-র `lyanna-news/chrome-profile/` (mac/ssd.py)। ফেসবুকের বা পিয়াসের নিজের
  Chrome/Chrome Beta প্রোফাইল কখনো নয়; ফেসবুক-ইউটিউবের পাতা কখনো নয়।
- পাতা থেকে শুধু শিরোনাম আর লিংক (বাছাইয়ের সূত্র)। লেখা পরে মূল খবরের পাতা পড়ে নিজের ভাষায় লেখা হয়।
- Chrome বা SSD না থাকলে (যেমন GitHub-এর মেশিনে) কিছুই করে না।
- AI নয়, টাকা নয়, কিছু মোছে না।

Mac-এ হাতে দেখা (রিপোর মূল ফোল্ডারে):
    python3 scripts/news/chrome_fetch.py বাসস        # নামের অংশ মিলিয়ে; শিরোনাম ছাপে
"""
from __future__ import annotations

import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.robotparser
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import http_get, log  # noqa: E402

BOT = "LyannaNewsBot"
PAGE_TIMEOUT = 60          # সেকেন্ড, এক পাতা
MAX_PAGES = 3              # এক উৎসে সর্বোচ্চ পাতা
MAX_ITEMS = 60             # এক উৎসে সর্বোচ্চ শিরোনাম
NEVER = ("facebook.com", "fb.com", "instagram.com", "youtube.com", "youtu.be", "x.com", "twitter.com", "tiktok.com")
BAD_PROFILE = re.compile(r"chrome[ -]?beta|google/chrome|lyanna-fb|fb-browser|facebook", re.I)


# ---------- নিরাপত্তা ----------

def safe_profile(p: Path | None) -> bool:
    """প্রোফাইল-ফোল্ডার আমাদের নিজের কি না: থাকতে হবে, নাম chrome-profile, ফেসবুক/ব্যক্তিগত Chrome-এর পথ নয়।"""
    if p is None:
        return False
    s = str(p)
    return p.name == "chrome-profile" and not BAD_PROFILE.search(s)


def banned(url: str) -> bool:
    host = (urllib.parse.urlparse(url).hostname or "").lower()
    return any(host == d or host.endswith("." + d) for d in NEVER)


# ---------- robots.txt ----------

class Robots:
    """সাইট-প্রতি একবার robots.txt পড়া; ফল মনে রাখা।"""

    def __init__(self, getter=None, chrome_text=None):
        self.getter = getter or http_get
        self.chrome_text = chrome_text          # Python-এ TLS না চললে (ঢাকা পোস্ট) Chrome দিয়ে পড়া
        self.cache: dict[str, urllib.robotparser.RobotFileParser] = {}

    def _load(self, base: str):
        rp = urllib.robotparser.RobotFileParser(base + "/robots.txt")
        try:
            txt = self.getter(base + "/robots.txt").decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            code = e.code
            if code in (401, 403):
                rp.disallow_all = True
            else:
                rp.allow_all = True               # ৪০৪ ইত্যাদি: robots.txt নেই
            return rp
        except Exception as e:  # noqa: BLE001
            code = getattr(e, "code", None)
            if code in (401, 403):
                rp.disallow_all = True
                return rp
            if code:                              # অন্য HTTP কোড (যেমন ৪০৪)
                rp.allow_all = True
                return rp
            txt = self.chrome_text(base + "/robots.txt") if self.chrome_text else None
            if txt is None:                       # একদমই পড়া গেল না: সাবধানে, নিষেধ ধরা
                rp.disallow_all = True
                return rp
        rp.parse(txt.splitlines())
        return rp

    def allowed(self, url: str) -> bool:
        u = urllib.parse.urlparse(url)
        base = f"{u.scheme}://{u.netloc}"
        if base not in self.cache:
            self.cache[base] = self._load(base)
        rp = self.cache[base]
        return rp.can_fetch(BOT, url)


# ---------- পাতা থেকে শিরোনাম ----------

class _Anchors(HTMLParser):
    SKIP = {"script", "style", "noscript", "nav", "footer"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self._href, self._buf, self._skip = [], None, [], 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skip += 1
        if tag == "a":
            self._href = dict(attrs).get("href") or ""
            self._buf = []

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1
        if tag == "a" and self._href is not None:
            self.links.append((self._href, " ".join("".join(self._buf).split())))
            self._href = None

    def handle_data(self, data):
        if self._href is not None and not self._skip:
            self._buf.append(data)


def _site(host: str) -> str:
    host = host.lower().removeprefix("www.")
    parts = host.split(".")
    if len(parts) >= 3 and parts[-2] in {"com", "co", "org", "gov", "net", "ac", "edu"} and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def has_id(url: str) -> bool:
    return bool(re.search(r"(?<!\d)\d{5,}(?!\d)", urllib.parse.urlparse(url).path))


def looks_like_story(url: str) -> bool:
    """খবরের পাতা কি না (বিভাগ/লেখক/ট্যাগের পাতা নয়): পথে ≥৫ অঙ্কের id, বা শেষ অংশে ≥৪ শব্দের slug।"""
    path = urllib.parse.urlparse(url).path
    parts = [x for x in path.split("/") if x]
    if not parts:
        return False
    low = path.lower()
    if any(k in low for k in ("/tag/", "/tags/", "/topic/", "/author/", "/photo", "/video", "/gallery", "/page/")):
        return False
    if has_id(url):                       # ইউএনবি: /category/Bangladesh/<slug>/<id> — id থাকলে খবর
        return True
    if "/category/" in low or "/subcategory/" in low:
        return False
    words = [w for w in re.split(r"[-_]", parts[-1]) if w]
    return len(words) >= 4


def headlines(html: str, page_url: str, limit: int = MAX_ITEMS):
    """এক পাতার খবরের লিংক: একই সাইটের, খবর-ধাঁচের ঠিকানা, লেখা ≥৪ শব্দ আর ≥২০ অক্ষর; নকল বাদ।"""
    g = _Anchors()
    try:
        g.feed(html)
    except Exception:  # noqa: BLE001
        pass
    home = _site(urllib.parse.urlparse(page_url).hostname or "")
    out, seen = [], set()
    for href, text in g.links:
        if not href or href.startswith(("#", "javascript:", "mailto:")):
            continue
        url = urllib.parse.urljoin(page_url, href).split("#")[0]
        u = urllib.parse.urlparse(url)
        if u.scheme not in ("http", "https") or _site(u.hostname or "") != home or banned(url):
            continue
        if len(text) < 20 or len(text.split()) < 4 or not looks_like_story(url):
            continue
        key = url.split("?")[0].rstrip("/")
        if key in seen:
            continue
        seen.add(key)
        out.append({"title": text[:200], "desc": "", "url": url, "time": None})
    if sum(has_id(x["url"]) for x in out) >= 5:              # সাইটের খবরে id থাকে → id-ছাড়া (বিভাগের) লিংক বাদ
        out = [x for x in out if has_id(x["url"])]
    return out[:limit]


# ---------- Chrome ----------

def find_chrome():
    from masik_pdf import find_chrome as _f      # একই খোঁজা (LYANNA_CHROME, /Applications/Google Chrome.app…)
    return _f()


def profile_dir():
    sys.path.insert(0, str(Path(__file__).parent / "mac"))
    try:
        import ssd  # noqa: E402
    except ImportError:
        return None
    base = ssd.root(log=lambda *_: None, notify=lambda *_: None) if Path("/Volumes").exists() else None
    return None if base is None else base / "chrome-profile"


def dump_dom(url: str, chrome: str, profile: Path, timeout: int = PAGE_TIMEOUT) -> str | None:
    """headless Chrome-এ পাতা খুলে JS চালানোর পরের HTML।"""
    if not safe_profile(profile) or banned(url):
        return None
    cmd = [chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
           "--disable-extensions", "--mute-audio", "--blink-settings=imagesEnabled=false",
           f"--user-data-dir={profile}", "--virtual-time-budget=8000", "--dump-dom", url]
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError):
        return None
    html = r.stdout.decode("utf-8", "replace")
    return html if len(html) > 500 else None


class Fetcher:
    """collect.py যা ডাকে। Chrome বা প্রোফাইল না থাকলে `ready` মিথ্যা, কিছুই করে না।"""

    def __init__(self, chrome=None, profile=None, dom=None, robots=None):
        self.chrome = chrome if chrome is not None else find_chrome()
        self.profile = profile if profile is not None else profile_dir()
        self.dom = dom or (lambda u: dump_dom(u, self.chrome, self.profile))
        self.robots = robots or Robots(chrome_text=self._chrome_text)
        self.ready = bool(self.chrome) and safe_profile(self.profile)

    def _chrome_text(self, url):
        if not (self.chrome and safe_profile(self.profile)):
            return None
        html = self.dom(url)
        if html is None:
            return None
        m = re.search(r"<pre[^>]*>(.*?)</pre>", html, re.S | re.I)
        import html as _h
        return _h.unescape(m.group(1)) if m else None

    def pages_for(self, feed: dict):
        c = feed.get("chrome")
        if isinstance(c, list):
            return [u for u in c if isinstance(u, str) and u.startswith("http")][:MAX_PAGES]
        if c is True and feed.get("home"):
            return [feed["home"]]
        return []

    def fetch(self, feed: dict):
        """(শিরোনামের তালিকা | None, বিবরণ)। None = কিছুই চেষ্টা হয়নি বা সব পাতা নিষেধ/ব্যর্থ।"""
        pages = self.pages_for(feed)
        if not pages:
            return None, ""
        if not self.ready:
            return None, "Chrome/SSD নেই"
        got, notes = [], []
        for p in pages:
            if banned(p):
                notes.append("নিষিদ্ধ সাইট")
                continue
            if not self.robots.allowed(p):
                notes.append("robots.txt নিষেধ")
                continue
            html = self.dom(p)
            if html is None:
                notes.append("Chrome খুলতে পারেনি")
                continue
            for h in headlines(html, p):
                if h["url"] not in {x["url"] for x in got} and self.robots.allowed(h["url"]):
                    got.append(h)
            if len(got) >= MAX_ITEMS:
                break
        if not got and notes:
            return None, "Chrome: " + ", ".join(dict.fromkeys(notes))
        return got[:MAX_ITEMS], "Chrome"


_SHARED = None


def shared() -> Fetcher:
    global _SHARED
    if _SHARED is None:
        _SHARED = Fetcher()
    return _SHARED


def main(argv) -> int:
    from common import ROOT, read_json
    want = " ".join(argv[1:])
    fx = shared()
    print(f"Chrome: {fx.chrome or 'নেই'} · প্রোফাইল: {fx.profile or 'নেই'} · চালু: {'হ্যাঁ' if fx.ready else 'না'}")
    for f in read_json(ROOT / "scripts/news/sources.json")["feeds"]:
        if not f.get("chrome") or (want and want not in f["name"]):
            continue
        items, note = fx.fetch(f)
        print(f"\n■ {f['name']} — {note} · {len(items or [])}টা")
        for x in (items or [])[:8]:
            print(f"   · {x['title'][:90]}  {x['url']}")
    log("chrome_fetch: দেখা শেষ")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
