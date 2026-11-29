"""বিষয়ভিত্তিক প্রস্তুতি: টপিক না দেখিয়ে শুধু সেট (PIASH, ১৪/১১/২০২৬)।

    python3 tools/subject_sets.py      (seo_build.py নিজেই চালায়)

টপিকের ভাগ আমাদের ট্যাগ-তালিকায় থাকে (subject/data/<বিষয়>.json-এর topics আর
subject/data/t/<টপিক>/, Lyanna_data-র archive/tools/build_subject.py বানায়); সাইটে দেখানো হয় না।
এই যন্ত্র প্রতিটি বিষয়ের সব টপিক-সেটের প্রশ্ন ধরন অনুযায়ী (বিসিএস / অন্য পরীক্ষা / সম্ভাব্য;
সাম্প্রতিকে বছর) এক তালিকায় আনে, স্থির এলোমেলো ক্রমে (পরপর সেটে আলাদা টপিক), নতুন নম্বর দিয়ে:
subject/data/sets/<বিষয়>.json = {id: "<কোড>-all", name, g: [{kind, label, s: [[টপিক (কোড- ছাড়া), সেট], …]}]};
সেটের নাম <ধরন><ক্রম> (যেমন b12, সাম্প্রতিকে y2026-3), ক্রম ১ থেকে। প্রশ্নের ফাইল নতুন করে লেখা হয় না
(Cloudflare Pages-এ ২০,০০০ ফাইলের সীমা); q/ পাতা টপিকের সেট-ফাইলই আনে।
বিষয়ের পাতা subject/<বিষয়>/index.html-ও এখানে বানানো হয় (খ-৮: অধ্যায় আর টপিক ধরে, ছাঁচ subject/v2/index.html;
পুরোনো সেট-তালিকা subject/old/index.html, ?s=<বিষয়>)।
"""
import glob, hashlib, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'subject', 'data')
BN = str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯')
GL = {'b': 'বিসিএসের প্রশ্ন', 'x': 'অন্য পরীক্ষার প্রশ্ন', 'l': 'সম্ভাব্য প্রশ্ন'}


def key(seed, qid):
    return hashlib.md5(f'{seed}:{qid}'.encode()).hexdigest()


def build(slug):
    S = json.load(open(os.path.join(D, slug + '.json'), encoding='utf-8'))
    if not S.get('topics'):
        return None
    code = S['topics'][0]['id'].split('-')[0]
    kinds = S.get('kinds') or [k for k in ('b', 'x', 'l') if any(x['kind'] == k for t in S['topics'] for x in t['sets'])]
    groups, n = [], 0
    for k in kinds:
        pool = [(t['id'], x) for t in S['topics'] for x in t['sets'] if x['kind'] == k]
        if not pool: continue
        pool.sort(key=lambda tx: key(code + k, tx[0] + '/' + tx[1]['id']))
        groups.append({'kind': k, 'label': GL.get(k) or pool[0][1].get('label') or k,
                       's': [[tid[len(code) + 1:], x['id']] for tid, x in pool]})
        n += len(pool)
    os.makedirs(os.path.join(D, 'sets'), exist_ok=True)
    json.dump({'id': code + '-all', 'name': S['name'], 'g': groups},
              open(os.path.join(D, 'sets', slug + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return code, S['name'], n



def page(slug, code, name, sets):  # sets = মোট সেটের সংখ্যা
    """খ-৮ (২৯/১১/২০২৬): বিষয়ের পাতা এখন অধ্যায় আর টপিক ধরে — subject/v2/index.html-এর ছাঁচ থেকে বানানো
    (js/subject2.js ঠিকানা /subject/<বিষয়>/ থেকে বিষয় চেনে)। পুরোনো সেট-তালিকা /subject/old/?s=<বিষয়>-এ;
    এই পাতায় ?old=1 এলে সেখানে পাঠায়। seo_build.py-র <!--seo-links--> অংশ আর গোনার স্ক্রিপ্ট যেমন ছিল থাকে।"""
    p = os.path.join(ROOT, 'subject', slug, 'index.html')
    if not os.path.exists(p): return
    old = open(p, encoding='utf-8').read()
    t = open(os.path.join(ROOT, 'subject', 'v2', 'index.html'), encoding='utf-8').read()
    url = f'https://lyannabooks.com/subject/{slug}/'
    title = f'{name}: বিষয়ভিত্তিক প্রস্তুতি · লিয়ানা বুকস'
    d = f'{name}: বিসিএস ও চাকরির প্রশ্ন অধ্যায় আর টপিক ধরে সাজানো, ১০টি করে প্রশ্ন, প্রতিটি প্রশ্নের ব্যাখ্যা।'
    t = re.sub(r'<title>.*?</title>', lambda m: f'<title>{title}</title>', t, count=1)
    t = re.sub(r'<meta name="description" content="[^"]*">', lambda m: f'<meta name="description" content="{d}">', t, count=1)
    t = t.replace('<meta name="robots" content="noindex">',
                  f'<link rel="canonical" href="{url}">\n'
                  f'<meta property="og:title" content="{title}"><meta property="og:description" content="{d}"><meta property="og:url" content="{url}">\n'
                  "<script>if(/[?&]old=1(&|$)/.test(location.search))location.replace('/subject/old/?s=" + slug + "')</script>", 1)
    t = re.sub(r'<!-- বিষয়ের নতুন পাতা .*?-->', lambda m: '<!-- tools/subject_sets.py বানায় (ছাঁচ subject/v2/index.html); হাতে বদলাবেন না। পুরোনো সেট-তালিকা: ?old=1 → /subject/old/?s=' + slug + ' -->', t, count=1, flags=re.S)
    keep = ''.join(re.findall(r'<!-- Cloudflare Web Analytics -->.*?<!-- End Cloudflare Web Analytics -->\n?', old, flags=re.S)[:1])
    keep += ''.join(re.findall(r'<!--seo-links-->.*?(?=</body>)', old, flags=re.S)[:1])
    t = t.replace('</body>', keep + '</body>', 1)
    open(p, 'w', encoding='utf-8').write(t)


if __name__ == '__main__':
    for f in sorted(glob.glob(os.path.join(D, '*.json'))):
        slug = os.path.basename(f)[:-5]
        r = build(slug)
        if r:
            page(slug, *r)
            print(f'{slug}: {r[2]} সেট')
