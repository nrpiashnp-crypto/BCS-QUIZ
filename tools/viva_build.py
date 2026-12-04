#!/usr/bin/env python3
"""ভাইভা অভিজ্ঞতার পাতা (/viva/) জন্য JSON বানায়।

    python3 tools/viva_build.py /path/to/viva.sqlite

viva.sqlite থাকে Mac mini-র SSD-তে (/Volumes/LyannaKaj/lyanna-viva-sanghlesh/),
রিপোতে নয়। এখান থেকে শুধু বেনামি অংশ viva/data/-তে যায়:
  - প্রার্থীর নাম, রোল, বোর্ড নম্বর, তারিখ, বিশ্ববিদ্যালয়, জেলা, বোর্ড-সদস্যের নাম,
    পোস্ট বা বইয়ের লিংক আর উৎসের নাম কিছুই নয়;
  - প্রশ্ন (আমাদের ঘষা রূপ q_canon, না থাকলে মূল প্রশ্ন), প্রার্থী পারলেন কি না,
    চেয়ারম্যানের প্রশ্ন কি না, প্রার্থীর উত্তর আর উৎসের সম্ভাব্য উত্তর (পিয়াস ৪/১২/২০২৬
    'উত্তরসহ' বাছলেন); ব্যক্তিগত প্রশ্নের উত্তর নয়;
  - প্রশ্নে প্রার্থীর নাম থাকলে সেই প্রশ্ন সাধারণ রূপে বদলায়।
viva/data/ জেনারেটেড: হাতে বদলাবেন না।
"""
import collections, json, os, re, shutil, sqlite3, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(R, 'viva', 'data')
CHUNK = 15
BN = str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯')
EN = str.maketrans('০১২৩৪৫৬৭৮৯', '0123456789')
bn = lambda n: str(n).translate(BN)

CADRE = {'admin': 'প্রশাসন', 'foreign': 'পররাষ্ট্র', 'police': 'পুলিশ', 'health': 'স্বাস্থ্য',
         'customs': 'কাস্টমস', 'tax': 'কর', 'audit': 'অডিট', 'education-general': 'সাধারণ শিক্ষা',
         'agriculture': 'কৃষি', 'livestock': 'প্রাণিসম্পদ', 'technical-education': 'কারিগরি শিক্ষা',
         'fisheries': 'মৎস্য', 'trade': 'বাণিজ্য', 'family-planning': 'পরিবার পরিকল্পনা',
         'public-works': 'গণপূর্ত', 'statistics': 'পরিসংখ্যান', 'roads': 'সড়ক ও জনপথ', 'ansar': 'আনসার',
         'info-general': 'তথ্য', 'postal': 'ডাক', 'cooperative': 'সমবায়', 'forest': 'বন',
         'economic': 'ইকোনমিক', 'food': 'খাদ্য', 'railway': 'রেলওয়ে', 'commerce': 'বাণিজ্য'}
MOOD = {'friendly': 'বন্ধুসুলভ', 'neutral': 'স্বাভাবিক', 'tough': 'কড়া'}
KE = {'chair': 'চ'}  # চেয়ারম্যান; বাকিদের আলাদা করে দেখানো নয়
ST = {'could_not': 0, 'partial': 2}  # না থাকলে ধরে নেওয়া পেরেছেন বা লেখা নেই

SECTIONS = [
    ('bcs', 'বিসিএস'), ('bank', 'ব্যাংক'), ('primary', 'প্রাথমিক শিক্ষক'), ('other', 'অন্যান্য চাকরি')]
BANK_GROUPS = [('bank-bsc', 'সরকারি ও সমন্বিত ব্যাংক'), ('bank-private', 'বেসরকারি ব্যাংক'),
               ('bank-bb', 'বাংলাদেশ ব্যাংক'), ('bank-ngo', 'গ্রামীণ ব্যাংক, ব্র্যাক ও ফাইন্যান্স'),
               ('bank-other', 'ব্যাংক (নাম লেখা নেই)')]


def classify(por, exam, er, sh, uid):
    t = (er + ' ' + sh + ' ' + uid).translate(EN)
    tl = t.lower()
    if re.search(r'primary|প্রাথমিক|প্রাইমারি|প্রাইমারী', tl):
        return 'primary', 'primary'
    if re.search(r'বিজেএস|bjs|judicial|নিবন্ধন|ntrca', tl):
        return 'other', 'other'
    if por == 'bank' or (por != 'bcs' and re.search(r'bank|ব্যাংক|bsc-|bb-|ফাইন্যান্স|finance|ব্র্যাক|brac', tl)):
        if re.search(r'grameen|গ্রামীণ|brac|ব্র্যাক|ngo|এনজিও|idlc|finance', tl) and not re.search(r'5 bank|৫ ব্যাংক', tl):
            return 'bank', 'bank-ngo'
        if re.search(r'bangladesh bank|বাংলাদেশ ব্যাংক|bb-|assistant director|সহকারী পরিচালক|\bad\b', tl):
            return 'bank', 'bank-bb'
        if re.search(r'5 bank|৫ ব্যাংক|5-bank|combined|সমন্বিত|কম্বাইন্ড|bsc|সিলেকশন|sonali|সোনালী|সোনালি|janata|জনতা|agrani|অগ্রণী|rupali|রূপালী|krishi|কৃষি', tl):
            return 'bank', 'bank-bsc'
        if re.search(r'mto|\bmt\b|management trainee|probationary|islami|ucb|ific|exim|one bank|standard|dutch|city|ebl|prime|pubali|পূবালী|union|sibl|shahjalal', tl):
            return 'bank', 'bank-private'
        return 'bank', 'bank-other'
    if por == 'bcs' or re.search(r'বিসিএস|bcs', tl):
        m = (re.search(r'bcs-(\d+)', exam or '') or re.search(r'(\d{2})\s*(তম|th|-বিসিএস|\s*বিসিএস|-bcs|\s*bcs)', t, re.I)
             or re.search(r'viva_(\d{2})-', uid))
        no = int(m.group(1)) if m else None
        if not no or not (10 <= no <= 50):
            return 'bcs', 'bcs-x'
        return 'bcs', f'bcs-{no}' if no >= 40 else 'bcs-old'
    return 'other', 'other'


NAME_Q = re.compile(r'(আপনার|তোমার|your)\s*(নাম|name)', re.I)
LEAK = re.compile(r'https?://|www\.|@|\b01\d{9}\b|০১[০-৯]{9}|(?:^|\s)রোল\s*(?:নম্বর|নং|নাম্বার)?\s*[০-৯0-9]|\broll\s*(?:no|number)?\.?\s*\d', re.I)


OK_AFTER_NAME = {'কী', 'কি', 'ও', 'এবং', 'বলুন', 'নিয়ে', 'অর্থ', 'মানে', 'কে', 'কেন', 'দিয়ে', 'সম্পর্কে', 'বাংলায়', 'ইংরেজিতে', 'কী?', 'কি?', 'আর', 'রেখেছে', 'রেখেছেন', 'রাখা', 'কার', 'কোন', 'বানান', 'লিখুন', 'অনুযায়ী', 'সাথে', 'সঙ্গে', 'বা', 'কত', 'থেকে', 'কোথায়', 'পরিবর্তন', 'শুনে', 'দেখে', 'যেমন', 'এর', 'অর্থের', 'অর্থটা', 'সম্পূর্ণ', 'পুরো', 'ব্যাখ্যা', 'বিশ্লেষণ', 'বিষয়ে', 'সম্বন্ধে', 'নিয়ে?', 'প্রথম', 'শেষ', 'শেষের', 'প্রথমের'}


def clean_q(text):
    """প্রার্থীর নাম বা পরিচয় ফাঁস হলে সাধারণ রূপ, নইলে যেমন আছে।"""
    t = re.sub(r'\s+', ' ', text or '').strip()
    if not t:
        return None
    if LEAK.search(t):
        return None
    if re.search(r'your name|name mean', t, re.I):
        return 'আপনার নামের অর্থ কী?' if re.search(r'mean', t, re.I) else 'আপনার নাম কী?'
    if re.search(r'[("“‘\']', t) and re.search(r'নাম', t):
        return 'আপনার নামের অর্থ কী?' if re.search(r'অর্থ|মানে', t) else 'আপনার নাম নিয়ে প্রশ্ন'
    for m in re.finditer(r'(?:আপনার|তোমার)\s+নাম(?:ের)?\s+(\S+)', t):
        w = m.group(1).strip('?।,')
        if w not in OK_AFTER_NAME:
            return 'আপনার নামের অর্থ কী?' if re.search(r'অর্থ|মানে', t) else 'আপনার নাম নিয়ে প্রশ্ন'
    return t


def clean_a(text):
    t = re.sub(r'\s+', ' ', text or '').strip()
    if not t or LEAK.search(t) or re.fullmatch(r'(বললাম.?|বলেছি.?|বলেছিলাম.?|বলি নি.?|বলিনি.?|নিজের মত(ো)? করে.*|.*উত্তর দিয়েছি.*|পারিনি.*|জানি না.*|\.+|-+)', t):
        return None
    if re.search(r'আমার নাম|my name is', t, re.I):
        return None
    return t[:700]


def main(db):
    c = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
    c.row_factory = sqlite3.Row
    exps = collections.defaultdict(list)
    faq = collections.defaultdict(collections.Counter)
    for s in c.execute("""select s.*, coalesce(u.shironam,'') sh from sakkhatkar s join utso u using(utso_id)
                          where s.real=1 and s.dup_of is null order by s.bochhor desc, s.sk_id"""):
        sec, grp = classify(s['porikkha'], s['exam'], s['exam_raw'] or '', s['sh'], s['utso_id'])
        qs, seen = [], set()
        for p in c.execute('select q_canon, proshno, a_status, ke, topic, uttor, adorsho from proshno where sk_id=? order by seq, pr_id', (s['sk_id'],)):
            t = clean_q(p['q_canon'] or p['proshno'])
            if not t or t in seen:
                continue
            seen.add(t)
            row = {'t': t}
            st = ST.get(p['a_status'])
            if st is not None:
                row['s'] = st
            if KE.get(p['ke']):
                row['c'] = 1
            if p['topic'] != 'personal' and 'নাম' not in t:  # ব্যক্তিগত উত্তরে পরিচয় থাকে, তাই নয়
                u, a = clean_a(p['uttor']), clean_a(p['adorsho'])
                if u:
                    row['u'] = u
                if a and a != u:
                    row['a'] = a
            qs.append(row)
            if p['q_canon'] and p['topic'] != 'personal':
                faq[sec][p['q_canon'].strip()] += 1
        if not qs:
            continue
        try:
            cad = [CADRE.get(x) for x in json.loads(s['cadre_pochondo'] or '[]')]
        except ValueError:
            cad = []
        cad = [x for x in cad if x][:3]
        e = {'q': qs}
        if grp.startswith('bcs') and grp not in ('bcs-x',):
            m = re.search(r'bcs-(\d+)', s['exam'] or '')
            if m:
                e['e'] = bn(m.group(1)) + 'তম'
        if s['bishoy'] and len(s['bishoy']) < 60:
            e['s'] = s['bishoy']
        if cad:
            e['c'] = cad
        if s['technical'] == 1:
            e['t'] = 1
        if s['mejaj'] in MOOD:
            e['m'] = MOOD[s['mejaj']]
        exps[grp].append(e)

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, 'g'))
    groups = []
    bcs_ids = sorted([g for g in exps if re.match(r'bcs-\d+$', g)], key=lambda g: -int(g[4:]))
    order = [(g, f'{bn(g[4:])}তম বিসিএস') for g in bcs_ids] + [('bcs-old', '৩৯তম ও তার আগের বিসিএস'), ('bcs-x', 'বিসিএস (নম্বর লেখা নেই)')]
    order += BANK_GROUPS + [('primary', 'প্রাথমিক সহকারী শিক্ষক'), ('other', 'অন্যান্য চাকরি')]
    sec_of = lambda g: g.split('-')[0] if g.split('-')[0] in ('bcs', 'bank') else g
    index = {'sections': []}
    secmap = {}
    for sid, lab in SECTIONS:
        d = {'id': sid, 'label': lab, 'n': 0, 'q': 0, 'groups': []}
        secmap[sid] = d
        index['sections'].append(d)
    for gid, lab in order:
        L = exps.get(gid)
        if not L:
            continue
        chunks = [L[i:i + CHUNK] for i in range(0, len(L), CHUNK)]
        for i, ch in enumerate(chunks, 1):
            with open(os.path.join(OUT, 'g', f'{gid}-{i}.json'), 'w', encoding='utf-8') as f:
                json.dump(ch, f, ensure_ascii=False, separators=(',', ':'))
        nq = sum(len(e['q']) for e in L)
        d = secmap[sec_of(gid)]
        d['groups'].append({'id': gid, 'label': lab, 'n': len(L), 'q': nq, 'k': len(chunks)})
        d['n'] += len(L)
        d['q'] += nq
    for d in index['sections']:
        top = [(clean_q(q), n) for q, n in faq[d['id']].most_common(200) if n >= 3]
        seen, fl = set(), []
        for q, n in top:
            if q and q not in seen:
                seen.add(q)
                fl.append([q, n])
        d['faq'] = fl[:60]
    index['n'] = sum(d['n'] for d in index['sections'])
    index['q'] = sum(d['q'] for d in index['sections'])
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    write_pages(index)
    print('অভিজ্ঞতা', index['n'], 'প্রশ্ন', index['q'])
    for d in index['sections']:
        print(' ', d['label'], d['n'], d['q'], [(g['id'], g['n']) for g in d['groups']])



# ---------- পাতা: /viva/ আর /viva/<ভাগ>/ (জেনারেটেড, হাতে বদলাবেন না) ----------
import html as _html
esc = lambda s: _html.escape(str(s), quote=True)
FONT = '''<script>/* ফন্ট: কম দামি ফোন/ধীর নেটে হালকা রূপ (tools/font_mode.py) */!function(){var n=navigator,c=n.connection||{},l=c.saveData||/2g/.test(c.effectiveType)||c.downlink<1||n.deviceMemory<=2;try{var q=location.search.match(/[?&]font=(lite|full|auto)/);if(q)localStorage.lyFont=q[1]=='auto'?'':q[1];if(localStorage.lyFont)l=localStorage.lyFont=='lite'}catch(e){}if(l)document.documentElement.classList.add('ly-lite');document.write(l?'<link rel="stylesheet" href="/fonts/lite.css">':'<link rel="preload" href="/fonts/AnekBangla-bengali.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/fonts/fonts.css">')}()</script><noscript><link rel="stylesheet" href="/fonts/fonts.css"></noscript>'''
CSS = '''<style>
.vv{max-width:640px;margin:0 auto;padding:8px 16px 40px;box-sizing:border-box}
.vv h1{margin:12px 0 0;font-family:'Tiro Bangla',serif;font-weight:400;font-size:26px;color:#13294b}
.vv h2{margin:28px 0 0;font-size:18px;color:#13294b}
.vv p{margin:10px 0 0;font-size:15px;line-height:1.7;color:#3d4148}
.vv-s{margin-top:16px;border-top:1px solid #d9d2c3}
.vv-s a{min-height:60px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #d9d2c3;color:#13294b;text-decoration:none}
.vv-s a b{font-size:17px}.vv-s a span{font-size:14px;color:#5d5a55;text-align:right}
.vv-s a::after{content:"→";color:#c8326a}
.vv-f{display:grid;gap:8px;margin-top:16px}
.vv-f select,.vv-f input{font:16px 'Noto Sans Bengali',sans-serif;padding:10px;border:1.4px solid #c8326a;border-radius:3px;background:#fffdf7;color:#1d1f21;width:100%;box-sizing:border-box}
#vv-i{font-size:14px;color:#5d5a55;margin:14px 0 4px}
.vv-e{border:1px solid #e6d3d9;border-radius:3px;background:#fffdf7;margin-top:10px}
.vv-e summary{cursor:pointer;padding:12px;display:flex;flex-direction:column;gap:2px;list-style:none}
.vv-e summary::-webkit-details-marker{display:none}
.vv-e summary b{color:#13294b;font-size:15px}.vv-e summary span{font-size:14px;color:#5d5a55;line-height:1.6}
.vv-e[open] summary{border-bottom:1px solid #e6d3d9}
.vv-e ol,.vv-faq ol{margin:0;padding:10px 12px 12px 34px;font-size:15px;line-height:1.7}
.vv-e li{margin:6px 0}
.vv-u,.vv-a{font-size:14px;line-height:1.65;color:#3d4148;margin-top:3px;padding-left:8px;border-left:2px solid #e6d3d9}
.vv-a{border-left-color:#13294b}
.vv-u b,.vv-a b{color:#13294b;font-weight:600}
.vv-no{font-size:12.5px;color:#8a5a00;white-space:nowrap}
.vv-ch{color:#13294b;font-weight:600}
#vv-m{display:block;width:100%;margin-top:14px;padding:12px;font:600 15px 'Noto Sans Bengali',sans-serif;background:#13294b;color:#fff;border:0;border-radius:3px}
.vv-faq{margin-top:16px;border:1px solid #e6d3d9;border-radius:3px;background:#fffdf7}
.vv-faq summary{cursor:pointer;padding:12px;font-weight:600;color:#13294b}
.vv-faq small{color:#5d5a55;white-space:nowrap}
.vv-note{font-size:13.5px!important;color:#5d5a55!important}
.omr{display:none}
</style>'''


def page(path, title, desc, body, js=False):
    return f'''<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="theme-color" content="#13294b">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(title)} · লিয়ানা বুকস</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="https://lyannabooks.com{path}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="https://lyannabooks.com{path}">
<meta property="og:type" content="website">
<link rel="icon" href="/img/logo/final-icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/logo/apple-touch-icon.png">
{FONT}
<link rel="stylesheet" href="/css/topic.css">
{CSS}
<link rel="stylesheet" href="/css/shell.css?v=3"><script src="/js/shell.js?v=3" defer></script>
<link rel="stylesheet" href="/css/omr.css"><script src="/js/omr.js" defer></script>{'<script src="/viva/viva.js" defer></script>' if js else ''}
</head>
<body>
<!-- tools/viva_build.py বানায়; হাতে বদলাবেন না -->
<main class="vv">
{body}
</main>
</body>
</html>
'''


NOTE = '<p class="vv-note">প্রার্থীদের নাম, রোল, বোর্ড নম্বর, তারিখ আর অন্য পরিচয় বাদ দেওয়া হয়েছে। প্রশ্নগুলো আমরা ছোট আর স্পষ্ট করে লিখেছি। "সম্ভাব্য উত্তর" ভাইভা-বই আর প্রস্তুতির লেখা থেকে নেওয়া, মিলিয়ে নিয়ে পড়ুন।</p>'
CAD_OPTS = ['প্রশাসন', 'পররাষ্ট্র', 'পুলিশ', 'স্বাস্থ্য', 'কাস্টমস', 'কর', 'অডিট', 'সাধারণ শিক্ষা']


def faq_html(d, title):
    if not d['faq']:
        return ''
    li = ''.join(f'<li>{esc(q)} <small>({bn(n)}টা ভাইভায়)</small></li>' for q, n in d['faq'])
    return f'<details class="vv-faq"><summary>{esc(title)}</summary><ol>{li}</ol></details>'


def write_pages(index):
    secs = index['sections']
    rows = ''.join(f'<a href="/viva/{d["id"]}/"><b>{esc(d["label"])}</b><span>{bn(d["n"])}টা অভিজ্ঞতা, {bn(d["q"])}টা প্রশ্ন</span></a>' for d in secs)
    body = (f'<h1>ভাইভার প্রস্তুতি</h1>\n<p>যাঁরা ভাইভা দিয়ে এসেছেন, তাঁদের {bn(index["n"])}টা আসল অভিজ্ঞতা, '
            f'মোট {bn(index["q"])}টা প্রশ্ন। পরীক্ষা বেছে নিন, তারপর বিসিএস নম্বর বা ব্যাংক ধরে পড়ুন।</p>\n'
            f'<nav class="vv-s" aria-label="ভাইভার ভাগ">{rows}</nav>\n'
            f'<h2>সবচেয়ে বেশি আসা প্রশ্ন</h2>\n<p>নিজের পরিচয়, বাড়ি, নামের অর্থ আর ক্যাডার বা ব্যাংকের পছন্দ প্রায় সব ভাইভায় আসে। এর বাইরে যেসব প্রশ্ন বারবার এসেছে:</p>\n' + ''.join(faq_html(d, d['label'] + ' ভাইভায়') for d in secs) + '\n' + NOTE)
    with open(os.path.join(R, 'viva', 'index.html'), 'w', encoding='utf-8') as f:
        f.write(page('/viva/', 'ভাইভার প্রস্তুতি: আসল ভাইভা অভিজ্ঞতা',
                     f'বিসিএস, ব্যাংক আর প্রাথমিক শিক্ষক নিয়োগের {bn(index["n"])}টা আসল ভাইভা অভিজ্ঞতা, {bn(index["q"])}টা প্রশ্ন।', body))
    for d in secs:
        gs = [{'id': g['id'], 'n': g['n'], 'k': g['k']} for g in d['groups']]
        opts = ''.join(f'<option value="{i}">{esc(g["label"])} ({bn(g["n"])})</option>' for i, g in enumerate(d['groups']))
        cad = ''
        if d['id'] == 'bcs':
            cad = ('<select id="vv-c" aria-label="ক্যাডার"><option value="">সব ক্যাডার পছন্দ</option>'
                   + ''.join(f'<option value="{c}">পছন্দে {c}</option>' for c in CAD_OPTS)
                   + '<option value="t">কারিগরি/পেশাগত ক্যাডার</option></select>')
        body = (f'<h1>{esc(d["label"])} ভাইভা অভিজ্ঞতা</h1>\n<p>{bn(d["n"])}টা আসল অভিজ্ঞতা, {bn(d["q"])}টা প্রশ্ন। '
                f'কার্ডে চাপলে সেই ভাইভার প্রশ্ন আর উত্তর ক্রম ধরে খুলবে।</p>\n'
                + faq_html(d, f'এই ভাগে বেশি আসা প্রশ্ন ({bn(len(d["faq"]))}টা)')
                + f'\n<div id="vv" data-groups="{esc(json.dumps(gs, ensure_ascii=False))}">'
                f'<div class="vv-f"><select id="vv-g" aria-label="পরীক্ষা">{opts}</select>{cad}'
                f'<input id="vv-q" type="search" placeholder="প্রশ্নে খুঁজুন, যেমন পররাষ্ট্রনীতি" aria-label="প্রশ্নে খুঁজুন"></div>'
                f'<p id="vv-i"></p><div id="vv-l"></div><button id="vv-m" type="button" hidden>আরও দেখুন</button></div>\n'
                + NOTE + '\n<p><a href="/viva/">← ভাইভার সব ভাগ</a></p>')
        os.makedirs(os.path.join(R, 'viva', d['id']), exist_ok=True)
        with open(os.path.join(R, 'viva', d['id'], 'index.html'), 'w', encoding='utf-8') as f:
            f.write(page(f'/viva/{d["id"]}/', f'{d["label"]} ভাইভা অভিজ্ঞতা ও প্রশ্ন',
                         f'{d["label"]} ভাইভার {bn(d["n"])}টা আসল অভিজ্ঞতা, {bn(d["q"])}টা প্রশ্ন, পরীক্ষা ধরে সাজানো।', body, js=True))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/Volumes/LyannaKaj/lyanna-viva-sanghlesh/viva.sqlite')
