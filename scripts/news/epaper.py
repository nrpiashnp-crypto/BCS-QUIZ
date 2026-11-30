"""দ-১৩৬: দৈনিক লিয়ানার ই-পেপার — দিনের সংখ্যার ছাপা-পত্রিকা রূপ, /news/epaper/<সংখ্যার দিন>/।

ডেটা শুধু news/issue/<দিন>.json (সংখ্যা) আর news/day/<খবরের দিন>.json (খবরের লেখা, তথ্যসূত্র); AI নয়।
নকশা: পিয়াসের সায় পাওয়া নমুনা সংস্করণ ৯ (https://claude.ai/artifact/G2uX4CK5BLPw2vUzG8h5Kj),
Fable-যাচাই ৩-এর ১৫ দফা মেনে (claude/dainik/BOARD.md): ছোট লেখায় গোলাপি নয়, রুল #b9a98a, ফোনে ১ কলাম,
৭০০px+ ২, ১১০০px+ ৩, তথ্যসূত্র ৪৪px, canonical = দিনের পাতা, ফন্ট নিজের সার্ভারে, নমুনা-লেখা থাকলে বিল্ড ব্যর্থ।
build_pages.build_all() ডাকে; একা চালালে: python3 scripts/news/epaper.py 2026-12-01  (ফাইল লেখে না, মাপ ছাপে)
"""
from __future__ import annotations

import re

import build_pages as bp

FORBIDDEN = ("[ক্রম]", "[প্রশ্নব্যাংক", "বসবে", "ঢাকা সংস্করণ", "পাতা ১", "লোরেম", "lorem")
BRIEF_FROM = 7          # ৮-১২ খবরে ৭ নম্বর থেকে "সংক্ষেপে"
MAX_ITEMS = 12

CSS = """
*{box-sizing:border-box}
html{background:#cfc6b3}
body{margin:0;font-family:'Anek Bangla','Noto Sans Bengali',sans-serif;color:#1d1f21;background:#cfc6b3}
a{color:#13294b}
.ep{max-width:1200px;margin:0 auto;background:#ece0c3;box-shadow:inset 0 0 36px rgba(120,84,30,.18);padding:16px 16px 28px;position:relative}
@media(min-width:700px){.ep{box-shadow:inset 0 0 120px rgba(120,84,30,.28),inset 0 0 26px rgba(120,84,30,.22);padding:28px 40px 36px 56px}}
.omr{position:absolute;left:0;top:28px;width:9px;height:200px;background:repeating-linear-gradient(#1b1b1b 0 8px,transparent 8px 34px);opacity:.8}
@media(min-width:700px){.omr{left:14px;width:20px;height:260px}}
.mh{display:flex;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1.4px solid rgba(200,50,106,.45)}
.lg{display:flex;flex-direction:column;align-items:center;text-decoration:none;flex:none;min-width:44px}
.lg img{height:48px;width:auto;display:block}
.lg span{font-size:13px;font-weight:500;color:#2f6b3a}
.np{flex:1;text-align:center}
.np h1{margin:0;font-weight:800;font-size:clamp(44px,9vw,118px);line-height:1.05;color:#13294b}
.np h1 span{color:#c8326a}
.np p{margin:0;font-size:15px;font-weight:500;color:#2f6b3a}
.ix{display:none}
@media(min-width:900px){.lg img{height:74px}.lg span{font-size:15px}.lg{width:180px}.ix{display:block;width:180px;background:#f4ead2;border:1.4px solid #c8326a;border-radius:8px;padding:10px 14px;font-size:15px;line-height:1.6;text-align:right}.ix b{color:#13294b}}
.dl{border-bottom:3px double #13294b;padding:8px 2px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 16px;font-size:15px;font-weight:600;color:#13294b}
.dl .m{font-weight:500;color:#4a4741;font-size:14px}
.cols{display:grid;grid-template-columns:minmax(0,1fr);gap:0 28px;margin-top:18px}
@media(min-width:700px){.cols{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.cols{grid-template-columns:repeat(3,minmax(0,1fr))}}
.st{border-top:1px solid #b9a98a;padding:14px 0 16px;display:flex;flex-direction:column;gap:8px;min-width:0}
.st.lead{grid-column:1/-1;border-top:0;padding-top:0}
.st.wide{grid-column:1/-1}
.kk{display:flex;align-items:center;gap:8px;margin:0;font-size:14px;font-weight:600;color:#13294b}
.no{display:inline-grid;place-items:center;min-width:24px;height:24px;border:1.4px solid #c8326a;border-radius:50%;font-size:13px;color:#13294b;flex:none}
.lead .no{background:#13294b;border-color:#13294b;color:#f8f5ee}
.hd{margin:0;font-weight:700;color:#13294b;line-height:1.25;font-size:22px}
.lead .hd{font-size:28px}
@media(min-width:700px){.lead .hd{font-size:44px;line-height:1.2}}
.bd{margin:0;font-size:16px;line-height:1.7}
@media(min-width:700px){.bd{text-align:justify}}
@media(min-width:700px){.lead .txt{columns:2;column-gap:24px;column-rule:1px solid #b9a98a}.lead .txt>*{break-inside:avoid}}
.dc{float:left;font-weight:800;font-size:52px;line-height:.95;padding:4px 6px 0 0;color:#c8326a}
.ex{border:1.4px solid #c8326a;background:#f1dcc9;padding:10px 12px;font-size:15px;line-height:1.6;border-radius:6px;margin:10px 0 0}
.ex b{color:#13294b}
table{width:100%;border-collapse:collapse;font-size:15px;margin-top:8px}
th,td{border-top:1px solid #b9a98a;padding:6px 4px;vertical-align:top;text-align:left}
th{color:#4a4741;font-weight:500;width:42%}
.src{margin:0;font-size:14px;color:#4a4741}
.src a{display:inline-block;min-height:44px;line-height:44px;margin-right:16px;text-decoration:underline}
.br{grid-column:1/-1;border-top:3px double #13294b;margin-top:6px;padding-top:10px}
.br h2,.bx h2{margin:0 0 6px;font-size:20px;color:#13294b}
.br ol{margin:0;padding-left:22px;display:grid;gap:4px}
@media(min-width:700px){.br ol{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px}}
.br li{font-size:16px;line-height:1.55}
.br li .src a{min-height:44px}
.side{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:18px}
@media(min-width:700px){.side{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1100px){.side{grid-template-columns:repeat(3,minmax(0,1fr))}}
.bx{background:#f4ead2;border:1.4px solid #c8326a;border-radius:10px;padding:12px 14px;min-width:0}
.bx ol{margin:0;padding-left:22px;font-size:16px;line-height:1.6}
.bx a{display:inline-block;min-height:44px;line-height:44px;text-decoration:underline}
.bx th a{display:inline;line-height:1.5}
.bx th{padding:10px 4px}
.q{margin:10px 0 4px;font-size:16px;line-height:1.55;font-weight:500}
.os{display:flex;flex-direction:column;gap:4px;font-size:15px}
.os span{display:flex;align-items:center;gap:8px}
.os i{font-style:normal;display:inline-grid;place-items:center;width:24px;height:24px;border:1.4px solid #c8326a;border-radius:50%;font-size:13px;flex:none}
.ans{margin:4px 0 0;font-size:14px;color:#13294b;font-weight:600}
.qs{margin:0;font-size:13px;color:#4a4741}
.act{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.act a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1.6px solid #13294b;border-radius:4px;background:#fffdf7;color:#13294b;font-weight:600;text-decoration:none}
.ft{border-top:1.4px solid rgba(200,50,106,.45);margin-top:18px;padding-top:8px;text-align:center;font-size:14px;color:#4a4741}
.ft b{color:#2f6b3a;font-weight:500}
@media print{
 @page{size:A4;margin:10mm}
 html,body{background:#fff}
 .ep{max-width:none;box-shadow:none;padding:0 0 0 9mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .omr{left:0;width:4mm;height:52mm}
 .np h1{font-size:46pt}.lg img{height:58px}
 .cols{display:block;columns:3;column-gap:6mm;column-rule:1px solid #b9a98a;margin-top:4mm}
 .st{display:block;break-inside:auto;padding:0 0 3mm;margin-bottom:3mm;border-top:0;border-bottom:1px solid #b9a98a}
 .st>*{margin-bottom:2mm}
 .st.lead,.st.wide,.br{column-span:all}
 .lead .txt{columns:2;column-gap:6mm}
 .hd{font-size:14pt}.lead .hd{font-size:24pt;line-height:1.15}
 .bd,.br li,.bx ol,.q{font-size:10pt;line-height:1.5}
 .dc{font-size:30pt}
 .ex,table,.os{font-size:9pt}
 .kk,.src,.qs,.ans{font-size:8.5pt}
 .src a,.bx a{min-height:0;line-height:1.4}
 th,td{padding:3px 4px}
 .side{display:block;columns:3;column-gap:6mm;margin-top:4mm}
 .bx{break-inside:avoid;margin-bottom:4mm}
 .ex,table,.bx,.q{break-inside:avoid}
 h2,.hd,.kk{break-after:avoid}
 .lead .no{background:none;color:#13294b}
 .act{display:none}
 .omr{opacity:.5}
}
"""

_B_CONS = re.compile(r"[অ-হৎড়-য়]")
_B_SIGN = set("ঁংঃ়ািীুূৃৄেৈোৌৗ‌‍")


def cluster(text: str) -> str:
    """প্রথম পুরো বাংলা অক্ষরগুচ্ছ (যুক্তাক্ষর + কার); শুরুতে বাংলা অক্ষর না হলে খালি (ড্রপ-ক্যাপ নয়)।"""
    if not text or not _B_CONS.match(text[0]):
        return ""
    i = 1
    while i < len(text):
        c = text[i]
        if c == "্" and i + 1 < len(text) and _B_CONS.match(text[i + 1]):
            i += 2
        elif c in _B_SIGN:
            i += 1
        else:
            break
    return text[:i]


def _drop(text: str) -> str:
    t = bp.fix(text)
    c = cluster(t)
    if not c:
        return bp.html.escape(t)
    return f'<span class="dc" aria-hidden="true">{bp.html.escape(c)}</span><span class="vh">{bp.html.escape(c)}</span>{bp.html.escape(t[len(c):])}'


def _sources(it: dict) -> str:
    s = "".join(f'<a href="{bp.esc(x["url"])}" rel="noopener nofollow" target="_blank">{bp.esc(x["name"])}</a>'
                for x in it.get("sources", []))
    return f'<p class="src">তথ্যসূত্র: {s}</p>'


def _facts(it: dict) -> str:
    rows = "".join(f'<tr><th scope="row">{bp.esc(f["label"])}</th><td>{bp.esc(f["value"])}</td></tr>' for f in it.get("facts", []))
    return f"<table><tbody>{rows}</tbody></table>" if rows else ""


def items_for(issue: dict, day: dict) -> list[dict]:
    """প্রধান খবর আগে (সংখ্যার ক্রমে), তারপর দিনের বাকিগুলো; সূত্র ছাড়া খবর নয়; সর্বোচ্চ ১২।"""
    pool = {x["id"]: x for x in [*day.get("top", []), *day.get("more", [])]}
    order = [t["id"] for t in issue.get("top", [])] + list(pool)
    out, seen = [], set()
    for i in order:
        it = pool.get(i)
        if it and i not in seen and it.get("sources"):
            seen.add(i)
            out.append(it)
    return out[:MAX_ITEMS]


def _story(n: int, it: dict, lead: bool, wide: bool) -> str:
    cls = "st lead" if lead else ("st wide" if wide else "st")
    tag = "h2" if lead else "h3"
    kick = bp.esc(it.get("section_bn") or "") + (f' · {bp.esc(it["category_bn"])}' if it.get("category_bn") else "")
    body = it.get("detail") if lead else (it.get("short") or it.get("detail") or "")
    txt = f'<p class="bd">{_drop(body) if lead else bp.esc(body)}</p>'
    ep = it.get("exam_point") or ""
    extra = (f'<p class="ex"><b>পরীক্ষার জন্য গুরুত্বপূর্ণ:</b> {bp.esc(ep)}</p>' if ep else "") + _facts(it)
    inner = f'<div class="txt">{txt}{extra}</div>' if lead else txt + extra
    return (f'<article class="{cls}" id="{bp.esc(it["id"])}"><p class="kk"><span class="no">{bp.bn(n)}</span>{"প্রধান খবর · " if lead else ""}{kick}</p>'
            f'<{tag} class="hd">{bp.esc(it["title"])}</{tag}>{inner}{_sources(it)}</article>\n')


def _brief(start: int, items: list[dict]) -> str:
    li = "".join(f'<li value="{start + k}"><b>{bp.esc(it["title"])}</b> — {bp.esc(it.get("short") or "")} {_sources(it)}</li>'
                 for k, it in enumerate(items))
    return f'<section class="br" aria-labelledby="br-h"><h2 id="br-h">সংক্ষেপে</h2><ol>{li}</ol></section>\n'


def _questions(issue: dict, root) -> str:
    out, n = [], 0
    for sub in issue.get("subjects", []):
        for q in sub.get("questions", []):
            got = bp._question(root, q)
            if not got or n >= 2:
                continue
            n += 1
            opts = "".join(f'<span><i aria-hidden="true">{bp.KEYS[i]}</i>{bp.esc(o)}</span>' for i, o in enumerate(got["o"]))
            out.append(f'<p class="q">{bp.bn(n)}. {bp.esc(got["q"])}</p><div class="os">{opts}</div>'
                       f'<p class="ans">উত্তর: {bp.KEYS[int(got["a"])]}</p>'
                       + (f'<p class="qs">{bp.esc(q.get("src") or "")}</p>' if q.get("src") else ""))
    if not out:
        return ""
    return '<section class="bx" aria-labelledby="q-h"><h2 id="q-h">আজকের ২ প্রশ্ন</h2>' + "".join(out) + "</section>\n"


def _jobs(issue: dict) -> str:
    jobs = (issue.get("jobs") or {})
    rows, seen = [], set()
    for j in [*jobs.get("new", []), *jobs.get("closing", [])]:
        if j["id"] in seen or len(rows) >= 4:
            continue
        seen.add(j["id"])
        end = f'শেষ: {bp._short(j["deadline"])}' if j.get("deadline") else ""
        rows.append(f'<tr><th scope="row"><a href="{bp.esc(j["href"])}">{bp.esc(j["org"])}</a></th>'
                    f'<td>{bp.bn(j.get("posts") or "")} পদ<br>{end}</td></tr>')
    if not rows:
        return ""
    return ('<section class="bx" aria-labelledby="j-h"><h2 id="j-h">চলমান নিয়োগ</h2><table><tbody>' + "".join(rows)
            + '</tbody></table><a href="/circular/">সব চাকরি →</a></section>\n')


def _glance(issue: dict) -> str:
    li = "".join(f'<li>{bp.esc(g["text"])}</li>' for g in issue.get("glance", []) if g.get("text"))
    return f'<section class="bx" aria-labelledby="g-h"><h2 id="g-h">এক নজরে</h2><ol>{li}</ol></section>\n' if li else ""


def issue_number(date: str, all_issues: list[str]) -> int:
    """সংখ্যা = প্রথম সংখ্যার দিন থেকে গোনা (ক্রমিক)।"""
    return sorted(all_issues).index(date) + 1


def render(issue: dict, day: dict, all_issues: list[str], root, pdf: bool = False) -> str:
    date, nd = issue["date"], issue.get("news_date") or issue["date"]
    items = items_for(issue, day)
    n_items = len(items)
    num = issue_number(date, all_issues)
    canon = bp.SITE + bp.day_path(nd)
    title = f"দৈনিক লিয়ানা ই-পেপার: {bp.dlabel(date)}"
    desc = f"দৈনিক লিয়ানার ছাপা-পত্রিকা রূপ, {bp.dlabel(date)}: {items[0]['title'] if items else ''}"
    head = f"""<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#13294b">
<title>{bp.esc(title)}</title>
<meta name="description" content="{bp.esc(desc)}">
<link rel="canonical" href="{canon}">
<link rel="icon" href="/img/logo/final-icon.svg" type="image/svg+xml">
{bp.FONT_HEAD}
<style>{CSS}.vh{{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}</style>
</head>
<body>
{bp.MARK}
<div class="ep">
<div class="omr" aria-hidden="true"></div>
<header class="mh">
<a class="lg" href="/"><img src="/img/logo/li-mark.svg" alt="" width="37" height="48"><span>লিয়ানা বুকস</span></a>
<div class="np"><h1><span>দৈনিক</span> লিয়ানা</h1><p>চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ</p></div>
<div class="ix"><b>বর্ষ ১ · সংখ্যা {bp.bn(num)}</b><br>মূল্য: বিনা মূল্যে<br>আজ {bp.bn(n_items)}টি খবর</div>
</header>
<div class="dl"><span>{bp.esc(bp.dlabel(date, True))}</span><span class="m">বর্ষ ১ · সংখ্যা {bp.bn(num)} · {bp.bn(n_items)}টি খবর</span><span class="m">lyannabooks.com/news</span></div>
"""
    body = []
    if not items:
        body.append('<p class="bd" style="margin-top:18px">এই সংখ্যায় প্রকাশযোগ্য খবর নেই।</p>\n')
    else:
        main = items[:BRIEF_FROM - 1] if n_items > BRIEF_FROM else items
        rest = items[len(main):]
        others = len(main) - 1
        body.append('<div class="cols">\n')
        for k, it in enumerate(main):
            wide = (k == len(main) - 1 and k > 0 and others % 3 == 1 and others > 1)
            body.append(_story(k + 1, it, k == 0, wide))
        if rest:
            body.append(_brief(len(main) + 1, rest))
        body.append("</div>\n")
    side = _glance(issue) + _jobs(issue) + _questions(issue, root)
    if side:
        body.append(f'<div class="side">{side}</div>\n')
    acts = f'<a href="{bp.day_path(nd)}">দিনের পাতায় ফিরুন</a>'
    if pdf:
        acts += f'<a href="/news/epaper/{date}/dainik-lyanna-{date}.pdf" download>PDF নামান</a>'
    body.append(f'<nav class="act" aria-label="ই-পেপার">{acts}</nav>\n')
    body.append('<footer class="ft">প্রকাশক: <b>লিয়ানা বুকস</b> · খবর আমাদের নিজের ভাষায়, প্রতিটির নিচে মূল তথ্যসূত্র</footer>\n</div>\n</body>\n</html>\n')
    out = head + "".join(body)
    bad = [w for w in FORBIDDEN if w in out]
    if bad:
        raise ValueError(f"ই-পেপারে নমুনা-লেখা রয়ে গেছে: {bad}")
    return out


if __name__ == "__main__":
    import sys
    from common import NEWS_DIR, read_json
    d = sys.argv[1]
    iss = read_json(NEWS_DIR / "issue" / f"{d}.json")
    day = read_json(NEWS_DIR / "day" / f"{iss.get('news_date') or d}.json")
    allx = [p.stem for p in (NEWS_DIR / "issue").glob("????-??-??.json")]
    print(len(render(iss, day, allx, NEWS_DIR.parent)), "বাইট")
