#!/usr/bin/env python3
"""খ-৬ক: নতুন পাতার লেখা copy-final.md-এর সঙ্গে আইডি ধরে মেলানো, আর নিষেধ-শব্দ খোঁজা।

চালানো: python3 tools/redesign/copy_check.py <copy-final.md> [--md out.md]
copy-final.md রিপোতে নেই (প্রজেক্ট-নথি claude/site-redesign/copy-final.md); নামিয়ে পথ দিন।

নিয়ম:
- প্রতিটা আইডির লেখা টুকরো করা হয়: " · ", " / ", ";", "।" আর [বন্ধনী]-র জায়গায় ভাঙে
  (JS-এ লেখা `'… ' + n + ' …'` এভাবে ভাঙা থাকে, তাই পুরো বাক্য খুঁজলে ভুল "নেই" আসে)।
  শুরুর "(…)" টীকা বাদ। ৩ অক্ষরের কম টুকরো ধরা হয় না।
- টুকরো খোঁজা হয় নতুন পাতাগুলোর লেখায় (HTML-এর ট্যাগ বাদ, ফাঁকা এক করে, JS-এর
  `' + … + '` জোড়া মুছে)।
- সব টুকরো পেলে "মিলেছে", কিছু পেলে "আংশিক", কিছুই না পেলে "নেই"।
  copy-final-এ "(বাদ)", "(এখন নয়)" বা "মিশেছে" লেখা আইডি "বাদ"; PIASH-এর বদল ১-এ
  হোমের ৯ খোপ আর H-55 যাদের জায়গা নিয়েছে সেগুলো "বদলি"।
কিছু লেখে না; ফল শুধু stdout বা --md ফাইলে।
"""
import re, sys, pathlib, html

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGES = ['home2/index.html', 'js/home2.js', 'js/lyanna-age.js', 'js/shell.js',
         'topic/index.html', 'subject/v2/index.html', 'js/subject2.js',
         'exams/v2/index.html', 'js/past.js', 'plan/bcsf/v2.js',
         'account/mistakes/index.html', 'account/index.html']
# PIASH-এর বদল ১ (২৯/১১ ভোর ৪টা): হোম ছোট, \"ঘুরে দেখুন\" ৯ খোপের ছক, H-55 লেখকের কথা
SUBST = {'H-12ক', 'H-13', 'H-18', 'H-19', 'H-28', 'H-35', 'R-05',
         'H-14', 'H-15', 'H-27', 'H-29', 'H-30', 'H-31'}
FORBID = [('বিস্ময়চিহ্ন', r'[\u0980-\u09FF।]\s?!'), ('সেট (শব্দ)', r'(?<![ঀ-৿])সেট(?![ঀ-৿])'),
          ('শিগগির', r'শিগগির'), ('−০.৫', r'[−-]\s*০\.৫|০\.৫'),
          ('ইমোজি', '[\U0001F300-\U0001FAFF☀-➿]')]


def page_text(p):
    s = (ROOT / p).read_text(encoding='utf-8')
    s = re.sub(r"['\"`]\s*\+[^'\"`]{0,80}?\+\s*['\"`]", ' ', s)   # 'ক ' + n + ' খ'
    s = re.sub(r'\$\{[^}]{0,80}\}', ' ', s)                         # `${n}`
    s = re.sub(r'(?:placeholder|aria-label|title|alt)=(["\'])([^"\'<>]*)\1', r' \2 ', s)
    s = re.sub(r'</?[a-zA-Z][\w-]*(?:\s+[\w:@.-]+(?:=(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?)*\s*/?>', ' ', s)
    s = html.unescape(s)
    return re.sub(r'\s+', ' ', s)


def ui_strings(p):
    """শুধু ব্যবহারকারী দেখে এমন লেখা (বাংলা থাকা স্ট্রিং আর ট্যাগের মাঝের লেখা), নিষেধ-শব্দ খুঁজতে।"""
    s = (ROOT / p).read_text(encoding='utf-8')
    s = re.sub(r'<!--.*?-->', ' ', s, flags=re.S)
    s = re.sub(r'/\*.*?\*/', ' ', s, flags=re.S)
    s = re.sub(r'(?m)^\s*//.*$', ' ', s)
    out = []
    for m in re.finditer(r"'([^'\n]*)'|\"([^\"\n]*)\"|`([^`]*)`|>([^<]+)<", s):
        t = next(g for g in m.groups() if g is not None)
        if re.search('[ঀ-৿]', t):
            out.append((s.count('\n', 0, m.start()) + 1, t.strip()))
    return out


def parse(md):
    rows = []
    for line in md.splitlines():
        m = re.match(r'\|\s*([A-Z]-\d+[ক-ঙ]?)\s*(✍)?\s*\|\s*([^|]*)\|', line)
        if m:
            rows.append((m.group(1), m.group(3).strip(), bool(m.group(2))))
    return rows


def frags(text):
    t = re.sub(r'^\([^)]*\)\s*', '', text)
    t = re.sub(r'\s*\(PIASH নিজে দেখবেন\)\s*', '', t)
    t = re.sub(r'\(নিজে আবার দাগানোর জন্য\)', '', t)
    parts = re.split(r'\s·\s|\s/\s|;|।|\?|\[[^\]]*\]|[‘’“”]|\(|\)|:', t)
    return [p.strip(' ,') for p in parts if len(p.strip(' ,')) >= 3]


def main():
    md = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
    texts = {p: page_text(p) for p in PAGES}
    res = []
    for cid, text, voice in parse(md):
        if re.match(r'^\((বাদ|এখন নয়|.*মিশেছে|R-06)\)', text) or 'মিশেছে' in text[:20]:
            res.append((cid, 'বাদ' if 'R-06' not in text else 'মিলেছে (R-06)', '', '', voice, text)); continue
        fs = frags(text)
        found, where, miss = 0, set(), []
        for f in fs:
            hit = [p for p, s in texts.items() if f in s]
            if hit:
                found += 1; where.update(hit)
            else:
                miss.append(f)
        if cid in SUBST and found < len(fs):
            st = 'বদলি'
        elif fs and found == len(fs):
            st = 'মিলেছে'
        elif found:
            st = 'আংশিক'
        else:
            st = 'নেই'
        res.append((cid, st, ', '.join(sorted(where)), ' | '.join(miss), voice, text))
    bad = []
    for p in PAGES:
        if p == 'account/index.html':      # পুরোনো পাতা, খ-৫ শুধু একটা কার্ড যোগ করেছে
            continue
        for ln, line in enumerate((ROOT / p).read_text(encoding='utf-8').splitlines(), 1):
            for name, rx in FORBID:
                for m in re.finditer(rx, line):
                    a, b = max(0, m.start() - 40), m.end() + 40
                    bad.append((p, ln, name, line[a:b]))
    out = ['| আইডি | অবস্থা | পাতা | না-পাওয়া টুকরো |', '|---|---|---|---|']
    for cid, st, w, miss, voice, _ in res:
        out.append(f"| {cid}{' ✍' if voice else ''} | {st} | {w} | {miss} |")
    cnt = {}
    for r in res:
        k = r[1].split(' ')[0]; cnt[k] = cnt.get(k, 0) + 1
    out.append('')
    out.append('মোট ' + str(len(res)) + ' আইডি: ' + ' · '.join(f'{k} {v}' for k, v in sorted(cnt.items())))
    out.append('')
    out.append('### নিষেধ-শব্দ (বাংলা লেখার স্ট্রিংয়ে)')
    out += [f'- {p}:{ln} — {n}: `{t}`' for p, ln, n, t in bad] or ['- কিছু নেই']
    s = '\n'.join(out)
    if '--md' in sys.argv:
        pathlib.Path(sys.argv[sys.argv.index('--md') + 1]).write_text(s + '\n', encoding='utf-8')
    print(s)


if __name__ == '__main__':
    main()
