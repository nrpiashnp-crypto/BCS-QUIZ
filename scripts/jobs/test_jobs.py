"""নিয়োগ বিজ্ঞপ্তির বটের পরীক্ষা (ইন্টারনেট ছাড়া)।   python3 scripts/jobs/test_jobs.py"""
from __future__ import annotations

import datetime as dt
import shutil
import os
import sys
import tempfile
from pathlib import Path

os.environ["LYANNA_BEATS"] = "off"   # দ-১৩৭: পরীক্ষা আসল রিপোর্টার-খাতায় লেখে না

sys.path.insert(0, str(Path(__file__).resolve().parent))

import jbuild as build  # noqa: E402
import jobs_common as J  # noqa: E402
from jcollect import parse_links, parse_portal  # noqa: E402
from jverify import check, normalize  # noqa: E402

PORTAL = """<table><tr class="table-tr"><td class="table-td" data-column="id">১</td>
<td class="table-td" data-column="title"> ইউনিয়ন পরিষদে হিসাব সহকারী পদে জনবল নিয়োগ বিজ্ঞপ্তি </td>
<td class="table-td" data-column="files"><a href="https://x.oraclecloud15.com/a/b.pdf">pdf</a></td>
<td class="table-td" data-column="image"></td><td class="table-td" data-column="publish_date"><span>০৫-১১-২০২৬</span></td>
<td><a href="/pages/notices/abc-123">দেখুন</a></td></tr>
<tr class="table-tr"><td class="table-td" data-column="title"> কম্পিউটার অপারেটর পদে নিয়োগপত্র </td>
<td class="table-td" data-column="files"><a href="/f/c.pdf">pdf</a></td><td class="table-td" data-column="publish_date"><span>০৪-১১-২০২৬</span></td></tr></table>"""

GOOD = {"is_recruitment": True, "org": "জেলা প্রশাসকের কার্যালয়, জামালপুর", "published": "2026-11-04",
        "posts": [{"name": "মালী", "count": "01", "grade": 20}, {"name": "পরিচ্ছন্নতাকর্মী", "count": 16}],
        "apply_start": "2026-11-04T10:00", "apply_end": "2026-11-25T16:00", "age_ref_date": "2026-11-04",
        "age_min": 18, "age_max": "32", "age_relax": [{"who": "বীর মুক্তিযোদ্ধার সন্তান", "max": 32},
                                                      {"who": "প্রতিবন্ধী", "max": 34}],
        "edu_level": "jsc", "edu_line": "অষ্টম শ্রেণি পাস", "districts": "all", "fee": "৫৬ টাকা"}
TODAY = dt.date(2026, 11, 7)
fails = 0


def ok(cond, name):
    global fails
    print(("✓ " if cond else "✗ ") + name)
    fails += 0 if cond else 1


rows = parse_portal(PORTAL, "https://dpe.gov.bd/pages/notices")
ok(len(rows) == 2 and rows[0]["published"] == "2026-11-05" and rows[0]["doc"].endswith("b.pdf"), "নোটিশ-তালিকা পড়া")
ok(rows[0]["page"] == "https://dpe.gov.bd/pages/notices/abc-123", "নোটিশের পাতার পূর্ণ ঠিকানা")
ok(J.is_new_circular(rows[0]["title"]) and not J.is_new_circular(rows[1]["title"]), "নিয়োগপত্র বাদ, বিজ্ঞপ্তি রাখা")
ok(not J.is_new_circular("লিখিত পরীক্ষার ফলাফল — নিয়োগ বিজ্ঞপ্তি ২০২৬"), "ফলাফল বাদ")
ok(parse_links('<a href="/x/niyog.pdf">জনবল নিয়োগ বিজ্ঞপ্তি</a>', "https://a.gov.bd/p")[0]["doc"] == "https://a.gov.bd/x/niyog.pdf", "সাধারণ পাতার লিংক")
# পিএসসি (২০২৬-১১-১০): psc-exams তালিকায় ফাইলের ঘর "pdf"; শিরোনামের নিয়ম উৎসের নিজের ("want")
PSC = ('<tr><td data-column="title">৫১তম বিসিএস (বিশেষ) পরীক্ষা-২০২৬ এর বিজ্ঞপ্তি</td>'
       '<td data-column="pdf"><a href="https://o.example/bpsc/2026/9/c.pdf">ফাইল</a></td>'
       '<td data-column="publish_date">২৪-০৯-২০২৬</td></tr>')
pr = parse_portal(PSC, "https://bpsc.gov.bd/pages/psc-exams")
ok(len(pr) == 1 and pr[0]["doc"].endswith("c.pdf") and pr[0]["published"] == "2026-09-24", "পিএসসির পরীক্ষা-তালিকা (pdf ঘর)")
_src = {x["id"]: x for x in J.read_json(J.HERE / "sources.json")["sources"]}
import re as _re
_w = _re.compile(_src["bpsc-bcs"]["want"])
ok(_w.search(pr[0]["title"]) and not _w.search("৫১তম বিসিএস (বিশেষ) পরীক্ষা-২০২৬ এর লিখিত পরীক্ষার সিলেবাস।"), "বিসিএস বিজ্ঞপ্তি ধরা, সিলেবাস নয়")
ok(_re.search(_src["bpsc-ncad"]["want"], "বিজ্ঞপ্তির ক্রমিক নম্বর ৭৮- ৮২ (উচ্চতর)"), "নন-ক্যাডার চলমান বিজ্ঞপ্তি ধরা")
ok(not J.is_new_circular(pr[0]["title"]), "সাধারণ নিয়মে পিএসসির শিরোনাম ধরা পড়ত না (তাই আগে ০টা)")
ok(J.parse_bd_date("১৭-১০-২০২৬") == "2026-10-17" and J.parse_bd_date("31/02/2026") is None, "বাংলা তারিখ")

r = normalize(GOOD)
ok(r["age_max"] == 32 and r["posts"][0]["count"] == 1 and r["total_posts"] == 17, "সংখ্যা গোছানো, মোট পদ যোগ")
ok(check(r, {"apply_end": "2026-11-25", "age_max": 32, "total_posts": 17}, TODAY) == [], "দুই পাঠ মিললে পাস")
bad = check(r, {"apply_end": "2026-11-23", "age_max": 30, "total_posts": 17}, TODAY)
ok(any("শেষ তারিখ" in b for b in bad) and any("বয়সসীমা" in b for b in bad), "দুই পাঠ না মিললে আটকায়")
ok(any("দ্বিতীয় পাঠ" in b for b in check(r, None, TODAY)), "দ্বিতীয় পাঠ ছাড়া আটকায়")
ok(any("সময় শেষ" in b for b in check(r, {"apply_end": "2026-11-25"}, dt.date(2026, 12, 1))), "মেয়াদ শেষ ধরা")
tt = {"deadline": "2026-11-25T10:00:00.000Z", "posts": [{"count": 1}, {"count": 16}]}
ok(check(r, {"apply_end": "2026-11-25", "age_max": 32, "total_posts": 17}, TODAY, tt) == [], "টেলিটকের সঙ্গে মেলে")
tt2 = {"deadline": "2026-11-30T10:00:00.000Z", "posts": [{"count": 5}]}
ok(len(check(r, {"apply_end": "2026-11-25", "age_max": 32, "total_posts": 17}, TODAY, tt2)) == 2, "টেলিটকের সঙ্গে না মিললে আটকায়")
ok(any("অস্বাভাবিক" in b for b in check(normalize(dict(GOOD, age_max=320)), None, TODAY)), "অস্বাভাবিক বয়স")

c = dict(r, id="2026-11-04-abcdef")
ok(J.eligibility("1994-11-05", c)[0] == "yes", "৩১ বছর → আবেদন করা যায়")
ok(J.eligibility("1993-11-05", c)[0] == "yes", "৩২ বছর ১১ মাস → আবেদন করা যায় (রীতি)")
ok(J.eligibility("1992-01-01", c)[0] == "relax", "৩৪ → শুধু প্রতিবন্ধী")
ok(J.eligibility("1980-01-01", c)[0] == "no", "বয়স পেরিয়েছে")
ok(J.eligibility("2010-01-01", c)[0] == "no", "বয়স কম")
ok(J.age_on("2000-03-31", "2026-03-30") == (25, 11, 27), "বয়সের হিসাব")

# দৈনিক লিয়ানা দ-১১: পরীক্ষা, ফল ও প্রবেশপত্রের নোটিশ (শিরোনাম দেখে, AI নয়)
ok(J.notice_kind("৪৬তম বিসিএস লিখিত পরীক্ষার ফলাফল প্রকাশ") == "result", "নোটিশ: ফল")
ok(J.notice_kind("অফিস সহায়ক পদের প্রবেশপত্র ডাউনলোড") == "admit", "নোটিশ: প্রবেশপত্র")
ok(J.notice_kind("নন-ক্যাডার পদের মৌখিক পরীক্ষার সময়সূচি") == "schedule", "নোটিশ: সময়সূচি")
ok(J.notice_kind("কম্পিউটার অপারেটর পদে নিয়োগপত্র") is None, "নিয়োগপত্র নোটিশ নয়")
ok(J.notice_kind("হিসাব সহকারী পদে জনবল নিয়োগ বিজ্ঞপ্তি") is None, "নিয়োগ বিজ্ঞপ্তি নোটিশ নয়")
ok(J.notice_kind("কর্মচারীদের বদলি ও পদায়ন") is None, "বদলি নোটিশ নয়")
src = {"id": "dc-x", "org": "জেলা প্রশাসকের কার্যালয়"}
row = {"title": " অফিস সহায়ক পদের  লিখিত পরীক্ষার ফলাফল ", "doc": "https://x.gov.bd/r.pdf", "page": "https://x.gov.bd/n/1",
       "published": "2026-11-05"}
n = J.notice_record(row, src, TODAY)
ok(n and n["kind"] == "result" and n["title"] == "অফিস সহায়ক পদের লিখিত পরীক্ষার ফলাফল" and n["notice"].endswith("r.pdf")
   and n["id"].startswith("2026-11-05-") and n["org"] == src["org"] and n["added"] == "2026-11-07", "নোটিশ-রেকর্ডের ঘর")
ok(J.notice_record(dict(row), src, TODAY)["id"] == n["id"], "একই নোটিশ → একই আইডি")
ok(J.notice_record(dict(row, published="2026-10-01"), src, TODAY) is None, "১৪ দিনের পুরোনো নোটিশ বাদ")
ok(J.notice_record(dict(row, doc=None, page=None), src, TODAY) is None, "লিংক ছাড়া নোটিশ নয়")
rows = parse_portal(PORTAL, "https://x.gov.bd/")
ok([J.notice_kind(r["title"]) for r in rows] == [None, None], "পোর্টালের নমুনায় নোটিশ নেই")

tmp = Path(tempfile.mkdtemp())
try:
    build.CIRC_DIR, build.DATA_DIR = tmp / "circular", tmp / "circular" / "data"
    rec = dict(c, notice="https://x/b.pdf", page="https://x/", added="2026-11-07", quotes={"apply_end": "গোপন"}, sha="zz")
    old = dict(rec, id="2026-09-01-old000", apply_end="2026-10-01T16:00")
    ch = build.build_all([rec, old], today="2026-11-07")
    idx = (tmp / "circular/index.html").read_text(encoding="utf-8")
    det = (tmp / "circular/2026-11-04-abcdef/index.html").read_text(encoding="utf-8")
    pub = (tmp / "circular/data/2026-11-04-abcdef.json").read_text(encoding="utf-8")
    ok("মালী" in idx and "2026-09-01-old000" not in idx, "তালিকায় খোলা আছে, শেষ হওয়া নেই")
    ok("আবেদনের সময় শেষ" in (tmp / "circular/2026-09-01-old000/index.html").read_text(encoding="utf-8"), "শেষ হওয়ার পাতা থাকে")
    ok("গোপন" not in pub and "sha" not in pub and "গোপন" not in det, "পাবলিক ফাইলে হুবহু অংশ নেই")
    ok((tmp / "circular/data/archive/2026-10.json").exists(), "আর্কাইভ")
    ok("</script>" in idx and idx.count("<script>") >= 1 and 'data-c="' in idx, "জন্মতারিখের স্ক্রিপ্ট আর তথ্য")
    ok(build.build_all([rec, old], today="2026-11-07") == [], "দ্বিতীয়বার চালালে বদল নেই")
    ok(len(ch) >= 6, "ফাইল তৈরি")
finally:
    shutil.rmtree(tmp)

# দ-১২৪: ফেসবুকের নিয়োগ-সূত্র — শুধু নাম + গোনা, লেখা কখনো নয়; ২ গ্রুপের কম বাদ; out-ফাইল আগে
import fb_leads as FL  # noqa: E402
import json as _json  # noqa: E402
import sqlite3 as _sq  # noqa: E402
tmp = Path(tempfile.mkdtemp())
try:
    db = _sq.connect(tmp / "fb.db")
    db.executescript("""CREATE TABLE posts (post_id TEXT, group_slug TEXT, url TEXT, author TEXT, full_text TEXT,
      fetched_at TEXT, is_ad INTEGER, promo INTEGER, is_past_reference INTEGER, dup_of TEXT, topic TEXT);
      CREATE TABLE post_entities (post_id TEXT, kind TEXT, canonical TEXT, alias TEXT, src TEXT);
      CREATE TABLE gazetteer (kind TEXT, canonical TEXT, name TEXT, alias TEXT, source TEXT, approved INTEGER, added TEXT);""")
    rows = [("p1", "g1", 0, 0, 0, None, "circular"), ("p2", "g2", 0, 0, 0, None, "circular"),
            ("p3", "g3", 1, 0, 0, None, "circular"),           # বিজ্ঞাপন: গোনায় নয়
            ("p4", "g4", 0, 0, 1, None, "circular"),           # পুরোনো সাল: নয়
            ("p5", "g1", 0, 0, 0, None, "circular")]           # একা গ্রুপের প্রতিষ্ঠান
    for pid, g, ad, pr, past, dup, tp in rows:
        db.execute("INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                   (pid, g, "https://facebook.com/x/" + pid, "গোপন লেখক", "গোপন লেখা ০১৭১১", "2026-11-30T10:00:00", ad, pr, past, dup, tp))
    for pid, org in [("p1", "petrobangla"), ("p2", "petrobangla"), ("p3", "petrobangla"), ("p4", "petrobangla"), ("p5", "bcic")]:
        db.execute("INSERT INTO post_entities VALUES (?,?,?,?,?)", (pid, "org", org, org, "rule"))
    db.execute("INSERT INTO gazetteer VALUES ('org','petrobangla','পেট্রোবাংলা','petrobangla','tax',1,'')")
    db.commit(); db.close()
    src = tmp / "sources.json"
    src.write_text(_json.dumps({"sources": [{"org": "বাংলাদেশ সরকারি কর্ম কমিশন"}]}, ensure_ascii=False), encoding="utf-8")
    got = FL.leads(dt.date(2026, 11, 30), out_dir=tmp / "nai", db_path=tmp / "fb.db", sources=src)
    ok([(x["org"], x["groups"]) for x in got] == [("petrobangla", 2)], "fb.db: ২ গ্রুপের প্রতিষ্ঠান, বিজ্ঞাপন/পুরোনো/একা বাদ")
    ok(got and got[0]["org_name"] == "পেট্রোবাংলা" and not got[0]["in_sources"], "নাম gazetteer থেকে, উৎসে নেই")
    blob = _json.dumps(got, ensure_ascii=False)
    ok("গোপন" not in blob and "facebook" not in blob and "g1" not in blob, "সূত্রে লেখা, লেখক, গ্রুপ বা ফেসবুক-লিংক নেই")
    out = tmp / "out"; out.mkdir()
    (out / "2026-11-30.jsonl").write_text("\n".join(_json.dumps(r, ensure_ascii=False) for r in [
        {"org": "bpsc", "org_name": "বাংলাদেশ সরকারি কর্ম কমিশন", "kind": "circular", "groups": 3,
         "official_url": "https://bpsc.gov.bd/x", "text": "গোপন লেখা"},
        {"org": "x", "org_name": "এক্স", "kind": "circular", "groups": 5, "official_url": "https://facebook.com/x"},
        {"org": "old", "org_name": "পুরোনো", "kind": "circular", "groups": 9, "past_ref": True}]) + "\n", encoding="utf-8")
    got2 = FL.leads(dt.date(2026, 11, 30), out_dir=out, db_path=tmp / "fb.db", sources=src)
    ok([x["org"] for x in got2] == ["x", "bpsc"], "out-ফাইল আগে; পুরোনো বাদ; উৎসে নেইগুলো আগে")
    ok(got2[1]["in_sources"] and got2[1]["official_url"] == "https://bpsc.gov.bd/x" and got2[0]["official_url"] is None,
       "সরকারি লিংক থাকে, ফেসবুক-লিংক বাদ")
    ok("গোপন" not in _json.dumps(got2, ensure_ascii=False), "out-ফাইলের বাড়তি লেখা নেওয়া হয় না")
    rv = tmp / "review"
    ok(FL.to_review(got2, rv, "2026-11-30") == 2 and FL.to_review(got2, rv, "2026-11-30") == 0, "অনুমোদন-সারিতে একবারই")
    ok("গোপন" not in (rv / "niyog.jsonl").read_text(encoding="utf-8"), "সারিতেও লেখা নেই")
    ok(FL.leads(dt.date(2026, 11, 30), out_dir=tmp / "nai", db_path=tmp / "nai.db", sources=src) == [], "কিছু না থাকলে খালি")
finally:
    shutil.rmtree(tmp)

print(f"\n{'সব পাস' if not fails else f'{fails}টা ব্যর্থ'}")
sys.exit(1 if fails else 0)
