#!/usr/bin/env python3
"""অবস্থা-যাচাইয়ের প্রশ্ন সাজানো (কাজ ক-০ক): প্রতিটা পরীক্ষা-দলের জন্য courses/diag/<দল>.json।

    python3 tools/diag_build.py                    # ৮টা দল
    python3 tools/diag_build.py --qstat <ফাইল>     # D1-এর qstat (GET /api/qstat-এর উত্তর) থাকলে স্তরও বসে
    python3 tools/diag_build.py --check            # লেখে না, শুধু গোনা দেখায়

পড়ে (শুধু পড়া): subject/idx/exams.json (দলের বিষয়-ভাগ আর টপিকের জোর, tools/exam_map.py),
subject/idx/<বিষয়>.json (টপিকের নাম), subject/data/t/<টপিক>/b*.json, x*.json (বিগত প্রশ্ন)।
প্রশ্ন, উত্তর বা ব্যাখ্যা বদলানো হয় না; শুধু বাছা আর সাজানো।

নিয়ম:
- প্রশ্ন: শুধু বিগত প্রশ্ন, ব্যাখ্যাসহ (লেখা ≥২০ অক্ষর), ছবি ছাড়া, ৪টা বিকল্প, উত্তর ঠিক জায়গায়;
  সময়ের সঙ্গে বদলায় এমন প্রশ্ন ("সম্প্রতি", "বর্তমান", "২০১৮ সালের" …) আর গড়ন-হারানো গণিত (a2, 642/3) বাদ।
  লেখা ধরে এক করা (সমান-করা প্রশ্ন + বিকল্প, tools/search_norm.py); একই লেখায় দুই রকম উত্তর হলে বাদ।
- বিষয়ের ভার: দলের সিলেবাসে নম্বর থাকলে নম্বর (বিসিএস, পেট্রোবাংলা; নম্বর নেই = ০), নইলে ক্লাসের ভাগ %।
  ভার ০ = বাদ।
- আসন-ক্রম (seats, ২০০টা): প্রথমে প্রতি বিষয়ে ১টা (ভারের ক্রমে), তারপর Sainte-Laguë (ভার / (২c+১))।
  মাপ N-এর প্রশ্ন = seats-এর প্রথম N। তাই ১৫-এর প্রতিটা আসন ৩০-এও আছে (বড় মাপ ছোটটার ওপর গড়ে)।
- বিষয়ের ভেতরে টপিক-ক্রম exams.json-এর জোর ধরে: routines/R + past/maxPast (exam_map-এর top-এর নিয়ম);
  t-তে না থাকা টপিক (প্রায় আসে না) বাদ। প্রশ্ন টপিক ঘুরে ঘুরে (১ম টপিক, ২য়, … আবার ১ম), যাতে অল্প
  প্রশ্নেও বেশি টপিক ধরা পড়ে। এক টপিকের ভেতরে: এই দলের পরীক্ষায় আসা আগে, তারপর বেশি পরীক্ষায় আসা, তারপর id।
- ঝুড়ি (pool): প্রতি বিষয়ে ২০০-মাপের আসনের ~১.৬ গুণ প্রশ্ন, যাতে দুই ধাপের সাজানোয় (প্রথম অর্ধেক মাঝারি,
  পরের অর্ধেক সহজ বা কঠিন) ইঞ্জিন বেছে নিতে পারে। বাছাই ইঞ্জিনের (js/diag.js) কাজ।
- স্তর L: --qstat থাকলে n ≥ ২০ হলে ঠিকের হার ≥৭০% = "e" (সহজ), ≥৪০% = "m" (মাঝারি), নইলে "h" (কঠিন);
  না থাকলে "" (অজানা; ইঞ্জিন ফোনে /api/qstat থেকে বসায়)।
- একই ইনপুটে একই ফাইল (সব সাজানো, ঘড়ি নেই); v = লেখার md5-এর প্রথম ৮ অক্ষর।

ফাইল দুটো (ফোনে শুরুর পর্দা হালকা রাখতে ব্যাখ্যা আলাদা; ব্যাখ্যা লাগে শুধু ফলের পর্দায়):
  <দল>.json   {v, g, name, sizes, subj:[[বিষয়, নাম, ভার]], seats:[বিষয়ের ক্রমিক × ২০০], tn:{টপিক: নাম},
               pool:{বিষয়: [[id, টপিক, কটা পরীক্ষায়, L, q, o, a], …]}}      (gzip ~৩০ KB)
  <দল>.e.json {v, e:{id: ব্যাখ্যা}}                                          (একই v)
"""
import argparse, glob, hashlib, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from search_norm import norm  # noqa: E402
from exam_map import SUBJECTS, past_group  # noqa: E402

SIZES = [15, 30, 60, 120, 150, 200]
POOL_X = 1.6
SUBJ_NAME = {"bangla": "বাংলা", "english": "ইংরেজি", "bangladesh": "বাংলাদেশ বিষয়াবলি",
             "international": "আন্তর্জাতিক বিষয়াবলি", "geography": "ভূগোল ও পরিবেশ",
             "science": "সাধারণ বিজ্ঞান", "ict": "কম্পিউটার ও তথ্যপ্রযুক্তি", "math": "গাণিতিক যুক্তি",
             "mental": "মানসিক দক্ষতা", "ethics": "নৈতিকতা ও সুশাসন", "economics": "অর্থনীতি",
             "law": "আইন", "samprotik": "সাম্প্রতিক"}
TAG = re.compile(r"<[^>]+>")
TIMELY = re.compile(r"সম্প্রতি|সাম্প্রতিক|বর্তমান|সর্বশেষ|চলতি|সদ্য|এ বছর|এবছর|২০[০-২][০-৯] সালের")
BROKEN_MATH = re.compile(r"[a-zA-Z]\d|\d{2,}/\d+\s*[+\-=]|\)\d")


def plain(s):
    return TAG.sub("", s or "").strip()


def load_topics():
    topics, subj_of, names = [], {}, {}
    for s in SUBJECTS:
        p = os.path.join(SITE, "subject/idx", s + ".json")
        if not os.path.exists(p):
            continue
        for t in json.load(open(p, encoding="utf-8"))["t"]:
            topics.append(t["id"]); subj_of[t["id"]] = s; names[t["id"]] = t["name"]
    return topics, subj_of, names


def load_questions():
    """লেখা ধরে এক করা বিগত প্রশ্ন: key -> dict(id, tid, q, o, a, e, groups, srcs, ans)."""
    seen, order = {}, []
    for d in sorted(glob.glob(os.path.join(SITE, "subject/data/t/*/"))):
        tid = os.path.basename(d.rstrip("/"))
        for p in sorted(glob.glob(d + "[bx]*.json")):
            kind = os.path.basename(p)[0]
            for q in json.load(open(p, encoding="utf-8")):
                if not q.get("id") or not q.get("q"):
                    continue
                o = q.get("o") or []
                key = norm(q["q"] + " " + " ".join(str(x) for x in o))
                if len(key) < 3:
                    continue
                s = q.get("s", "")
                g = "bcs" if kind == "b" else past_group(s)
                a = q.get("a")
                if key in seen:
                    r = seen[key]
                    r["srcs"].add(s); r["ans"].add(str(o[a]) if isinstance(a, int) and 0 <= a < len(o) else "?")
                    if g:
                        r["groups"].add(g)
                    continue
                seen[key] = {"id": q["id"], "tid": tid, "q": q["q"], "o": o, "a": a, "e": q.get("e", ""),
                             "srcs": {s}, "groups": {g} if g else set(),
                             "ans": {str(o[a]) if isinstance(a, int) and 0 <= a < len(o) else "?"}}
                order.append(key)
    return [seen[k] for k in order]


def usable(r):
    o, a = r["o"], r["a"]
    if len(o) != 4 or not isinstance(a, int) or not 0 <= a < 4:
        return False
    if len(r["ans"]) != 1 or "?" in r["ans"]:            # একই লেখায় দুই রকম উত্তর
        return False
    if len(plain(r["e"])) < 20:                          # ব্যাখ্যা নেই
        return False
    blob = r["q"] + " ".join(str(x) for x in o)
    if "<img" in blob or "<svg" in blob:
        return False
    if TIMELY.search(r["q"]):                            # সময়ের সঙ্গে উত্তর বদলায়: যাচাইয়ে অন্যায্য
        return False
    if r["tid"].startswith("math") and BROKEN_MATH.search(blob):   # ঘাত/ভগ্নাংশের গড়ন হারানো (a2, 642/3)
        return False
    return True


def weights(ex):
    marks = any(s[2] for s in ex["subj"])
    w = []
    for s in ex["subj"]:
        v = (s[2] or 0) if marks else s[1]
        if v > 0 and s[0] in SUBJ_NAME:
            w.append((s[0], v))
    w.sort(key=lambda x: (-x[1], x[0]))
    return w


def seat_order(w, total=200):
    """ঘর-একমুখী আসন-ক্রম: প্রথম N আসন = মাপ N। প্রতি বিষয়ে আগে ১টা, তারপর Sainte-Laguë।"""
    seats = list(range(len(w)))[:total]
    c = [1] * len(w)
    while len(seats) < total:
        best = max(range(len(w)), key=lambda i: (w[i][1] / (2 * c[i] + 1), -i))
        seats.append(best); c[best] += 1
    return seats


def level(qs, qid):
    r = qs.get(qid)
    if not r or r[0] < 20:
        return ""
    p = r[1] / r[0]
    return "e" if p >= 0.7 else ("m" if p >= 0.4 else "h")


def build(qstat=None):
    ex_all = json.load(open(os.path.join(SITE, "subject/idx/exams.json"), encoding="utf-8"))
    topics, subj_of, names = load_topics()
    idx_topics = ex_all["topics"]
    qs = {}
    if qstat:
        for row in json.load(open(qstat, encoding="utf-8")).get("rows", []):
            qs[row[0]] = (row[1], row[2])
    by_topic = {}
    for r in load_questions():
        if usable(r):
            by_topic.setdefault(r["tid"], []).append(r)
    out = {}
    for ex in ex_all["exams"]:
        g = ex["id"]
        w = weights(ex)
        nR = max((row[1] for row in ex["t"]), default=1) or 1
        maxP = max((row[3] for row in ex["t"]), default=1) or 1
        rank = {}
        for row in ex["t"]:
            tid = idx_topics[row[0]]
            s = subj_of.get(tid)
            if s:
                rank.setdefault(s, []).append((-(row[1] / nR + row[3] / maxP), row[0], tid))
        lists_of = {}
        for s, _ in w:
            order = [tid for _, _, tid in sorted(rank.get(s, []))]
            if not order:   # দলের ডেটায় এই বিষয়ের কোনো টপিক নেই: সাইটের টপিক, বেশি প্রশ্ন আগে
                order = sorted((t for t in topics if subj_of[t] == s), key=lambda t: (-len(by_topic.get(t, [])), t))
            lists = []
            for tid in order:
                qq = sorted(by_topic.get(tid, []), key=lambda r: (g not in r["groups"], -len(r["srcs"]), r["id"]))
                if qq:
                    lists.append(qq)
            if lists:
                lists_of[s] = lists
        w = [x for x in w if x[0] in lists_of]   # প্রশ্নই নেই এমন বিষয় বাদ
        seats = seat_order(w)
        need = {s: 0 for s, _ in w}
        for i in seats:
            need[w[i][0]] += 1
        pool, tn = {}, {}
        for s, _ in w:
            lists = lists_of[s]
            want = int(need[s] * POOL_X + 0.999) + 2
            picked, k = [], 0
            while len(picked) < want and any(k < len(x) for x in lists):
                for x in lists:
                    if k < len(x) and len(picked) < want:
                        picked.append(x[k])
                k += 1
            pool[s] = [[r["id"], r["tid"], len(r["srcs"]), level(qs, r["id"]), r["q"], r["o"], r["a"], r["e"]]
                       for r in picked]
            for r in picked:
                tn[r["tid"]] = names.get(r["tid"], r["tid"])
        doc = {"g": g, "name": ex["name"], "sizes": SIZES,
               "subj": [[s, SUBJ_NAME[s], v] for s, v in w], "seats": seats,
               "tn": dict(sorted(tn.items())), "pool": pool}
        body = json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        doc = {"v": hashlib.md5(body.encode()).hexdigest()[:8], **doc}
        out[g] = (doc, need)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--qstat")
    ap.add_argument("--out", default=os.path.join(SITE, "courses/diag"))
    ap.add_argument("--check", action="store_true")
    o = ap.parse_args()
    import gzip
    out = build(o.qstat)
    if not o.check:
        os.makedirs(o.out, exist_ok=True)
    for g, (doc, need) in out.items():
        txt = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
        short = [s for s, _, _ in doc["subj"] if len(doc["pool"][s]) < need[s]]
        print("%-12s বিষয় %2d · ঝুড়ি %4d প্রশ্ন · %6.1f KB (gzip %5.1f KB)%s" % (
            g, len(doc["subj"]), sum(len(v) for v in doc["pool"].values()), len(txt.encode()) / 1024,
            len(gzip.compress(txt.encode(), 9, mtime=0)) / 1024,
            ("  · কম: " + ",".join(short)) if short else ""))
        if not o.check:
            main_doc = dict(doc, pool={s: [r[:7] for r in v] for s, v in doc["pool"].items()})
            exp = {"v": doc["v"], "e": {r[0]: r[7] for v in doc["pool"].values() for r in v}}
            for name, d in ((g + ".json", main_doc), (g + ".e.json", exp)):
                t = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
                with open(os.path.join(o.out, name), "w", encoding="utf-8") as f:
                    f.write(t + "\n")
                print("    %-16s gzip %5.1f KB" % (name, len(gzip.compress(t.encode(), 9, mtime=0)) / 1024))


if __name__ == "__main__":
    main()
