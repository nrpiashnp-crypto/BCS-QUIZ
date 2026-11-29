#!/usr/bin/env python3
"""Build the light topic index for the new subject/topic pages.

Reads (never writes) subject/data/<subject>.json and writes subject/idx/<subject>.json.
Run from the repo root:  python3 tools/topic_index.py [--check]

Per topic:
  id, no, name, n (all questions), b (BCS), x (other exams), l (probable),
  o (other kinds, e.g. current-affairs years; only when > 0),
  hot (1 = "বেশি আসে": top quarter of the subject by b + x, ties broken by b, then id),
  sets  = [[set_id, n], ...] in reading order: BCS -> other exams -> probable -> rest,
  page  (only when the topic has its own chapter page).

The output is deterministic: running twice gives byte-identical files.
--check  rebuilds in memory and exits 1 if a file on disk differs, totals do not match,
         or a file is 60 KB or larger.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "subject", "data")
OUT = os.path.join(ROOT, "subject", "idx")
ORDER = {"b": 0, "x": 1, "l": 2}
MAX_BYTES = 60 * 1024


def build_subject(d):
    topics = []
    for t in d["topics"]:
        sets = sorted(enumerate(t["sets"]), key=lambda p: (ORDER.get(p[1]["kind"], 3), p[0]))
        cnt = {"b": 0, "x": 0, "l": 0, "o": 0}
        for _, s in sets:
            cnt[s["kind"] if s["kind"] in ORDER else "o"] += s["n"]
        row = {"id": t["id"], "no": t["no"], "name": t["name"], "n": t["n"],
               "b": cnt["b"], "x": cnt["x"], "l": cnt["l"]}
        if cnt["o"]:
            row["o"] = cnt["o"]
        row["hot"] = 0
        if t.get("page"):
            row["page"] = t["page"]
        row["sets"] = [[s["id"], s["n"]] for _, s in sets]
        topics.append(row)

    # "বেশি আসে": top quarter by questions seen in past exams (BCS + other), only topics that have any.
    seen = [r for r in topics if r["b"] + r["x"] > 0]
    k = len(topics) // 4
    for r in sorted(seen, key=lambda r: (-(r["b"] + r["x"]), -r["b"], r["id"]))[:k]:
        r["hot"] = 1

    out = {"id": d["id"], "name": d["name"], "test": d.get("test"), "pass": d.get("pass"),
           "topics": len(topics), "n": sum(r["n"] for r in topics)}
    if d.get("kinds"):
        out["kinds"] = d["kinds"]
    out["t"] = topics
    return out


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


def main():
    check = "--check" in sys.argv
    files = sorted(f for f in os.listdir(SRC) if f.endswith(".json"))
    tot_t = tot_q = src_t = src_q = 0
    bad = []
    if not check:
        os.makedirs(OUT, exist_ok=True)
    for f in files:
        with open(os.path.join(SRC, f), encoding="utf-8") as fh:
            d = json.load(fh)
        src_t += len(d["topics"])
        src_q += sum(t["n"] for t in d["topics"])
        idx = build_subject(d)
        for r in idx["t"]:
            if sum(n for _, n in r["sets"]) != r["n"]:
                bad.append(f"{f}: {r['id']} sets add to {sum(n for _, n in r['sets'])}, n={r['n']}")
        tot_t += idx["topics"]
        tot_q += idx["n"]
        text = dump(idx).encode("utf-8")
        if len(text) >= MAX_BYTES:
            bad.append(f"{f}: {len(text)} bytes (limit {MAX_BYTES})")
        path = os.path.join(OUT, f)
        if check:
            old = open(path, "rb").read() if os.path.exists(path) else b""
            if old != text:
                bad.append(f"{f}: differs from disk")
        else:
            with open(path, "wb") as fh:
                fh.write(text)
        hot = sum(r["hot"] for r in idx["t"])
        print(f"{f:20} topics {idx['topics']:4}  questions {idx['n']:7}  hot {hot:3}  {len(text):6} bytes")
    print(f"total: {tot_t} topics, {tot_q} questions (source {src_t}, {src_q})")
    if (tot_t, tot_q) != (src_t, src_q):
        bad.append("totals do not match source")
    for b in bad:
        print("ERROR:", b)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
