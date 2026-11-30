#!/usr/bin/env python3
"""খোঁজার দলিল বানানো: বিগত প্রশ্ন (subject/data/t/<টপিক>/b*.json, x*.json), লেখা ধরে এক করা।

    python3 tools/search_build.py                 # → /tmp/lyanna_search_docs.jsonl
    python3 tools/search_build.py --out <ফাইল>

প্রতি লাইনে একটা সারি [id, 'q', টপিক, উৎস, txt, nrm]: txt = {q,o,a,e} (JSON লেখা), nrm = প্রশ্ন আর বিকল্পের
সমান-করা লেখা (tools/search_norm.py)। একই প্রশ্ন (সমান-করা প্রশ্ন + বিকল্প এক) কয়েক জায়গায় থাকলে একবারই,
উৎসে কটা পরীক্ষায় এসেছে তা গোনা থাকে ("… · আরও ২টি পরীক্ষায়")। সম্ভাব্য প্রশ্ন (l*) এখন নয়।
ফাইলটা রিপোতে রাখার জন্য নয়; tools/search_upload.py এটা সাইটে তোলে। সাজানো ক্রম, তাই দুবার চালালে একই ফাইল।
"""
import argparse, glob, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from search_norm import norm  # noqa: E402

BN_DIG = str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/tmp/lyanna_search_docs.jsonl')
    o = ap.parse_args()
    seen, order, ids = {}, [], set()
    for d in sorted(glob.glob(os.path.join(SITE, 'subject/data/t/*/'))):
        tid = os.path.basename(d.rstrip('/'))
        for p in sorted(glob.glob(d + '[bx]*.json')):
            for q in json.load(open(p, encoding='utf-8')):
                if not q.get('id') or not q.get('q'):
                    continue
                key = norm(q['q'] + ' ' + ' '.join(str(x) for x in q.get('o', [])))
                if len(key) < 3:
                    continue
                if key in seen:
                    seen[key][1].add(q.get('s', ''))
                    continue
                if q['id'] in ids:          # একই id ভিন্ন বিকল্পে (৩টা): প্রথমটাই
                    continue
                ids.add(q['id'])
                txt = json.dumps({'q': q['q'], 'o': q.get('o', []), 'a': q.get('a'), 'e': q.get('e', '')}, ensure_ascii=False)
                seen[key] = [[q['id'], 'q', tid, q.get('s', ''), txt, key], {q.get('s', '')}]
                order.append(key)
    with open(o.out, 'w', encoding='utf-8') as f:
        for k in order:
            row, srcs = seen[k]
            more = len(srcs - {row[3]})
            if more:
                row[3] = '%s · আরও %sটি পরীক্ষায়' % (row[3], str(more).translate(BN_DIG))
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    print('প্রশ্ন %d (এক করার পরে) → %s' % (len(order), o.out))


if __name__ == '__main__':
    main()
