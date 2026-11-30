#!/usr/bin/env python3
"""ভিডিও অংশের তালিকা: YouTube চ্যানেল থেকে videos/data.json (কাজ ঘ-১)।

    python3 tools/videos_fetch.py https://www.youtube.com/@চ্যানেলের-নাম
    python3 tools/videos_fetch.py --dry-run <চ্যানেল>     শুধু দেখায়, ফাইল লেখে না

চাবি: পরিবেশের LY_YT_KEY, না থাকলে ~/.lyanna/youtube_key.txt (YouTube Data API v3; চাবি কোথাও ছাপা হয় না,
রিপোতে যায় না)। খরচ নেই: চ্যানেলপ্রতি ১ + প্রতি ৫০ ভিডিওতে ১ একক, দিনের ফ্রি সীমা ১০,০০০।
চ্যানেল দেওয়া যায় @নাম, পুরো ঠিকানা (youtube.com/@নাম বা /channel/UC…) বা UC… id হিসেবে।

প্রতিটা ভিডিওর বিষয় আর টপিক আন্দাজ হয় শিরোনাম থেকে (subject/idx-এর টপিকের নাম, tools/search_norm.py-র সমান-করা
নিয়মে; সবচেয়ে লম্বা মিল)। আগের data.json-এ যে ভিডিওর বিষয়/টপিক বসানো আছে (হাতে ঠিক করা হলেও), সেটা রাখা হয়।
লেখে: videos/data.json = {"v":1,"ch":চ্যানেলের ঠিকানা,"at":তারিখ,"items":[[id, শিরোনাম, বিষয়, টপিক, তারিখ]]}, নতুনটা ওপরে।
তারপর: git add videos/data.json, commit, push (বা PR)।
"""
import argparse
import datetime
import glob
import json
import os
import re
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from search_norm import norm  # noqa: E402

API = 'https://www.googleapis.com/youtube/v3/'
OUT = os.path.join(SITE, 'videos', 'data.json')
# শিরোনামে টপিক না মিললে বিষয়ের মোটা দাগের শব্দ
SUBJ_WORDS = {
    'bangla': ['বাংলা ব্যাকরণ', 'বাংলা সাহিত্য', 'ব্যাকরণ', 'সাহিত্য'],
    'english': ['english', 'grammar', 'ইংরেজি'],
    'bangladesh': ['বাংলাদেশ বিষয়াবলি', 'মুক্তিযুদ্ধ', 'সংবিধান'],
    'international': ['আন্তর্জাতিক'],
    'geography': ['ভূগোল', 'পরিবেশ'],
    'science': ['বিজ্ঞান'],
    'ict': ['আইসিটি', 'ict', 'কম্পিউটার'],
    'math': ['গণিত', 'গাণিতিক', 'math'],
    'mental': ['মানসিক দক্ষতা'],
    'ethics': ['নৈতিকতা', 'সুশাসন'],
    'samprotik': ['সাম্প্রতিক'],
}


def key():
    k = os.environ.get('LY_YT_KEY', '').strip()
    p = os.path.expanduser('~/.lyanna/youtube_key.txt')
    if not k and os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            k = f.read().strip()
    if not k:
        sys.exit('চাবি নেই: ~/.lyanna/youtube_key.txt ফাইলে YouTube Data API-র চাবি রাখুন (বা LY_YT_KEY দিন)')
    return k


def get(path, k, **q):
    q['key'] = k
    url = API + path + '?' + urllib.parse.urlencode(q)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept': 'application/json'}), timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        msg = ''
        try:
            msg = json.load(e).get('error', {}).get('message', '')
        except Exception:
            pass
        sys.exit('YouTube উত্তর দিল %s: %s' % (e.code, msg[:200]))   # চাবি বার্তায় নেই (url ছাপা নয়)


def channel(arg, k):
    """চ্যানেলের id, uploads তালিকা আর সুন্দর ঠিকানা।"""
    a = arg.strip()
    m = re.search(r'(UC[A-Za-z0-9_-]{22})', a)
    if m:
        d = get('channels', k, part='contentDetails,snippet', id=m.group(1))
    else:
        h = re.search(r'@([^/?#\s]+)', a)
        h = urllib.parse.unquote(h.group(1)) if h else a.lstrip('@')
        d = get('channels', k, part='contentDetails,snippet', forHandle='@' + h)
    it = (d.get('items') or [None])[0]
    if not it:
        sys.exit('চ্যানেল পাওয়া যায়নি: %s' % arg)
    cu = it['snippet'].get('customUrl') or ''
    url = 'https://www.youtube.com/' + (cu if cu.startswith('@') else 'channel/' + it['id'])
    return it['contentDetails']['relatedPlaylists']['uploads'], url, it['snippet'].get('title', '')


def uploads(pl, k):
    out, tok = [], None
    while True:
        q = dict(part='snippet,status', playlistId=pl, maxResults=50)
        if tok:
            q['pageToken'] = tok
        d = get('playlistItems', k, **q)
        for it in d.get('items', []):
            s = it['snippet']
            vid = (s.get('resourceId') or {}).get('videoId', '')
            if not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid):
                continue
            if (it.get('status') or {}).get('privacyStatus', 'public') != 'public':
                continue                                   # গোপন বা তালিকার বাইরের ভিডিও সাইটে নয়
            title = s.get('title', '').strip()
            if title in ('Private video', 'Deleted video'):
                continue
            out.append([vid, title, (s.get('publishedAt') or '')[:10]])
        tok = d.get('nextPageToken')
        if not tok:
            return out


def topic_table():
    """[(সমান-করা নাম, বিষয়, টপিক)], লম্বা নাম আগে।"""
    rows = []
    for p in sorted(glob.glob(os.path.join(SITE, 'subject/idx/*.json'))):
        with open(p, encoding='utf-8') as f:
            d = json.load(f)
        if not isinstance(d, dict) or 't' not in d:
            continue
        for t in d['t']:
            n = norm(t.get('name', ''))
            if len(n) >= 4:
                rows.append((n, d['id'], t['id']))
    rows.sort(key=lambda r: (-len(r[0]), r[2]))
    return rows


def guess(title, table):
    n = ' ' + norm(title) + ' '
    for name, sid, tid in table:
        if ' ' + name + ' ' in n:
            return sid, tid
    for sid, ws in SUBJ_WORDS.items():
        for w in ws:
            if ' ' + norm(w) + ' ' in n:
                return sid, ''
    return '', ''


def main():
    ap = argparse.ArgumentParser(description='YouTube চ্যানেল থেকে videos/data.json')
    ap.add_argument('channel', help='@নাম, চ্যানেলের ঠিকানা, বা UC… id')
    ap.add_argument('--dry-run', action='store_true', help='শুধু দেখাও, ফাইল লিখো না')
    o = ap.parse_args()
    k = key()
    pl, url, name = channel(o.channel, k)
    vids = uploads(pl, k)
    old = {}
    if os.path.exists(OUT):
        with open(OUT, encoding='utf-8') as f:
            for v in json.load(f).get('items', []):
                if len(v) >= 4 and (v[2] or v[3]):
                    old[v[0]] = (v[2], v[3])
    table = topic_table()
    items, cnt = [], {}
    for vid, title, day in vids:
        sid, tid = old.get(vid) or guess(title, table)
        items.append([vid, title, sid, tid, day])
        cnt[sid or '?'] = cnt.get(sid or '?', 0) + 1
    items.sort(key=lambda v: (v[4], v[0]), reverse=True)
    print('চ্যানেল: %s (%s)' % (name, url))
    print('ভিডিও %d টি; বিষয় ধরে: %s' % (len(items), ', '.join('%s %d' % kv for kv in sorted(cnt.items()))))
    print('টপিক মিলেছে %d টিতে; বিষয় অজানা ("?") গুলো পাতায় "অন্যান্য"-তে যাবে' % sum(1 for v in items if v[3]))
    if o.dry_run:
        for v in items[:10]:
            print('  ', v[4], v[2] or '?', v[3] or '-', v[1][:60])
        return
    data = {'v': 1, 'ch': url, 'at': datetime.date.today().isoformat(), 'items': items}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print('লেখা হলো: videos/data.json। এখন: git add videos/data.json && git commit -m "ভিডিওর তালিকা" && git push')


if __name__ == '__main__':
    main()
