"""ইন্টারনেট বা Gemini ছাড়া পুরো ধারার পরীক্ষা:  python3 scripts/news/test_news.py"""
import datetime as dt
import json
import re
import sys
import subprocess
import tempfile
import os as _os
_os.environ["LYANNA_BEATS"] = "off"   # দ-১৩৭: পরীক্ষা আসল রিপোর্টার-খাতায় লেখে না

import unittest
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))

import build  # noqa: E402
import build_pages  # noqa: E402
import collect  # noqa: E402
import common  # noqa: E402
import pick  # noqa: E402
import run_daily  # noqa: E402
import quality  # noqa: E402
import verify  # noqa: E402
import archive  # noqa: E402
import picker  # noqa: E402
from verify import check_item, norm, numbers, shared_run  # noqa: E402

RSS = """<?xml version="1.0"?><rss><channel>
<item><title>{t}</title><link>{u}</link><description>{d}</description><pubDate>{p}</pubDate></item>
</channel></rss>"""
ATOM = """<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom title</title>
<link href="https://ex.org/a"/><updated>2026-11-04T05:00:00Z</updated><summary>s</summary></entry></feed>"""


class Verify(unittest.TestCase):
    def test_digits_and_scale(self):
        self.assertEqual(norm("২৮৭ কোটি"), "287 কোটি")
        self.assertIn(287.0, numbers("২৮৭ কোটি ডলার"))
        self.assertIn(399000.0, numbers("3,99,000"))

    def texts(self):
        return [{"domain": "a.com", "text": "Remittance stood at $2.87 billion in October, Bangladesh Bank said."},
                {"domain": "b.com", "text": "অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন বলে বাংলাদেশ ব্যাংক জানায়।"}]

    def item(self, **kw):
        it = {"title": "অক্টোবরে রেমিট্যান্স ২৮৭ কোটি ডলার", "short": "প্রবাসী আয় এল ২৮৭ কোটি ডলার।",
              "detail": "বাংলাদেশ ব্যাংকের হিসাবে গত মাসে দেশে প্রবাসী আয় এসেছে ২৮৭ কোটি ডলার।", "why_exam": "",
              "facts": [{"label": "অক্টোবরের রেমিট্যান্স", "value": "২৮৭ কোটি ডলার",
                         "evidence": [{"src": 0, "quote": "$2.87 billion in October"},
                                      {"src": 1, "quote": "২৮৭ কোটি ডলার পাঠিয়েছেন"}]}]}
        it.update(kw)
        return it

    def test_two_sources_pass(self):
        ok, why = check_item(self.item(), self.texts())
        self.assertTrue(ok, why)

    def test_invented_quote_fails(self):
        it = self.item()
        it["facts"][0]["evidence"][1]["quote"] = "২৯০ কোটি ডলার এসেছে"
        ok, why = check_item(it, self.texts())
        self.assertFalse(ok)

    def test_single_source_fact_dropped_not_fatal(self):
        it = self.item()
        it["facts"].append({"label": "গভর্নর", "value": "অজানা ব্যক্তি", "evidence": [{"src": 0, "quote": "Bangladesh Bank said"}]})
        ok, why = check_item(it, self.texts())
        self.assertTrue(ok, why)
        self.assertEqual(len(it["facts"]), 1)
        self.assertEqual(len(it["_dropped"]), 1)

    def test_dropped_name_in_text_fails(self):
        it = self.item(short="অজানা ব্যক্তি জানান, প্রবাসী আয় ২৮৭ কোটি ডলার।")
        it["facts"].append({"label": "কে", "value": "অজানা ব্যক্তি", "evidence": [{"src": 0, "quote": "Bangladesh Bank said"}]})
        self.assertFalse(check_item(it, self.texts())[0])

    def test_unverified_number_in_summary_fails(self):
        ok, why = check_item(self.item(short="প্রবাসী আয় বেড়েছে ১২ শতাংশ।"), self.texts())
        self.assertFalse(ok)
        self.assertTrue(any("১২" in w or "12" in w for w in why))

    def test_one_domain_fails(self):
        t = self.texts()
        t[1]["domain"] = "a.com"
        self.assertFalse(check_item(self.item(), t)[0])

    def test_trusted_single_source_passes(self):
        """বিশ্বস্ত পত্রিকা (প্রথম আলো) একাই — তথ্য সেই পাতায় হুবহু থাকলে চলে।"""
        t = [{"domain": "prothomalo.com", "text": "অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন বলে বাংলাদেশ ব্যাংক জানায়।"}]
        it = self.item()
        it["facts"][0]["evidence"] = [{"src": 0, "quote": "২৮৭ কোটি ডলার পাঠিয়েছেন"}]
        ok, why = check_item(it, t)
        self.assertTrue(ok, why)

    def test_trusted_single_source_invented_quote_fails(self):
        t = [{"domain": "ittefaq.com.bd", "text": "অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন।"}]
        it = self.item()
        it["facts"][0]["evidence"] = [{"src": 0, "quote": "২৯০ কোটি ডলার এসেছে"}]
        self.assertFalse(check_item(it, t)[0])

    def test_untrusted_single_source_fails(self):
        t = [{"domain": "a.com", "text": "অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন।"}]
        it = self.item()
        it["facts"][0]["evidence"] = [{"src": 0, "quote": "২৮৭ কোটি ডলার পাঠিয়েছেন"}]
        self.assertFalse(check_item(it, t)[0])

    def test_trusted_fact_in_multi_source(self):
        """দুই উৎসের ঘটনায় শুধু ডেইলি স্টারে থাকা তথ্যও টেকে, অচেনা এক উৎসের তথ্য নয়।"""
        t = self.texts()
        t[0]["domain"] = "thedailystar.net"
        it = self.item()
        it["facts"].append({"label": "সূত্র", "value": "বাংলাদেশ ব্যাংক", "evidence": [{"src": 0, "quote": "Bangladesh Bank said"}]})
        it["facts"].append({"label": "অন্য", "value": "প্রবাসী", "evidence": [{"src": 1, "quote": "প্রবাসীরা"}]})
        check_item(it, t)
        self.assertEqual([f["label"] for f in it["facts"]], ["অক্টোবরের রেমিট্যান্স", "সূত্র"])

    def test_politics_words_excluded(self):
        self.assertTrue(quality.excluded("দুই দলের পাল্টাপাল্টি কর্মসূচি"))
        self.assertTrue(quality.excluded("সারা দেশে হরতাল"))
        self.assertIsNone(quality.excluded("সংবিধান সংস্কার কমিশনের সুপারিশ জমা"))

    def test_copy_detected(self):
        src = "এক দুই তিন চার পাঁচ ছয় সাত আট নয়"
        self.assertTrue(shared_run("শুরু এক দুই তিন চার পাঁচ ছয় সাত আট", src))
        self.assertIsNone(shared_run("এক দুই তিন চার পাঁচ ছয় সাত ভিন্ন", src))


class RankAndTemplate(unittest.TestCase):
    """দ-১১৪ (২/১২): পদবি উৎসে না থাকলে তথ্য বাদ; "/"-ওয়ালা ছাঁচের ঘর-নাম বাদ বা আটকানো।"""

    def texts(self):
        return [{"domain": "a.com", "text": "State Minister for Foreign Affairs Shama Obaed spoke on water sharing."},
                {"domain": "prothomalo.com", "text": "পররাষ্ট্র প্রতিমন্ত্রী শামা ওবায়েদ পানির হিস্যা নিয়ে কথা বলেন।"}]

    def fact(self, label):
        return {"label": label, "value": "শামা ওবায়েদ",
                "evidence": [{"src": 0, "quote": "Shama Obaed spoke"}, {"src": 1, "quote": "শামা ওবায়েদ পানির"}]}

    def test_rank_in_source_kept(self):
        it = {"title": "পানির হিস্যা", "short": "", "detail": "", "facts": [self.fact("পররাষ্ট্র প্রতিমন্ত্রী")]}
        check_item(it, self.texts())
        self.assertEqual(len(it["facts"]), 1)

    def test_rank_not_in_source_dropped(self):
        it = {"title": "পানির হিস্যা", "short": "", "detail": "", "facts": [self.fact("পররাষ্ট্র উপদেষ্টা")]}
        check_item(it, self.texts())
        self.assertEqual(it["facts"], [])

    def test_plain_label_unaffected(self):
        it = {"title": "পানির হিস্যা", "short": "", "detail": "", "facts": [self.fact("বক্তা")]}
        check_item(it, self.texts())
        self.assertEqual(len(it["facts"]), 1)

    def test_template_label(self):
        import quality
        it = {"facts": [{"label": "ম্যাচ/চুক্তির সাল", "value": "১৯৯৬"}, {"label": "ক", "value": "১"},
                        {"label": "খ", "value": "২"}, {"label": "গ", "value": "৩"}]}
        quality.polish(it)
        self.assertEqual([f["label"] for f in it["facts"]], ["ক", "খ", "গ"])
        it2 = {"title": "ক", "short": "খ", "detail": "গ", "exam_point": "১৯৯৬ সালের চুক্তি।",
               "facts": [{"label": "ম্যাচ/চুক্তির সাল", "value": "১৯৯৬"}, {"label": "ক", "value": "১"}, {"label": "খ", "value": "২"}],
               "sources": [{"name": "ক", "url": "https://a.com/1"}, {"name": "খ", "url": "https://b.com/2"}]}
        quality.polish(it2)
        self.assertTrue(any("ছাঁচ" in x for x in quality.item_problems(it2)))


class Pages(unittest.TestCase):
    """/news/ স্থির পাতা: ডেটা-ফাইল থেকে HTML, ইন্টারনেট ছাড়া।"""

    @staticmethod
    def item(n, date, sec, title, score=9, src="https://x.com/a"):
        return {"id": f"{date}-{n:02d}", "title": title, "short": f"ছোট {n}", "detail": f"বিস্তারিত {n}", "why_exam": "কারণ",
                "category": "economy", "category_bn": "অর্থনীতি", "section": sec, "section_bn": common.SECTIONS[sec],
                "score": score, "facts": [{"label": "ঘর", "value": "মান"}], "sources": [{"name": "উৎস", "url": src}]}

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        nd = self.root / "news"
        (nd / "day").mkdir(parents=True)
        (nd / "month").mkdir()
        secs = common.SECTIONS
        d1 = {"date": "2026-11-04", "sections": secs, "top": [self.item(1, "2026-11-04", "bd", "প্রথম <script>alert(1)</script>")],
              "more": [self.item(2, "2026-11-04", "intl", "দ্বিতীয়", 7)]}
        d2 = {"date": "2026-11-05", "sections": secs, "top": [self.item(1, "2026-11-05", "gk", "তৃতীয়")], "more": []}
        for d in (d1, d2):
            (nd / "day" / f"{d['date']}.json").write_text(json.dumps(d), encoding="utf-8")
        (nd / "month" / "2026-11.json").write_text(json.dumps({"month": "2026-11", "items": [
            {"date": "2026-11-04", "id": "2026-11-04-01", "title": "প্রথম", "short": "ছোট", "section": "bd", "category": "economy", "score": 9}]}), encoding="utf-8")
        (nd / "index.json").write_text(json.dumps({"days": [{"date": "2026-11-05", "n": 1}, {"date": "2026-11-04", "n": 2}],
                                                   "latest": "2026-11-05"}), encoding="utf-8")
        self.nd = nd

    def tearDown(self):
        self.tmp.cleanup()

    def test_builds_all_pages_and_is_idempotent(self):
        ch = build_pages.build_all(self.nd)
        self.assertEqual(sorted(ch), ["news/2026/11/04/index.html", "news/2026/11/05/index.html",
                                      "news/2026/11/index.html", "news/index.html"])
        self.assertEqual(build_pages.build_all(self.nd), [])            # একই ডেটা → কোনো বদল নয়

    def test_day_page_content(self):
        build_pages.build_all(self.nd)
        h = (self.root / "news/2026/11/04/index.html").read_text(encoding="utf-8")
        self.assertIn("৪ নভেম্বর ২০২৬, বুধবার", h)
        self.assertIn('href="https://x.com/a"', h)                      # মূল লিংক
        self.assertIn("বাংলাদেশ (১)", h)
        self.assertIn("আন্তর্জাতিক (১)", h)
        self.assertNotIn("<script>alert", h)                             # শিরোনাম escape হয়
        self.assertIn("&lt;script&gt;", h)
        self.assertIn('href="/news/2026/11/05/"', h)                    # নতুন পাশের দিন
        self.assertIn('href="/news/2026/11/"', h)                       # মাসের লিংক
        self.assertNotIn("evidence", h)
        self.assertEqual(h.count("<script src"), 3)   # শুধু সাইটের app, account, omr (+ font_mode-এর ছোট ভেতরের অংশ)

    def test_landing_and_month(self):
        build_pages.build_all(self.nd)
        h = (self.root / "news/index.html").read_text(encoding="utf-8")
        self.assertIn("<b>৫ নভেম্বর ২০২৬</b>, বৃহস্পতিবার", h)          # সর্বশেষ দিন
        self.assertIn("<h1>আজকের গুরুত্বপূর্ণ সংবাদ</h1>", h)
        self.assertIn("পূর্বের গুরুত্বপূর্ণ সংবাদ", h)
        self.assertIn("২টি গুরুত্বপূর্ণ সংবাদ", h)
        self.assertNotIn("ঘটনা", h)
        self.assertIn('href="/news/2026/11/05/#2026-11-05-01"', h)
        self.assertIn('href="/news/2026/11/04/"', h)                    # আগের দিন
        self.assertTrue("শীঘ্রই" in h or "চলমান নিয়োগ বিজ্ঞপ্তি" in h)   # /circular/ না থাকলে লিংকহীন ঘর
        m = (self.root / "news/2026/11/index.html").read_text(encoding="utf-8")
        self.assertIn('href="/news/2026/11/04/#2026-11-04-01"', m)

    def test_no_dead_internal_links(self):
        build_pages.build_all(self.nd)
        for f in (self.root / "news").rglob("index.html"):
            for href in __import__("re").findall(r'href="(/news/[^"#]*)', f.read_text(encoding="utf-8")):
                self.assertTrue((self.root / href.strip("/") / "index.html").exists(), f"{f}: {href}")


class Feeds(unittest.TestCase):
    def test_rss_and_atom(self):
        r = collect.parse_feed(RSS.format(t="T", u="https://x.com/1", d="<b>d</b>",
                                          p="Wed, 04 Nov 2026 10:00:00 +0600").encode())
        self.assertEqual(r[0]["desc"], "d")
        a = collect.parse_feed(ATOM.encode())
        self.assertEqual(a[0]["url"], "https://ex.org/a")

    def test_rdf(self):
        x = ('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" '
             'xmlns:dc="http://purl.org/dc/elements/1.1/"><item><title>DW</title><link>https://dw.com/a</link>'
             '<dc:date>2026-11-04T05:00:00Z</dc:date></item></rdf:RDF>')
        r = collect.parse_feed(x.encode())
        self.assertEqual((r[0]["title"], r[0]["url"]), ("DW", "https://dw.com/a"))

    def test_news_sitemap(self):
        x = (b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
             b'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://a.com/x</loc><news:news>'
             b'<news:publication_date>2026-11-06T10:00:00+06:00</news:publication_date><news:title>T</news:title>'
             b'</news:news></url></urlset>')
        r = collect.parse_feed(x)
        self.assertEqual((r[0]["title"], r[0]["url"]), ("T", "https://a.com/x"))

    def test_plain_sitemap(self):
        """নিউ এজের ধাঁচ: news-ট্যাগ নেই, শুধু loc + lastmod; বিভাগের পাতা আর lastmod-হীন সারি বাদ।"""
        x = (b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
             b'<url><loc>https://n.net/post/europe/324779/duterte-pleads-not-guilty-at-icc</loc><lastmod>2026-11-30</lastmod></url>'
             b'<url><loc>https://n.net/post/country/324774/president-urges-national-unity-today</loc><lastmod>2026-11-29</lastmod></url>'
             b'<url><loc>https://n.net/national</loc><lastmod>2026-11-30</lastmod></url>'
             b'<url><loc>https://n.net/post/x/1/no-lastmod-here-at-all</loc></url></urlset>')
        r = collect.parse_feed(x)
        self.assertEqual([i["title"] for i in r],
                         ["Duterte pleads not guilty at icc", "President urges national unity today"])
        self.assertEqual(r[0]["time"].date().isoformat(), "2026-11-30")

    def test_domain(self):
        self.assertEqual(common.domain("https://bangla.thedailystar.net/x"), "thedailystar.net")
        self.assertEqual(common.domain("https://www.prothomalo.com/a"), "prothomalo.com")
        self.assertEqual(common.domain("https://cabinet.gov.bd/a"), "cabinet.gov.bd")


class Batch(unittest.TestCase):
    def test_two_events_one_call(self):
        calls = []

        def fake(prompt, models, **kw):
            calls.append(prompt)
            return {"items": [{"event": 2, "title": "খ", "category": "economy", "score": 7, "section": "bd"},
                              {"event": 1, "skip": True}]}
        g = lambda t: {"topic": t, "category": "law", "score": 5, "section": "intl"}
        txt = [{"name": "ক", "title": "t", "text": "x"}]
        with mock.patch.object(pick, "gemini_json", side_effect=fake):
            out = pick.write_batch([(g("এক"), txt), (g("দুই"), txt)])
        self.assertEqual(len(calls), 1)
        self.assertIsNone(out[0])
        self.assertEqual((out[1]["title"], out[1]["section"]), ("খ", "bd"))


class Models(unittest.TestCase):
    def test_resolve_and_parse(self):
        common._MODEL_NAMES = ["gemma-4-31b-it", "gemma-4-26b-a4b-it", "gemini-3.6-flash"]
        self.assertEqual(common.resolve(["gemini-3.6-flash", "gemma-4-31b*", "gemma-9*"], "k"),
                         ["gemini-3.6-flash", "gemma-4-31b-it"])
        common._MODEL_NAMES = None
        self.assertEqual(common._parse_json('```json\n{"a": 1}\n```'), {"a": 1})
        self.assertEqual(common._parse_json('এই নিন: {"a": 2} শেষ'), {"a": 2})
        self.assertNotIn("responseMimeType", list(common._configs("gemma-4-31b-it", {"temperature": 0.2,
                                                                                     "responseMimeType": "x"}))[0])


class Home(unittest.TestCase):
    def test_quota(self):
        mk = lambda sec, sc: {"section": sec, "score": sc, "sources": [1]}
        items = [mk("intl", 10), mk("intl", 9), mk("intl", 9), mk("intl", 8), mk("bd", 7), mk("bd", 6),
                 mk("gk", 5), mk("bd", 4), mk("bd", 3)]
        home = build.pick_home(build.order(items))
        secs = [x["section"] for x in home]
        self.assertEqual(len(home), 7)
        self.assertEqual((secs.count("bd"), secs.count("intl"), secs.count("gk")), (3, 3, 1))   # gk কম → intl দিয়ে পূরণ


class Discovery(unittest.TestCase):
    """ঠিকানা না চললে সাইটকেই জিজ্ঞেস: হোমপাতার RSS-লিংক, robots.txt, sitemap-index।"""
    P = "Wed, 04 Nov 2026 10:00:00 +0600"
    UNTIL = dt.datetime(2026, 11, 4, 22, 30, tzinfo=common.DHAKA)

    def _run(self, site, feed):
        def fake_get(url, **kw):
            if url in site:
                return site[url].encode()
            err = OSError("no")
            err.code = 404
            raise err
        with mock.patch.object(collect, "read_json", return_value={"feeds": [feed]}), \
             mock.patch.object(collect, "http_get", side_effect=fake_get):
            return collect.collect(self.UNTIL)

    def test_homepage_rss_link(self):
        site = {"https://paper.bd": '<html><head><link rel="alternate" type="application/rss+xml" href="/feeds/all.xml"></head></html>',
                "https://paper.bd/feeds/all.xml": RSS.format(t="খবর", u="https://paper.bd/n/1", d="d", p=self.P)}
        items, health = self._run(site, {"name": "পত্রিকা", "url": "https://paper.bd/rss", "lang": "bn", "kind": "news"})
        self.assertEqual([i["title"] for i in items], ["খবর"])
        self.assertTrue(health[0]["discovered"])
        self.assertEqual(health[0]["url"], "https://paper.bd/feeds/all.xml")

    def test_home_only_entry_and_robots_sitemap_index(self):
        idx = ('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://paper.bd/sm-other.xml</loc></sitemap>'
               '<sitemap><loc>https://paper.bd/sitemap-news.xml</loc></sitemap></sitemapindex>')
        news = ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">'
                '<url><loc>https://paper.bd/n/2</loc><news:news><news:publication_date>2026-11-04T10:00:00+06:00</news:publication_date>'
                '<news:title>সূচির খবর</news:title></news:news></url></urlset>')
        site = {"https://paper.bd/": "<html></html>", "https://paper.bd/robots.txt": "User-agent: *\nSitemap: https://paper.bd/sitemap.xml\n",
                "https://paper.bd/sitemap.xml": idx, "https://paper.bd/sitemap-news.xml": news}
        items, health = self._run(site, {"name": "পত্রিকা", "home": "https://paper.bd/", "lang": "bn", "kind": "news"})
        self.assertEqual([i["title"] for i in items], ["সূচির খবর"])
        self.assertTrue(health[0]["ok"])

    def test_blocked_site_reports_why_and_others_continue(self):
        blocked = {"name": "আটকানো", "url": "https://blocked.bd/rss", "lang": "bn", "kind": "news"}
        good = {"name": "ভালো", "url": "https://ok.bd/rss", "lang": "bn", "kind": "news"}

        def fake_get(url, **kw):
            if url.startswith("https://ok.bd/rss"):
                return RSS.format(t="ঠিক", u="https://ok.bd/1", d="d", p=self.P).encode()
            err = OSError("forbidden")
            err.code = 403
            raise err
        with mock.patch.object(collect, "read_json", return_value={"feeds": [blocked, good]}), \
             mock.patch.object(collect, "http_get", side_effect=fake_get):
            items, health = collect.collect(self.UNTIL)
        self.assertEqual([i["src"] for i in items], ["ভালো"])
        self.assertFalse(health[0]["ok"])
        self.assertIn("403", health[0]["error"])


class EndToEnd(unittest.TestCase):
    """নকল ফিড + নকল Gemini দিয়ে পুরো run_daily: যাচাই-পেরোনো খবর প্রকাশ, বানানো সংখ্যা আটকানো।"""

    def test_run(self):
        p = "Wed, 04 Nov 2026 10:00:00 +0600"
        pages = {
            "https://a.com/r": "<p>Remittance stood at $2.87 billion in October, Bangladesh Bank data showed on Sunday. "
                               "In September inflow was $2.76 billion.</p>",
            "https://b.com/r": "<p>অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন বলে বাংলাদেশ ব্যাংকের হালনাগাদ তথ্যে দেখা যায়। "
                               "সেপ্টেম্বরে এসেছিল ২৭৬ কোটি ডলার।</p>",
        }
        feeds = {"https://feed/a": RSS.format(t="Remittance $2.87b", u="https://a.com/r", d="d", p=p),
                 "https://feed/b": RSS.format(t="রেমিট্যান্স ২৮৭ কোটি", u="https://b.com/r", d="d", p=p)}
        for n in range(12):
            feeds[f"https://feed/x{n}"] = RSS.format(t=f"অপরাধের খবর {n}", u=f"https://x{n}.com/c", d="d", p=p)
        cfg = {"feeds": [{"name": u[-2:], "url": u, "lang": "bn", "kind": "news"} for u in feeds]}

        def fake_get(url, **kw):
            if url in feeds:
                return feeds[url].encode()
            if url in pages:
                return pages[url].encode()
            raise OSError("no")

        def fake_gemini(prompt, models, **kw):
            if "প্রুফ-রিডার" in prompt:
                return {"fixes": [{"wrong": "দাড়িয়েছে", "right": "দাঁড়িয়েছে"}]}
            if "শিরোনাম (JSON" in prompt:
                return {"groups": [{"items": [0, 1], "topic": "অক্টোবরের রেমিট্যান্স", "category": "economy",
                                    "score": 8, "section": "bd"}]}
            assert "[ঘটনা 1]" in prompt
            return {"items": [{"event": 1, "title": "অক্টোবরে রেমিট্যান্স ২৮৭ কোটি ডলার", "short": "গত মাসে প্রবাসী আয় ২৮৭ কোটি ডলার।",
                    "detail": "বাংলাদেশ ব্যাংকের হিসাবে অক্টোবরে প্রবাসী আয় দাড়িয়েছে ২৮৭ কোটি ডলারে। আগের মাসে ছিল ২৭৬ কোটি ডলার।",
                    "exam_point": "অক্টোবরে রেমিট্যান্স ২৮৭ কোটি ডলার, সেপ্টেম্বরে ২৭৬ কোটি। হিসাব বাংলাদেশ ব্যাংকের।",
                    "category": "economy", "score": 8, "section": "bd",
                    "facts": [{"label": "রেমিট্যান্স", "value": "২৮৭ কোটি ডলার",
                               "evidence": [{"src": 0, "quote": "$2.87 billion in October"},
                                            {"src": 1, "quote": "প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন"}]},
                              {"label": "সেপ্টেম্বরে", "value": "২৭৬ কোটি ডলার",
                               "evidence": [{"src": 0, "quote": "$2.76 billion"},
                                            {"src": 1, "quote": "সেপ্টেম্বরে এসেছিল ২৭৬ কোটি ডলার"}]},
                              {"label": "তথ্যের উৎস", "value": "বাংলাদেশ ব্যাংক",
                               "evidence": [{"src": 0, "quote": "Bangladesh Bank data"},
                                            {"src": 1, "quote": "বাংলাদেশ ব্যাংকের হালনাগাদ"}]}]}]}

        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            with mock.patch.object(collect, "read_json", return_value=cfg), \
                 mock.patch.object(collect, "http_get", side_effect=fake_get), \
                 mock.patch.object(common, "http_get", side_effect=fake_get), \
                 mock.patch.object(pick, "gemini_json", side_effect=fake_gemini), \
                 mock.patch.object(build, "NEWS_DIR", tmp), \
                 mock.patch.object(run_daily, "NEWS_DIR", tmp), \
                 mock.patch.object(run_daily, "build_pages") as bp, \
                 mock.patch.object(run_daily, "now_dhaka",
                                   return_value=dt.datetime(2026, 11, 4, 22, 30, tzinfo=common.DHAKA)), \
                 mock.patch.object(sys, "argv", ["x", "--summary", str(tmp / "s.md")]):
                self.assertEqual(run_daily.main(), 0)
            bp.assert_called_once_with(tmp)                         # প্রকাশের পরে /news/ পাতা বানানো হয়
            day = json.loads((tmp / "day/2026-11-04.json").read_text())
            self.assertEqual(len(day["top"]), 1)
            self.assertEqual(len(day["top"][0]["sources"]), 2)
            self.assertNotIn("evidence", json.dumps(day))          # উদ্ধৃতি পাবলিক ফাইলে নয়
            self.assertEqual(json.loads((tmp / "month/2026-11.json").read_text())["items"][0]["score"], 8)
            self.assertEqual(json.loads((tmp / "index.json").read_text())["latest"], "2026-11-04")
            self.assertIn("প্রকাশ: **1টা**", (tmp / "s.md").read_text())
            self.assertEqual(day["top"][0]["section_bn"], "বাংলাদেশ")
            self.assertIn("দাঁড়িয়েছে", day["top"][0]["detail"])        # বানান-ধাপ (AI) বসেছে
            self.assertEqual(len(day["top"][0]["facts"]), 3)
            self.assertEqual(day["qc"]["spell"], "dict+ai")
            self.assertEqual(quality.check_day(day), [])


class Rewrite(unittest.TestCase):
    """লেখায় নিষেধ করা কথা → একবার আবার লেখানো → পেরোলে প্রকাশ।"""

    def test_rewrite_path(self):
        texts = [{"domain": "a.com", "name": "a", "url": "https://a.com/1",
                  "text": "Parliament passed the Tax Act on Monday. It sets VAT at 15 percent. Finance minister Rahman placed it."},
                 {"domain": "b.com", "name": "b", "url": "https://b.com/1",
                  "text": "সংসদে কর আইন পাস হয়েছে। ভ্যাট হার ১৫ শতাংশ। বিলটি তোলেন অর্থমন্ত্রী রহমান।"}]
        ev = lambda a, b: [{"src": 0, "quote": a}, {"src": 1, "quote": b}]
        res = {"title": "সংসদে কর আইন পাস", "short": "নতুন কর আইন পাস।", "detail": "সংসদে কর আইন পাস হলো। ভ্যাট ১৫ শতাংশ।",
               "exam_point": "অর্থনীতি বিষয়ক প্রশ্নে আসার সুযোগ রয়েছে।", "category": "law", "score": 8, "section": "bd",
               "facts": [{"label": "আইন", "value": "কর আইন", "evidence": ev("Tax Act", "কর আইন পাস")},
                         {"label": "ভ্যাট", "value": "১৫ শতাংশ", "evidence": ev("VAT at 15 percent", "ভ্যাট হার ১৫ শতাংশ")},
                         {"label": "উত্থাপক", "value": "অর্থমন্ত্রী রহমান", "evidence": ev("minister Rahman", "অর্থমন্ত্রী রহমান")}]}
        res["sources"] = run_daily.sources_of(res, texts)
        ok, why = run_daily.finish(res, texts, set())
        self.assertFalse(ok)
        with mock.patch.object(pick, "gemini_json", return_value={"items": [{"event": 1, "title": "সংসদে কর আইন পাস",
                               "short": "নতুন কর আইন পাস হয়েছে।", "detail": "সংসদে কর আইন পাস হলো। ভ্যাট ১৫ শতাংশ। বিল তোলেন অর্থমন্ত্রী রহমান।",
                               "exam_point": "কর আইনে ভ্যাট ১৫ শতাংশ; বিল তোলেন অর্থমন্ত্রী রহমান।"}]}):
            new = pick.rewrite_batch([(res, why)])[0]
        ok, why = run_daily.finish(new, texts, set())
        self.assertTrue(ok, why)


class Quality(unittest.TestCase):
    """LY Sites-এর নির্দেশনা (২০২৬-১১-১০): পরীক্ষার জন্য গুরুত্বপূর্ণ, ছক, বানান, বাদের বিষয়।"""

    def good(self, **kw):
        it = {"id": "x", "title": "চেক ডিজঅনার মামলার নতুন এখতিয়ার", "short": "হাইকোর্টের আদেশ।", "detail": "বিস্তারিত।",
              "exam_point": "৫ লাখ টাকা পর্যন্ত চেক ডিজঅনারের মামলা ম্যাজিস্ট্রেট আদালতে।",
              "facts": [{"label": "সীমা", "value": "৫ লাখ টাকা"}, {"label": "আদালত", "value": "ম্যাজিস্ট্রেট আদালত"},
                        {"label": "আইন", "value": "নেগোশিয়েবল ইনস্ট্রুমেন্টস অ্যাক্ট"}],
              "sources": [{"name": "ক", "url": "https://a.com/1"}, {"name": "খ", "url": "https://b.com/2"}]}
        it.update(kw)
        return it

    def test_good_item_passes(self):
        self.assertEqual(quality.item_problems(self.good()), [])

    def test_banned_phrase(self):
        p = quality.item_problems(self.good(exam_point="আইন বিষয়ক প্রশ্নে আসার সুযোগ রয়েছে।"))
        self.assertTrue(any("নিষেধ" in x for x in p))
        self.assertTrue(any("নাম বা সংখ্যা নেই" in x for x in p))

    def test_table_rows(self):
        self.assertTrue(any("ছকে" in x for x in quality.item_problems(self.good(facts=[{"label": "a", "value": "১"}]))))

    def test_crime_excluded(self):
        p = quality.item_problems(self.good(title="এনভিডিয়া সিইও-কে নিয়ে অভ্যন্তরীণ তদন্ত"))
        self.assertTrue(any("বাদের বিষয়" in x for x in p))
        self.assertIsNone(quality.excluded("চেক ডিজঅনার মামলার বিচার ম্যাজিস্ট্রেট আদালতে"))
        self.assertIsNone(quality.excluded("পর্তুগালের তারকা রোনালদোর অবসর", "ভারতের অধিনায়ক"))

    def test_spelling_and_digits(self):
        it = self.good(detail="কোম্পানিটি অভ্যন্তরিণ নীতি বদলেছে; লিড ৩15 রান।")
        self.assertTrue(any("বানান" in x for x in quality.item_problems(it)))
        quality.polish(it)
        self.assertIn("অভ্যন্তরীণ", it["detail"])
        self.assertIn("৩১৫", it["detail"])
        self.assertEqual(quality.bn_digits("COP31 সম্মেলন (COP31) 2026"), "COP31 সম্মেলন (COP31) ২০২৬")
        self.assertEqual(quality.fix_spelling("পুরনো সূক্ষ্ম")[0], "পুরনো সূক্ষ্ম")      # ঠিক শব্দ বদলায় না

    def test_foreign_script_in_item(self):
        p = quality.item_problems(self.good(detail="জার্মান সংসদ বুндеসট্যাগ নতুন আইন পাস করেছে।"))
        self.assertTrue(any("লিপির" in x for x in p), p)

    def test_check_day(self):
        self.assertEqual(quality.check_day({"date": "2026-11-09", "top": [self.good()], "more": []}), [])
        self.assertTrue(quality.check_day({"date": "2026-11-09", "top": [], "more": []}))
        self.assertTrue(quality.check_day([]))


class Prune(unittest.TestCase):
    def test_drops_sentence_with_unverified_number(self):
        texts = [{"domain": "a.com", "text": "Hridoy made 242 not out."}, {"domain": "b.com", "text": "হৃদয় ২৪২ রানে অপরাজিত।"}]
        it = {"title": "হৃদয়ের অপরাজিত ২৪২", "short": "হৃদয় ২৪২ রান করেছেন।",
              "detail": "তাওহীদ হৃদয় অপরাজিত ২৪২ রান করেছেন। আগের রেকর্ড ছিল ২০১৮ সালের। এটা টেস্টে বাংলাদেশের নতুন রেকর্ড।",
              "exam_point": "হৃদয়ের ২৪২ রান।",
              "facts": [{"label": "রান", "value": "২৪২", "evidence": [{"src": 0, "quote": "242 not out"},
                                                                     {"src": 1, "quote": "২৪২ রানে অপরাজিত"}]}]}
        ok, why = verify.check_item(it, texts)
        self.assertFalse(ok)
        self.assertTrue(verify.prune(it, texts))
        ok, why = verify.check_item(it, texts)
        self.assertTrue(ok, why)
        self.assertNotIn("২০১৮", it["detail"])


class GeminiShapeTest(unittest.TestCase):
    """১৬ ও ১৯ নভেম্বর: Gemini {"groups": [...]} না দিয়ে সরাসরি [...] দিয়েছিল — সব হারিয়ে গিয়েছিল বা চালানো ভেঙেছিল।"""

    def test_rows_all_shapes(self):
        a = {"event": 1, "title": "x"}
        self.assertEqual(pick._rows({"items": [a]}, "items"), [a])
        self.assertEqual(pick._rows([a], "items"), [a])
        self.assertEqual(pick._rows([{"items": [a]}], "items"), [a])
        self.assertEqual(pick._rows(None, "items"), [])
        self.assertEqual(pick._rows({"items": "ভুল"}, "items"), [])

    def test_group_accepts_bare_list(self):
        items = [{"src": "a", "title": "t1", "desc": "", "url": "https://a.com/1"},
                 {"src": "b", "title": "t2", "desc": "", "url": "https://b.com/2"}]
        cat = next(iter(pick.CATEGORIES))
        with mock.patch.object(pick, "gemini_json", return_value=[{"items": [0, 1], "topic": "ঘটনা", "category": cat, "score": 8}]):
            g = pick.group(items)
        self.assertEqual(len(g), 1)
        self.assertEqual(len(g[0]["members"]), 2)


class ArchiveTest(unittest.TestCase):
    """পুরোনো দিন (১৯/১১): দিনের sitemap আর আর্কাইভ পাতা পড়া, বিশ্বস্ত তালিকা।"""

    def test_sitemap_with_news_title(self):
        raw = b"""<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://www.prothomalo.com/bangladesh/abc12345xy</loc>
        <news:news><news:publication_date>2026-01-15T10:00:00+06:00</news:publication_date><news:title>\xe0\xa6\x95</news:title></news:news>
        </url><url><loc>https://www.prothomalo.com/bangladesh/zzz99999qq</loc><lastmod>2026-01-15T12:00:00Z</lastmod></url></urlset>"""
        rows, kids = archive.parse_sitemap(raw)
        self.assertEqual(kids, [])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1]["title"], "")
        self.assertTrue(archive._same_day(rows[0]["time"], dt.date(2026, 1, 15)))
        self.assertFalse(archive._same_day("2026-01-14T23:00:00Z", dt.date(2026, 1, 15)))

    def test_archive_html_links(self):
        raw = ('<a href="/national/773311/বাজেট-ঘোষণা">জাতীয় সংসদে নতুন অর্থবছরের বাজেট ঘোষণা করা হলো</a>'
               '<a href="/about">আমাদের সম্পর্কে জানুন বিস্তারিত পাতায়</a>'
               '<a href="https://other.com/x/123456">অন্য সাইটের একটা লম্বা শিরোনাম এখানে</a>').encode()
        rows = archive.parse_archive_html(raw, "https://www.ittefaq.com.bd")
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]["url"].startswith("https://www.ittefaq.com.bd/national/773311/"))

    def test_skip_sections(self):
        self.assertFalse(archive._is_news("https://www.prothomalo.com/entertainment/abc12345"))
        self.assertTrue(archive._is_news("https://www.prothomalo.com/bangladesh/abc12345"))

    def test_trusted_new(self):
        for d in ("dhakatribune.com", "samakal.com", "bssnews.net", "bbc.com", "mof.gov.bd", "bb.org.bd"):
            self.assertTrue(quality.trusted(d), d)
        self.assertFalse(quality.trusted("banglatribune.com"))

    def test_source_tiers(self):
        """দ-১১৫: প্রতিটা ফিডে স্তর; "ক" মানেই trusted(), আর trusted() ডোমেইনের ফিড "ক" ছাড়া নয়।"""
        cfg = json.loads((Path(__file__).parent / "sources.json").read_text(encoding="utf-8"))
        for f in cfg["feeds"]:
            self.assertIn(f.get("tier"), ("ক", "খ", "গ"), f["name"])
            site = f.get("site") or common.domain(f.get("home") or f["url"])
            self.assertEqual(f["tier"] == "ক", quality.trusted(site), f"{f['name']} ({site})")
        for d in ("unb.com.bd", "tbsnews.net", "dw.com", "un.org", "nasa.gov", "aljazeera.com"):
            self.assertTrue(quality.trusted(d), d)

    def test_foreign_script_blocked(self):
        """২৭/১১-এর "বুндеসট্যাগ": বাংলা লেখায় রুশ/দেবনাগরী/কোরীয় অক্ষর আটকায়; é, ৳, ° চলে।"""
        self.assertEqual(quality.foreign_script("জার্মান সংসদ বুндеসট্যাগ"), ["н", "д", "е"])
        self.assertTrue(quality.foreign_script("বন্ধ됐다"))
        self.assertTrue(quality.foreign_script("भारत"))
        self.assertEqual(quality.foreign_script("Bundestag café ৳১০০ — ২০°সে. ‘উৎস’ ক্ষ্ম"), [])


class PickerTest(unittest.TestCase):
    """সাপ্তাহিক PDF-এর ঘটনা (২০/১১): দিনের তালিকা আর দলের সঙ্গে মেলানো।"""

    def test_events_for_window_and_mark(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            old = picker.OUT
            picker.OUT = Path(d)
            try:
                (Path(d) / "w.json").write_text(json.dumps({"events": [
                    {"date": "2026-03-10", "topic": "বিশ্বব্যাংকের ৫০ কোটি ডলার ঋণ অনুমোদন", "section": "bd", "kind": "event",
                     "keys": ["বিশ্বব্যাংক", "World Bank", "৫০ কোটি ডলার"]},
                    {"date": "2026-03-20", "topic": "অন্য সপ্তাহের ঘটনা", "section": "bd", "kind": "event", "keys": ["x"]},
                    {"date": None, "topic": "তারিখহীন সূচক", "section": "gk", "kind": "report", "keys": ["সূচক"]}]},
                    ensure_ascii=False), encoding="utf-8")
                evs = picker.events_for(dt.date(2026, 3, 11))
                self.assertEqual(len(evs), 1)
                self.assertTrue(evs[0]["topic"].startswith("বিশ্বব্যাংকের"))
                groups = [{"topic": "বিশ্বব্যাংক দিচ্ছে ৫০ কোটি ডলার", "score": 5, "members": [{"title": "World Bank approves $500m"}]},
                          {"topic": "অন্য খবর", "score": 6, "members": []}]
                n, missed = picker.mark_groups(groups, evs)
                self.assertEqual(n, 1)
                self.assertEqual(groups[0]["score"], 8)
                self.assertEqual(groups[1]["score"], 6)
                self.assertEqual(missed, [])
            finally:
                picker.OUT = old


class MasikTest(unittest.TestCase):
    """মাসিক লিয়ানা (দ-৪১): বিষয়-ম্যাপ, মাসের ফাইল, পাতা — AI ছাড়া, একই ডেটায় একই ফল।"""

    def _item(self, i, sec, cat, title="শিরোনাম", score=8):
        return {"id": f"2026-11-0{i}-01", "title": title, "short": "ছোট", "detail": "বিস্তারিত", "exam_point": "তথ্য",
                "section": sec, "section_bn": "বাংলাদেশ", "category": cat, "score": score, "facts": [], "sources": []}

    def test_subject_map(self):
        import subjects
        f = subjects.subject_of
        self.assertEqual(f({"section": "bd", "category": "economy"}), "economy")
        self.assertEqual(f({"section": "intl", "category": "index"}), "economy")
        self.assertEqual(f({"section": "gk", "category": "scitech"}), "science")
        self.assertEqual(f({"section": "intl", "category": "election"}), "international")
        self.assertEqual(f({"section": "gk", "category": "sports", "title": "আর্সেনাল শীর্ষে"}), "international")
        self.assertEqual(f({"section": "gk", "category": "award", "title": "বাংলাদেশের পুরস্কার"}), "bangladesh")
        self.assertEqual(f({"section": "bd", "category": "law"}), "bangladesh")
        self.assertEqual(f({"section": "bd", "category": "law", "subject": "bangla_english"}), "bangladesh")

    def test_build_and_page(self):
        import masik
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = root / "news"
            (nd / "day").mkdir(parents=True)
            (root / "circular" / "data").mkdir(parents=True)
            days = [("2026-11-01", [self._item(1, "bd", "law"), self._item(1, "gk", "index", score=9)]),
                    ("2026-11-02", [self._item(2, "intl", "election")]),
                    ("2026-10-31", [self._item(3, "bd", "economy")])]
            for d, items in days:
                for it in items:
                    it["id"] = it["id"].replace("2026-11-0", d[:8])
                common.write_json(nd / "day" / f"{d}.json", {"date": d, "top": items, "more": []})
            common.write_json(root / "circular" / "data" / "2026-11-05-abc.json", {"published": "2026-11-05", "total_posts": 12})
            common.write_json(root / "circular" / "data" / "2026-11-06-def.json", {"published": "2026-10-30", "total_posts": 5})
            self.assertEqual(masik.prev_month(dt.date(2026, 12, 1)), "2026-11")
            ch = masik.ensure(dt.date(2026, 12, 1), nd, root)
            self.assertEqual(ch, ["news/masik/2026-11.json"])
            self.assertEqual(masik.ensure(dt.date(2026, 12, 5), nd, root), [])        # একই ডেটা → বদল নেই, প্রকাশের তারিখ অটুট
            data = json.loads((nd / "masik" / "2026-11.json").read_text(encoding="utf-8"))
            self.assertEqual(data["published"], "2026-12-01")
            self.assertEqual(data["news_total"], 3)                                   # অক্টোবরের খবর বাদ
            self.assertEqual(data["jobs"], {"count": 1, "posts": 12})
            by = {s["key"]: len(s["news"]) for s in data["subjects"]}
            self.assertEqual(by, {"bangladesh": 1, "international": 1, "science": 0, "economy": 1, "bangla_english": 0})
            self.assertEqual(len(data["special"]), 1)
            self.assertTrue(data["subjects"][0]["news"][0]["href"].startswith("/news/2026/11/01/#"))
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-02", "n": 1}, {"date": "2026-11-01", "n": 2}], "latest": "2026-11-02"})
            changed = build_pages.build_all(nd, root)
            self.assertIn("news/masik/2026-11/index.html", changed)
            self.assertIn("news/masik/index.html", changed)
            page = (nd / "masik" / "2026-11" / "index.html").read_text(encoding="utf-8")
            self.assertIn("মাসিক লিয়ানা", page)
            self.assertIn('href="/subject/economics/"', page)
            self.assertNotIn("বিজ্ঞান ও প্রযুক্তি</b>", page)                         # খালি বিষয় লুকানো
            self.assertIn("/news/masik/2026-11/", (nd / "index.html").read_text(encoding="utf-8"))
            day = (nd / "2026" / "11" / "01" / "index.html").read_text(encoding="utf-8")
            self.assertNotIn(".mz{", day)                                             # মাসিকের CSS শুধু মাসিকের পাতায়
            self.assertNotIn(".pdf", page)                                            # PDF না থাকলে লিংক নয়
            # দ-৪১খ: PDF (আসল Chrome-এর বদলে নকল ছাপাখানা); JSON না বদলালে আবার নয়; masik.ensure pdf ঘর রাখে
            import masik_pdf
            calls = []

            def fake(html_text, out):
                calls.append(html_text)
                out.write_bytes(b"%PDF-1.4 " + b"x" * 3000)
                return True
            self.assertEqual(masik_pdf.ensure("2026-11", nd, renderer=fake), ["news/masik/2026-11.json", "news/masik/2026-11.pdf"])
            self.assertIn("পরীক্ষার জন্য গুরুত্বপূর্ণ", calls[0])
            self.assertIn("https://lyannabooks.com/news/2026/11/01/#", calls[0])
            self.assertEqual(masik_pdf.ensure("2026-11", nd, renderer=fake), [])
            self.assertEqual(masik.ensure(dt.date(2026, 12, 6), nd, root), [])
            self.assertEqual(len(calls), 1)
            pdf = json.loads((nd / "masik" / "2026-11.json").read_text(encoding="utf-8"))["pdf"]
            self.assertEqual(pdf["path"], "/news/masik/2026-11.pdf")
            self.assertEqual(masik_pdf.ensure("2026-10", nd, renderer=fake), [])          # মাসের ফাইল নেই
            build_pages.build_all(nd, root)
            page = (nd / "masik" / "2026-11" / "index.html").read_text(encoding="utf-8")
            self.assertIn('href="/news/masik/2026-11.pdf" download', page)
            # দ-৪২: সব শেষ হওয়া মাস, শেষ হওয়া ত্রৈমাসিক/বছর; চলতি মাস-ত্রৈমাসিক নয়; তাকের পাতা
            ch = masik.ensure_all(dt.date(2027, 1, 2), nd, root)
            self.assertEqual(ch, ["news/masik/2026-10.json", "news/troimasik/2026-q4.json", "news/batsorik/2026.json"])
            self.assertEqual(masik.ensure_all(dt.date(2027, 1, 3), nd, root), [])
            self.assertEqual(json.loads((nd / "masik" / "2026-11.json").read_text(encoding="utf-8"))["pdf"]["path"], "/news/masik/2026-11.pdf")
            self.assertEqual(masik.ensure_all(dt.date(2026, 12, 2), nd, root), [])     # ডিসেম্বরে q4 অসম্পূর্ণ
            q = json.loads((nd / "troimasik" / "2026-q4.json").read_text(encoding="utf-8"))
            self.assertEqual((q["kind"], q["news_total"], q["subjects"][0]["total"]), ("troimasik", 4, 1))
            self.assertEqual(masik.period_months("troimasik", "2026-q3"), ["2026-07", "2026-08", "2026-09"])
            changed = build_pages.build_all(nd, root)
            self.assertIn("news/troimasik/2026-q4/index.html", changed)
            self.assertIn("news/batsorik/2026/index.html", changed)
            tak = (nd / "tak" / "index.html").read_text(encoding="utf-8")
            for u in ("/news/troimasik/2026-q4/", "/news/batsorik/2026/", "/news/masik/2026-10/"):
                self.assertIn(u, tak)
            self.assertIn("অক্টোবর-ডিসেম্বর ২০২৬", (nd / "troimasik" / "2026-q4" / "index.html").read_text(encoding="utf-8"))


class SubjectTagTest(unittest.TestCase):
    """দ-২১: লেখার একই AI-ডাকে বিষয়-চিহ্ন; ভুল বা না দিলে স্ক্রিপ্টের ম্যাপ; দিনের আর মাসের ফাইলে subject ঘর।"""

    def test_fix_and_public(self):
        g = {"category": "economy", "score": 7, "section": "bd"}
        self.assertEqual(pick._fix({"category": "scitech", "section": "gk", "subject": "economy"}, g)["subject"], "economy")
        self.assertEqual(pick._fix({"category": "scitech", "section": "gk", "subject": "bangla_english"}, g)["subject"], "science")
        self.assertEqual(pick._fix({"category": "law", "section": "intl"}, g)["subject"], "international")
        it = {"title": "ক", "short": "খ", "detail": "গ", "category": "law", "section": "bd", "score": 8, "sources": [], "subject": "international"}
        self.assertEqual(build.public_item(it, 1, "2026-11-29")["subject"], "international")
        it.pop("subject")
        self.assertEqual(build.public_item(it, 1, "2026-11-29")["subject"], "bangladesh")
        self.assertIn('"subject":"bangladesh|international|science|economy"', pick.WRITE_PROMPT)


class IssueTest(unittest.TestCase):
    """দৈনিক লিয়ানার সংখ্যা (দ-১২): এক নজরে ছাঁচে, নিয়োগ-নোটিশ গোনা, ভাঙা লিংকে শুধু সেই ভাগ বাদ — AI নয়।"""

    def _setup(self, root: Path):
        nd = root / "news"
        items = [{"id": f"2026-11-26-0{i}", "title": t, "section": s, "category": c, "score": sc, "short": "ছোট", "detail": "বিস্তারিত", "section_bn": "বাংলাদেশ"}
                 for i, (t, s, c, sc) in enumerate([("বাজেট ঘোষণা", "bd", "economy", 9), ("জাতিসংঘের সভা", "intl", "organization", 7),
                                                     ("নতুন উপগ্রহ", "gk", "scitech", 8), ("সংসদে আইন", "bd", "law", 6)], 1)]
        common.write_json(nd / "day" / "2026-11-26.json", {"date": "2026-11-26", "top": items[:3], "more": items[3:]})
        cd = root / "circular" / "data"

        def circ(cid, added, end, posts, notice="https://x.teletalk.com.bd/n.pdf", page=True):
            common.write_json(cd / f"{cid}.json", {"id": cid, "org": "প্রতিষ্ঠান " + cid[-1], "posts": [{"name": "অফিস সহায়ক", "count": 2}, {"name": "চালক", "count": 1}],
                                                   "total_posts": posts, "added": added, "apply_end": end, "notice": notice})
            if page:
                (root / "circular" / cid).mkdir(parents=True, exist_ok=True)
                (root / "circular" / cid / "index.html").write_text("x", encoding="utf-8")
        circ("2026-11-25-a", "2026-11-26", "2026-12-20T17:00", 40)
        circ("2026-11-25-b", "2026-11-26", "2026-11-29T17:00", 12)            # নতুনও, শেষও ৩ দিনে
        circ("2026-11-01-c", "2026-11-02", "2026-11-28T17:00", 5)
        circ("2026-11-01-d", "2026-11-02", "2026-11-20T17:00", 5)             # মেয়াদ শেষ
        circ("2026-11-25-e", "2026-11-26", "2026-12-20T17:00", 99, notice="")  # মূল নোটিশ নেই → বাদ
        common.write_json(cd / "open.json", {"updated": "2026-11-26", "circulars": []})
        common.write_json(cd / "notices" / "2026-11-26-n1.json", {"id": "2026-11-26-n1", "org": "জেলা প্রশাসকের কার্যালয়", "title": "লিখিত পরীক্ষার ফল",
                                                                 "kind": "result", "date": "2026-11-26", "notice": "https://dc.gov.bd/r.pdf", "added": "2026-11-26"})
        common.write_json(cd / "notices" / "2026-11-25-n2.json", {"id": "2026-11-25-n2", "org": "বাংলাদেশ সরকারি কর্ম কমিশন (পাবলিক সার্ভিস কমিশন)",
                                                                 "title": "৪৯তম বিসিএসের প্রবেশপত্র", "kind": "admit", "date": "2026-11-25",
                                                                 "notice": "https://bpsc.gov.bd/a.pdf", "added": "2026-11-26"})
        common.write_json(cd / "notices" / "2026-10-01-n3.json", {"id": "2026-10-01-n3", "org": "পুরোনো", "title": "পুরোনো ফল", "kind": "result",
                                                                 "date": "2026-10-01", "notice": "https://o.gov.bd/r.pdf", "added": "2026-10-02"})
        return nd

    def test_build(self):
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            d = issue.build("2026-11-27", nd, root, generated_at="t")
            self.assertEqual((d["news_date"], d["template"], d["weekday"], d["method"]), ("2026-11-26", "daily", 5, "script"))
            self.assertEqual([x["id"] for x in d["top"]], ["2026-11-26-01", "2026-11-26-03", "2026-11-26-02"])
            self.assertEqual([x["id"] for x in d["jobs"]["new"]], ["2026-11-25-a", "2026-11-25-b"])
            self.assertEqual([x["id"] for x in d["jobs"]["closing"]], ["2026-11-01-c", "2026-11-25-b"])
            self.assertEqual(d["jobs"]["new_posts"], 52)
            self.assertEqual(d["jobs"]["new"][0]["post"], "অফিস সহায়ক + আরও ১টা পদ")
            self.assertEqual([n["id"] for n in d["notices"]], ["2026-11-25-n2", "2026-11-26-n1"])   # পিএসসি আগে, পুরোনোটা বাদ
            self.assertEqual([g["kind"] for g in d["glance"]], ["jobs_new", "jobs_closing", "notice"])
            self.assertEqual(d["glance"][0]["text"], "২টা নতুন বিজ্ঞপ্তি, মোট পদ ৫২")
            by = {s["key"]: [n["id"] for n in s["news"]] for s in d["subjects"]}
            self.assertEqual(by, {"bangladesh": ["2026-11-26-04"], "international": ["2026-11-26-02"], "science": ["2026-11-26-03"],
                                  "economy": ["2026-11-26-01"], "bangla_english": []})
            self.assertEqual(d["counts"], {"news": 4, "jobs_new": 2, "posts_new": 52, "closing": 2, "notices": 2, "questions": 0})
            self.assertEqual((d["skipped"], d["checks"]), ([], []))
            self.assertNotIn("week", d)

    def test_broken_link_and_weekend(self):
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            (root / "circular" / "2026-11-25-a" / "index.html").rename(root / "circular" / "2026-11-25-a" / "old.html")
            d = issue.build("2026-11-27", nd, root, generated_at="t")
            self.assertEqual([x["id"] for x in d["jobs"]["new"]], ["2026-11-25-b"])                 # পাতা নেই → সেই সারি বাদ
            (nd / "day" / "2026-11-26.json").rename(nd / "day" / "2026-11-26.bak")
            common.write_json(nd / "day" / "2026-11-27.json", {"date": "2026-11-27", "top": [{"id": "2026-11-27-01", "title": "শুক্রবারের খবর", "section": "bd", "score": 5}], "more": []})
            w = issue.build("2026-11-28", nd, root, generated_at="t")                                 # শনিবার
            self.assertEqual(w["template"], "weekend")
            self.assertEqual([x["id"] for x in w["week"]["top"]], ["2026-11-27-01"])
            self.assertIsNone(issue.build("2026-11-10", nd, root))                                   # কিছুই নেই → সংখ্যা নয়

    def test_glance_news_only_and_ensure(self):
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = root / "news"
            common.write_json(nd / "day" / "2026-11-26.json", {"date": "2026-11-26", "top": [{"id": "2026-11-26-01", "title": "একটাই খবর", "section": "bd", "score": 8}], "more": []})
            d = issue.build("2026-11-27", nd, root, generated_at="t")
            self.assertEqual(d["glance"], [{"kind": "news", "text": "গতকালের প্রধান খবর: একটাই খবর", "go": "খবর", "href": "/news/2026/11/26/#2026-11-26-01"}])
            self.assertEqual({s["part"] for s in d["skipped"]}, {"jobs", "notices"})
            self.assertEqual(issue.ensure(dt.date(2026, 11, 27), nd, root), ["news/issue/2026-11-27.json", "news/issue/index.json", "news/issue/used.json"])
            self.assertEqual(issue.ensure(dt.date(2026, 11, 27), nd, root), [])                       # একই ডেটা → বদল নেই
            self.assertEqual(json.loads((nd / "issue" / "index.json").read_text(encoding="utf-8")), {"latest": "2026-11-27", "issues": ["2026-11-27"]})

    def test_questions(self):
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            q = lambda n, s="৪১তম বিসিএস", e="ব্যাখ্যা", a=0: {"q": f"প্রশ্ন {n}", "o": ["ক", "খ", "গ", "ঘ"], "a": a, "e": e, "s": s, "t": "b"}
            for bank, tps in {"economics": [("econ-budget", "বাজেট ও কর"), ("econ-bank", "ব্যাংক ব্যবস্থা")], "bangladesh": [("bda-law", "সংসদ ও আইন")],
                              "international": [("intl-un", "জাতিসংঘ")], "science": [("sci-space", "উপগ্রহ ও মহাকাশ")],
                              "bangla": [("bn-x", "ব্যাকরণ")], "english": [("en-x", "Grammar")]}.items():
                common.write_json(root / "subject" / "idx" / f"{bank}.json", {"id": bank, "t": [{"id": t, "name": nm, "b": 3, "x": 0} for t, nm in tps]})
                for t, _ in tps:
                    common.write_json(root / "subject" / "data" / "t" / t / "b1.json", [q(1), q(2), q(3, s=""), q(4, e=""), q(5, a=9), q(6)])
                    common.write_json(root / "subject" / "data" / "t" / t / "l1.json", [q(7)])           # l = লিয়ানার নিজের, পরীক্ষার নয় → বাদ
            d = issue.build("2026-11-27", nd, root, generated_at="t")
            by = {x["key"]: x["questions"] for x in d["subjects"]}
            self.assertTrue(all(len(v) == 2 for v in by.values()))
            self.assertTrue(all(x["ref"]["s"] == "b1" and x["ref"]["i"] in (0, 1, 5) and x["src"] == "৪১তম বিসিএস" for v in by.values() for x in v))
            self.assertEqual({x["ref"]["t"] for x in by["economy"]}, {"econ-budget"})                     # "বাজেট" খবরে মিলেছে
            self.assertEqual(d["counts"]["questions"], 10)
            self.assertEqual(issue.build("2026-11-27", nd, root, generated_at="t")["subjects"], d["subjects"])   # একই দিন → একই প্রশ্ন
            issue.ensure(dt.date(2026, 11, 27), nd, root)
            used = json.loads((nd / "issue" / "used.json").read_text(encoding="utf-8"))
            self.assertEqual(len(used), 10)
            nxt = issue.build("2026-11-28", nd, root, generated_at="t")                              # ৯০ দিনে একই প্রশ্ন নয়
            again = {issue.qbank.ref_key(x["ref"]) for s in nxt["subjects"] for x in s["questions"]}
            self.assertFalse(again & {k for k, v in used.items() if v == "2026-11-27"} - {k for k in used if k.startswith(("bn-", "en-"))})

    def test_issue_page(self):
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-26", "n": 4}], "latest": "2026-11-26"})
            issue.ensure(dt.date(2026, 11, 27), nd, root)
            changed = build_pages.build_all(nd, root)
            self.assertIn("news/sonkhya/2026-11-27/index.html", changed)
            page = (nd / "sonkhya" / "2026-11-27" / "index.html").read_text(encoding="utf-8")
            self.assertIn("দৈনিক লিয়ানা", page)
            self.assertIn("২৬ নভেম্বর-এর খবর", page)
            self.assertIn('id="niyog"', page)
            self.assertIn("শেষ হচ্ছে, আর ২ দিন", page)                                 # ২৯/১১ শেষ, সংখ্যা ২৭/১১
            self.assertIn('href="https://bpsc.gov.bd/a.pdf"', page)                      # নোটিশে মূল লিংক
            self.assertIn('href="/news/2026/11/26/#2026-11-26-01"', page)
            self.assertNotIn("বিজ্ঞাপন", page)
            landing = (nd / "index.html").read_text(encoding="utf-8")
            self.assertIn("চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ", landing)                  # /news/ = সর্বশেষ সংখ্যা
            # দ-১২৮: বড় মাস্টহেড (h1, লিংক নয়, তারিখ = সংখ্যার), প্রধান খবর এক নজরের আগে, প্রথম দুই বাক্সে ছোঁয়া ≤৮
            self.assertIn('<header class="dz"><h1>দৈনিক লিয়ানা</h1><p>চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ · ২৭ নভেম্বর ২০২৬</p>', landing)
            self.assertNotIn('<h1><a', landing)
            body = landing[landing.index('<div class="dg">'):]
            if "এক নজরে" in body and "প্রধান খবর" in body:
                self.assertLess(body.index("প্রধান খবর"), body.index("এক নজরে"))
            first = body.split('<div class="r">')[0].split("বিষয় ধরে")[0]
            self.assertLessEqual(first.count('class="rw"'), 8)
            self.assertNotIn("সকাল ৭টা</small>", landing)
            # দ-১১১: আজকের (২৭/১১) দিন চলছে (`partial`) — /news/ তবুও দৈনিক লিয়ানা; দিনের পাতায় হালনাগাদ সময়
            d26 = json.loads((nd / "day" / "2026-11-26.json").read_text(encoding="utf-8"))
            d27 = json.loads(json.dumps(d26).replace("2026-11-26", "2026-11-27"))
            d27.update(partial=True, updated="2026-11-27T15:00+06:00")
            common.write_json(nd / "day" / "2026-11-27.json", d27)
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-27", "n": 4}, {"date": "2026-11-26", "n": 4}],
                                                  "latest": "2026-11-27"})
            build_pages.build_all(nd, root)
            self.assertIn("চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ", (nd / "index.html").read_text(encoding="utf-8"))
            p27 = (nd / "2026" / "11" / "27" / "index.html").read_text(encoding="utf-8")
            self.assertIn('<p class="sub upd">হালনাগাদ: ২৭ নভেম্বর, রাত ১০টা</p>', p27)   # দ-১২৯: খেপের সময়, "চলছে" নয়
            self.assertNotIn("চলছে", p27)
            land = (nd / "index.html").read_text(encoding="utf-8")
            if "সর্বশেষ" in land:                                                   # দ-১২৯: সর্বশেষ ফালি — একটা লিংক, আজকের পাতায়
                self.assertIn('<a class="sl m" href="/news/2026/11/27/"><b>সর্বশেষ</b>', land)
                self.assertIn("হালনাগাদ: ২৭ নভেম্বর, রাত ১০টা", land)
            self.assertIn("দিনে ৩ বার হালনাগাদ", land)
            self.assertNotIn("হালনাগাদ", (nd / "2026" / "11" / "26" / "index.html").read_text(encoding="utf-8"))   # বন্ধ দিনে নয়
            d27.pop("partial")
            common.write_json(nd / "day" / "2026-11-27.json", d27)
            build_pages.build_all(nd, root)
            self.assertNotIn("চলছে", (nd / "2026" / "11" / "27" / "index.html").read_text(encoding="utf-8"))
            self.assertNotIn("চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ", (nd / "index.html").read_text(encoding="utf-8"))  # বন্ধ ২৭/১১-এর সংখ্যা এখনো নেই → আগের মতো
            (nd / "issue" / "2026-11-27.json").rename(nd / "issue" / "x.bak")
            build_pages.build_all(nd, root)
            self.assertNotIn("চাকরিপ্রার্থীদের দৈনিক সারসংক্ষেপ", (nd / "index.html").read_text(encoding="utf-8"))   # সংখ্যা নেই → আগের মতো
            self.assertNotIn(".bx{", (nd / "2026" / "11" / "26" / "index.html").read_text(encoding="utf-8"))   # নিজের CSS শুধু নিজের পাতায়

    def test_latest_strip_and_slot(self):
        """দ-১২৯: সর্বশেষ ফালি — প্রধান খবর বাদ, ২-এর কম হলে নেই, পুরোনো দিনে নেই; খেপের সময়ের লেখা।"""
        L = build_pages.slot_label
        self.assertEqual(L("2026-11-30T05:10+06:00"), "৩০ নভেম্বর, সকাল ৬টা")
        self.assertEqual(L("2026-11-30T06:00+06:00"), "৩০ নভেম্বর, সকাল ৬টা")
        self.assertEqual(L("2026-11-30T13:40+06:00"), "৩০ নভেম্বর, দুপুর ২টা")
        self.assertEqual(L("2026-11-30T21:59+06:00"), "৩০ নভেম্বর, রাত ১০টা")
        self.assertEqual(L("2026-11-30T23:30+06:00"), "১ ডিসেম্বর, সকাল ৬টা")
        self.assertEqual(L(""), "")
        data = {"news_date": "2026-11-29", "top": [{"title": "ক"}]}
        it = lambda t: {"title": t, "id": t}
        fresh = {"date": "2026-11-30", "top": [it("ক"), it("খ")], "more": [it("গ"), it("ঘ"), it("ঙ"), it("চ"), it("ছ")]}
        h = build_pages.latest_block(data, fresh)
        self.assertEqual(h.count("<span>"), 5)                       # ≤৫ (ফোনে CSS-এ ৩)
        self.assertNotIn("<span>ক</span>", h)                        # প্রধান খবর বাদ
        self.assertIn('href="/news/2026/11/30/"', h)
        self.assertEqual(h.count("<a "), 1)                          # পুরো ব্লক একটাই লিংক
        self.assertEqual(build_pages.latest_block(data, {"date": "2026-11-30", "top": [it("ক"), it("খ")]}), "")   # বাদের পরে ১
        self.assertEqual(build_pages.latest_block(data, {**fresh, "date": "2026-11-29"}), "")   # একই দিন → নয়
        self.assertEqual(build_pages.latest_block(data, None), "")

    def test_epaper(self):
        """দ-১৩৬: ই-পেপার — সংখ্যা থেকে পাতা, canonical দিনের পাতা, দরজা শুধু দিনের পাতায়, নমুনা-লেখায় বিল্ড ব্যর্থ, ড্রপ-ক্যাপ অক্ষরগুচ্ছ।"""
        import issue, epaper
        self.assertEqual(epaper.cluster("স্পেনের"), "স্পে")
        self.assertEqual(epaper.cluster("জাতিসংঘ"), "জা")
        self.assertEqual(epaper.cluster("ক্ষমতা"), "ক্ষ")
        self.assertEqual(epaper.cluster("২০২৭ সালে"), "")             # সংখ্যা দিয়ে শুরু → ড্রপ-ক্যাপ নয়
        self.assertEqual(epaper.cluster("“উদ্ধৃতি"), "")
        self.assertEqual(epaper.cluster("UN"), "")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            dj = json.loads((nd / "day" / "2026-11-26.json").read_text(encoding="utf-8"))
            for x in dj["top"] + dj["more"]:
                x["sources"] = [{"name": "প্রথম আলো", "url": "https://www.prothomalo.com/a"}]
            dj["more"][0].pop("sources")                                       # সূত্র ছাড়া খবর ই-পেপারে নয়
            common.write_json(nd / "day" / "2026-11-26.json", dj)
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-26", "n": 4}], "latest": "2026-11-26"})
            issue.ensure(dt.date(2026, 11, 27), nd, root)
            changed = build_pages.build_all(nd, root)
            self.assertIn("news/epaper/2026-11-27/index.html", changed)
            ep = (nd / "epaper" / "2026-11-27" / "index.html").read_text(encoding="utf-8")
            self.assertIn('<link rel="canonical" href="https://lyannabooks.com/news/2026/11/26/">', ep)
            self.assertIn("সংখ্যা ১", ep)
            self.assertIn('href="/news/2026/11/26/">দিনের পাতায় ফিরুন', ep)
            self.assertNotIn("PDF নামান", ep)                                  # PDF না থাকলে বোতাম নেই
            for w in epaper.FORBIDDEN:
                self.assertNotIn(w, ep)
            self.assertNotIn("#c8326a;font-size:1", ep)                         # ছোট লেখায় গোলাপি নয় (Fable-৩ দফা ১)
            self.assertEqual(ep.count('<article class="st lead"'), 1)
            self.assertEqual(ep.count("<article "), 3)                          # ৪টার একটায় সূত্র নেই
            self.assertIn("৩টি খবর", ep)
            self.assertIn('<th scope="row">', ep)
            day = (nd / "2026" / "11" / "26" / "index.html").read_text(encoding="utf-8")
            self.assertIn('href="/news/epaper/2026-11-27/">ই-পেপার রূপে →', day)
            first = (nd / "index.html").read_text(encoding="utf-8")                # পিয়াস ০২/১২: প্রথম পাতায় পেপারের বোতাম
            self.assertIn('href="/news/epaper/2026-11-27/">পেপার পড়ুন', first)
            self.assertNotIn("PDF ডাউনলোড", first)                              # PDF না থাকলে ডাউনলোড-বোতাম নেই
            iss = json.loads((nd / "issue" / "2026-11-27.json").read_text(encoding="utf-8"))
            d26 = json.loads((nd / "day" / "2026-11-26.json").read_text(encoding="utf-8"))
            d26["top"][0]["title"] = "বর্ষ ১ · সংখ্যা [ক্রম]"
            with self.assertRaises(ValueError):
                epaper.render(iss, d26, ["2026-11-27"], root)
            (nd / "epaper" / "2026-11-27" / "dainik-lyanna-2026-11-27.pdf").write_bytes(b"%PDF")
            build_pages.build_all(nd, root)
            self.assertIn("PDF নামান", (nd / "epaper" / "2026-11-27" / "index.html").read_text(encoding="utf-8"))
            self.assertIn('href="/news/epaper/2026-11-27/dainik-lyanna-2026-11-27.pdf" download>PDF ডাউনলোড', (nd / "index.html").read_text(encoding="utf-8"))

    def test_poramorsho_page(self):
        """দ-১৩০: ✅ কার্ড ৩টার কম হলে পাতা-দরজা নেই; ৩টা হলে পাতা (নাম, ক্যাডার, সারাংশ, মূল পোস্ট নতুন ট্যাবে) আর দরজা।"""
        import issue, advice
        card = lambda i: {"id": f"fb-{i}", "speaker_name": f"নাম {i}", "speaker_role": "প্রশাসন ক্যাডার, ৪৩তম",
                          "topic": "viva", "posted_on": f"2026-11-2{i}", "summary": "ভাইভায় শান্ত থাকুন আর নিজের জেলার খবর জানুন।",
                          "url": f"https://www.facebook.com/groups/abc/posts/{i}00"}
        bad = {**card(9), "url": "https://web.facebook.com/x?__cft__=1"}
        self.assertEqual(len(advice.cards([card(1), bad, {**card(8), "summary": "শব্দ " * 70}])), 1)
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-26", "n": 4}], "latest": "2026-11-26"})
            issue.ensure(dt.date(2026, 11, 27), nd, root)
            out = nd / "poramorsho.json"
            self.assertFalse(advice.export(None, out, approved=[card(1), card(2)]))     # ২টা → ফাইল নয়
            self.assertFalse(out.exists())
            build_pages.build_all(nd, root)
            self.assertFalse((nd / "poramorsho" / "index.html").exists())
            self.assertNotIn("ক্যাডারদের পরামর্শ", (nd / "index.html").read_text(encoding="utf-8"))
            self.assertTrue(advice.export(None, out, approved=[card(1), card(2), card(3)]))
            self.assertFalse(advice.export(None, out, approved=[card(1), card(2), card(3)]))   # একই → বদল নয়
            build_pages.build_all(nd, root)
            pg = (nd / "poramorsho" / "index.html").read_text(encoding="utf-8")
            self.assertIn("সারাংশ আমাদের ভাষায়; পুরো লেখা মূল পোস্টে", pg)
            self.assertEqual(pg.count('target="_blank" rel="noopener nofollow">মূল পোস্ট →'), 3)
            self.assertLess(pg.index("নাম 3"), pg.index("নাম 1"))                       # নতুন আগে
            main = pg[pg.index("<h1>"):]
            self.assertNotIn("<img", main)
            self.assertNotIn("“", main)
            self.assertNotIn("সংবাদগুলো আমাদের নিজের ভাষায়", main)
            land = (nd / "index.html").read_text(encoding="utf-8")
            self.assertIn('href="/news/poramorsho/"', land)
            self.assertLess(land.index("বিষয় ধরে"), land.index("ক্যাডারদের পরামর্শ"))      # বিষয়ের নিচে
            self.assertNotIn(".ac{", (nd / "2026" / "11" / "26" / "index.html").read_text(encoding="utf-8"))

    def test_bishoy_page(self):
        """দ-২৩: সর্বশেষ সংখ্যার বিষয়ের পাতা — খবর, প্রশ্নব্যাংকের ২টা প্রশ্ন (বুদবুদ, ব্যাখ্যা লুকানো), পুরো কুইজের লিংক।"""
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            nd = self._setup(root)
            common.write_json(nd / "index.json", {"days": [{"date": "2026-11-26", "n": 4}], "latest": "2026-11-26"})
            common.write_json(root / "subject" / "idx" / "bangladesh.json", {"t": [{"id": "bd-budget", "name": "বাজেট", "b": 2, "x": 0}]})
            common.write_json(root / "subject" / "data" / "t" / "bd-budget" / "b1.json",
                              [{"q": f"প্রশ্ন {i}?", "o": ["এক", "দুই", "তিন", "চার"], "a": 1, "e": "<p>কারণ দুই।</p>", "s": "৪৪তম বিসিএস"} for i in range(3)])
            issue.ensure(dt.date(2026, 11, 27), nd, root)
            changed = build_pages.build_all(nd, root)
            self.assertIn("news/bishoy/bangladesh/index.html", changed)
            page = (nd / "bishoy" / "bangladesh" / "index.html").read_text(encoding="utf-8")
            self.assertIn("বাংলাদেশ বিষয়াবলি", page)
            self.assertIn("সংসদে আইন", page)                                    # এই বিষয়ের খবর
            self.assertEqual(page.count('class="qq"'), 2)                       # ঠিক ২টা প্রশ্ন
            self.assertIn('data-a="1"', page)
            self.assertIn('<div class="ex" hidden>', page)                      # ব্যাখ্যা ছোঁয়ার পরে
            self.assertIn("৪৪তম বিসিএস", page)                                  # উৎস-চিহ্ন
            self.assertIn('href="/subject/bangladesh/"', page)
            sk = (nd / "sonkhya" / "2026-11-27" / "index.html").read_text(encoding="utf-8")
            self.assertIn('href="/news/bishoy/bangladesh/"', sk)                 # সংখ্যার সারি → বিষয়ের পাতা
            self.assertIn("খবর + ২ প্রশ্ন →", sk)
            self.assertNotIn(".qq", (nd / "2026" / "11" / "26" / "index.html").read_text(encoding="utf-8"))

    def test_prep(self):
        """দ-৩১: LY Course-এর রুটিন শুধু পড়ে প্রস্তুতির সারি — শুরুর আগে গোনা, চলাকালে আজকের কাজ, শেষ হলে বাদ।"""
        import issue
        import os
        import prep
        with tempfile.TemporaryDirectory() as td, mock.patch.dict(os.environ):
            os.environ.pop("LYANNA_DATA", None)        # Mac-এ আসল Lyanna_data-র রুটিন যেন না পড়ে (৩০/১১ রাতে এতে পড়েছিল)
            root = Path(td) / "BCS-QUIZ"
            rd = Path(td) / "Lyanna_data" / prep.ROUTINES
            common.write_json(rd / "merito-pb2.json", {"batch": "পেট্রোবাংলা-২", "start": "2026-12-05", "end": "2027-02-03",
                                                       "exams": [{"date": "2026-12-06", "no": 2, "kind": "study", "title": "অর্থনৈতিক সমীক্ষা"}]})
            common.write_json(rd / "merito-nsi.json", {"batch": "এনএসআই এডি", "start": "2026-12-20", "end": "2027-02-18", "exams": []})
            common.write_json(rd / "merito-old.json", {"batch": "পুরোনো", "start": "2026-01-01", "end": "2026-03-01", "exams": []})
            (root / "running" / "petrobangla").mkdir(parents=True)
            (root / "running" / "petrobangla" / "index.html").write_text("x", encoding="utf-8")
            p = prep.section_prep("2026-11-30", root)
            self.assertEqual([x["exam"] for x in p], ["পেট্রোবাংলা-২"])     # শেষ হওয়াটা আর পাতাহীন না-শুরু বাদ
            self.assertEqual(p[0]["days_left"], 5)
            self.assertEqual(p[0]["href"], "/running/petrobangla/")
            self.assertEqual(issue.section_glance({"new": [], "closing": []}, [], p, []), [])   # শুরুর আগে এক নজরে নয়
            p = prep.section_prep("2026-12-21", root)
            self.assertEqual(p[1]["href"], "/running/")                                         # সাইটে পাতা নেই, তবে চলছে
            p = prep.section_prep("2026-12-06", root)
            self.assertEqual(p[0]["today"]["title"], "অর্থনৈতিক সমীক্ষা")
            g = issue.section_glance({"new": [], "closing": []}, [], p, [])
            self.assertEqual(g[0]["text"], "পেট্রোবাংলা-২: আজ টাস্ক ২, অর্থনৈতিক সমীক্ষা")
            self.assertEqual(prep.section_prep("2026-12-06", Path(td) / "nowhere" / "x"), [])  # উৎস না পেলে খালি

    def test_deadlines_ics(self):
        """দ-৩২ক: খোলা বিজ্ঞপ্তির শেষ দিন ক্যালেন্ডারে; মেয়াদ-শেষ, নোটিশহীন বাদ; লাইন ৭৫ অক্টেটের মধ্যে।"""
        import ics
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            self._setup(root)
            rows = ics.deadlines(root, "2026-11-27")
            self.assertEqual([r["id"] for r in rows], ["2026-11-01-c", "2026-11-25-b", "2026-11-25-a"])   # d মেয়াদ-শেষ, e নোটিশহীন
            cal = ics.calendar(rows)
            self.assertTrue(cal.startswith("BEGIN:VCALENDAR\r\n") and cal.endswith("END:VCALENDAR\r\n"))
            self.assertEqual(cal.count("BEGIN:VEVENT"), 3)
            self.assertIn("DTSTART;VALUE=DATE:20261128", cal)
            self.assertTrue(all(len(x.encode()) <= 75 for x in cal.split("\r\n")))
            self.assertEqual(cal, ics.calendar(ics.deadlines(root, "2026-11-27")))                    # একই ডেটা → একই ফাইল

    def test_lyanna_today(self):
        """দ-৩২খ: data/lyanna-today.json থেকে তারিখ মিলিয়ে; বাইরের লিংক বা অচেনা ধরন বাদ; ফাইল না থাকলে খালি।"""
        import issue
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            self.assertEqual(issue.section_lyanna_today("2026-12-01", root), [])
            common.write_json(root / "data" / "lyanna-today.json", {"items": [
                {"kind": "sheet", "text": "নতুন শিট: বাংলা সাহিত্য-১", "href": "/sheets/x/", "from": "2026-12-01", "to": "2026-12-03"},
                {"kind": "live", "text": "পুরোনো ক্লাস", "href": "/live/", "from": "2026-11-01", "to": "2026-11-02"},
                {"kind": "sheet", "text": "বাইরের লিংক", "href": "https://x.com/"},
                {"kind": "ad", "text": "অচেনা", "href": "/a/"}]})
            got = issue.section_lyanna_today("2026-12-02", root)
            self.assertEqual([x["text"] for x in got], ["নতুন শিট: বাংলা সাহিত্য-১"])



class TelegramTest(unittest.TestCase):
    """দ-১৪: সকালের ৫ লাইন আর ৭:৩০-এর সতর্কবার্তা (নেটওয়ার্ক ছাড়া)।"""
    D = {"date": "2026-11-30", "glance": [{"text": "৩টা নতুন বিজ্ঞপ্তি, মোট পদ ৪১২"}, {"text": "আবেদন শেষ ৩ দিনে: ২টা"},
                                          {"text": "পিএসসি: ফল"}, {"text": "চতুর্থ লাইন"}],
         "top": [{"title": "খবর এক"}]}

    def setUp(self):
        import telegram
        self.tg = telegram
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "news" / "issue").mkdir(parents=True)
        (self.tmp / "news" / "issue" / "2026-11-30.json").write_text(json.dumps(self.D, ensure_ascii=False), encoding="utf-8")
        self.sent, self.notes, self.logs = [], [], []

    def run_at(self, hh, mm, state, up=True, keys=("t", "@c")):
        now = dt.datetime(2026, 11, 30, hh, mm, tzinfo=dt.timezone(dt.timedelta(hours=6)))
        return self.tg.morning(self.tmp, state, now, log=self.logs.append,
                               notify=lambda a, b: self.notes.append(b), is_live=lambda d: up,
                               sender=lambda txt, k, c: (self.sent.append(txt) or (True, "ok")),
                               keys=lambda: keys)

    def test_message_five_lines(self):
        m = self.tg.message(self.D).splitlines()
        self.assertLessEqual(len(m), 5)
        self.assertTrue(m[0].startswith("দৈনিক লিয়ানা · ৩০"))
        self.assertEqual(m[-1], "https://lyannabooks.com/news/sonkhya/2026-11-30/")
        self.assertNotIn("চতুর্থ লাইন", "\n".join(m))
        one = self.tg.message({"date": "2026-11-30", "glance": [{"text": "ক"}], "top": [{"title": "খ"}]})
        self.assertIn("• খ", one)                       # এক নজরে একটা হলে প্রধান খবর দিয়ে ভরা

    def test_send_once_after_seven(self):
        st = {}
        self.assertFalse(self.run_at(6, 50, st))
        self.assertTrue(self.run_at(7, 5, st))
        self.assertFalse(self.run_at(8, 5, st))
        self.assertEqual(len(self.sent), 1)
        self.assertEqual(st["_tg"]["sent"], "2026-11-30")

    def test_alert_when_not_live(self):
        st = {}
        self.run_at(7, 10, st, up=False)
        self.assertEqual(self.notes, [])                # ৭:৩০-এর আগে নয়
        self.run_at(7, 40, st, up=False)
        self.run_at(8, 40, st, up=False)
        self.assertEqual(len(self.notes), 1)            # দিনে একবার
        self.assertEqual(self.sent, [])
        self.run_at(9, 40, st, up=True)                 # পরে উঠলে তবুও পাঠায়
        self.assertEqual(len(self.sent), 1)

    def test_no_keys_logs_once(self):
        st = {}
        self.run_at(7, 5, st, keys=None)
        self.run_at(8, 5, st, keys=None)
        self.assertEqual(self.sent, [])
        self.assertEqual(sum("চাবি নেই" in x for x in self.logs), 1)

class SsdTest(unittest.TestCase):
    """দ-১০৩: SSD-র ঘর; SSD না থাকলে None আর দিনে একবার বার্তা, ভেতরের ডিস্কে বিকল্প নয়।"""

    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import ssd
        self.ssd = ssd
        self.td = Path(tempfile.mkdtemp())
        self.sent, self.logs = [], []

    def kw(self, path_line):
        pf = self.td / "ssd.path"
        pf.write_text(path_line + "\n", encoding="utf-8")
        return dict(path_file=pf, log=self.logs.append, warn_file=self.td / "warned.txt",
                    notify=lambda t, m: self.sent.append(m))

    def test_rooms_made(self):
        base = self.ssd.root(**self.kw(str(self.td / "lyanna-news")))
        self.assertEqual(base, self.td / "lyanna-news")
        for r in self.ssd.ROOMS:
            self.assertTrue((base / r).is_dir())
        self.assertEqual(self.ssd.room("pool", **self.kw(str(base))), base / "pool")
        self.assertEqual(self.sent, [])

    def test_missing_volume(self):
        kw = self.kw("/Volumes/নেই-এমন-SSD-১২৩/lyanna-news")
        self.assertIsNone(self.ssd.root(**kw))
        self.assertIsNone(self.ssd.room("logs", **kw))
        self.assertEqual(len(self.sent), 1)          # দিনে একবারই বার্তা
        self.assertEqual(len(self.logs), 2)          # লগে প্রতিবার
        self.assertFalse(Path("/Volumes/নেই-এমন-SSD-১২৩").exists())
        self.assertEqual(self.ssd.volume_of(Path("/Volumes/X/a/b")), Path("/Volumes/X"))
        self.assertIsNone(self.ssd.volume_of(Path("/Users/a")))
        with self.assertRaises(ValueError):
            self.ssd.room("অজানা", **kw)


class Slots(unittest.TestCase):
    """দ-১০৬: খেপ-ফটক (scripts/news/mac/slots.py)।"""
    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import slots
        self.s = slots
        self.td = Path(tempfile.mkdtemp())
        self.led = self.td / "ship-ledger.jsonl"

    def day(self, pushes_before=0, pending=lambda: True):
        if pushes_before:
            rows = [{"slot": f"old{i}", "month": "2026-12", "result": "push"} for i in range(pushes_before)]
            self.led.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
        shipped = []
        start = dt.datetime(2026, 12, 15, 0, 5, tzinfo=self.s.DHAKA)
        for h in range(24):                       # ২৪ ঘণ্টা, প্রতি ঘণ্টায় দুবার চালানো (নকল)
            for m in (0, 40):
                now = start + dt.timedelta(hours=h, minutes=m)
                self.s.flush(now, pending, lambda: shipped.append(now) or "নকল", path=self.led, log=lambda *_: None)
        return shipped

    def test_three_a_day(self):
        shipped = self.day()
        self.assertEqual(len(shipped), 3)
        self.assertEqual(sorted({t.hour for t in shipped}), [6, 14, 22])

    def test_ladder(self):
        self.assertLessEqual(len(self.day(350)), 3)

    def test_ladder_420(self):
        self.assertEqual(len(self.day(420)), 1)

    def test_stop_470(self):
        self.assertEqual(self.day(470), [])

    def test_nothing_pending_keeps_slot(self):
        state = {"n": 0}
        def pending():
            state["n"] += 1
            return state["n"] > 1                  # প্রথম দেখায় জমা নেই, পরে আছে
        shipped = []
        t = dt.datetime(2026, 12, 15, 7, 5, tzinfo=self.s.DHAKA)
        for now in (t, t + dt.timedelta(minutes=50), t + dt.timedelta(minutes=55)):
            self.s.flush(now, pending, lambda: shipped.append(now) or "নকল", path=self.led, log=lambda *_: None)
        self.assertEqual(len(shipped), 1)          # একই খেপে দ্বিতীয়বার নয়
        self.assertEqual(shipped[0].minute, 55)

    def test_fail_retries_same_slot(self):
        calls = []
        def ship():
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("নেট নেই")
            return "নকল"
        t = dt.datetime(2026, 12, 15, 9, 1, tzinfo=self.s.DHAKA)
        for k in range(3):
            self.s.flush(t + dt.timedelta(minutes=20 * k), lambda: True, ship, path=self.led, log=lambda *_: None)
        self.assertEqual(len(calls), 2)            # ব্যর্থের পরে আবার, সফলের পরে আর নয়
        rows = self.s.read_ledger(self.led)
        self.assertEqual([r["result"] for r in rows], ["fail", "push"])

    def test_month_boundary_and_bad_line(self):
        self.led.write_text('{"slot":"x","month":"2026-11","result":"push"}\nভাঙা\n', encoding="utf-8")
        rows = self.s.read_ledger(self.led)
        self.assertEqual(self.s.ledger_pushes(rows, "2026-12"), 0)
        self.assertEqual(self.s.ledger_pushes(rows, "2026-11"), 1)
        self.assertIsNone(self.s.slot_of(dt.datetime(2026, 12, 1, 5, 59, tzinfo=self.s.DHAKA)))
        self.assertEqual(self.s.slot_of(dt.datetime(2026, 12, 1, 23, 59, tzinfo=self.s.DHAKA)), "2026-12-01@22")
        self.assertEqual(self.s.slot_of(dt.datetime(2026, 12, 1, 2, 0, tzinfo=dt.timezone.utc)), "2026-12-01@06")

    def test_stale_git_lock_moved_not_deleted(self):
        """১/১২: পুরোনো shallow.lock-এ খেপ ৫ ঘণ্টা আটকে ছিল; এখন পুরোনো তালা stale-locks/-এ সরে, নতুনটা ছোঁয়া নয়।"""
        import os, time
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        import bot_lane
        repo = self.td / "BCS-QUIZ"
        (repo / ".git" / "refs" / "remotes" / "origin").mkdir(parents=True)
        old, new = repo / ".git" / "shallow.lock", repo / ".git" / "index.lock"
        old.write_text("x"); new.write_text("y")
        now = time.time()
        os.utime(old, (now - 3600, now - 3600))
        moved = bot_lane.unstick(repo, now=now, log=lambda *_: None)
        self.assertEqual(moved, ["shallow.lock"])
        self.assertFalse(old.exists())
        self.assertTrue(new.exists())
        kept = list((self.td / "stale-locks").iterdir())
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0].read_text(), "x")             # মোছা নয়, সরানো
        bot_lane.LAST_FETCH_ERR = "fatal: Unable to create '/x/.git/shallow.lock': File exists."
        self.assertIn("তালা", bot_lane.fetch_problem())
        bot_lane.LAST_FETCH_ERR = "সময় শেষ"
        self.assertIn("ধীর", bot_lane.fetch_problem())
        bot_lane.LAST_FETCH_ERR = "fatal: unable to access 'https://github.com/': Could not resolve host"
        self.assertIn("GitHub পাওয়া যাচ্ছে না", bot_lane.fetch_problem())

    def test_shallow_git_count(self):
        import subprocess as sp
        src = self.td / "src"
        src.mkdir()
        env = {**__import__("os").environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
               "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
        def g(*a, cwd=src, **kw):
            sp.run(["git", *a], cwd=cwd, check=True, capture_output=True, env={**env, **kw})
        g("init", "-q", "-b", "main")
        for i, d in enumerate(["2026-11-20T10:00:00+06:00", "2026-12-02T10:00:00+06:00",
                               "2026-12-03T10:00:00+06:00", "2026-12-04T10:00:00+06:00"]):
            (src / "f").write_text(str(i))
            g("add", "f")
            g("commit", "-q", "-m", str(i), GIT_AUTHOR_DATE=d, GIT_COMMITTER_DATE=d)
        start = dt.datetime(2026, 12, 1, tzinfo=self.s.DHAKA)
        full = self.td / "full"
        g("clone", "-q", "file://" + str(src), str(full), cwd=self.td)
        self.assertEqual(self.s.git_pushes(full, start), (3, True))
        shal = self.td / "shal"
        g("clone", "-q", "--depth", "2", "file://" + str(src), str(shal), cwd=self.td)
        self.assertEqual(self.s.git_pushes(shal, start), (2, False))   # অগভীর: "অন্তত ২"
        now = dt.datetime(2026, 12, 5, 12, tzinfo=self.s.DHAKA)
        self.assertEqual(self.s.month_count(now, [{"month": "2026-12", "result": "push"}] * 4, shal), (4, False))


class Gate(unittest.TestCase):
    """দ-১০৭: সব push খেপ-ফটক দিয়ে; খবর + নিয়োগ এক খেপে এক push।"""
    def setUp(self):
        self.td = Path(tempfile.mkdtemp())
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import mac_daily
        import slots
        self.M, self.s = mac_daily, slots

    def test_no_direct_push(self):
        lane = mock.Mock()
        with mock.patch.object(self.M, "_lane", return_value=lane):
            ok, where = self.M.deploy_cloudflare()
        self.assertTrue(ok)
        self.assertEqual(where, self.M.QUEUED)
        lane.ship.assert_not_called()

    def test_only_slots_calls_ship(self):
        root = Path(__file__).resolve().parents[1]
        hits = []
        for f in root.rglob("*.py"):
            if f.name.startswith("test_"):
                continue
            t = f.read_text(encoding="utf-8")
            if "lane.ship(" in t:
                hits.append(f.name)
        self.assertEqual(hits, ["slots.py"])

    def test_runsh_flag_skips_inner_flush(self):
        with mock.patch.dict("os.environ", {"LYANNA_SLOTS_BY_RUNSH": "1"}), \
                mock.patch.object(self.s, "flush_repo") as fr:
            self.M.ship_stock()
        fr.assert_not_called()
        with mock.patch.dict("os.environ", {"LYANNA_SLOTS_BY_RUNSH": ""}), \
                mock.patch.object(self.s, "flush_repo", return_value="নকল") as fr, \
                mock.patch.object(self.M, "log"):
            self.M.ship_stock()
        fr.assert_called_once()

    def test_day_news_and_jobs_one_push_per_slot(self):
        class Lane:
            def __init__(self):
                self.stock, self.pushes = [], []
            def pending(self, repo):
                return bool(self.stock)
            def ship(self, repo, log=print):
                self.pushes.append(list(self.stock))
                self.stock.clear()
                return "নকল"
        lane = Lane()
        led = self.td / "ship-ledger.jsonl"
        start = dt.datetime(2026, 12, 10, 0, 40, tzinfo=self.s.DHAKA)
        with mock.patch.object(self.s, "_bot_lane", return_value=lane):
            for h in range(24):
                now = start + dt.timedelta(hours=h)
                lane.stock.append(f"news@{now.hour}")       # ঘণ্টার খবর-কমিট
                if now.hour in (8, 13, 22):
                    lane.stock.append(f"jobs@{now.hour}")   # নিয়োগ-কমিট, একই চালানোয়
                self.s.flush_repo(self.td, now, path=led, log=lambda *_: None)
        self.assertEqual(len(lane.pushes), 3)
        self.assertEqual(lane.pushes[-1][-2:], ["news@22", "jobs@22"])  # একই চালানোর খবর + নিয়োগ এক push-এ
        self.assertEqual(lane.stock, [news for news in lane.stock if news.startswith("news@23")])
        self.assertEqual(sum(len(p) for p in lane.pushes) + len(lane.stock), 27)  # কিছু হারায়নি


class HourlyCycle(unittest.TestCase):
    """দ-১১০: mac_daily-র ঘণ্টার চক্র — ঘণ্টায় Mac-এ কমিট, push নয়; মধ্যরাতের পরে দিন বন্ধ।"""
    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import mac_daily
        self.M = mac_daily
        self.td = Path(tempfile.mkdtemp())
        self.repo = self.td / "BCS-QUIZ"
        (self.repo / "news" / "day").mkdir(parents=True)
        (self.repo / "news" / "keep.txt").write_text("x")
        g = lambda *a: subprocess.run(["git", *a], cwd=self.repo, check=True, capture_output=True)
        g("init", "-q"); g("config", "user.name", "t"); g("config", "user.email", "t@t")
        g("add", "."); g("commit", "-q", "-m", "শুরু")
        key = self.td / "gemini.key"
        key.write_text("নকল")
        self.n = 0
        self.fail_check = False
        self.patches = [mock.patch.object(self.M, "REPO", self.repo), mock.patch.object(self.M, "DRAFTS", self.td / "drafts"),
                        mock.patch.object(self.M, "MANUAL", self.td / "manual"), mock.patch.object(self.M, "KEYFILE", key),
                        mock.patch.object(self.M, "run_update", side_effect=self.fake_update),
                        mock.patch.object(self.M, "build_site"), mock.patch.object(self.M, "log"),
                        mock.patch.object(self.M, "day_errors", side_effect=lambda d: ["নকল ভুল"] if self.fail_check else []),
                        mock.patch.object(self.M, "ship_stock"),
                        mock.patch.object(self.M, "collect_pool", side_effect=self.fake_collect)]
        self.collects = 0
        for p in self.patches:
            p.start()
        self.addCleanup(lambda: [p.stop() for p in self.patches])

    def fake_update(self, ds, new=True):
        """run_daily --update-এর নকল: প্রতি ডাকে ১টা নতুন খবর শেষে জোড়া, `partial`।"""
        if not getattr(self, "news_now", True):
            return 0
        f = self.repo / "news" / "day" / f"{ds}.json"
        day = json.loads(f.read_text()) if f.exists() else {"date": ds, "top": [], "more": []}
        self.n += 1
        day["top"].append({"id": f"{ds}-{self.n:02d}", "title": f"খবর {self.n}"})
        day["partial"] = True
        f.write_text(json.dumps(day, ensure_ascii=False))
        return 0

    def fake_collect(self):
        self.collects += 1

    def test_hourly_fills_pool_first(self):
        """দ-১৪৪: প্রতি ঘণ্টার হালনাগাদের আগে ভাণ্ডারে তোলা হয়; সকাল ৬টার আগে বা খসড়ার দিনে নয়।"""
        state = {}
        self.M.hourly_update(self.at(2, 5), state)
        self.assertEqual(self.collects, 0)
        for h in (7, 8, 9):
            self.M.hourly_update(self.at(2, h), state)
        self.assertEqual(self.collects, 3)
        self.M.hourly_update(self.at(3, 9), {"2026-12-03": {"status": "draft"}})
        self.assertEqual(self.collects, 3)

    def test_collect_pool_failure_does_not_stop(self):
        """দ-১৪৪: pool.py ভাঙলেও collect_pool ব্যতিক্রম ছোড়ে না।"""
        self.patches[-1].stop()
        self.patches.pop()
        with mock.patch.object(self.M, "sh", side_effect=OSError("নকল")):
            self.M.collect_pool()
        r = subprocess.CompletedProcess([], 1, "", "x")
        with mock.patch.object(self.M, "sh", return_value=r) as m:
            self.M.collect_pool()
            self.assertIn("collect", m.call_args.args)

    def commits(self):
        r = subprocess.run(["git", "log", "--format=%s"], cwd=self.repo, capture_output=True, text=True)
        return r.stdout.splitlines()

    def at(self, d, h, m=40):
        return dt.datetime(2026, 12, d, h, m, tzinfo=self.M.DHAKA)

    def test_three_hours_three_local_commits_no_push(self):
        state = {}
        self.assertFalse(self.M.hourly_update(self.at(2, 5), state))          # সকাল ৬টার আগে কিছু নয়
        for h in (9, 10, 11):
            self.assertTrue(self.M.hourly_update(self.at(2, h), state))
        log = self.commits()
        self.assertEqual(sum("হালনাগাদ 2026-12-02" in c for c in log), 3)
        self.assertEqual(state["2026-12-02"]["updates"], 3)
        self.assertEqual(state["2026-12-02"]["where"], self.M.QUEUED)
        r = subprocess.run(["git", "remote"], cwd=self.repo, capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "")                                   # push-এর রাস্তাই নেই; ফটক ডাকা হয়নি
        self.M.ship_stock.assert_not_called()
        day = json.loads((self.repo / "news/day/2026-12-02.json").read_text())
        self.assertEqual([x["title"] for x in day["top"]], ["খবর 1", "খবর 2", "খবর 3"])   # আগেরগুলো অটুট, শেষে জোড়া

    def test_no_news_no_commit_and_bad_check_rolls_back(self):
        state = {}
        self.M.hourly_update(self.at(2, 9), state)
        before = self.commits()
        self.news_now = False
        self.assertFalse(self.M.hourly_update(self.at(2, 10), state))
        self.news_now, self.fail_check = True, True
        self.assertFalse(self.M.hourly_update(self.at(2, 11), state))
        self.assertEqual(self.commits(), before)
        day = json.loads((self.repo / "news/day/2026-12-02.json").read_text())
        self.assertEqual(len(day["top"]), 1)                                     # ভাঙা হালনাগাদ ফেরত গেছে
        r = subprocess.run(["git", "status", "--porcelain"], cwd=self.repo, capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "")

    def test_skip_manual_and_draft(self):
        self.assertFalse(self.M.hourly_update(self.at(2, 9), {"2026-12-02": {"status": "draft"}}))
        (self.td / "manual").write_text("")
        self.assertFalse(self.M.hourly_update(self.at(2, 9), {}))
        self.assertEqual(self.n, 0)

    def test_close_day_after_midnight(self):
        state = {}
        for h in (9, 14):
            self.M.hourly_update(self.at(2, h), state)
        self.assertEqual(self.M.close_days(self.at(3, 0, 10), state), ["2026-12-02"])
        day = json.loads((self.repo / "news/day/2026-12-02.json").read_text())
        self.assertNotIn("partial", day)
        self.assertEqual(len(day["top"]), 3)                                     # শেষবারের হালনাগাদও ঢুকেছে
        self.assertEqual(state["2026-12-02"]["status"], "published")
        self.assertTrue(self.commits()[0].startswith("news: দিন বন্ধ 2026-12-02"))
        self.M.build_site.assert_called_with("2026-12-02", mock.ANY, with_issue=True)
        self.assertEqual(self.M.close_days(self.at(3, 1, 40), state), [])         # একবারই
        self.assertFalse(self.M.targets(self.at(3, 19), state).count("2026-12-02"))


class Pool(unittest.TestCase):
    """দ-১০৮: ঘণ্টার ভাণ্ডার (scripts/news/pool.py)।"""
    def setUp(self):
        import pool
        self.p = pool
        self.db = pool.connect(Path(tempfile.mkdtemp()) / "pool.sqlite")
        self.t = dt.datetime(2026, 12, 2, 9, 5, tzinfo=pool.DHAKA)

    def it(self, url, title="খবর", time="2026-12-02T08:00:00+06:00"):
        return {"id": "x", "src": "প্রথম আলো", "kind": "news", "lang": "bn", "title": title, "desc": "d", "url": url, "time": time}

    def test_urlkey(self):
        k = self.p.urlkey
        self.assertEqual(k("https://www.ex.bd/a/1/"), k("http://ex.bd/a/1?utm_source=fb#top"))
        self.assertNotEqual(k("https://gov.bd/news.php?id=1"), k("https://gov.bd/news.php?id=2"))
        self.assertEqual(k("https://gov.bd/n?id=1&lang=bn"), k("https://gov.bd/n?lang=bn&id=1&fbclid=z"))

    def test_same_feed_twice_no_dupes(self):
        items = [self.it("https://ex.bd/a/1"), self.it("https://ex.bd/a/2", "দুই")]
        health = [{"name": "প্রথম আলো", "ok": True, "n": 2}]
        self.assertEqual(self.p.ingest(self.db, items, health, self.t), 2)
        later = self.t + dt.timedelta(hours=1)
        again = [self.it("https://www.ex.bd/a/1/?utm_medium=x", "খবর (হালনাগাদ শিরোনাম)"), items[1]]
        self.assertEqual(self.p.ingest(self.db, again, health, later), 0)
        row = self.db.execute("SELECT * FROM items WHERE url=?", ("https://ex.bd/a/1",)).fetchone()
        self.assertEqual(row["title"], "খবর")                     # প্রথম দেখা লেখা অটুট
        self.assertEqual(row["last_seen"], later.isoformat(timespec="seconds"))
        self.assertEqual(self.p.ingest(self.db, [self.it("https://ex.bd/a/3", "তিন")], health, later), 1)
        self.assertEqual([x["title"] for x in self.p.items_between(self.db, later)], ["তিন"])
        self.assertEqual(len(self.p.items_between(self.db, self.t, later)), 2)

    def test_feed_health(self):
        ok = [{"name": "ক", "ok": True, "n": 3}]
        self.p.ingest(self.db, [], ok, self.t)
        later = self.t + dt.timedelta(hours=2)
        self.p.ingest(self.db, [], [{"name": "ক", "ok": False, "error": "৪০৩"}], later)
        f = dict(self.db.execute("SELECT * FROM feeds WHERE name='ক'").fetchone())
        self.assertEqual(f["last_ok"], self.t.isoformat(timespec="seconds"))   # শেষ সফল সময় থাকে
        self.assertEqual(f["last_try"], later.isoformat(timespec="seconds"))
        self.assertEqual(f["last_error"], "৪০৩")
        self.assertEqual(self.p.stats(self.db)["items"], 0)

    def test_run_without_place_writes_nothing(self):
        with mock.patch.object(self.p, "default_path", return_value=None):
            self.assertIsNone(self.p.run(self.t))


class Update(unittest.TestCase):
    """দ-১০৯ক: দিনের হালনাগাদের হিসাব (scripts/news/update.py)।"""
    def setUp(self):
        import update
        self.u = update
        self.day = {"top": [{"title": "রেমিট্যান্স বেড়ে ২৮৭ কোটি ডলার", "sources": [{"url": "https://www.ex.bd/a/1/"}]}],
                    "more": [{"title": "পদ্মা সেতুতে নতুন রেকর্ড", "sources": [{"url": "https://ex.bd/a/2"}]}]}

    def test_fresh_and_groups(self):
        items = [{"url": "http://ex.bd/a/1?utm_source=x", "title": "পুরোনো"}, {"url": "https://ex.bd/a/9", "title": "নতুন"}]
        self.assertEqual([i["title"] for i in self.u.fresh_items(items, self.day)], ["নতুন"])
        g_old = {"topic": "অন্য নাম", "members": [{"url": "https://ex.bd/a/2", "title": "x"}]}
        g_same = {"topic": "রেমিট্যান্স বেড়ে ২৮৭ কোটি ডলার, বাংলাদেশ ব্যাংক", "members": [{"url": "https://b.bd/z", "title": "y"}]}
        g_new = {"topic": "মেট্রোরেলের নতুন স্টেশন চালু", "members": [{"url": "https://b.bd/n", "title": "স্টেশন"}]}
        self.assertEqual(self.u.new_groups([g_old, g_same, g_new], self.day), [g_new])
        self.assertEqual(self.u.new_groups([g_new], None), [g_new])
        self.assertTrue(self.u.same_story("পদ্মা সেতুতে নতুন রেকর্ড!", "পদ্মা সেতুতে নতুন রেকর্ড"))
        self.assertFalse(self.u.same_story("পদ্মা সেতু", "মেট্রোরেল"))

    def test_budget(self):
        b = self.u.Budget(Path(tempfile.mkdtemp()) / "ai-calls.jsonl")
        t = dt.datetime(2026, 12, 2, 0, 1, tzinfo=self.u.DHAKA)
        self.assertEqual([b.take(t, "লেখা") for _ in range(4)], [True, True, True, False])   # ঘণ্টায় ৩
        self.assertTrue(b.take(t + dt.timedelta(hours=1), "লেখা"))
        total = 4
        for h in range(2, 24):
            for _ in range(3):
                total += b.take(t + dt.timedelta(hours=h), "লেখা")
        self.assertEqual(b.used(t)[1], 60)                                               # দিনে ৬০
        self.assertEqual(total, 60)
        self.assertEqual(b.left(t + dt.timedelta(days=1)), 3)                             # পরের দিন নতুন হিসাব


class UpdateRun(unittest.TestCase):
    """দ-১০৯খ: run_daily --update — একই শিরোনামে দ্বিতীয়বার AI-ডাক ০; নতুন ১টা এলে ১টা যোগ, পুরোনো অক্ষত।"""

    EV = {
        "rem": dict(urls=("https://a.com/r", "https://b.com/r"), topic="অক্টোবরের রেমিট্যান্স",
                    pages=("<p>Remittance stood at $2.87 billion in October, Bangladesh Bank data showed on Sunday. "
                           "In September inflow was $2.76 billion.</p>",
                           "<p>অক্টোবরে প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন বলে বাংলাদেশ ব্যাংকের হালনাগাদ তথ্যে দেখা যায়। "
                           "সেপ্টেম্বরে এসেছিল ২৭৬ কোটি ডলার।</p>"),
                    titles=("Remittance $2.87b", "রেমিট্যান্স ২৮৭ কোটি"),
                    item={"title": "অক্টোবরে রেমিট্যান্স ২৮৭ কোটি ডলার", "short": "গত মাসে প্রবাসী আয় ২৮৭ কোটি ডলার।",
                          "detail": "বাংলাদেশ ব্যাংকের হিসাবে অক্টোবরে প্রবাসী আয় দাঁড়িয়েছে ২৮৭ কোটি ডলারে। আগের মাসে ছিল ২৭৬ কোটি ডলার।",
                          "exam_point": "অক্টোবরে রেমিট্যান্স ২৮৭ কোটি ডলার, সেপ্টেম্বরে ২৭৬ কোটি। হিসাব বাংলাদেশ ব্যাংকের।",
                          "facts": [("রেমিট্যান্স", "২৮৭ কোটি ডলার", "$2.87 billion in October", "প্রবাসীরা ২৮৭ কোটি ডলার পাঠিয়েছেন"),
                                    ("সেপ্টেম্বরে", "২৭৬ কোটি ডলার", "$2.76 billion", "সেপ্টেম্বরে এসেছিল ২৭৬ কোটি ডলার"),
                                    ("তথ্যের উৎস", "বাংলাদেশ ব্যাংক", "Bangladesh Bank data", "বাংলাদেশ ব্যাংকের হালনাগাদ")]}),
        "exp": dict(urls=("https://c.com/e", "https://d.com/e"), topic="অক্টোবরের রপ্তানি",
                    pages=("<p>Exports stood at $3.12 billion in October, Export Promotion Bureau data showed on Monday. "
                           "In September exports were $3.05 billion.</p>",
                           "<p>অক্টোবরে রপ্তানি আয় ৩১২ কোটি ডলার বলে রপ্তানি উন্নয়ন ব্যুরোর তথ্যে দেখা যায়। "
                           "সেপ্টেম্বরে রপ্তানি ছিল ৩০৫ কোটি ডলার।</p>"),
                    titles=("Exports $3.12b", "রপ্তানি ৩১২ কোটি"),
                    item={"title": "অক্টোবরে রপ্তানি আয় ৩১২ কোটি ডলার", "short": "গত মাসে রপ্তানি আয় ৩১২ কোটি ডলার।",
                          "detail": "রপ্তানি উন্নয়ন ব্যুরোর হিসাবে অক্টোবরে রপ্তানি আয় ৩১২ কোটি ডলার। আগের মাসে ছিল ৩০৫ কোটি ডলার।",
                          "exam_point": "অক্টোবরে রপ্তানি ৩১২ কোটি ডলার, সেপ্টেম্বরে ৩০৫ কোটি। হিসাব রপ্তানি উন্নয়ন ব্যুরোর।",
                          "facts": [("রপ্তানি", "৩১২ কোটি ডলার", "$3.12 billion in October", "রপ্তানি আয় ৩১২ কোটি ডলার"),
                                    ("সেপ্টেম্বরে", "৩০৫ কোটি ডলার", "$3.05 billion", "রপ্তানি ছিল ৩০৫ কোটি ডলার"),
                                    ("তথ্যের উৎস", "রপ্তানি উন্নয়ন ব্যুরো", "Export Promotion Bureau data", "রপ্তানি উন্নয়ন ব্যুরোর তথ্যে")]}),
    }

    def _pool_add(self, db_path, key, now):
        import pool
        ev = self.EV[key]
        items = [{"id": f"{key}{n}", "src": u.split("/")[2], "kind": "news", "lang": "bn", "title": t, "desc": "d",
                  "url": u, "time": now.isoformat()} for n, (u, t) in enumerate(zip(ev["urls"], ev["titles"]))]
        db = pool.connect(db_path)
        pool.ingest(db, items, [], now)
        db.close()

    def _fake_gemini(self, calls):
        def fake(prompt, models, **kw):
            calls.append(prompt[:40])
            if "প্রুফ-রিডার" in prompt:
                return {"fixes": []}
            if "শিরোনাম (JSON" in prompt:
                start = prompt.index('[{"i"')
                rows, _ = json.JSONDecoder().raw_decode(prompt[start:])
                out = []
                for key, ev in self.EV.items():
                    idx = [r["i"] for r in rows if r["t"] in ev["titles"]]
                    if idx:
                        out.append({"items": idx, "topic": ev["topic"], "category": "economy", "score": 8, "section": "bd"})
                return {"groups": out}
            res = []
            for n in range(1, 4):
                if f"[ঘটনা {n}]" not in prompt:
                    break
                block = prompt.split(f"[ঘটনা {n}]", 1)[1]
                head = block.split("=====", 1)[0]
                ev = next(e for e in self.EV.values() if e["topic"] in head)
                src0 = block.split("[src 0]", 1)[1].split("[src 1]", 1)[0]
                it = dict(ev["item"])
                it["facts"] = [{"label": l, "value": v, "evidence": [{"src": 0 if q0 in src0 else 1, "quote": q0},
                                                                     {"src": 1 if q0 in src0 else 0, "quote": q1}]}
                               for l, v, q0, q1 in it["facts"]]
                res.append({"event": n, "category": "economy", "score": 8, "section": "bd", **it})
            return {"items": res}
        return fake

    def test_update_hourly(self):
        import os
        pages = {u: p for ev in self.EV.values() for u, p in zip(ev["urls"], ev["pages"])}

        def fake_get(url, **kw):
            if url in pages:
                return pages[url].encode()
            raise OSError("no")

        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            db_path, state = tmp / "pool.sqlite", tmp / "state"
            t1 = dt.datetime(2026, 12, 2, 9, 5, tzinfo=common.DHAKA)

            def run(at):
                with mock.patch.dict(os.environ, {"LYANNA_POOL": str(db_path), "LYANNA_NEWS_STATE": str(state)}), \
                     mock.patch.object(common, "http_get", side_effect=fake_get), \
                     mock.patch.object(pick, "gemini_json", side_effect=self._fake_gemini(calls)), \
                     mock.patch.object(build, "NEWS_DIR", tmp), \
                     mock.patch.object(run_daily, "NEWS_DIR", tmp), \
                     mock.patch.object(run_daily, "build_pages"), \
                     mock.patch.object(run_daily, "now_dhaka", return_value=at), \
                     mock.patch.object(build, "now_dhaka", return_value=at), \
                     mock.patch.object(sys, "argv", ["x", "--update", "--summary", str(tmp / "s.md")]):
                    return run_daily.main()

            self._pool_add(db_path, "rem", t1 - dt.timedelta(minutes=3))
            self.assertEqual(run(t1), 0)
            day1 = json.loads((tmp / "day/2026-12-02.json").read_text())
            self.assertEqual([x["id"] for x in day1["top"]], ["2026-12-02-01"])
            self.assertTrue(day1["partial"])
            self.assertEqual(quality.check_day(day1), [])
            n1 = len(calls)
            self.assertGreaterEqual(n1, 2)

            t2 = t1 + dt.timedelta(hours=1)                          # একই শিরোনাম: AI-ডাক ০, ফাইল অপরিবর্তিত
            self.assertEqual(run(t2), 0)
            self.assertEqual(len(calls), n1)
            self.assertEqual(json.loads((tmp / "day/2026-12-02.json").read_text()), day1)

            t3 = t2 + dt.timedelta(hours=1)                          # নতুন ১টা ঘটনা: ১টা যোগ, পুরোনো অক্ষরে অক্ষরে
            self._pool_add(db_path, "exp", t3 - dt.timedelta(minutes=3))
            self.assertEqual(run(t3), 0)
            day3 = json.loads((tmp / "day/2026-12-02.json").read_text())
            items3 = day3["top"] + day3["more"]
            self.assertEqual(len(items3), 2)
            self.assertEqual(items3[0], day1["top"][0])
            self.assertEqual(items3[1]["id"], "2026-12-02-02")
            self.assertIn("রপ্তানি", items3[1]["title"])
            self.assertEqual(day3["updated"], "2026-12-02T11:05+06:00")
            self.assertEqual(quality.check_day(day3), [])
            idx = json.loads((tmp / "index.json").read_text())
            self.assertEqual(idx["days"][0]["n"], 2)
            ai_rows = (state / "ai-calls.jsonl").read_text().splitlines()
            self.assertEqual(len(ai_rows), len(calls))                # প্রতিটা AI-ডাক খাতায়

    def test_held_goes_to_review_then_approved_prints(self):
        """দ-১২১: এক উৎসের ঘটনা অনুমোদন-সারিতে; ✅ পেলে পরের ঘণ্টায় ছাপা (উদ্ধৃতি মেলানো তবুও); ❌ হলে নয়।"""
        import os
        import pool
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import review_server as rs
        ev = self.EV["rem"]
        pages = {ev["urls"][0]: ev["pages"][0]}

        def fake_get(url, **kw):
            if url in pages:
                return pages[url].encode()
            raise OSError("no")
        calls = []
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            db_path, state, rdir = tmp / "pool.sqlite", tmp / "state", tmp / "review"
            t1 = dt.datetime(2026, 12, 2, 9, 5, tzinfo=common.DHAKA)

            def run(at):
                with mock.patch.dict(os.environ, {"LYANNA_POOL": str(db_path), "LYANNA_NEWS_STATE": str(state),
                                                  "LYANNA_REVIEW_DIR": str(rdir)}), \
                     mock.patch.object(common, "http_get", side_effect=fake_get), \
                     mock.patch.object(pick, "gemini_json", side_effect=self._fake_gemini(calls)), \
                     mock.patch.object(build, "NEWS_DIR", tmp), \
                     mock.patch.object(run_daily, "NEWS_DIR", tmp), \
                     mock.patch.object(run_daily, "build_pages"), \
                     mock.patch.object(run_daily, "now_dhaka", return_value=at), \
                     mock.patch.object(build, "now_dhaka", return_value=at), \
                     mock.patch.object(sys, "argv", ["x", "--update", "--summary", str(tmp / "s.md")]):
                    return run_daily.main()
            db = pool.connect(db_path)
            pool.ingest(db, [{"id": "r0", "src": "a.com", "kind": "news", "lang": "bn", "title": ev["titles"][0],
                              "desc": "d", "url": ev["urls"][0], "time": (t1 - dt.timedelta(minutes=3)).isoformat()}], [],
                        t1 - dt.timedelta(minutes=3))
            db.close()
            self.assertEqual(run(t1), 0)
            self.assertFalse((tmp / "day/2026-12-02.json").exists())          # এক উৎস → ছাপা নয়
            held = rs.pending(rdir, "khobor")
            self.assertEqual(len(held), 1)
            self.assertEqual(run(t1 + dt.timedelta(hours=1)), 0)               # আবার চালালে সারিতে নকল নয়
            self.assertEqual(len(rs.items(rdir, "khobor")), 1)
            rs.decide(rdir, "khobor", held[0]["id"], "yes")
            self.assertEqual(run(t1 + dt.timedelta(hours=2)), 0)
            day = json.loads((tmp / "day/2026-12-02.json").read_text())
            self.assertEqual(len(day["top"]), 1)
            self.assertIn("রেমিট্যান্স", day["top"][0]["title"])
            self.assertTrue(day["top"][0]["facts"])                            # উদ্ধৃতি মিলে টিকে থাকা তথ্য
            n = len(calls)
            self.assertEqual(run(t1 + dt.timedelta(hours=3)), 0)               # একবারই
            self.assertEqual(len(calls), n)


class ChromeFetch(unittest.TestCase):
    """দ-১১৯: ফিড না চললে Chrome-এ তালিকা-পাতা; robots.txt মানা; নিজস্ব প্রোফাইল; ফেসবুক কখনো নয়।"""
    UNTIL = dt.datetime(2026, 11, 4, 22, 30, tzinfo=common.DHAKA)
    PAGE = """<html><body><nav><a href="/national/123456/nav-link-should-be-skipped-here">নেভিগেশনের লম্বা একটা লিংক এখানে আছে</a></nav>
      <a href="/national/2026/11/30/104512">ঢাকায় নতুন মেট্রোরেল লাইনের কাজ শুরু হলো আজ</a>
      <a href="https://paper.bd/economy/104513">রপ্তানি আয় নভেম্বরে আগের মাসের চেয়ে বেড়েছে</a>
      <a href="/economy/104513">রপ্তানি আয় নভেম্বরে আগের মাসের চেয়ে বেড়েছে</a>
      <a href="/national">জাতীয় খবরের পুরো বিভাগ এখানে দেখুন সবাই</a>
      <a href="/tag/metro-rail-dhaka-city-news">মেট্রোরেল নিয়ে সব খবরের তালিকা এখানে পাবেন</a>
      <a href="/sports/104514">ছোট</a>
      <a href="https://www.facebook.com/paper/posts/1234567">ফেসবুকে আমাদের পাতার পোস্টটি দেখুন এখানে</a>
      <a href="https://other.com/n/999999">অন্য সাইটের একটা খবরের লিংক এখানে আছে</a>
    </body></html>"""

    def _fx(self, robots="User-agent: *\nAllow: /\n", profile="/Volumes/LyannaKaj/lyanna-news/chrome-profile"):
        import chrome_fetch
        opened = []

        def dom(u):
            opened.append(u)
            return self.PAGE

        def get(u, **kw):
            return robots.encode()
        fx = chrome_fetch.Fetcher(chrome="/x/chrome", profile=Path(profile), dom=dom,
                                  robots=chrome_fetch.Robots(getter=get))
        return fx, opened

    def test_headlines_from_page(self):
        import chrome_fetch
        got = chrome_fetch.headlines(self.PAGE, "https://paper.bd/")
        self.assertEqual([g["url"] for g in got], ["https://paper.bd/national/2026/11/30/104512",
                                                   "https://paper.bd/economy/104513"])
        self.assertTrue(all(g["time"] is None and g["desc"] == "" for g in got))
        many = "".join(f'<a href="/news-flash/45190{i}">খবরের শিরোনাম নম্বর {i} এখানে আছে আজ</a>' for i in range(6))
        many += '<a href="/news/climate-change-and-environment-news">জলবায়ু ও পরিবেশ বিভাগের সব খবর এখানে</a>'
        got = chrome_fetch.headlines(many, "https://bss.bd/")
        self.assertEqual(len(got), 6)                                         # id-ওয়ালা খবর থাকলে বিভাগের slug বাদ
        self.assertTrue(chrome_fetch.looks_like_story("https://unb.com.bd/category/Bangladesh/pm-gifts-badminton-sets/203911"))
        self.assertFalse(chrome_fetch.looks_like_story("https://unb.com.bd/subcategory/69/Artificial-Intelligence"))
        self.assertFalse(chrome_fetch.looks_like_story("https://unb.com.bd/category/Bangladesh/all-news-of-this-section"))

    def test_robots_disallow_means_no_open(self):
        fx, opened = self._fx(robots="User-agent: LyannaNewsBot\nDisallow: /\n")
        items, note = fx.fetch({"name": "প", "home": "https://paper.bd/", "chrome": True})
        self.assertIsNone(items)
        self.assertIn("robots", note)
        self.assertEqual(opened, [])
        fx, opened = self._fx(robots="User-agent: *\nDisallow: /national/\n")
        items, _ = fx.fetch({"name": "প", "home": "https://paper.bd/", "chrome": True})
        self.assertEqual([i["url"] for i in items], ["https://paper.bd/economy/104513"])   # নিষিদ্ধ পথের খবর বাদ

    def test_robots_403_blocks_404_allows(self):
        import chrome_fetch

        def raiser(code):
            def g(u, **kw):
                e = OSError("x")
                e.code = code
                raise e
            return g
        self.assertFalse(chrome_fetch.Robots(getter=raiser(403)).allowed("https://a.bd/x"))
        self.assertTrue(chrome_fetch.Robots(getter=raiser(404)).allowed("https://a.bd/x"))
        self.assertFalse(chrome_fetch.Robots(getter=raiser(None)).allowed("https://a.bd/x"))   # পড়াই গেল না → নিষেধ

    def test_never_facebook_or_personal_profile(self):
        import chrome_fetch
        for bad in ["/Users/p/Library/Application Support/Google/Chrome Beta/Default",
                    "/Users/p/lyanna-fb-browser/chrome-profile", "/tmp/other"]:
            self.assertFalse(chrome_fetch.safe_profile(Path(bad)), bad)
            fx, opened = self._fx(profile=bad)
            self.assertFalse(fx.ready)
            self.assertEqual(fx.fetch({"name": "প", "home": "https://paper.bd/", "chrome": True})[0], None)
            self.assertEqual(opened, [])
        self.assertIsNone(chrome_fetch.dump_dom("https://www.facebook.com/x", "/x/chrome",
                                                Path("/Volumes/LyannaKaj/lyanna-news/chrome-profile")))
        fx, opened = self._fx()
        self.assertIsNone(fx.fetch({"name": "ফ", "chrome": ["https://m.facebook.com/groups/1"]})[0])
        self.assertEqual(opened, [])

    def test_collect_uses_chrome_only_when_feeds_fail(self):
        fx, opened = self._fx()
        RSSX = RSS.format(t="ফিডের খবর", u="https://paper.bd/n/1", d="d", p="Wed, 04 Nov 2026 10:00:00 +0600")

        def run(feed, site):
            def fake_get(url, **kw):
                if url in site:
                    return site[url].encode()
                e = OSError("no")
                e.code = 404
                raise e
            with mock.patch.object(collect, "read_json", return_value={"feeds": [feed]}), \
                 mock.patch.object(collect, "http_get", side_effect=fake_get), \
                 mock.patch.object(collect, "_chrome", return_value=fx):
                return collect.collect(self.UNTIL)
        feed = {"name": "পত্রিকা", "url": "https://paper.bd/rss", "home": "https://paper.bd/", "lang": "bn", "kind": "news", "chrome": True}
        items, health = run(feed, {"https://paper.bd/rss": RSSX})
        self.assertEqual([i["title"] for i in items], ["ফিডের খবর"])
        self.assertEqual(opened, [])                                          # ফিড চলে → Chrome খোলা হয়নি
        items, health = run(feed, {})
        self.assertEqual(len(items), 2)
        self.assertTrue(health[0]["chrome"])
        self.assertEqual(opened, ["https://paper.bd/"])
        opened.clear()
        items, health = run({**feed, "chrome": False}, {})
        self.assertEqual((items, opened), ([], []))                          # চিহ্ন না থাকলে Chrome নয়
        self.assertFalse(health[0]["ok"])

    def test_sources_chrome_flags(self):
        cfg = json.loads((Path(__file__).parent / "sources.json").read_text(encoding="utf-8"))
        marked = [f["name"] for f in cfg["feeds"] if f.get("chrome")]
        self.assertGreaterEqual(len(marked), 5)
        import chrome_fetch
        for f in cfg["feeds"]:
            if f.get("chrome"):
                self.assertTrue(chrome_fetch.Fetcher(chrome="", profile=None).pages_for(f), f["name"])


class EditorReport(unittest.TestCase):
    """দ-১২২: প্রধান সম্পাদকের প্রতিবেদন — সংখ্যা খাতার সঙ্গে মেলে, অন্য দিনের সারি গোনে না, ফাইল লেখে।"""

    def test_report_matches_ledgers(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import editor_report as er
        import pool
        with tempfile.TemporaryDirectory() as td:
            t = Path(td)
            db = pool.connect(t / "pool.sqlite")
            D = pool.DHAKA
            day = dt.datetime(2026, 11, 30, 10, tzinfo=D)
            items = [{"url": f"https://a.bd/{i}", "src": "প্রথম আলো", "title": f"খবর {i}"} for i in range(5)]
            items += [{"url": "https://b.bd/1", "src": "বিবিসি বাংলা", "title": "অন্য"}]
            pool.ingest(db, items, [{"name": "প্রথম আলো", "ok": True, "n": 5},
                                    {"name": "বাসস", "ok": False, "error": "ফিড নয়"}], day)
            pool.ingest(db, [{"url": "https://a.bd/next", "src": "প্রথম আলো", "title": "পরের দিন"}], [],
                        day + dt.timedelta(days=1))
            db.close()
            repo = t / "repo"
            (repo / "news" / "day").mkdir(parents=True)
            (repo / "news" / "day" / "2026-11-30.json").write_text(json.dumps({"top": [{}, {}], "more": [{}]}), encoding="utf-8")
            rev = t / "review"; rev.mkdir()
            (rev / "khobor.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in [
                {"id": "x", "date": "2026-11-30", "title": "আটকে ১"}, {"id": "y", "date": "2026-11-29", "title": "আগের"}]) + "\n",
                encoding="utf-8")
            logs = t / "logs"; logs.mkdir()
            (logs / "ai-calls.jsonl").write_text('{"ts":"2026-11-30T09:00:00+06:00"}\n{"ts":"2026-11-30T14:00:00+06:00"}\n'
                                                 '{"ts":"2026-11-29T22:00:00+06:00"}\n', encoding="utf-8")
            led = t / "ship-ledger.jsonl"
            led.write_text("\n".join(json.dumps(r) for r in [
                {"ts": "2026-11-30T07:05:00+06:00", "slot": "2026-11-30@07", "month": "2026-11", "result": "push"},
                {"ts": "2026-11-30T14:05:00+06:00", "slot": "2026-11-30@14", "month": "2026-11", "result": "fail"},
                {"ts": "2026-11-30T18:05:00+06:00", "slot": "2026-11-30@18", "month": "2026-11", "result": "push"},
                {"ts": "2026-11-29T22:05:00+06:00", "slot": "2026-11-29@22", "month": "2026-11", "result": "push"}]) + "\n")
            r = er.gather("2026-11-30", pool_db=t / "pool.sqlite", repo=repo, logs=logs, review=rev, ledger=led,
                          ssd_root=t, now=dt.datetime(2026, 12, 1, 7, 30, tzinfo=D))
            self.assertEqual(r["headlines"], 6)
            self.assertEqual(r["by_src"], {"প্রথম আলো": 5, "বিবিসি বাংলা": 1})
            self.assertEqual(r["printed"], 3)
            self.assertEqual(r["held"], 1)
            self.assertEqual([f["name"] for f in r["feeds_down"]], ["বাসস"])
            self.assertEqual((r["pushes"], r["push_fails"]), (2, 1))
            self.assertEqual(r["ai_calls"], 2)
            self.assertIsNotNone(r["ssd_free_gb"])
            out = t / "reports"
            self.assertEqual(er.due(dt.datetime(2026, 12, 1, 6, 59, tzinfo=D), out), None)
            self.assertEqual(er.due(dt.datetime(2026, 12, 1, 7, 1, tzinfo=D), out), "2026-11-30")
            p = er.write(r, out)
            h = p.read_text(encoding="utf-8")
            self.assertIn("৬", h)
            self.assertIn("বাসস", h)
            self.assertEqual(er.due(dt.datetime(2026, 12, 1, 9, tzinfo=D), out), None)   # দিনে একবারই
            self.assertEqual(json.loads((out / "2026-11-30.json").read_text(encoding="utf-8"))["printed"], 3)


class EpaperPdf(unittest.TestCase):
    def test_ensure_once_and_hash(self):
        """দ-১৩৬খ: পাতা থাকলে PDF একবার; পাতা না বদলালে আর নয়; "PDF নামান" বোতামে ছাপ বদলায় না; পাতা নেই → কিছু নয়।"""
        import epaper_pdf
        with tempfile.TemporaryDirectory() as td:
            nd = Path(td) / "news"
            calls = []

            def fake(root, date, out):
                calls.append((root, date))
                out.write_bytes(b"%PDF" + b"x" * 2000)
                return True
            self.assertEqual(epaper_pdf.ensure(None, nd, fake), [])           # পাতা নেই
            d = nd / "epaper" / "2026-12-01"
            d.mkdir(parents=True)
            page = "<html><head></head><body><nav><a href=\"/news/2026/11/30/\">ফিরুন</a></nav></body></html>"
            (d / "index.html").write_text(page, encoding="utf-8")
            got = epaper_pdf.ensure(None, nd, fake)
            self.assertEqual(got, ["news/epaper/2026-12-01/dainik-lyanna-2026-12-01.pdf", "news/epaper/2026-12-01/pdf.json"])
            self.assertEqual(calls, [(Path(td), "2026-12-01")])
            meta = json.loads((d / "pdf.json").read_text(encoding="utf-8"))
            self.assertEqual(meta["kb"], 1)
            with_btn = page.replace("</nav>", '<a href="/news/epaper/2026-12-01/dainik-lyanna-2026-12-01.pdf" download>PDF নামান</a></nav>')
            (d / "index.html").write_text(with_btn, encoding="utf-8")
            self.assertEqual(epaper_pdf.ensure(None, nd, fake), [])           # শুধু বোতাম এল → আবার নয়
            (d / "index.html").write_text(with_btn.replace("ফিরুন", "ফিরে যান"), encoding="utf-8")
            self.assertEqual(len(epaper_pdf.ensure(None, nd, fake)), 2)      # পাতা বদলাল → আবার
            self.assertEqual(len(calls), 2)
            self.assertFalse(epaper_pdf.ensure(None, nd, lambda *a: False))  # Chrome নেই → কিছু নয়, ভাঙে না

    def test_print_fonts_present(self):
        """ছাপার স্থির ফন্ট (Type 3 এড়াতে) রিপোতে আছে, CSS-এ সব ফাইলের নাম ঠিক।"""
        import epaper_pdf
        for f in re.findall(r"/_pdf/([^)]+)\)", epaper_pdf.PDF_CSS):
            self.assertTrue((epaper_pdf.FONTS / f).is_file(), f)


class ReviewQueue(unittest.TestCase):
    """দ-১২০: অনুমোদন-সারি — শুধু 127.0.0.1, ✅/❌ খাতায়, চিহ্ন ছাড়া নয়, দিনে একবার বার্তা।"""

    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import review_server
        self.rs = review_server
        self.td = tempfile.TemporaryDirectory()
        self.base = Path(self.td.name)
        rows = [{"id": "a1", "title": "আটকে থাকা খবর ১", "url": "https://x.bd/1", "note": "এক উৎসে"},
                {"id": "a2", "title": "আটকে থাকা খবর ২", "url": "https://x.bd/2"}]
        (self.base / "khobor.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8")
        (self.base / "poramorsho.jsonl").write_text(json.dumps({"id": "p1", "title": "পরামর্শ", "summary": "পুরোনো সার"}, ensure_ascii=False) + "\n", encoding="utf-8")

    def tearDown(self):
        self.td.cleanup()

    def test_decide_and_lists(self):
        rs, b = self.rs, self.base
        self.assertEqual(len(rs.pending(b, "khobor")), 2)
        rs.decide(b, "khobor", "a1", "yes")
        rs.decide(b, "khobor", "a2", "no")
        rs.decide(b, "poramorsho", "p1", "yes", summary="  নতুন   সার ")
        self.assertEqual(rs.pending(b, "khobor"), [])
        self.assertEqual([r["id"] for r in rs.approved(b, "khobor")], ["a1"])
        self.assertEqual(rs.rejected_ids(b, "khobor"), {"a2"})
        self.assertEqual(rs.approved(b, "poramorsho")[0]["summary"], "নতুন সার")
        self.assertEqual(len((b / "decisions.jsonl").read_text(encoding="utf-8").splitlines()), 3)   # শুধু যোগ
        with self.assertRaises(ValueError):
            rs.decide(b, "khobor", "nai", "yes")
        with self.assertRaises(ValueError):
            rs.decide(b, "onno", "a1", "yes")

    def test_server_local_only_and_token(self):
        import threading
        import urllib.request
        import urllib.error
        rs = self.rs
        with self.assertRaises(ValueError):
            rs.serve(self.base, host="0.0.0.0", port=0)
        srv = rs.serve(self.base, port=0)
        self.assertEqual(srv.server_address[0], "127.0.0.1")
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        try:
            html = urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=5).read().decode()
            self.assertIn("আটকে থাকা খবর ১", html)
            import re
            tok = re.search(r"name=t value='([^']+)'", html).group(1)
            req = urllib.request.Request(f"http://127.0.0.1:{port}/", headers={"Host": "evil.example"})
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(req, timeout=5)
            self.assertEqual(e.exception.code, 403)
            bad = urllib.parse.urlencode({"list": "khobor", "id": "a1", "verdict": "yes", "t": "x"}).encode()
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/decide", data=bad, timeout=5)
            self.assertEqual(e.exception.code, 403)
            self.assertFalse((self.base / "decisions.jsonl").exists())
            ok = urllib.parse.urlencode({"list": "khobor", "id": "a1", "verdict": "yes", "t": tok}).encode()
            urllib.request.urlopen(f"http://127.0.0.1:{port}/decide", data=ok, timeout=5)
            self.assertEqual([r["id"] for r in rs.approved(self.base, "khobor")], ["a1"])
        finally:
            srv.shutdown()
            srv.server_close()

    def test_notify_once_a_day(self):
        sent = []
        d = dt.date(2026, 12, 1)
        self.assertEqual(self.rs.notify_once(self.base, notify=lambda *a: sent.append(a), today=d), 3)
        self.rs.notify_once(self.base, notify=lambda *a: sent.append(a), today=d)
        self.assertEqual(len(sent), 1)
        for i in ("a1", "a2"):
            self.rs.decide(self.base, "khobor", i, "no")
        self.rs.decide(self.base, "poramorsho", "p1", "no")
        self.assertEqual(self.rs.notify_once(self.base, notify=lambda *a: sent.append(a), today=dt.date(2026, 12, 2)), 0)
        self.assertEqual(len(sent), 1)


class Advice(unittest.TestCase):
    """দ-১২৭: পরামর্শের সারি — শুধু প্রকাশ্য, স্থায়ী লিংক, ≤৬০ শব্দ, টানা মিল <৮; বন্ধ গ্রুপ কখনো নয়; একবারই।"""

    def setUp(self):
        import advice
        self.a = advice
        self.td = tempfile.TemporaryDirectory()
        self.base = Path(self.td.name)

    def tearDown(self):
        self.td.cleanup()

    def row(self, **kw):
        r = {"id": "a91c03e2b7d4", "public": True, "permalink": "https://www.facebook.com/groups/bcsprep/posts/1234567890",
             "speaker_name": "নমুনা নাম", "speaker_role": "৪৩তম বিসিএস, প্রশাসন", "speaker_basis": "post",
             "posted_on": "2026-11-28", "topic": "strategy", "summary": "প্রিলিতে আগে সিলেবাস ভাগ করে নিন।", "overlap8": 3}
        r.update(kw)
        return r

    def ok_fetch(self, url):
        return 200, url, '<meta property="og:description" content="x">'

    def test_good_row_goes_once(self):
        a = self.a
        self.assertEqual(a.to_review([self.row(), self.row()], self.base, fetch=self.ok_fetch, log=lambda *_: None), 1)
        self.assertEqual(a.to_review([self.row()], self.base, fetch=self.ok_fetch, log=lambda *_: None), 0)
        rows = [json.loads(l) for l in (self.base / "poramorsho.jsonl").read_text(encoding="utf-8").splitlines()]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["url"], "https://www.facebook.com/groups/bcsprep/posts/1234567890")
        self.assertIn("৪৩তম বিসিএস", rows[0]["title"])

    def test_closed_or_private_never_queued(self):
        a, q = self.a, lambda *_: None
        bad = [self.row(id="1", public=False), self.row(id="2", group_privacy="private"),
               self.row(id="3", group_privacy="unknown")]
        self.assertEqual(a.to_review(bad, self.base, fetch=self.ok_fetch, log=q), 0)
        login = lambda u: (200, "https://www.facebook.com/login/?next=x", "")
        wall = lambda u: (200, u, "<html>This content isn't available right now</html>")
        self.assertEqual(a.to_review([self.row(id="4")], self.base, fetch=login, log=q), 0)
        self.assertEqual(a.to_review([self.row(id="5")], self.base, fetch=wall, log=q), 0)

        def boom(u):
            raise OSError("নেট নেই")
        self.assertEqual(a.to_review([self.row(id="6")], self.base, fetch=boom, log=q), 0)
        self.assertFalse((self.base / "poramorsho.jsonl").exists())

    def test_link_words_overlap_rules(self):
        a, q = self.a, lambda *_: None
        bad = [self.row(id="l1", permalink="https://web.facebook.com/groups/x/posts/1"),
               self.row(id="l2", permalink="https://www.facebook.com/groups/x/posts/1?__cft__=abc"),
               self.row(id="l3", permalink="https://www.facebook.com/permalink.php?story_fbid=1"),
               self.row(id="w", summary=" ".join(["শব্দ"] * 61)),
               self.row(id="o1", overlap8=8), self.row(id="o2", overlap8=None),
               self.row(id="n", speaker_role=""), self.row(id="b", speaker_basis="guess"),
               self.row(id="t", topic="circular"), self.row(id="s", summary="")]
        for r in bad:
            self.assertTrue(a.problems(r), r["id"])
        self.assertEqual(a.to_review(bad, self.base, fetch=self.ok_fetch, log=q), 0)
        self.assertEqual(a.problems(self.row()), [])
        self.assertEqual(a.longest_run("এক দুই তিন চার পাঁচ", "শূন্য দুই তিন চার ছয়"), 3)

    def test_main_empty_says_no_posts(self):
        import os
        import io
        import contextlib
        with mock.patch.dict(os.environ, {"LYANNA_PORAMORSHO_DIR": str(self.base / "nai"),
                                          "LYANNA_REVIEW_DIR": str(self.base)}):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(self.a.main([]), 0)
        self.assertIn("প্রকাশ্য পোস্ট নেই", buf.getvalue())


class Pahara(unittest.TestCase):
    """দ-১৩১: বট ২ ঘণ্টা না চললে একবার বার্তা, ফিরলে একবার; অনুমোদন-সারি বন্ধেও।"""

    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import pahara
        self.p = pahara
        self.td = tempfile.TemporaryDirectory()
        self.root = Path(self.td.name)
        self.sent = []

    def tearDown(self):
        self.td.cleanup()

    def beat(self, when):
        import os
        hb = self.root / "logs" / "heartbeat"
        hb.mkdir(parents=True, exist_ok=True)
        (hb / "news").write_text("x")
        os.utime(hb / "news", (when.timestamp(), when.timestamp()))

    def run_at(self, now, port=True):
        return self.p.check(self.root, now=now, notify=self.sent.append, port_check=lambda _p: port)

    def test_stop_alert_once_then_recover(self):
        t0 = dt.datetime(2026, 11, 30, 10, 0)
        self.beat(t0)
        self.assertEqual(self.run_at(t0 + dt.timedelta(minutes=90)), [])
        self.assertEqual(len(self.run_at(t0 + dt.timedelta(hours=2, minutes=5))), 1)   # ২ ঘণ্টায় বার্তা
        self.assertEqual(self.run_at(t0 + dt.timedelta(hours=3)), [])                   # একবারই
        self.beat(t0 + dt.timedelta(hours=3, minutes=10))
        back = self.run_at(t0 + dt.timedelta(hours=3, minutes=20))
        self.assertEqual(len(back), 1)
        self.assertIn("আবার চলছে", back[0])
        self.assertTrue((self.root / "logs" / "heartbeat" / "pahara").exists())

    def test_old_log_fallback_and_port(self):
        import os
        now = dt.datetime(2026, 11, 30, 12, 0)
        log = self.root / "news-bot" / "news-bot.log"
        log.parent.mkdir(parents=True)
        log.write_text("x")
        os.utime(log, (now.timestamp() - 600, now.timestamp() - 600))
        self.assertEqual(self.run_at(now), [])                 # হৃদস্পন্দন-ফাইল নেই, লগ নতুন → ঠিক
        msgs = self.run_at(now, port=False)
        self.assertEqual(len(msgs), 1)
        self.assertIn("অনুমোদন-সারি", msgs[0])


class Beats(unittest.TestCase):
    """দ-১৩৭: রিপোর্টার-খাতা — এক লাইন করে, লিংক/লম্বা লেখা নয়, অচেনা নাম নয়, আজকের মোট।"""

    def setUp(self):
        sys.path.insert(0, str(Path(__file__).parent / "mac"))
        import beat
        self.b = beat
        self.td = tempfile.TemporaryDirectory()
        self.path = Path(self.td.name) / "logs" / "beats.jsonl"
        self.known = beat.reporters()

    def tearDown(self):
        self.td.cleanup()

    def test_reporters_file(self):
        ids = list(self.known)
        self.assertEqual(len(ids), len(set(ids)))
        for rid in ("rashed", "mitu", "jui", "tanvir", "nasrin", "abir", "sompadok", "prodhan", "prokashok"):
            self.assertIn(rid, self.known)
        repo = Path(__file__).resolve().parents[2]
        for r in self.known.values():
            for k in ("name", "role", "beat", "color", "kind"):
                self.assertTrue(r.get(k), (r["id"], k))
            if r.get("script"):
                self.assertTrue((repo / r["script"]).exists(), r["script"])

    def test_record_and_summary(self):
        t = dt.datetime(2026, 12, 1, 9, 0, tzinfo=self.b.DHAKA)
        row = self.b.record("rashed", "খবরের ফিড", 12, True, "দেখুন https://x.com/a " + "অ" * 200,
                            now=t, path=self.path, known=self.known, started=t - dt.timedelta(seconds=40))
        self.assertEqual(row["n"], 12)
        self.assertEqual(row["sec"], 40)
        self.assertNotIn("http", row["note"])
        self.assertLessEqual(len(row["note"]), 80)
        self.b.record("rashed", "খবরের ফিড", 3, True, now=t + dt.timedelta(hours=1), path=self.path, known=self.known)
        self.b.record("mitu", "নোটিশ", 5, False, now=t, path=self.path, known=self.known)
        self.b.record("rashed", "খবরের ফিড", 7, True, now=t - dt.timedelta(days=1), path=self.path, known=self.known)
        rows = self.b.read(self.path)
        self.assertEqual(len(rows), 4)
        s = {x["id"]: x for x in self.b.summary(rows, self.known, "2026-12-01")}
        self.assertEqual(s["rashed"]["today"], 15)        # গতকালেরটা গোনা নয়
        self.assertEqual(s["mitu"]["today"], 0)           # ব্যর্থ চালানো গোনা নয়
        self.assertFalse(s["mitu"]["ok"])
        self.assertIsNone(s["abir"]["last"])
        for x in s.values():                              # দ-১৪১-এর JSON-এ শুধু নিরাপদ ঘর
            self.assertEqual(set(x), {"id", "name", "role", "kind", "active", "last", "where", "ok", "today"})

    def test_unknown_and_no_place(self):
        with self.assertRaises(ValueError):
            self.b.record("keu-na", "x", 1, path=self.path, known=self.known)
        self.b.safe("keu-na", "x", 1)                     # বটের ভেতরে: ভুলে থামে না
        self.assertFalse(self.path.exists())
        orig = self.b.ledger
        self.b.ledger = lambda root=None: None
        try:
            self.assertIsNone(self.b.record("rashed", "x", 1, known=self.known))
        finally:
            self.b.ledger = orig

    def test_split_nasrin(self):
        """দ-১৩৯: সরকারি/আন্তর্জাতিক উৎস নাসরিনের, বাকি রাশেদের; নাসরিনের উৎস reporters.json-এর feeds-এ সত্যিই আছে।"""
        per = self.b.split({"প্রথম আলো": 5, "বিশ্বব্যাংক": 2, "জাতিসংঘ সংবাদ": 1, "অজানা": 1}, self.known)
        self.assertEqual(per, {"rashed": 6, "nasrin": 3})
        self.assertEqual(self.b.split({}, self.known), {"rashed": 0})
        names = {f["name"] for f in json.loads((Path(__file__).parent / "sources.json").read_text(encoding="utf-8"))["feeds"]}
        for f in self.known["nasrin"]["feeds"]:
            self.assertIn(f, names)

    def _env(self):
        old = _os.environ.get("LYANNA_BEATS")
        _os.environ["LYANNA_BEATS"] = str(self.path)
        self.addCleanup(lambda: _os.environ.__setitem__("LYANNA_BEATS", old or "off"))

    def test_pool_counts_by_source(self):
        import pool
        db = pool.connect(Path(self.td.name) / "pool.sqlite")
        now = dt.datetime(2026, 12, 1, 9, 0, tzinfo=self.b.DHAKA)
        items = [{"id": "a", "src": "বিশ্বব্যাংক", "title": "এক", "url": "https://worldbank.org/n/1"},
                 {"id": "b", "src": "প্রথম আলো", "title": "দুই", "url": "https://prothomalo.com/a/2"}]
        by = {}
        self.assertEqual(pool.ingest(db, items, [], now, by), 2)
        self.assertEqual(by, {"বিশ্বব্যাংক": 1, "প্রথম আলো": 1})
        by2 = {}
        self.assertEqual(pool.ingest(db, items, [], now, by2), 0)   # নকল আর গোনা নয়
        self.assertEqual(by2, {})
        db.close()

    def test_publisher_and_archive_write_beats(self):
        self._env()
        import slots
        led = Path(self.td.name) / "ship-ledger.jsonl"
        t = dt.datetime(2026, 12, 15, 7, 5, tzinfo=self.b.DHAKA)
        slots.flush(t, lambda: True, lambda: "নকল", path=led, log=lambda *_: None)
        slots.flush(t.replace(hour=14), lambda: True, lambda: (_ for _ in ()).throw(RuntimeError("x")), path=led, log=lambda *_: None)
        slots.flush(t.replace(hour=5), lambda: True, lambda: "নকল", path=led, log=lambda *_: None)   # খেপ নয় → লাইন নয়
        rows = [r for r in self.b.read(self.path) if r["id"] == "prokashok"]
        self.assertEqual([(r["n"], r["ok"]) for r in rows], [(1, True), (0, False)])
        import archive
        orig = archive.SITES, archive.load_cache, archive.save_cache
        archive.SITES, archive.load_cache, archive.save_cache = [], (lambda: {}), (lambda c: None)
        try:
            archive.collect_day(dt.date(2026, 11, 1))
        finally:
            archive.SITES, archive.load_cache, archive.save_cache = orig
        ab = [r for r in self.b.read(self.path) if r["id"] == "abir"]
        self.assertEqual(len(ab), 1)
        self.assertEqual(ab[0]["n"], 0)
        self.assertFalse(ab[0]["ok"])


class YouTube(unittest.TestCase):
    """দ-১৩৮: তানভীর — শুধু শিরোনাম-লিংক ভেতরের ভাণ্ডারে; ছাপা নয়; ক/খ মূল খবরে মিললে তবেই "মিলেছে"।"""

    FEED = b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
<entry><title>\u09aa\u09c7\u099f\u09cd\u09b0\u09cb\u09ac\u09be\u0982\u09b2\u09be \u09a8\u09bf\u09af\u09bc\u09cb\u0997 \u09aa\u09b0\u09c0\u0995\u09cd\u09b7\u09be\u09b0 \u09a4\u09be\u09b0\u09bf\u0996 \u0998\u09cb\u09b7\u09a3\u09be</title>
<link rel="alternate" href="https://www.youtube.com/watch?v=abc"/><published>2026-12-01T03:00:00+00:00</published>
<media:group><media:description>LONG VIDEO TEXT</media:description></media:group></entry>
<entry><title>old</title><link rel="alternate" href="https://www.youtube.com/watch?v=old"/>
<published>2026-11-20T03:00:00+00:00</published></entry></feed>"""

    def setUp(self):
        import youtube
        self.y = youtube
        self.tmp = tempfile.TemporaryDirectory()
        self.db = youtube.connect(Path(self.tmp.name) / "video.sqlite")
        self.now = dt.datetime(2026, 12, 1, 10, 0, tzinfo=youtube.DHAKA)

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def get(self, url, timeout=20):
        self.urls.append(url)
        if "@" in url:
            return b'<link rel="alternate" type="application/rss+xml" href="https://www.youtube.com/feeds/videos.xml?channel_id=UCaaaaaaaaaaaaaaaaaaaaaa">'
        return self.FEED.decode("unicode_escape").encode("utf-8")

    def test_channels_in_sources_not_in_feeds(self):
        chans = self.y.channels()
        self.assertGreaterEqual(len(chans), 3)
        names = {f["name"] for f in json.loads((Path(__file__).parent / "sources.json").read_text("utf-8"))["feeds"]}
        for c in chans:
            self.assertEqual(c["kind"], "video")
            self.assertNotIn(c["name"], names)
            self.assertRegex(c["channel_id"], r"^UC[0-9A-Za-z_-]{22}$")

    def test_collect_stores_titles_only_recent(self):
        self.urls = []
        new, ok, errs = self.y.collect(self.db, [{"name": "ক", "handle": "x", "kind": "video"}], self.now, get=self.get)
        self.assertEqual((new, ok, errs), (1, 1, []))
        self.assertTrue(any("channel_id=UCaaaaaaaaaaaaaaaaaaaaaa" in u for u in self.urls))
        cols = [r[1] for r in self.db.execute("PRAGMA table_info(leads)")]
        self.assertNotIn("desc", cols)
        dump = "\n".join(str(tuple(r)) for r in self.db.execute("SELECT * FROM leads"))
        self.assertNotIn("LONG VIDEO TEXT", dump)
        self.urls = []
        self.y.collect(self.db, [{"name": "ক", "handle": "x", "kind": "video"}], self.now, get=self.get)
        self.assertFalse(any("@" in u for u in self.urls))          # channel_id মনে থাকে

    def test_bad_channel_does_not_stop(self):
        def bad(url, timeout=20):
            raise OSError("বন্ধ")
        new, ok, errs = self.y.collect(self.db, [{"name": "খ", "channel_id": "UC" + "b" * 22, "kind": "video"}],
                                       self.now, get=bad)
        self.assertEqual((new, ok, len(errs)), (0, 0, 1))

    def test_corroborate_only_trusted_tiers(self):
        title = "পেট্রোবাংলা নিয়োগ পরীক্ষার তারিখ ঘোষণা"
        items = [{"src": "গুজব", "title": title, "url": "u1"},
                 {"src": "প্রথম আলো", "title": "পেট্রোবাংলার নিয়োগ পরীক্ষার তারিখ ঘোষণা করা হলো", "url": "u2"}]
        tiers = {"গুজব": "গ", "প্রথম আলো": "ক"}
        m = self.y.corroborate(title, items, tiers)
        self.assertEqual(m["url"], "u2")
        self.assertIsNone(self.y.corroborate(title, items[:1], tiers))
        self.assertIsNone(self.y.corroborate("লাইভ সংবাদ", items, tiers))

    def test_corroborate_ignores_date_and_show_tail(self):
        # ১/১২-এর আসল ভুল মিল: অনুষ্ঠানের লেজের তারিখ মিলে নাসার ছবির পাতা "মিলেছিল"
        title = "নাশকতা: পোশাক শিল্প ও জাতীয় অর্থনীতির ভবিষ্যৎ? | মুক্তবাক | Muktobak | 30 November 2026 | Channel 24"
        items = [{"src": "নাসা", "title": "APOD 2026 November 30: Supermoon before Star Cluster", "url": "n1"}]
        self.assertIsNone(self.y.corroborate(title, items, {"নাসা": "ক"}))
        self.assertEqual(self.y.words("৩০ নভেম্বর 2026 বিএনপি"), {"বিএনপি"})
        self.assertEqual(self.y.headline("গিজারে জরিমানা#channel24 | BNP"), "গিজারে জরিমানা")

    def test_reporter_active_and_never_printed(self):
        reps = {r["id"]: r for r in json.loads((Path(__file__).parent / "reporters.json").read_text("utf-8"))["reporters"]}
        self.assertEqual(reps["tanvir"]["script"], "scripts/news/youtube.py")
        self.assertTrue(reps["tanvir"].get("active", True))
        for f in ("build.py", "build_pages.py", "epaper.py", "telegram.py", "run_daily.py", "update.py"):
            self.assertNotIn("youtube", (Path(__file__).parent / f).read_text("utf-8").lower(), f)


if __name__ == "__main__":
    unittest.main(verbosity=1)
