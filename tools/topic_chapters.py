#!/usr/bin/env python3
"""Draft chapters for the topic pages: subject/idx/chapters.json (marked "draft": true).

Usage (repo root):  python3 tools/topic_chapters.py <path-to-Lyanna_data> [--md out.md]

Reads subject/idx/<subject>.json (from tools/topic_index.py) and, from Lyanna_data (read only):
  taxonomy/topics/*.json            topic parents
  taxonomy/syllabus/bcs-prelim.json PSC prelim syllabus lines
  taxonomy/routines/*.json          77 coaching routines/syllabi (Live MCQ, Live Written):
                                    segments in order, each with topic ids
Nothing in Lyanna_data is written. Same input -> same output (everything sorted).

Step 1 (base, as in task ক-২), per topic, first that applies:
  0. a topic that is itself a taxonomy sub-heading joins that chapter;
  1. the taxonomy parent, when the topic sits under a sub-heading (e.g. bda-history);
  2. the PSC prelim syllabus line that names the topic, an ancestor or a child of it;
  3. current affairs (ca-*): grouped by the second part of the id;
  4. otherwise one chapter named after the subject.
Step 2 (Live MCQ syllabus split): the two Live MCQ BCS prelim syllabi (1712, 3179) give some
  lettered sub-parts (ক., খ. ...) their own marks (e.g. Bangla literature "ক. প্রাচীন ও মধ্যযুগ" 5 / "খ. আধুনিক যুগ" 15).
  When two or more such marked lines claim different topics of one base chapter, the chapter is
  split along those lines (unclaimed topics go to the part they share most routine classes
  with). Only done when every part keeps at least 2 topics.
Step 3 (routine split; not for current affairs): a chapter with more than 10 topics, or the only chapter of a subject
  with more than 8, is split by how routines teach it: two topics are close when they sit in
  the same class/syllabus segment (weight 1/(k-1) for a segment of k topics). Average-link
  clustering with a size cap; groups under 3 topics join the group they share most with
  (else the one with the longest common id prefix). Name = the two topics with most questions.
Step 4: a one-topic chapter joins the chapter it shares most routine classes with (if any).
Order: chapters by first PSC syllabus line, then taxonomy order, then by where routines teach them on average
  (segment position / routine length).
Every topic lands in exactly one chapter (assert). Each chapter lists the sources that support
  it ("src") and, when outside 3-12 topics, a reason ("why").
"""
import glob
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, "subject", "idx")
CA = {"bda": "বাংলাদেশ", "intl": "আন্তর্জাতিক", "misc": "অন্যান্য"}
LMCQ = ["livemcq-bcs50-prelim-syllabus-3179-syllabus", "livemcq-bcs-prelim-syllabus-1712-syllabus"]
BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
SPLIT_BIG, SPLIT_ONLY, CAP = 10, 8, 8


def bn(n):
    return str(n).translate(BN)


def load_tax(ld):
    tax = {}
    d = os.path.join(ld, "taxonomy", "topics")
    for f in sorted(os.listdir(d)):
        if f.endswith(".json"):
            for t in json.load(open(os.path.join(d, f), encoding="utf-8"))["topics"]:
                tax[t["id"]] = t
    syl = json.load(open(os.path.join(ld, "taxonomy", "syllabus", "bcs-prelim.json"), encoding="utf-8"))["items"]
    rts = []
    for f in sorted(glob.glob(os.path.join(ld, "taxonomy", "routines", "*.json"))):
        r = json.load(open(f, encoding="utf-8"))
        if r.get("status", "active") == "active":
            rts.append(r)
    return tax, [r for r in syl if r.get("parent")], rts


def ancestors(tax, tid):
    out = []
    p = tax.get(tid)
    while p and p.get("parent"):
        out.append(p["parent"])
        p = tax.get(p["parent"])
    return out


def syl_line(syl, tax, tid):
    names = [tid] + ancestors(tax, tid)
    for i, r in enumerate(syl):
        ids = r.get("topics", []) + r.get("extra", [])
        for x in ids:
            if x in names[:-1] or x == tid or x.startswith(tid + "-"):
                return i, r
    return None, None


def line_name(r):
    s = r.get("bn") or r.get("en") or r["id"]
    s = s.split(":")[0].strip().rstrip("।").strip()
    return s


def to_idx(tax, known, tid):
    """Routine topic id -> topic id of the site index (itself or nearest ancestor), or None."""
    if tid in known:
        return tid
    for a in ancestors(tax, tid):
        if a in known:
            return a
    return None


def seg_name(s):
    s = (s.get("name") or "").replace("/", " ").strip()
    if ":" in s:
        a, b = s.split(":", 1)
        b = b.strip()
        s = b if b[:2] in ("ক.", "খ.", "গ.", "ঘ.") else a
    for p in ("ক.", "খ.", "গ.", "ঘ."):
        if s.strip().startswith(p):
            s = s.strip()[len(p):]
    s = s.strip()
    while s and (s[0] in "০১২৩৪৫৬৭৮৯.- •"):
        s = s[1:]
    return s.split("(")[0].strip().rstrip("।").strip()


def routine_stats(tax, known, rts):
    """Pair weights, per-pair routine support, per-topic routine support and mean position."""
    w, pair_rt, top_rt, pos = {}, {}, {}, {}
    for r in rts:
        segs = r["segments"]
        n = max(len(segs), 1)
        first = {}
        for i, s in enumerate(segs):
            ids = sorted({x for x in (to_idx(tax, known, t) for t in (s.get("topics") or [])) if x})
            for x in ids:
                first.setdefault(x, i / n)
                top_rt.setdefault(x, set()).add(r["id"])
            if s.get("type") not in ("class", "line") or not 2 <= len(ids) <= 12:
                continue
            k = len(ids)
            for a in range(k):
                for b in range(a + 1, k):
                    p = (ids[a], ids[b])
                    w[p] = w.get(p, 0) + 1 / (k - 1)
                    pair_rt.setdefault(p, set()).add(r["id"])
        for x, v in first.items():
            pos.setdefault(x, []).append(v)
    mpos = {x: sum(v) / len(v) for x, v in pos.items()}
    return w, pair_rt, top_rt, mpos


def wt(w, a, b):
    return w.get((a, b) if a < b else (b, a), 0)


def link(w, A, B):
    return sum(wt(w, a, b) for a in A for b in B)


def lcp(a, b):
    n = 0
    for x, y in zip(a.split("-"), b.split("-")):
        if x != y:
            break
        n += 1
    return n


def cluster(w, topics, cap):
    cl = [[t] for t in topics]
    while True:
        best = None
        for i in range(len(cl)):
            for j in range(i + 1, len(cl)):
                if len(cl[i]) + len(cl[j]) > cap:
                    continue
                s = link(w, cl[i], cl[j]) / (len(cl[i]) * len(cl[j]))
                if s > 0 and (best is None or s > best[0]):
                    best = (s, i, j)
        if not best:
            break
        _, i, j = best
        cl[i] = cl[i] + cl[j]
        del cl[j]
    # small groups join their best neighbour
    while len(cl) > 1:
        small = [c for c in cl if len(c) < 3]
        if not small:
            break
        c = min(small, key=lambda c: (len(c), topics.index(c[0])))
        rest = [d for d in cl if d is not c]
        fit = [d for d in rest if len(d) + len(c) <= cap]
        rest = fit or rest
        d = max(rest, key=lambda d: (link(w, c, d), max(lcp(a, b) for a in c for b in d), -topics.index(d[0])))
        d.extend(c)
        cl.remove(c)
    return [sorted(c, key=topics.index) for c in cl]


def lettered(s):
    """A line that is an explicit sub-part ("ক. প্রাচীন ও মধ্যযুগ", "সাহিত্য: খ. ...")."""
    t = (s.get("name") or "").replace("/", " ").strip()
    if ":" in t:
        t = t.split(":", 1)[1].strip() or t
    return t[:2] in ("ক.", "খ.", "গ.", "ঘ.", "ঙ.")


def lmcq_lines(rts, tax, known):
    """Marked Live MCQ prelim syllabus lines: [(rank, name, set(topic ids), routine id)]."""
    out = []
    by = {r["id"]: r for r in rts}
    for rank, rid in enumerate(LMCQ):
        r = by.get(rid)
        if not r:
            continue
        for s in r["segments"]:
            if s.get("marks") is None or len(s.get("subjects") or []) != 1 or not lettered(s):
                continue
            ids = {t for t in (s.get("topics") or []) if t in known}
            if ids:
                out.append((rank, seg_name(s), ids, rid, s["no"]))
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    tax, syl, rts = load_tax(sys.argv[1])
    md = sys.argv[sys.argv.index("--md") + 1] if "--md" in sys.argv else None
    idxs = []
    for f in sorted(os.listdir(IDX)):
        if f.endswith(".json") and f not in ("chapters.json", "exams.json"):
            idxs.append((f[:-5], json.load(open(os.path.join(IDX, f), encoding="utf-8"))))
    known = {t["id"] for _, d in idxs for t in d["t"]}
    w, pair_rt, top_rt, mpos = routine_stats(tax, known, rts)
    lines = lmcq_lines(rts, tax, known)
    lm_has = {}
    for rank, _, ids, rid, _ in lines:
        for x in ids:
            lm_has.setdefault(x, set()).add(rid)
    for r in rts:
        if r["id"] in LMCQ:
            for s in r["segments"]:
                for t in s.get("topics") or []:
                    x = to_idx(tax, known, t)
                    if x:
                        lm_has.setdefault(x, set()).add(r["id"])
    psc_has = {}
    for i, r in enumerate(syl):
        for t in r.get("topics", []) + r.get("extra", []):
            x = to_idx(tax, known, t)
            if x:
                psc_has.setdefault(x, i)
    n_rt = len([r for r in rts if r["id"] not in LMCQ])
    subjects, md_lines, total = {}, [], 0
    for fname, idx in idxs:
        sid = idx["id"]
        names = {t["id"]: t["name"] for t in idx["t"]}
        qn = {t["id"]: t["n"] for t in idx["t"]}
        order = [t["id"] for t in idx["t"]]
        # ---- step 1: base chapters (ক-২ rule) ----
        chap = {}
        mids = set()
        for t in idx["t"]:
            x = tax.get(t["id"])
            if x and x.get("parent") and tax.get(x["parent"], {}).get("parent"):
                mids.add(x["parent"])
        for t in idx["t"]:
            total += 1
            x = tax.get(t["id"])
            li, r = syl_line(syl, tax, t["id"])
            if t["id"] in mids:
                key, name, how, tno = t["id"], x["bn"], "taxonomy", x.get("no", 99)
            elif x and x.get("parent") and tax.get(x["parent"], {}).get("parent"):
                p = tax[x["parent"]]
                key, name, how, tno = p["id"], p["bn"], "taxonomy", p.get("no", 99)
            elif r:
                key, name, how, tno = r["id"], line_name(r), "syllabus", 99
            elif t["id"].startswith("ca-"):
                part = t["id"].split("-")[1]
                key, name, how, tno = "ca-" + part, CA.get(part, part), "id", 99
            else:
                key, name, how, tno = sid, idx["name"], "subject", 99
            c = chap.setdefault(key, {"id": key, "name": name, "how": how, "syl": None,
                                      "_li": 10 ** 6, "_t": tno, "topics": []})
            if li is not None and li < c["_li"]:
                c["syl"], c["_li"] = r["id"], li
            c["topics"].append(t["id"])
        base = sorted(chap.values(), key=lambda c: (c["_li"], c["_t"], order.index(c["topics"][0])))
        # ---- step 2: split along marked Live MCQ syllabus lines ----
        step2 = []
        for c in base:
            tp = c["topics"]
            parts = {}
            claim = {}
            for rank, nm, ids, rid, no in lines:
                for x in sorted(ids & set(tp)):
                    if x not in claim:
                        claim[x] = (rank, no, nm)
            groups = {}
            for x in tp:
                if x in claim:
                    groups.setdefault(claim[x][:2], []).append(x)
            if len(groups) >= 2:
                keys = sorted(groups)
                for x in tp:
                    if x not in claim:
                        k = max(keys, key=lambda k: (link(w, [x], groups[k]), -len(groups[k]), -keys.index(k)))
                        groups[k].append(x)
                if all(len(groups[k]) >= 2 for k in keys) and len({claim[x][2] for x in claim}) >= 2:
                    nm_of = {}
                    for x, v in claim.items():
                        nm_of.setdefault(v[:2], v[2])
                    for i, k in enumerate(keys):
                        g = sorted(groups[k], key=order.index)
                        parts[k] = {"id": f"{c['id']}-{i + 1}", "name": f"{c['name']}: {nm_of[k]}"
                                    if not nm_of[k].startswith(c["name"]) else nm_of[k],
                                    "how": "livemcq", "syl": c["syl"], "_li": c["_li"], "_t": c["_t"], "topics": g}
            if parts:
                step2.extend(parts[k] for k in sorted(parts))
            else:
                step2.append(c)
        # ---- step 3: split big chapters by routine co-occurrence ----
        step3 = []
        for c in step2:
            n = len(c["topics"])
            if c["how"] != "id" and (n > SPLIT_BIG or (len(step2) == 1 and n > SPLIT_ONLY)):
                k = math.ceil(n / CAP)
                cap = math.ceil(n / k) + 1
                cl = cluster(w, c["topics"], cap)
                if len(cl) > 1:
                    for i, g in enumerate(cl):
                        top = sorted(g, key=lambda x: (-qn[x], order.index(x)))[:2]
                        nm = " · ".join(names[x] for x in top)
                        step3.append({"id": f"{c['id']}-r{i + 1}", "name": nm, "how": "routine",
                                      "parent": c["name"], "syl": c["syl"], "_li": c["_li"], "_t": c["_t"], "topics": g})
                    continue
            step3.append(c)
        # ---- step 4: a one-topic chapter joins the chapter it shares most routine classes with ----
        for c in [c for c in step3 if len(c["topics"]) == 1]:
            rest = [d for d in step3 if d is not c and len(d["topics"]) < 12]
            if not rest:
                continue
            d = max(rest, key=lambda d: (link(w, c["topics"], d["topics"]), -step3.index(d)))
            if link(w, c["topics"], d["topics"]) > 0:
                d["topics"] = sorted(d["topics"] + c["topics"], key=order.index)
                d.setdefault("joined", []).append(c["name"])
                step3.remove(c)
        # ---- order, sources, reasons ----
        def avgpos(c):
            v = [mpos[x] for x in c["topics"] if x in mpos]
            return sum(v) / len(v) if v else 9

        for c in step3:
            c["_p"] = avgpos(c)
        ordered = sorted(step3, key=lambda c: (c["_li"], c["_t"], round(c["_p"], 6), order.index(c["topics"][0])))
        for c in ordered:
            tp = c["topics"]
            src = []
            if any(x in psc_has for x in tp):
                src.append("পিএসসি")
            lm = sorted({rid for x in tp for rid in lm_has.get(x, ())})
            for rid in LMCQ[::-1]:
                if rid in lm:
                    src.append("Live MCQ " + bn(rid.split("-")[-2]))
            tog = set()
            for a in tp:
                for b in tp:
                    if a < b:
                        tog |= {r for r in pair_rt.get((a, b), ()) if r not in LMCQ}
            anyr = {r for x in tp for r in top_rt.get(x, ()) if r not in LMCQ}
            if tog:
                src.append(f"{bn(len(tog))}টা রুটিনে একসাথে")
            elif anyr:
                src.append(f"{bn(len(anyr))}টা রুটিনে আছে")
            if c["how"] == "taxonomy":
                src.append("ট্যাক্সোনমি")
            c["src"] = src
            n = len(tp)
            why = None
            if n < 3:
                if len(idx["t"]) < 6:
                    why = "বিষয়ে মোট টপিকই কম"
                elif c["how"] == "livemcq":
                    why = "Live MCQ সিলেবাসে এই ভাগের আলাদা নম্বর"
                elif c["how"] == "taxonomy":
                    why = "ট্যাক্সোনমিতে আলাদা ভাগ; অন্য ভাগে মেশালে বিষয় গুলিয়ে যায়"
                elif c["how"] == "syllabus":
                    why = "পিএসসি সিলেবাসে আলাদা লাইন ও নম্বর"
                else:
                    why = "অন্য টপিকের সঙ্গে রুটিনে একসাথে আসে না"
            elif n > 12:
                why = "রুটিনে এগুলো একসাথে পড়ানো হয়; ভাঙলে ২-টপিকের ভাগ হতো"
            if why:
                c["why"] = why
            for k in ("_li", "_t", "_p"):
                del c[k]
        subjects[fname] = ordered
        md_lines.append(f"\n## {idx['name']} ({bn(len(idx['t']))} টপিক, {bn(len(ordered))} অধ্যায়)\n")
        md_lines.append("| ক্রম | অধ্যায় (খসড়া) | টপিক | কোন উৎস সমর্থন করে | টীকা |")
        md_lines.append("|---|---|---|---|---|")
        for i, c in enumerate(ordered, 1):
            note = c.get("why") or ""
            if c["how"] == "routine":
                note = (note + "; " if note else "") + f"\"{c['parent']}\" ভেঙে, রুটিন ধরে"
            if c["how"] == "livemcq":
                note = (note + "; " if note else "") + "Live MCQ সিলেবাসের নম্বর-দেওয়া ভাগ ধরে"
            for j in c.get("joined", []):
                note = (note + "; " if note else "") + f"এক-টপিকের \"{j}\" এখানে যোগ, রুটিনে একসাথে পড়ানো হয় বলে"
            md_lines.append(f"| {bn(i)} | {c['name']} | " + ", ".join(names[x] for x in c["topics"])
                            + f" ({bn(len(c['topics']))}) | {' · '.join(c['src'])} | {note} |")
    ids = [x for v in subjects.values() for c in v for x in c["topics"]]
    assert len(ids) == total == len(set(ids)), (len(ids), total, len(set(ids)))
    out = {"draft": True,
           "note": "Draft chapters; PIASH will review. Rule: tools/topic_chapters.py docstring.",
           "subjects": subjects}
    with open(os.path.join(IDX, "chapters.json"), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    nch = sum(len(v) for v in subjects.values())
    print(f"{len(subjects)} subjects, {nch} chapters, {len(ids)} topics, {n_rt} routines + {len(LMCQ)} Live MCQ syllabi read")
    if md:
        odd = [(s, c) for s, v in subjects.items() for c in v if c.get("why")]
        with open(md, "w", encoding="utf-8") as fh:
            fh.write("# অধ্যায়ের খসড়া (ক-২খ: সব সিলেবাস আর রুটিন মিলিয়ে)\n\n"
                     "খসড়া; আপনি পরে দেখবেন (❓-৩)। প্রতিটা টপিক ঠিক একটা অধ্যায়ে। "
                     f"মোট {bn(len(subjects))} বিষয়, {bn(nch)} অধ্যায়, {bn(len(ids))} টপিক।\n\n"
                     "কীভাবে ভাগ হলো: (১) ভিত্তি আগের মতো: ট্যাক্সোনমির উপ-শিরোনাম, না থাকলে পিএসসি প্রিলি সিলেবাসের লাইন। "
                     "(২) Live MCQ-র দুই প্রিলি সিলেবাসে (১৭১২, ৩১৭৯) যে ভাগের আলাদা নম্বর আছে (যেমন বাংলা সাহিত্য: প্রাচীন ও মধ্যযুগ / আধুনিক যুগ), "
                     "সেখানে অধ্যায় সেভাবে ভাঙা। (৩) ১০টার বেশি টপিকের অধ্যায় (বা বিষয়ে একটাই অধ্যায় আর ৮টার বেশি টপিক) "
                     f"ভাঙা হয়েছে {bn(n_rt)}টা রুটিনে কোন টপিক কোনটার সঙ্গে একই ক্লাসে পড়ানো হয় তা গুনে; নাম = সবচেয়ে বেশি প্রশ্নের দুই টপিক। "
                     "অধ্যায়ের ক্রম: পিএসসি সিলেবাসের ক্রম, তারপর ট্যাক্সোনমির ক্রম, তারপর রুটিনে গড়ে কোনটা আগে পড়ানো হয়।\n\n"
                     "\"কোন উৎস সমর্থন করে\" ঘরে: পিএসসি = সরকারি প্রিলি সিলেবাসে আছে; Live MCQ ৩১৭৯/১৭১২ = ওদের সিলেবাসে আছে; "
                     "\"nটা রুটিনে একসাথে\" = এতগুলো রুটিনে এই অধ্যায়ের অন্তত দুটো টপিক একই ক্লাসে। "
                     f"৩-১২-এর বাইরে {bn(len(odd))}টা অধ্যায়; কারণ টীকায়।\n\n"
                     "ফাইল: BCS-QUIZ শাখা site-redesign-2026-11-এর subject/idx/chapters.json (\"draft\": true), যন্ত্র tools/topic_chapters.py। "
                     "কোনো নাম বা ভাগ বদলাতে চাইলে এই নথিতে লিখে দিন।\n"
                     + "\n".join(md_lines) + "\n")


if __name__ == "__main__":
    main()
