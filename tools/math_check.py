#!/usr/bin/env python3
"""অঙ্কের লেখা (LaTeX) পাহারা: সাইটে কোথাও কাঁচা \\frac, \\sqrt ইত্যাদি যেন না দেখায় (PIASH, ৩০/১১/২০২৬)।

কেন: ৩০/১১-এ পড়ার পাতায় (/read/) "\\frac{3}{5}" কাঁচা দেখাচ্ছিল। কারণ তিনটা ছিল—
  ১. পড়ার পাতা (read/index.html) অঙ্ক চিনত না (শিটের নিয়মে ভগ্নাংশ লেখা হয় \\frac{লব}{হর}, $ ছাড়া)।
  ২. SEO পাতা (jobs/<id>/, bcs/<n>/, <অধ্যায়>/mcq/) আর কিছু পাতায় math.js লোড হতো না, তাই $\\frac{1}{27}$ কাঁচা।
  ৩. কিছু প্রশ্নে অন্য সাইট থেকে তোলার সময় অঙ্ক তিনবার জোড়া লেগে ছিল ("a2−b2=1a^2-b^2=1a2−b2=1"), $ ছাড়া।

এই যন্ত্র যা দেখে (লাল = ভুল, PR-এ "math-check" লাল হয়):
  ক. প্রশ্নের JSON-এর প্রতিটি লেখায় $…$-এর বাইরে LaTeX আদেশ (\\frac, \\sqrt, \\left …) → লাল।
     (টাকার চিহ্ন \\$ চলবে; js/math.js সেটা $ করে দেখায়।)
  খ. অন্য সাইট থেকে তোলা তিন-জোড়া অঙ্ক ("x2 x^2 x2" ধাঁচ) → লাল।
  গ. যে পাতায় দেখা যায় এমন লেখায় $…$ অঙ্ক বা \\frac আছে, অথচ js/math.js বা js/app.js (যা math.js নিজে আনে) নেই → লাল।
  ঘ. পড়ার পাতা \\frac চেনে কি না (read/index.html-এ mth) → না চিনলে লাল।

চালানো:  python3 tools/math_check.py          (সব)
          python3 tools/math_check.py --list   (সব ভুলের পুরো তালিকা)
          python3 tools/math_check.py --list --files ../Lyanna_data/archive/q/*.json   (আসল ভান্ডার)
"""
import glob, json, os, re, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = ('news/', 'circular/', 'node_modules/', '.git/', 'tools/', 'functions/', 'scripts/', 'admin/data/qloc/')
CMD = re.compile(r'\\(frac|dfrac|tfrac|sqrt|times|div|cdot|left|right|in|notin|le|leq|ge|geq|neq|pm|mp|text|mathrm|overline|bar|'
                 r'log|ln|sin|cos|tan|sum|prod|int|pi|theta|alpha|beta|gamma|delta|Delta|lambda|mu|sigma|omega|circ|angle|triangle|'
                 r'infty|approx|equiv|cup|cap|subset|subseteq|forall|exists|wedge|vee|neg|rightarrow|Rightarrow|ldots|cdots|vec|hat)(?![a-zA-Z])')
DOL = re.compile(r'(?<!\\)\$\$.+?(?<!\\)\$\$|(?<!\\)\$(?:[^$\\]|\\.)+?(?<!\\)\$', re.S)
# তিন-জোড়া: দেখা-রূপ (LaTeX চিহ্ন ছাড়া) + LaTeX + আবার একই দেখা-রূপ
TRIPLE = re.compile(r'([^\s\\^_$]{2,60}?)(\S*?(?:\\[a-zA-Z{}]|\^[0-9a-z{(]|_[0-9a-z{])\S*?)\1')


def _norm(t):
    t = re.sub(r'\\(left|right|,|;|!| )', '', t)
    t = re.sub(r'\\[a-zA-Z]+', '', t)
    return re.sub(r'[\\^_{}\s\u200b\u2061]', '', t).replace('-', '−')


def tripled(s):
    """দেখা-রূপ + LaTeX + একই দেখা-রূপ, আর LaTeX-টা চিহ্ন বাদে দেখা-রূপের সমান (যেমন a2−b2=1a^2-b^2=1a2−b2=1)।"""
    if not MARK.search(s):
        return False
    for m in MARK.finditer(s):
        p = m.start()                     # LaTeX-এর ভেতরের একটা চিহ্ন; তার আগে-পরে খোঁজা
        for st in range(max(0, p - 80), p):
            for k in range(2, 61):
                A = s[st - k:st] if st - k >= 0 else None
                if not A or MARK.search(A) or ' ' in A:
                    continue
                for en in range(p + 1, min(len(s), p + 120)):
                    if s.startswith(A, en) and _norm(s[st:en]) == _norm(A):
                        return True
    return False


MARK = re.compile(r'\\[a-zA-Z{}]|\^[0-9a-z{(]|_[0-9a-z{]')
VISIBLE_MATH = re.compile(r'(?<!\\)\$[^$<\n]{0,300}\\[a-zA-Z]+[^$<\n]{0,300}(?<!\\)\$|\\frac\{')


def rel(p):
    r = os.path.relpath(p, R).replace(os.sep, '/')
    return r if not r.startswith('..') else p


def skip(p):
    r = rel(p)
    return any(r.startswith(d) for d in SKIP_DIRS)


def strings(o, path=()):
    if isinstance(o, str):
        yield path, o
    elif isinstance(o, list):
        for i, x in enumerate(o):
            yield from strings(x, path + (i,))
    elif isinstance(o, dict):
        for k, x in o.items():
            yield from strings(x, path + (k,))


def check_json(errs, files=None):
    for f in files or glob.glob(os.path.join(R, '**', '*.json'), recursive=True):
        if files is None and skip(f):
            continue
        try:
            raw = open(f, encoding='utf-8').read()
        except Exception:
            continue
        if '\\\\' not in raw and '^' not in raw:
            continue
        try:
            d = json.loads(raw)
        except Exception:
            continue
        for path, s in strings(d):
            if not path or path[-1] not in ('q', 'e', 'x') and not (len(path) >= 2 and path[-2] == 'o'):
                continue   # শুধু প্রশ্ন, অপশন আর ব্যাখ্যা
            out = DOL.sub(' ', s)
            m = CMD.search(out)
            if m:
                errs.append((rel(f), path, f'$…$-এর বাইরে LaTeX ({m.group(0)})', s))
                continue
            if tripled(out):
                errs.append((rel(f), path, 'অঙ্ক তিনবার জোড়া (অন্য সাইট থেকে তোলা)', s))


QUESTION_JS = ('/js/wrong.js', '/js/book-link.js', 'series.js', 'plan/plan.js', '/js/result-card.js')


def check_pages(errs):
    for f in glob.glob(os.path.join(R, '**', '*.html'), recursive=True):
        if skip(f):
            continue
        s = open(f, encoding='utf-8', errors='ignore').read()
        if '/js/math.js' in s or '/js/app.js' in s:
            continue
        vis = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
        if VISIBLE_MATH.search(vis):
            errs.append((rel(f), (), 'পাতায় অঙ্ক আছে কিন্তু js/math.js নেই', ''))
        elif any(j in s for j in QUESTION_JS):
            errs.append((rel(f), (), 'প্রশ্ন দেখানোর পাতা, কিন্তু js/math.js বা js/app.js নেই', ''))


def check_reader(errs):
    p = os.path.join(R, 'read', 'index.html')
    if os.path.exists(p) and 'mth(' not in open(p, encoding='utf-8').read():
        errs.append(('read/index.html', (), 'পড়ার পাতা \\frac চেনে না (mth নেই)', ''))


def main():
    full = '--list' in sys.argv
    errs = []
    if '--files' in sys.argv:   # অন্য রিপোর ফাইল, যেমন Lyanna_data/archive/q/*.json (সেখানকার validate এটাই ডাকে)
        check_json(errs, sys.argv[sys.argv.index('--files') + 1:])
    else:
        check_reader(errs)
        check_pages(errs)
        check_json(errs)
    if not errs:
        print('ঠিক আছে ✓ কোথাও কাঁচা LaTeX নেই।')
        return 0
    print(f'লাল: {len(errs)}টি জায়গায় অঙ্ক কাঁচা দেখাবে।')
    for f, path, why, s in (errs if full else errs[:40]):
        loc = f + ('' if not path else ' ' + '/'.join(map(str, path)))
        print(f'  ✗ {loc}: {why}' + (f'\n      {s[:160]}' if s else ''))
    if not full and len(errs) > 40:
        print(f'  … আরও {len(errs) - 40}টি (--list দিয়ে সব)')
    print('ঠিক করার পথ: অঙ্ক $…$-এর ভেতরে লিখুন (যেমন $\\frac{3}{5}$); পাতায় <script src="/js/math.js" defer></script>।')
    return 1


if __name__ == '__main__':
    sys.exit(main())
