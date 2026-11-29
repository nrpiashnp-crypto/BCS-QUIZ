#!/usr/bin/env python3
"""খোঁজার ছোট সূচি: search/idx.json (মেনুর খোঁজার ঘরে চাপলে তবেই নামে)।

    python3 tools/search_index.py /home/claude/lyanna_data

পড়ে (শুধু পড়া): subject/idx/*.json (টপিক, hot), subject/idx/chapters.json (অধ্যায়),
bcs/data/catalog.json আর jobs/data/catalog.json (পরীক্ষা),
subject/data/t/<টপিক>/*.json-এর প্রশ্ন আর বিকল্প (শুধু নামের তালিকা ছাঁকতে; লেখা সূচিতে যায় না),
<Lyanna_data>/taxonomy/entities.json (নাম, ভিন্ন বানান, ইংরেজি)।

সূচিতে (সব সারি ছোট তালিকা, জায়গা বাঁচাতে):
  s: [[বিষয়-id, বিষয়ের নাম]]
  t: [[টপিক-id, নাম, বিষয়-সূচক, অধ্যায়, প্রশ্নসংখ্যা, hot]]
  x: [[শিরোনাম, পথ, দল]]                 দল: b = বিসিএস, j = চাকরি
  e: [["নাম|ভিন্ন বানান|English", টপিক-সূচক, …]]  শুধু যে নাম কোনো টপিকের প্রশ্নে আছে
লাতিন চাবি (LQ.lat) সূচিতে রাখা নয়: ফোন খোলার সময় একবার বানায় (ফাইল ছোট থাকে)।
একই ইনপুটে একই ফাইল (সাজানো ক্রম, সময়-চিহ্ন নেই), তাই দুবার চালালে md5 এক।
"""
import glob
import json
import os
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from search_norm import lat, norm  # noqa: E402

BN_DIG = str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯')
MAXN = 4          # নামের সর্বোচ্চ শব্দ
MIN_HITS = 3      # অন্তত এতবার প্রশ্নে এলে তবেই নাম সূচিতে
MAX_ENT = 1800    # সবচেয়ে বেশি আসা এতগুলো নাম (বাকিগুলো D1-এর লেখা-খোঁজায় আসে); gzip ≤৮০ KB রাখতে


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def topics():
    subs, rows, chap = [], [], {}
    ch = load(os.path.join(SITE, 'subject/idx/chapters.json')).get('subjects', {})
    for sid, lst in ch.items():
        for c in lst:
            for tid in c.get('topics', []):
                chap.setdefault(tid, c.get('name', ''))
    for p in sorted(glob.glob(os.path.join(SITE, 'subject/idx/*.json'))):
        d = load(p)
        if not isinstance(d, dict) or 't' not in d:
            continue
        si = len(subs)
        subs.append([d['id'], d['name']])
        for t in d['t']:
            rows.append([t['id'], t['name'], si, chap.get(t['id'], ''), t.get('n', 0), t.get('hot', 0)])
    return subs, rows


def exams():
    out = []
    for e in load(os.path.join(SITE, 'bcs/data/catalog.json'))['exams']:
        out.append([e['title'], '/bcs/%s/' % e['no'], 'b'])
    for e in load(os.path.join(SITE, 'jobs/data/catalog.json'))['exams']:
        title = ' '.join(x for x in [e.get('orgbn', ''), e.get('postbn', ''),
                                     '(%s)' % str(e.get('year', '')).translate(BN_DIG) if e.get('year') else ''] if x)
        out.append([title, '/jobs/%s/' % e['id'], 'j'])
    return out


def entities(lyd, trows):
    ents = load(os.path.join(lyd, 'taxonomy/entities.json'))['entities']
    keys = {}                                  # সমান-করা নাম → entity সূচক
    for i, e in enumerate(ents):
        for n in list(e.get('bn') or []) + list(e.get('aliases') or []) + ([e['en']] if e.get('en') else []):
            k = norm(n)
            if len(k) >= 3 and len(k.split(' ')) <= MAXN:
                keys.setdefault(k, i)
    tix = {r[0]: j for j, r in enumerate(trows)}
    hits = defaultdict(Counter)                # entity → টপিক → কতবার
    for tid, j in sorted(tix.items()):
        for p in sorted(glob.glob(os.path.join(SITE, 'subject/data/t', tid, '*.json'))):
            for q in load(p):
                ws = norm(' '.join([q.get('q', '')] + [str(o) for o in q.get('o', [])])).split(' ')
                seen = set()
                for a in range(len(ws)):
                    for b in range(a + 1, min(a + MAXN, len(ws)) + 1):
                        i = keys.get(' '.join(ws[a:b]))
                        if i is not None:
                            seen.add(i)
                for i in seen:
                    hits[i][j] += 1
    out = []
    keep = sorted(hits, key=lambda i: (-sum(hits[i].values()), i))[:MAX_ENT]
    for i in sorted(keep):
        c = hits[i]
        top = sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))
        if top[0][1] < MIN_HITS:
            continue
        tj = [top[0][0]] + [k for k, v in top[1:3] if v * 3 >= top[0][1]]
        e = ents[i]
        names, seen = [], set()                # লাতিন চাবি এক হলে একটাই নাম (বাকিটা LQ নিজেই মেলায়)
        for n in list(e.get('bn') or []) + list(e.get('aliases') or []) + ([e['en']] if e.get('en') else []):
            k = lat(n)
            if n and k and k not in seen:
                seen.add(k)
                names.append(n)
        out.append(['|'.join(names)] + tj)
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit('ব্যবহার: python3 tools/search_index.py <Lyanna_data-র পথ>')
    subs, trows = topics()
    idx = {'v': 1, 's': subs, 't': trows, 'x': exams(), 'e': entities(sys.argv[1], trows)}
    os.makedirs(os.path.join(SITE, 'search'), exist_ok=True)
    p = os.path.join(SITE, 'search/idx.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    print('টপিক %d · পরীক্ষা %d · নাম %d → %s' % (len(trows), len(idx['x']), len(idx['e']), p))


if __name__ == '__main__':
    main()
