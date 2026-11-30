#!/usr/bin/env python3
"""লিয়ানা খোঁজা: সমান-করা আর বাংলিশ। js/search-norm.js-এর হুবহু একই নিয়ম।

    from search_norm import norm, lat, skel, to_bn, dist
    python3 tools/search_norm.py 'songbidhan'     # norm | lat | skel | to_bn

বদলালে দুটোই বদলান, তারপর node tools/search/test_norm.mjs আর
python3 tools/search/test_norm.py (দ্বিতীয়টা JS-এর সঙ্গে ফল মেলায়)।
"""
import re
import sys
import unicodedata

BN = re.compile('[ঀ-৿]')
ZW = re.compile('[%s-%s%s%s]' % (chr(0x200B), chr(0x200D), chr(0xFEFF), chr(0xAD)))  # শূন্য-প্রস্থ চিহ্ন
FOLD = {
    'ঈ': 'ই', 'ী': 'ি', 'ঊ': 'উ', 'ূ': 'ু',
    'ণ': 'ন', 'শ': 'স', 'ষ': 'স', 'য': 'জ',
    'ঙ': 'ং', 'ৎ': 'ত', '্': '', '়': '', 'ঁ': '',
}
SUF = ['গুলোকে', 'গুলোর', 'গুলিকে', 'গুলির', 'সমুহের', 'দেরকে', 'গুলো', 'গুলি', 'সমুহে',
       'সমুহ', 'টিকে', 'টির', 'টার', 'দের', 'টি', 'টা', 'ের', 'কে', 'তে', 'ে']
LONE = {'এর', 'র', 'কে', 'তে', 'ের'}


def _strip1(w):
    for s in SUF:
        if len(w) - len(s) >= 2 and w.endswith(s):
            return w[:-len(s)]
    return w


def _stem(w):
    if not BN.search(w):
        return w
    return _strip1(_strip1(w))


def norm(s):
    s = unicodedata.normalize('NFC', '' if s is None else str(s))
    s = s.replace('য়', 'য়').replace('ড়', 'ড়').replace('ঢ়', 'ঢ়')
    s = ZW.sub('', s).lower()
    s = s.replace('ক্ষ', 'খ').replace('জ্ঞ', 'গ')  # ক্ষ → খ, জ্ঞ → গ
    s = s.replace('র্য', 'রজ').replace('্য', 'য়')  # র্য → রজ, য-ফলা → য়
    s = re.sub('[০-৯]', lambda m: str(ord(m.group(0)) - 0x09E6), s)
    o = ''.join(FOLD.get(c, c) for c in s)
    o = re.sub('[^ঀ-৿a-z0-9]+', ' ', o)
    o = re.sub('[।॥]', ' ', o)
    return ' '.join(_stem(w) for w in o.split(' ') if w and w not in LONE)


RAW = {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ং': 'ng', 'চ': 'ch', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh',
    'ঞ': 'n', 'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ন': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd',
    'ধ': 'dh', 'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'র': 'r', 'ল': 'l', 'স': 's',
    'হ': 'h', 'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ঃ': 'h',
    'অ': 'a', 'আ': 'a', 'া': 'a', 'ই': 'i', 'ি': 'i', 'উ': 'u', 'ু': 'u', 'ঋ': 'ri', 'ৃ': 'ri',
    'এ': 'e', 'ে': 'e', 'ঐ': 'oi', 'ৈ': 'oi', 'ও': 'o', 'ো': 'o', 'ঔ': 'ou', 'ৌ': 'ou',
}
_HC = re.compile('([bcdfgjklmnpqrstvxz])[hy]')
_REP = re.compile(r'(.)\1+')


def _squeeze(w):
    w = _REP.sub(r'\1', re.sub('[ao]', '', w))
    while True:
        p = w
        w = _HC.sub(r'\1', w)
        if w == p:
            break
    return _REP.sub(r'\1', w.replace('ng', 'n'))


def _lat_word(w):
    if BN.search(w):
        w = ''.join(RAW[c] if c in RAW else (c if re.match('[a-z0-9]', c) else '') for c in w)
    else:
        w = w.replace('ee', 'i').replace('ei', 'e').replace('oo', 'u')
        w = re.sub('c(?!h)', 'k', w)
        for a, b in (('q', 'k'), ('x', 'ks'), ('z', 'j'), ('v', 'b'), ('f', 'ph'), ('w', 'o')):
            w = w.replace(a, b)
    return _squeeze(w)


def lat(s):
    return ' '.join(x for x in (_lat_word(w) for w in norm(s).split(' ')) if x)


def skel(s):
    return ' '.join(x for x in (_REP.sub(r'\1', re.sub('[iuey]', '', w)) for w in lat(s).split(' ')) if x)


CON = [('chh', 'ছ'), ('kh', 'খ'), ('gh', 'ঘ'), ('ng', 'ং'), ('ch', 'চ'), ('jh', 'ঝ'), ('th', 'থ'),
       ('dh', 'ধ'), ('ph', 'ফ'), ('bh', 'ভ'), ('sh', 'শ'), ('k', 'ক'), ('g', 'গ'), ('c', 'চ'), ('j', 'জ'),
       ('t', 'ত'), ('d', 'দ'), ('n', 'ন'), ('p', 'প'), ('f', 'ফ'), ('b', 'ব'), ('v', 'ভ'), ('m', 'ম'),
       ('z', 'য'), ('r', 'র'), ('l', 'ল'), ('s', 'স'), ('h', 'হ'), ('y', 'য়'), ('q', 'ক'), ('x', 'ক্স')]
VOW = [('oi', 'ঐ', 'ৈ'), ('ou', 'ঔ', 'ৌ'), ('ee', 'ঈ', 'ী'), ('oo', 'উ', 'ু'), ('a', 'আ', 'া'),
       ('i', 'ই', 'ি'), ('u', 'উ', 'ু'), ('e', 'এ', 'ে'), ('o', 'অ', ''), ('w', 'ও', 'ো')]


def _match(t, w, i):
    for row in t:
        if w.startswith(row[0], i):
            return row
    return None


def _to_bn_word(w):
    o, prev, i = '', '', 0
    while i < len(w):
        v = _match(VOW, w, i)
        if v:
            o += v[2] if prev == 'c' else v[1]
            prev = 'v'
            i += len(v[0])
            continue
        c = _match(CON, w, i)
        if c:
            if c[0] == 'ng':
                o += 'ং'
                prev = 'n'
            elif c[0] == 'y' and prev == 'c':
                o += '্য'
                prev = 'c'
            else:
                o += ('্' if prev == 'c' else '') + c[1]
                prev = 'c'
            i += len(c[0])
            continue
        o += w[i]
        prev = ''
        i += 1
    return o


def to_bn(s):
    ws = ('' if s is None else str(s)).lower().split()
    return ' '.join(x for x in (_to_bn_word(w) if re.fullmatch('[a-z]+', w) else w for w in ws) if x)


def dist(a, b):
    if a == b:
        return 0
    p = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        d, p[0] = p[0], i
        for j in range(1, len(b) + 1):
            q = p[j]
            p[j] = min(p[j] + 1, p[j - 1] + 1, d + (0 if a[i - 1] == b[j - 1] else 1))
            d = q
    return p[len(b)]


def is_latin(s):
    return not BN.search(s) and bool(re.search('[a-zA-Z]', s))


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        print(' | '.join([arg, norm(arg), lat(arg), skel(arg), to_bn(arg)]))
