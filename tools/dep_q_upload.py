#!/usr/bin/env python3
"""জামানতের দিনের পরীক্ষার গোপন ঝুড়ি (D1-এর dep_q) ভরা — পিয়াসের Mac থেকে চালানোর জন্য (কাজ গ-৫গ)।

    python3 tools/dep_q_upload.py --dry-run          # শুধু গোনে: কোন বিষয়ে কতগুলো যাবে, কিছু পাঠায় না
    python3 tools/dep_q_upload.py                    # সাইটে তোলে (২০০ করে)
    python3 tools/dep_q_upload.py --data ~/Lyanna-Backup/Lyanna_data   # Lyanna_data অন্য জায়গায় থাকলে

কী তোলে: Lyanna_data-র archive/papers/made/ (কুইজ-মেকারের বানানো প্রশ্ন) থেকে শুধু সেগুলো, যা সাইটের কোনো পাতায় নেই
(অন্য কোনো পেপারে সেই id নেই) আর যার টপিক (archive/topic-tags) কোর্সের courses/pool.json-এ আছে।
প্রশ্নের লেখা archive/q থেকে পড়ে সরাসরি সাইটে পাঠায়; এই রিপোতে বা কোনো খোলা ফাইলে কিছু লেখা হয় না।
Lyanna_data-তেও কিছু লেখে না (শুধু পড়া)।

চাবি: পরিবেশের LY_UPLOAD_KEY, না থাকলে ~/.lyanna/upload.key (খোঁজা আর শিট তোলার একই চাবি)। চাবি কোথাও ছাপা হয় না।
একই প্রশ্ন আবার পাঠালে সাইট "একই" গোনে; মাঝপথে থামলে আবার চালালেই চলে।
"""
import argparse, glob, json, os, re, sys, time, urllib.error, urllib.request

SITE = os.environ.get('LY_SITE', 'https://lyannabooks.com')
PER = 200
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def data_dir(arg):
    for d in ([arg] if arg else []) + [os.path.join(HERE, '..', n) for n in ('Lyanna_data', 'lyanna_data')]:
        if d and os.path.isdir(os.path.join(os.path.expanduser(d), 'archive', 'papers', 'made')):
            return os.path.expanduser(d)
    sys.exit('Lyanna_data পাওয়া যায়নি: --data দিয়ে তার ফোল্ডার দিন (যেমন --data ~/Lyanna-Backup/Lyanna_data)')


def key():
    k = os.environ.get('LY_UPLOAD_KEY', '').strip()
    p = os.path.expanduser('~/.lyanna/upload.key')
    if not k and os.path.exists(p):
        k = open(p, encoding='utf-8').read().strip()
    if not k:
        sys.exit('চাবি নেই: LY_UPLOAD_KEY দিন, বা ~/.lyanna/upload.key ফাইলে রাখুন')
    return k


def post(body, k):
    req = urllib.request.Request(SITE + '/api/dep/admq', data=json.dumps(body, ensure_ascii=False).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + k,
                                          'User-Agent': 'LyannaDepUploader/1'})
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


class Bucket:
    """archive/q আর archive/topic-tags: id-এর ২ অক্ষরের ফাইল (q6b… → 6b.json); না পেলে সব ফাইল একবার পড়া"""
    def __init__(self, root):
        self.root, self.m, self.all = root, {}, False

    def get(self, i):
        b = i[1:3]
        if b not in self.m:
            p = os.path.join(self.root, b + '.json')
            self.m[b] = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
        if i in self.m[b]:
            return self.m[b][i]
        if not self.all:
            self.all = True
            for p in sorted(glob.glob(os.path.join(self.root, '*.json'))):
                n = os.path.basename(p)[:-5]
                if n not in self.m:
                    self.m[n] = json.load(open(p, encoding='utf-8'))
        for d in self.m.values():
            if i in d:
                return d[i]
        return None


def norm(s):
    return re.sub(r'[\s\W_]+', '', re.sub(r'<[^>]+>', '', s or '')).lower()


def site_texts():
    """সাইটের খোলা ফাইলে (এই রিপোর সব .json আর .js/.html-এর "q":"…") থাকা প্রশ্নের লেখা — একই লেখা ঝুড়িতে নয়"""
    out, pat = set(), re.compile(r'"q"\s*:\s*"((?:[^"\\]|\\.)*)"')
    for root, dirs, files in os.walk(HERE):
        dirs[:] = [d for d in dirs if d not in ('.git', 'node_modules', 'tools')]
        for f in files:
            if not f.endswith(('.json', '.js', '.html')):
                continue
            try:
                t = open(os.path.join(root, f), encoding='utf-8').read()
            except (OSError, UnicodeDecodeError):
                continue
            for m in pat.finditer(t):
                try:
                    k = norm(json.loads('"' + m.group(1) + '"'))
                except ValueError:
                    continue
                if len(k) >= 12:
                    out.add(k)
    return out


def rows(dd, pool):
    papers = os.path.join(dd, 'archive', 'papers')
    seen = set()  # সাইটের পাতায় যা আছে
    for p in glob.glob(os.path.join(papers, '*', '*.json')):
        if os.sep + 'made' + os.sep in p:
            continue
        for it in json.load(open(p, encoding='utf-8')).get('items', []):
            seen.add(it.get('id'))
    txt = site_texts()
    Q, T = Bucket(os.path.join(dd, 'archive', 'q')), Bucket(os.path.join(dd, 'archive', 'topic-tags'))
    out, why, got = [], {'site': 0, 'topic': 0, 'broken': 0}, set()
    for p in sorted(glob.glob(os.path.join(papers, 'made', '*.json'))):
        name = os.path.basename(p)[:-5]
        for it in json.load(open(p, encoding='utf-8')).get('items', []):
            i = it.get('id')
            if not i or i in got:
                continue
            if i in seen:
                why['site'] += 1; continue
            tg = T.get(i) or {}
            t = next((x for x in tg.get('topics', []) if x in pool['topics']), None)
            if not t:
                why['topic'] += 1; continue
            r = Q.get(i) or {}
            q, o, a = r.get('q'), r.get('o'), r.get('a')
            if not q or not isinstance(o, list) or not (2 <= len(o) <= 6) or not isinstance(a, int) or not (0 <= a < len(o)):
                why['broken'] += 1; continue
            if norm(q) in txt:
                why['site'] += 1; continue
            got.add(i)
            out.append({'id': i, 't': t, 's': pool['topics'][t][1], 'q': q, 'o': o, 'a': a, 'e': r.get('e') or '', 'src': 'made/' + name})
    return out, why


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', help='Lyanna_data-র ফোল্ডার')
    ap.add_argument('--from', dest='start', type=int, default=0, help='এত নম্বর সারি থেকে শুরু (মাঝপথে থামলে)')
    ap.add_argument('--dry-run', action='store_true')
    o = ap.parse_args()
    dd = data_dir(o.data)
    pool = json.load(open(os.path.join(HERE, 'courses', 'pool.json'), encoding='utf-8'))
    rs, why = rows(dd, pool)
    by = {}
    for r in rs:
        by[r['s']] = by.get(r['s'], 0) + 1
    print('গোপন ঝুড়িতে যাবে: %d (বাদ: সাইটে আছে %d · কোর্সের টপিক নয় %d · ভাঙা %d)' % (len(rs), why['site'], why['topic'], why['broken']))
    print('বিষয়ে: ' + ' · '.join('%s %d' % kv for kv in sorted(by.items(), key=lambda x: -x[1])))
    if o.dry_run:
        return
    k = key()
    tot = {'add': 0, 'upd': 0, 'same': 0, 'bad': 0}
    for i in range(o.start, len(rs), PER):
        r = post({'rows': rs[i:i + PER]}, k)
        for x in tot:
            tot[x] += r.get(x, 0)
        print('\r%d / %d  নতুন %d · বদল %d · একই %d · বাতিল %d' % (min(i + PER, len(rs)), len(rs), tot['add'], tot['upd'], tot['same'], tot['bad']), end='', flush=True)
    print()
    print('সাইটে এখন:', post({'op': 'count'}, k))


if __name__ == '__main__':
    main()
