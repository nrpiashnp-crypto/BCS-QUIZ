#!/usr/bin/env python3
"""Exam map: what each exam group actually asks, counted from routines, syllabi and past papers.

Usage (repo root):  python3 tools/exam_map.py <path-to-Lyanna_data> [--md out.md]
Writes subject/idx/exams.json ("draft": true). Nothing in Lyanna_data is written.
Same input -> same output (everything sorted, no clock).

Inputs (read only):
  subject/idx/<subject>.json               site topics (from tools/topic_index.py)
  subject/data/t/<topic>/x*.json, b*.json  past questions: b = BCS sets; x = other exams, the
                                           paper name is in the question's "s" field
  <LD>/taxonomy/topics/*.json              topic parents (routine ids deeper than the site
                                           index are lifted to the nearest site topic)
  <LD>/taxonomy/routines/*.json            coaching routines/syllabi (Live MCQ, Live Written)
  <LD>/taxonomy/syllabus/bcs-prelim.json, petrobangla-general.json   marks per subject

Groups (the 8 exam groups of task ক-২গ):
  bcs (বিসিএস প্রিলি), bank, primary (প্রাথমিক শিক্ষক), noncadre (নন-ক্যাডার ৯-১৩ গ্রেড),
  jobs (১৪-২০ গ্রেড ও অন্য চাকরি), ntrca, petrobangla, subreg (সাব-রেজিস্ট্রার).

Routine -> group (first rule that applies):
  1. id contains "special", "dental" or "health"   -> left out (বিশেষ বিসিএস, স্বাস্থ্য ক্যাডার:
     different paper, would skew the general BCS prelim).
  2. the routine's own "exam" field: bcs-prelim->bcs, bank->bank, primary->primary,
     bpsc-noncadre->noncadre, jobs-other->jobs, ntrca->ntrca, petrobangla->petrobangla,
     sub-registrar->subreg. bcs-written and bjs are not among the 8 groups -> left out.
  3. "exam" empty, by the file name:
     "9th-13th", "ateo"                                         -> noncadre
     "14-20", "14th-to-20th", "youth", "fire-service", "asi", "nurse" -> jobs
     "bank", "officer-cash", "oc-24", "senior-officer", "bl-new" -> bank
       (bl-new, oc-24, senior-officer: Live Written bank written-exam routines; checked by
        their first segment "Focus Writing in English [Economical & Banking ...]")
  4. everything else (subject-only courses: grammar, vocabulary, math master, geography,
     BCS written subjects, freehand writing, important topics) -> left out: not exam specific.

Past questions -> group (by the "s" paper name of x questions; b sets are BCS):
  "ব্যাংক" -> bank · "প্রাথমিক শিক্ষা" -> primary · "এনটিআরসিএ" or "নিবন্ধন" -> ntrca ·
  "পেট্রোবাংলা" -> petrobangla · "সাব-রেজিস্ট্রার" -> subreg · "জুডিশিয়াল" -> left out (BJS) ·
  any other named paper -> jobs. noncadre: no reliable marker in the paper names -> no count.

Per group:
  src   routines/syllabi used [id, by, kind, segments]
  subj  [[subject, share of class segments %, syllabus marks or null, order]] — order = mean
        position (0-99) where routines first teach the subject; list sorted by order
  t     [[topic index, routines teaching it, mean position 0-99, past questions]] for every
        topic with any signal; topic index = position in the top-level "topics" list
  top   up to 30 topic indexes, best first: score = routines/R + past/maxPast
        (R = routines in the group, maxPast = most past questions of one topic in the group)
  rare  per subject of the group, number of site topics with no routine and no past question
        (those topics are simply absent from "t": "প্রায় আসে না")
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, "subject", "idx")
QT = os.path.join(ROOT, "subject", "data", "t")
MAX_BYTES = 60 * 1024
SUBJECTS = ["bangla", "english", "bangladesh", "international", "geography", "science", "ict",
            "math", "mental", "ethics", "economics", "law", "samprotik"]
CODE = {"bn": "bangla", "eng": "english", "bda": "bangladesh", "intl": "international",
        "geo": "geography", "sci": "science", "ict": "ict", "math": "math", "mental": "mental",
        "ethics": "ethics"}
GROUPS = [
    ("bcs", "বিসিএস প্রিলি"), ("bank", "ব্যাংক"), ("primary", "প্রাথমিক শিক্ষক"),
    ("noncadre", "নন-ক্যাডার (৯-১৩ গ্রেড)"), ("jobs", "১৪-২০ গ্রেড ও অন্য চাকরি"),
    ("ntrca", "এনটিআরসিএ"), ("petrobangla", "পেট্রোবাংলা"), ("subreg", "সাব-রেজিস্ট্রার"),
]
EXAM = {"bcs-prelim": "bcs", "bank": "bank", "primary": "primary", "bpsc-noncadre": "noncadre",
        "jobs-other": "jobs", "ntrca": "ntrca", "petrobangla": "petrobangla",
        "sub-registrar": "subreg"}
BY_NAME = [
    (("9th-13th", "ateo"), "noncadre"),
    (("14-20", "14th-to-20th", "youth", "fire-service", "asi-", "nurse"), "jobs"),
    (("bank", "officer-cash", "oc-24", "senior-officer", "bl-new"), "bank"),
]
SYL = {"bcs": "bcs-prelim", "petrobangla": "petrobangla-general"}
PAST = [("ব্যাংক", "bank"), ("প্রাথমিক শিক্ষা", "primary"), ("এনটিআরসিএ", "ntrca"),
        ("নিবন্ধন", "ntrca"), ("পেট্রোবাংলা", "petrobangla"), ("সাব-রেজিস্ট্রার", "subreg"),
        ("জুডিশিয়াল", None)]
BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def bn(n):
    return str(n).translate(BN)


def group_of(r):
    rid = r["id"]
    if any(k in rid for k in ("special", "dental", "health")):
        return None
    ex = r.get("exam")
    if ex:
        return EXAM.get(ex)
    for keys, g in BY_NAME:
        if any(k in rid for k in keys):
            return g
    return None


def past_group(s):
    for k, g in PAST:
        if k in s:
            return g
    return "jobs"


def load_site():
    topics, subj_of, names = [], {}, {}
    for s in SUBJECTS:
        d = json.load(open(os.path.join(IDX, s + ".json"), encoding="utf-8"))
        for t in d["t"]:
            topics.append(t["id"])
            subj_of[t["id"]] = s
            names[t["id"]] = t["name"]
    return topics, subj_of, names


def load_tax(ld):
    tax = {}
    d = os.path.join(ld, "taxonomy", "topics")
    for f in sorted(os.listdir(d)):
        if f.endswith(".json"):
            for t in json.load(open(os.path.join(d, f), encoding="utf-8"))["topics"]:
                tax[t["id"]] = t
    return tax


def to_idx(tax, known, tid):
    seen = 0
    while tid and seen < 20:
        if tid in known:
            return tid
        tid = (tax.get(tid) or {}).get("parent")
        seen += 1
    return None


def past_counts(topics):
    """{group: {topic: n}} and {group: number of distinct papers}."""
    cnt = {g: {} for g, _ in GROUPS}
    papers = {g: set() for g, _ in GROUPS}
    for tid in topics:
        d = os.path.join(QT, tid)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if not f.endswith(".json") or f[0] not in "bx" or not f[1:-5].isdigit():
                continue
            for q in json.load(open(os.path.join(d, f), encoding="utf-8")):
                s = (q.get("s") or "").strip()
                if f[0] == "b":
                    g = "bcs"
                elif not s:
                    continue
                else:
                    g = past_group(s)
                if g is None:
                    continue
                cnt[g][tid] = cnt[g].get(tid, 0) + 1
                if s:
                    papers[g].add(s)
    return cnt, {g: len(v) for g, v in papers.items()}


def syllabus_marks(ld, g):
    name = SYL.get(g)
    if not name:
        return {}, None
    p = os.path.join(ld, "taxonomy", "syllabus", name + ".json")
    d = json.load(open(p, encoding="utf-8"))
    out = {}
    for it in d["items"]:
        if it.get("parent") is None and it.get("marks"):
            s = CODE.get(it.get("subject"))
            if s:
                out[s] = out.get(s, 0) + it["marks"]
    return out, name


def build(ld):
    topics, subj_of, names = load_site()
    pos_of = {t: i for i, t in enumerate(topics)}
    known = set(topics)
    tax = load_tax(ld)
    rts = []
    for f in sorted(glob.glob(os.path.join(ld, "taxonomy", "routines", "*.json"))):
        r = json.load(open(f, encoding="utf-8"))
        if r.get("status", "active") == "active":
            rts.append(r)
    by_g = {g: [] for g, _ in GROUPS}
    left = []
    for r in rts:
        g = group_of(r)
        (by_g[g] if g else left).append(r)
    past, papers = past_counts(topics)
    out = {"schema": 1, "draft": True,
           "note": "tools/exam_map.py; নিয়ম যন্ত্রের মাথায়। t-তে না থাকা টপিক = প্রায় আসে না।",
           "topics": topics, "exams": [], "left": sorted(r["id"] for r in left)}
    for g, gname in GROUPS:
        R = by_g[g]
        tr, tpos, sseg, spos = {}, {}, {}, {}
        nseg = 0
        for r in R:
            segs = r["segments"]
            n = max(len(segs), 1)
            first_t, first_s = {}, {}
            for i, s in enumerate(segs):
                ids = sorted({x for x in (to_idx(tax, known, t) for t in (s.get("topics") or [])) if x})
                ss = sorted({subj_of[x] for x in ids} or {CODE[c] for c in (s.get("subjects") or []) if c in CODE})
                for x in ids:
                    first_t.setdefault(x, i / n)
                for x in ss:
                    first_s.setdefault(x, i / n)
                if s.get("type") in ("class", "line", "exam", None) and ss:
                    nseg += 1
                    for x in ss:
                        sseg[x] = sseg.get(x, 0) + 1 / len(ss)
            for x, v in first_t.items():
                tr.setdefault(x, set()).add(r["id"])
                tpos.setdefault(x, []).append(v)
            for x, v in first_s.items():
                spos.setdefault(x, []).append(v)
        marks, syl = syllabus_marks(ld, g)
        pg = past[g]
        sig = sorted(set(tr) | set(pg), key=lambda t: pos_of[t])
        t_rows = []
        for t in sig:
            mp = round(99 * sum(tpos[t]) / len(tpos[t])) if t in tpos else None
            t_rows.append([pos_of[t], len(tr.get(t, ())), mp, pg.get(t, 0)])
        maxp = max(pg.values()) if pg else 0
        nR = max(len(R), 1)

        def score(row):
            return (row[1] / nR) + ((row[3] / maxp) if maxp else 0)
        top = [row[0] for row in sorted(t_rows, key=lambda row: (-score(row), row[0]))[:30]]
        subs = set(sseg) | set(marks) | {subj_of[t] for t in sig}
        subj = []
        for s in subs:
            share = round(100 * sseg.get(s, 0) / nseg) if nseg else 0
            order = round(99 * sum(spos[s]) / len(spos[s])) if s in spos else 99
            subj.append([s, share, marks.get(s), order])
        subj.sort(key=lambda x: (x[3], -x[1], SUBJECTS.index(x[0])))
        rare = {}
        sigset = set(sig)
        for t in topics:
            s = subj_of[t]
            if s in subs and t not in sigset:
                rare[s] = rare.get(s, 0) + 1
        src = [[r["id"], r.get("by"), r.get("kind"), len(r["segments"])] for r in R]
        if syl:
            src.append([syl, "PSC" if g == "bcs" else "Lyanna_data", "syllabus", None])
        out["exams"].append({
            "id": g, "name": gname, "src": src, "seg": nseg,
            "past": {"q": sum(pg.values()), "papers": papers[g]} if (pg and g != "noncadre") else None,
            "subj": subj, "t": t_rows, "top": top, "rare": dict(sorted(rare.items())),
        })
        assert src, "group without a source: " + g
    return out, names, subj_of


def md(out, names, subj_of):
    SN = {s: json.load(open(os.path.join(IDX, s + ".json"), encoding="utf-8"))["name"] for s in SUBJECTS}
    T = out["topics"]
    L = ["# পরীক্ষা ধরে প্রস্তুতির মানচিত্র (খসড়া, কাজ ক-২গ)", "",
         "যন্ত্র `tools/exam_map.py` → `subject/idx/exams.json`। উৎস: Lyanna_data-র `taxonomy/routines/` (Live MCQ, Live Written), "
         "`taxonomy/syllabus/` (পিএসসি বিসিএস প্রিলি, পেট্রোবাংলা) আর সাইটের বিগত প্রশ্ন (প্রশ্নপত্রের নাম ধরে)। "
         "কোন রুটিন কোন দলে, তার নিয়ম যন্ত্রের মাথায়।", "",
         "পড়ার নিয়ম: \"ভাগ\" = রুটিনের ক্লাস/পরীক্ষার কত শতাংশ ওই বিষয়ে; \"ক্রম\" = রুটিনে বিষয়টা গড়ে কোথায় শুরু হয় (০ = শুরুতে, ৯৯ = শেষে); "
         "\"বেশি আসে\" = কত রুটিনে পড়ানো হয় + বিগত প্রশ্নে কতবার এসেছে, দুটো মিলিয়ে।", ""]
    for e in out["exams"]:
        L.append("## " + e["name"])
        L.append("")
        L.append("উৎস: " + bn(len(e["src"])) + "টা রুটিন/সিলেবাস (" + ", ".join(s[0] for s in e["src"]) + ")")
        if e["past"]:
            L.append("বিগত প্রশ্ন: " + bn(e["past"]["q"]) + "টা, " + bn(e["past"]["papers"]) + "টা প্রশ্নপত্র থেকে")
        else:
            L.append("বিগত প্রশ্ন: আলাদা করে গোনা যায়নি (প্রশ্নপত্রের নামে এই দল চেনা যায় না)")
        L.append("")
        L.append("| বিষয় | ভাগ | পূর্ণমান | ক্রম | প্রায় আসে না (টপিক) |")
        L.append("|---|---|---|---|---|")
        for s, share, mk, order in e["subj"]:
            L.append("| %s | %s%% | %s | %s | %s |" % (SN[s], bn(share), bn(mk) if mk else "—", bn(order), bn(e["rare"].get(s, 0))))
        L.append("")
        rows = {r[0]: r for r in e["t"]}
        L.append("বেশি আসে (প্রথম ১৫): " + "; ".join(
            "%s (%s · %sটা রুটিন · %sটা প্রশ্ন)" % (names[T[i]], SN[subj_of[T[i]]], bn(rows[i][1]), bn(rows[i][3]))
            for i in e["top"][:15]))
        L.append("")
    L.append("## বাদ পড়া রুটিন (কোনো দলে নয়)")
    L.append("")
    L.append(", ".join(out["left"]))
    L.append("")
    return "\n".join(L)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out, names, subj_of = build(sys.argv[1])
    s = json.dumps(out, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    assert len(s.encode()) < MAX_BYTES, "exams.json too big: %d" % len(s.encode())
    with open(os.path.join(IDX, "exams.json"), "w", encoding="utf-8") as f:
        f.write(s + "\n")
    if "--md" in sys.argv:
        with open(sys.argv[sys.argv.index("--md") + 1], "w", encoding="utf-8") as f:
            f.write(md(out, names, subj_of))
    for e in out["exams"]:
        print(e["id"], "src", len(e["src"]), "seg", e["seg"], "topics", len(e["t"]), "past", e["past"])
    print("bytes", len(s.encode()), "left", len(out["left"]))


if __name__ == "__main__":
    main()
