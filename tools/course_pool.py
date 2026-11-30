#!/usr/bin/env python3
"""কোর্সের ঝুড়ি (কাজ ক-১): courses/pool.json — প্রতিটা পরীক্ষা-দলের কোর্সে কোন টপিক কোন ক্রমে, কটা প্রশ্ন।

    python3 tools/course_pool.py            # লেখে courses/pool.json
    python3 tools/course_pool.py --check    # লেখে না, গোনা দেখায়

কেন প্রশ্নের তালিকা নয়: একটা দলের টপিকে ~৮০,০০০ প্রশ্ন; id-এর তালিকাই gzip-এ কয়েকশো KB। তাই ঝুড়িতে শুধু
টপিক-ক্রম আর গোনা; প্রশ্ন ইঞ্জিন (js/course.js) সেদিনের টপিকের ফাইল (subject/data/t/<টপিক>/b*.json, x*.json,
তালিকা subject/idx/<বিষয়>.json-এর sets-এ) দরকারমতো নামায়, আর একই নিয়মে এক করে (LQ.norm দিয়ে লেখা ধরে)।
একটাই ফাইল সব দলের জন্য (টপিকের গোনা দলে দলে একই)।

পড়ে (শুধু পড়া): subject/idx/exams.json, subject/idx/<বিষয়>.json, subject/data/t/<টপিক>/[bx]*.json।
নিয়ম:
- টপিকের প্রশ্ন গোনা: শুধু বিগত প্রশ্ন (b, x), টপিকের ভেতরে লেখা ধরে এক করা (সমান-করা প্রশ্ন + বিকল্প,
  tools/search_norm.py); একই লেখায় দুই রকম উত্তর হলে সেটা বাদ। u = এক করার পরে প্রশ্ন, r = যেগুলো ≥২ পরীক্ষায়
  এসেছে, e = ব্যাখ্যাসহ।
- দলের টপিক-ক্রম: exams.json-এর t-তে থাকা টপিক (না থাকা = প্রায় আসে না, বাদ), জোর = routines/R + past/maxPast
  (exam_map-এর top-এর নিয়ম), বেশি জোর আগে; সমানে exams.json-এর টপিক-ক্রম। জোর ০-১০০০ পূর্ণসংখ্যায়।
  ভার আছে অথচ দলের ডেটায় একটাও টপিক নেই এমন বিষয়ে (diag_build-এর মতো) সাইটের সব টপিক, জোর ০, বেশি প্রশ্ন আগে।
- বিষয়ের ভার diag_build-এর মতো (সিলেবাসের নম্বর, নইলে ক্লাসের ভাগ %); ভার ০ বা টপিক নেই = বাদ।
- একই ইনপুটে একই ফাইল; v = লেখার md5-এর প্রথম ৮ অক্ষর (সংস্করণ; ইঞ্জিন কোর্সে v রাখে, বদলালেও পুরোনো
  কোর্স তার নিজের টপিক-তালিকায় চলে)।

ফাইল: {v, src:{q, u}, topics:{টপিক: [নাম, বিষয়, u, r, e]},
       groups:{দল: {name, subj:[[বিষয়, নাম, ভার]], t:[[টপিক, জোর], …], u}}}
"""
import argparse, glob, gzip, hashlib, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from search_norm import norm  # noqa: E402
from diag_build import SUBJ_NAME, load_topics, plain, weights  # noqa: E402


def topic_counts():
    """টপিক -> (u, r, e), আর মোট কাঁচা প্রশ্ন।"""
    out, raw = {}, 0
    for d in sorted(glob.glob(os.path.join(SITE, "subject/data/t/*/"))):
        tid = os.path.basename(d.rstrip("/"))
        seen = {}
        for p in sorted(glob.glob(d + "[bx]*.json")):
            for q in json.load(open(p, encoding="utf-8")):
                if not q.get("id") or not q.get("q"):
                    continue
                raw += 1
                o = q.get("o") or []
                key = norm(q["q"] + " " + " ".join(str(x) for x in o))
                if len(key) < 3:
                    continue
                a = q.get("a")
                ans = str(o[a]) if isinstance(a, int) and 0 <= a < len(o) else "?"
                r = seen.setdefault(key, [set(), set(), False])
                r[0].add(q.get("s", "")); r[1].add(ans)
                r[2] = r[2] or len(plain(q.get("e", ""))) >= 20
        ok = [r for r in seen.values() if len(r[1]) == 1 and "?" not in r[1]]
        out[tid] = (len(ok), sum(1 for r in ok if len(r[0]) >= 2), sum(1 for r in ok if r[2]))
    return out, raw


def build():
    ex_all = json.load(open(os.path.join(SITE, "subject/idx/exams.json"), encoding="utf-8"))
    topics, subj_of, names = load_topics()
    cnt, raw = topic_counts()
    used, groups = set(), {}
    for ex in ex_all["exams"]:
        w = weights(ex)
        ws = {s for s, _ in w}
        nR = max((row[1] for row in ex["t"]), default=1) or 1
        maxP = max((row[3] for row in ex["t"]), default=1) or 1
        rows = []
        for row in ex["t"]:
            tid = ex_all["topics"][row[0]]
            if subj_of.get(tid) in ws and cnt.get(tid, (0,))[0] > 0:
                rows.append((-round(1000 * (row[1] / nR + row[3] / maxP) / 2), row[0], tid))
        have = {subj_of[r[2]] for r in rows}
        for s, _ in w:   # দলের ডেটায় বিষয়টার কোনো টপিক নেই (যেমন নন-ক্যাডারে মানসিক দক্ষতা): সব টপিক, জোর ০
            if s not in have:
                rows += [(0, 10 ** 6 - cnt.get(t, (0,))[0], t) for t in topics if subj_of[t] == s and cnt.get(t, (0,))[0] > 0]
        rows.sort()
        have = {subj_of[r[2]] for r in rows}
        w = [x for x in w if x[0] in have]
        t = [[tid, -sc] for sc, _, tid in rows]
        used.update(tid for tid, _ in t)
        groups[ex["id"]] = {"name": ex["name"], "subj": [[s, SUBJ_NAME[s], v] for s, v in w], "t": t,
                            "u": sum(cnt[tid][0] for tid, _ in t)}
    tp = {tid: [names[tid], subj_of[tid]] + list(cnt[tid]) for tid in sorted(used)}
    doc = {"src": {"q": raw, "u": sum(c[0] for c in cnt.values())}, "topics": tp, "groups": groups}
    body = json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return {"v": hashlib.md5(body.encode()).hexdigest()[:8], **doc}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(SITE, "courses/pool.json"))
    ap.add_argument("--check", action="store_true")
    o = ap.parse_args()
    doc = build()
    txt = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    print("সূত্র: %d প্রশ্ন, এক করার পরে %d · টপিক %d · %.1f KB (gzip %.1f KB) · v %s" % (
        doc["src"]["q"], doc["src"]["u"], len(doc["topics"]), len(txt.encode()) / 1024,
        len(gzip.compress(txt.encode(), 9, mtime=0)) / 1024, doc["v"]))
    for g, x in doc["groups"].items():
        print("  %-12s বিষয় %2d · টপিক %3d · প্রশ্ন %6d" % (g, len(x["subj"]), len(x["t"]), x["u"]))
    if not o.check:
        os.makedirs(os.path.dirname(o.out), exist_ok=True)
        with open(o.out, "w", encoding="utf-8") as f:
            f.write(txt + "\n")
        # গ-৪গ: জামানতের দিনের পরীক্ষার সূচি একই সংস্করণে (না মিললে সার্ভার ধীর পথে যায়)
        import subprocess
        r = subprocess.run(["node", "tools/course/build_qref.mjs"], capture_output=True, text=True, cwd=SITE)
        print("  qref:", (r.stdout or r.stderr).strip() or "node পাওয়া যায়নি — হাতে চালান: node tools/course/build_qref.mjs")


if __name__ == "__main__":
    main()
