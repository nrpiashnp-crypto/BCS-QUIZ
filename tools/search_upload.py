#!/usr/bin/env python3
"""খোঁজার দলিল সাইটের D1-এ তোলা (পিয়াসের Mac থেকে চালানোর জন্য)।

    python3 tools/search_build.py                    # আগে দলিল বানানো
    python3 tools/search_upload.py                   # বিগত প্রশ্ন + শিটের অংশ তোলে
    python3 tools/search_upload.py --only sheets     # শুধু শিট (D1-এর rd_part থেকে, সাইট নিজেই পড়ে)
    python3 tools/search_upload.py --dry-run         # শুধু গোনে, কিছু পাঠায় না

চাবি: পরিবেশের LY_UPLOAD_KEY, না থাকলে ~/.lyanna/upload.key ফাইল (/admin/diag/-এর "তোলার চাবি", upload_sheet.py-র একই চাবি)।
চাবি কোথাও ছাপা হয় না। একই দলিল আবার পাঠালে সাইট "same" গোনে, কিছু বদলায় না; তাই মাঝপথে থামলে আবার চালালেই চলে।
"""
import argparse, json, os, sys, time, urllib.error, urllib.request

SITE = os.environ.get('LY_SITE', 'https://lyannabooks.com')
PER = 100


def key():
    k = os.environ.get('LY_UPLOAD_KEY', '').strip()
    p = os.path.expanduser('~/.lyanna/upload.key')
    if not k and os.path.exists(p):
        k = open(p, encoding='utf-8').read().strip()
    if not k:
        sys.exit('চাবি নেই: LY_UPLOAD_KEY দিন, বা ~/.lyanna/upload.key ফাইলে রাখুন')
    return k


def post(body, k):
    req = urllib.request.Request(SITE + '/api/admin/search/load', data=json.dumps(body, ensure_ascii=False).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + k,
                                          'User-Agent': 'LyannaSearchUploader/1'})
    for n in range(4):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:300]
            if e.code >= 500 and n < 3:
                time.sleep(5); continue
            sys.exit('থেমে গেছে (%s): %s' % (e.code, msg))
        except urllib.error.URLError as e:
            if n < 3:
                time.sleep(5); continue
            sys.exit('সাইটে পৌঁছানো গেল না: %s' % e)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--docs', default='/tmp/lyanna_search_docs.jsonl')
    ap.add_argument('--only', choices=['q', 'sheets'])
    ap.add_argument('--from', dest='start', type=int, default=0, help='এত নম্বর সারি থেকে শুরু (মাঝপথে থামলে)')
    ap.add_argument('--dry-run', action='store_true')
    o = ap.parse_args()
    k = None if o.dry_run else key()
    tot = {'add': 0, 'upd': 0, 'same': 0}
    if o.only != 'sheets':
        rows = [json.loads(l) for l in open(o.docs, encoding='utf-8')]
        print('প্রশ্ন %d' % len(rows))
        for i in range(o.start, len(rows), PER):
            if o.dry_run:
                continue
            r = post({'rows': rows[i:i + PER]}, k)
            for x in tot:
                tot[x] += r.get(x, 0)
            print('\r%d / %d  নতুন %d · বদল %d · একই %d' % (min(i + PER, len(rows)), len(rows), tot['add'], tot['upd'], tot['same']), end='', flush=True)
        print()
    if o.only != 'q' and not o.dry_run:
        off, n = 0, 0
        while off is not None:
            r = post({'op': 'sheets', 'off': off}, k)
            n += r.get('n', 0)
            off = r.get('next')
            print('\rশিটের অংশ %d' % n, end='', flush=True)
        print()
    if not o.dry_run:
        print('সাইটে এখন:', post({'op': 'count'}, k))


if __name__ == '__main__':
    main()
