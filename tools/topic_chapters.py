#!/usr/bin/env python3
"""Draft chapters for the topic pages: subject/idx/chapters.json (marked "draft": true).

Usage (repo root):  python3 tools/topic_chapters.py <path-to-Lyanna_data> [--md out.md]

Reads subject/idx/<subject>.json (from tools/topic_index.py) and, from Lyanna_data,
taxonomy/topics/*.json (topic parents) and taxonomy/syllabus/bcs-prelim.json (PSC prelim
syllabus lines). Nothing in Lyanna_data is written.

Rule per topic, first that applies:
  0. a topic that is itself such a sub-heading joins that chapter;
  1. the taxonomy parent, when the topic sits under a sub-heading (e.g. bda-history);
  2. the PSC prelim syllabus line that names the topic, an ancestor or a child of it;
     chapter name = the line's text before ":";
  3. current affairs (ca-*): grouped by the second part of the id;
  4. otherwise one chapter named after the subject.
Chapters are ordered by the first syllabus line their topics belong to, then by taxonomy order.
Every topic lands in exactly one chapter.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, "subject", "idx")
CA = {"bda": "বাংলাদেশ", "intl": "আন্তর্জাতিক", "misc": "অন্যান্য"}


def load_tax(ld):
    tax = {}
    d = os.path.join(ld, "taxonomy", "topics")
    for f in sorted(os.listdir(d)):
        if f.endswith(".json"):
            for t in json.load(open(os.path.join(d, f), encoding="utf-8"))["topics"]:
                tax[t["id"]] = t
    syl = json.load(open(os.path.join(ld, "taxonomy", "syllabus", "bcs-prelim.json"), encoding="utf-8"))["items"]
    return tax, [r for r in syl if r.get("parent")]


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


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    tax, syl = load_tax(sys.argv[1])
    md = sys.argv[sys.argv.index("--md") + 1] if "--md" in sys.argv else None
    subjects = {}
    lines = []
    total = 0
    for f in sorted(os.listdir(IDX)):
        if not f.endswith(".json") or f == "chapters.json":
            continue
        idx = json.load(open(os.path.join(IDX, f), encoding="utf-8"))
        sid = idx["id"]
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
                                      "_o": (10 ** 6, tno, t["no"]), "topics": []})
            if li is not None and li < c["_o"][0]:
                c["syl"] = r["id"]
                c["_o"] = (li, c["_o"][1], c["_o"][2])
            c["topics"].append(t["id"])
        ordered = sorted(chap.values(), key=lambda c: c["_o"])
        for c in ordered:
            del c["_o"]
        subjects[f[:-5]] = ordered
        lines.append(f"\n## {idx['name']} ({len(idx['t'])} টপিক, {len(ordered)} অধ্যায়)\n")
        lines.append("| ক্রম | অধ্যায় (খসড়া) | কোথা থেকে | টপিক |")
        lines.append("|---|---|---|---|")
        names = {t["id"]: t["name"] for t in idx["t"]}
        for i, c in enumerate(ordered, 1):
            src = {"taxonomy": "ট্যাক্সোনমির ভাগ", "syllabus": "পিএসসি সিলেবাসের লাইন",
                   "id": "আইডি", "subject": "পুরো বিষয়"}[c["how"]]
            if c["syl"]:
                src += f" · {c['syl']}"
            lines.append(f"| {i} | {c['name']} | {src} | " + ", ".join(names[x] for x in c["topics"]) + " |")
    placed = sum(len(c["topics"]) for v in subjects.values() for c in v)
    ids = [x for v in subjects.values() for c in v for x in c["topics"]]
    assert placed == total == len(set(ids)), (placed, total, len(set(ids)))
    out = {"draft": True,
           "note": "Draft chapters; PIASH will review. Rule: tools/topic_chapters.py docstring.",
           "subjects": subjects}
    with open(os.path.join(IDX, "chapters.json"), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(subjects)} subjects, {sum(len(v) for v in subjects.values())} chapters, {placed} topics")
    if md:
        with open(md, "w", encoding="utf-8") as fh:
            fh.write("# অধ্যায়ের খসড়া (ক-২)\n\n"
                     "খসড়া; আপনি পরে দেখবেন (❓-৩)। প্রতিটা টপিক ঠিক একটা অধ্যায়ে। যেখানে Lyanna_data-র ট্যাক্সোনমিতে উপ-শিরোনাম আছে, "
                     "সেটাই অধ্যায়; নইলে পিএসসির প্রিলি সিলেবাসের লাইন; অধ্যায়ের ক্রম সিলেবাসের ক্রমে। ফাইল: BCS-QUIZ শাখা "
                     "site-redesign-2026-11-এর subject/idx/chapters.json (\"draft\": true)। কোনো নাম বা ভাগ বদলাতে চাইলে এই নথিতে লিখে দিন।\n"
                     + "\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
