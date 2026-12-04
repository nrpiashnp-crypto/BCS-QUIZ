#!/usr/bin/env python3
"""নিজের মেয়াদের কোর্সের পাতা: /plan/sr/, /plan/bb/, /plan/nsi/ (LY Office, ২০২৬-১২-০৪)।

পাতার কাঠামো plan/pb/index.html থেকে (পরীক্ষা দেওয়ার চেহারা একই), শুধু নাম, সেট-উপসর্গ আর স্ক্রিপ্ট বাছাই বদলে:
?w=<সপ্তাহ> থাকলে plan.js (পরীক্ষা), না থাকলে course.js (মেয়াদ বাছাই আর আজকের কাজ)।
course.json আসে Lyanna_data pilot/combined-dec-2026/make_prep_course.py থেকে (out/prep-course/<ব্যাচ>/course.json); হাতে বদলানো নয়।
চালাতে: python3 tools/prep_pages.py [Lyanna_data-র পথ]"""
import os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LD = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'Lyanna_data')
PAGES = {'sr': ('csr-w', 'সাব-রেজিস্ট্রার', 'sr'), 'bb': ('cbb-w', 'বাংলাদেশ ব্যাংক এডি', 'bb'), 'nsi': ('cns-w', 'এনএসআই এডি', 'nsi')}
tpl = open(os.path.join(ROOT, 'plan/pb/index.html'), encoding='utf-8').read()
tpl = re.sub(r'<!--seo-links-->.*?(</body>)', r'\1', tpl, flags=re.S)  # নিচের লিংক-পটি seo_build আবার বসায়

for key, (pre, name, short) in PAGES.items():
    h = tpl
    h = re.sub(r'<title>.*?</title>', f'<title>{name} · নিজের মেয়াদে কোর্স · লিয়ানা বুকস</title>', h, count=1)
    desc = f'{name}: ৬১টি পরীক্ষার কোর্স, ৩০, ৪৫, ৬০ বা ৭৫ দিনে নিজের মতো; উত্তর আর ব্যাখ্যাসহ।'
    h = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + desc, h, count=1)
    h = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + f'{name} · নিজের মেয়াদে কোর্স', h, count=1)
    h = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + desc, h, count=1)
    h = h.replace('https://lyannabooks.com/plan/pb/', f'https://lyannabooks.com/plan/{short}/')
    main = (f'<main class="wrap" id="view" data-week="{pre}" data-name="{name}" data-course="{key}" data-setpre="{pre}" data-nopb="1" '
            f'data-mk="আগের পরীক্ষায় প্রায় {{n}}% প্রশ্ন"><p class="dim">লোড হচ্ছে…</p></main>')
    h, n = re.subn(r'<main class="wrap" id="view"[^>]*>.*?</main>', lambda m: main, h, count=1, flags=re.S)
    assert n == 1
    loader = ('<script>(function(){var w=/[?&]w=/.test(location.search),L=function(s){var e=document.createElement("script");e.src=s;e.defer=true;document.body.appendChild(e)};'
              'if(w){L("/plan/plan.js?v=17");L("/js/math.js");L("/js/report.js")}else L("/plan/course.js?v=1")})()</script>')
    h, n = re.subn(r'<script src="/plan/plan\.js\?v=\d+" defer></script>\s*<script src="/js/math\.js" defer></script>\s*<script src="/js/report\.js" defer></script>', lambda m: loader, h, count=1)
    assert n == 1
    d = os.path.join(ROOT, 'plan', short)
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(h)
    src = os.path.join(LD, 'pilot/combined-dec-2026/out/prep-course', key, 'course.json')
    shutil.copyfile(src, os.path.join(d, 'course.json'))
    print(short, 'ok')
