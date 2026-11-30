#!/usr/bin/env python3
"""python3 tools/search/test_norm.py — tools/search_norm.py-র পরীক্ষা, আর JS-এর সঙ্গে প্রতিটা ফল মেলানো।"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from search_norm import norm, lat, skel, to_bn, dist  # noqa: E402

cases = json.load(open(os.path.join(HERE, 'norm_cases.json'), encoding='utf-8'))['cases']
ok_n = bad = 0
for c in cases:
    a, b, k = c['a'], c['b'], c['k']
    if k == 'lat':
        got = (lat(a), lat(b)); ok = got[0] == got[1] and got[0] != ''
    elif k == 'norm':
        got = (norm(a), norm(b)); ok = got[0] == got[1]
    elif k == 'ne':
        got = (lat(a), lat(b)); ok = got[0] != got[1]
    else:
        got = (norm(to_bn(a)), norm(b)); ok = got[0] == got[1]
    if ok:
        ok_n += 1
    else:
        bad += 1
        print('FAIL', k, a, '|', b, '→', ' | '.join(got))
if dist('kitten', 'sitting') == 3 and dist('', 'abc') == 3:
    ok_n += 1
else:
    bad += 1
    print('FAIL dist')

js = json.loads(subprocess.run(['node', os.path.join(HERE, 'test_norm.mjs'), '--dump'],
                               capture_output=True, text=True, check=True).stdout)
same = diff = 0
for s, want in js.items():
    have = [norm(s), lat(s), skel(s), to_bn(s)]
    if have == want:
        same += 1
    else:
        diff += 1
        print('JS≠PY', s, want, have)
print(f'pass {ok_n} · fail {bad} · JS=PY {same}/{same + diff}')
sys.exit(1 if bad or diff else 0)
