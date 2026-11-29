// গ-৬/গ-৭: /epaper/ পাতা, আসল news/ JSON দিয়ে (শুধু পড়া), /api/fact/day নকল; হেডলেস ব্রাউজারে।
// চালানো: node tools/redesign/test_epaper.mjs [ছবির-ফোল্ডার]
import {createRequire} from 'node:module';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = process.argv[2] || '';
const O = 'http://t.local', TYPE = {css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', svg: 'image/svg+xml', json: 'application/json', html: 'text/html'};
const FACT = {rows: [{id: 1, claim: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে', verdict: 'false', ans: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫।', src: [], name: 'একজন শিক্ষার্থী', day: '2026-11-28'},
  {id: 2, claim: 'বাংলাদেশের সংবিধান প্রথম সংশোধন হয় ১৯৭৩ সালে', verdict: 'true', ans: 'প্রথম সংশোধনী পাস হয় ১৫ জুলাই ১৯৭৩।', src: [], name: 'একজন শিক্ষার্থী', day: '2026-11-28'}]};
const b = await chromium.launch();
let n = 0; const ok = s => { n++; console.log('পাশ', n, s); };
async function open(path, o = {}) {
  const c = await b.newContext({viewport: o.vp || {width: 390, height: 844}, javaScriptEnabled: o.js !== false, colorScheme: o.dark ? 'dark' : 'light'});
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.route(O + '/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/fact/day') return o.fact === false ? r.fulfill({status: 503, body: '{}'}) : r.fulfill({contentType: 'application/json', body: JSON.stringify(u.searchParams.get('d') === '2026-11-28' ? FACT : {rows: []})});
    let f = join(ROOT, u.pathname); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    return existsSync(f) ? r.fulfill({body: readFileSync(f), contentType: TYPE[f.split('.').pop()] || 'application/octet-stream'}) : r.fulfill({status: 404, body: ''});
  });
  await p.goto(O + path); await p.waitForTimeout(900);
  return {c, p, errs};
}
const info = p => p.evaluate(() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0 && !e.closest('[hidden]'); };
  const all = [...document.querySelectorAll('header a,header button,main a,main button')].filter(vis);
  return {sw: document.documentElement.scrollWidth, where: (document.getElementById('where') || {}).textContent, ed: (document.getElementById('ed') || {}).textContent,
    own: all.filter(e => !e.closest('.pp-lead,.pp-st,.ep-dl')).length, small: all.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 20)),
    pages: [...document.querySelectorAll('.ep-pg')].map(s => s.getAttribute('aria-label')), text: document.querySelector('main').innerText};
});
const check = (s, errs, k) => {
  assert.deepEqual(errs, [], k + ': কনসোল'); assert.equal(s.sw <= (s.vw || 390) ? s.sw : -1, s.sw, k);
  assert.deepEqual(s.small, [], k + ': ৪৪px'); assert.ok(s.own <= 8, k + ': চাপার জিনিস ' + s.own); assert.ok(!/!|শিগগির/.test(s.text), k + ': নিষেধ-শব্দ');
};
const shot = async (p, name) => { if (OUT) await p.screenshot({path: join(OUT, 'ep-' + name + '.png')}); };

// ১. ২৮/১১ (৩ খবর): ৩ পাতা, নামফলক, প্রথম পাতা
let {c, p, errs} = await open('/epaper/?d=2026-11-28');
let s = await info(p);
assert.match(s.ed, /^ঢাকা · শনিবার, ২৮ নভেম্বর ২০২৬ · ১৩ অগ্রহায়ণ ১৪৩৩ · সংখ্যা [০-৯]+$/); // সংখ্যা = news/index.json-এ দিনের ক্রম, বট পুরোনো দিন যোগ করলে বদলায়
assert.deepEqual(s.pages, ['প্রথম পাতা', 'ফ্যাক্ট চেক', 'পরীক্ষার পাতা']);
assert.equal(s.where, 'পাতা ১ / ৩ · প্রথম পাতা'); assert.equal(s.sw, 390);
check(s, errs, '২৮ প্রথম'); ok('২৮/১১: নামফলক (বঙ্গাব্দ, সংখ্যা), ৩ পাতা (খালি ভাগ বাদ), চাপার জিনিস ' + s.own);
await shot(p, '28-p1');
// পরের পাতা বোতামে, তারপর টেনে
await p.click('#next'); await p.waitForTimeout(700); s = await info(p);
assert.equal(s.where, 'পাতা ২ / ৩ · ফ্যাক্ট চেক'); assert.match(s.text, /আংশিক|ভুল/); check(s, errs, '২৮ ফ্যাক্ট');
await shot(p, '28-p2'); ok('পরের পাতা বোতাম → ফ্যাক্ট চেকের পাতা (রায়ের খোপ)');
await p.evaluate(() => { const el = document.getElementById('pages'); el.scrollTo({left: 2 * el.clientWidth, behavior: 'instant'}); }); await p.waitForTimeout(500);
s = await info(p); assert.equal(s.where, 'পাতা ৩ / ৩ · পরীক্ষার পাতা'); assert.equal(await p.locator('#next').isDisabled(), true);
assert.match(s.text, /আজকের সংখ্যা শেষ।/); assert.match(s.text, /গতকালের সংখ্যা/); assert.match(s.text, /অনলাইনে পড়ুন/);
assert.equal(new URL(p.url()).hash, '#p3');
await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(200); await shot(p, '28-p3-end');
check(await info(p), errs, '২৮ শেষ'); ok('টেনে পাতা বদল → পরীক্ষার পাতা, শেষে E-07/E-08/E-09, ঠিকানায় #p3');
await c.close();

// ২. পড়ার রূপ আর ফেরা
({c, p, errs} = await open('/epaper/?d=2026-11-28'));
await p.click('.pp-lead h2 a'); await p.waitForTimeout(400); s = await info(p);
assert.match(s.text, /← পাতায় ফিরুন/); assert.match(s.text, /যা পরীক্ষায় লাগে/); assert.match(s.text, /তথ্যসূত্র/); assert.match(s.text, /কারিগরি কমিটি/);
check(s, errs, 'পড়ার রূপ'); await shot(p, '28-read');
await p.click('#back'); await p.waitForTimeout(500); s = await info(p);
assert.equal(s.where, 'পাতা ১ / ৩ · প্রথম পাতা'); ok('খবরে চাপলে পড়ার রূপ (পুরো লেখা, ছক, তথ্যসূত্র), "পাতায় ফিরুন"');
// তারিখের তালিকা
await p.click('#daysbtn'); await p.waitForTimeout(200); s = await info(p);
assert.match(s.text, /নভেম্বর ২০২৬/); assert.match(s.text, /জানুয়ারি ২০২৬/);
assert.equal(await p.locator('.ep-dl a[aria-current]').innerText(), '২৮');
check(s, errs, 'তারিখ'); await shot(p, '28-days'); ok('অন্য দিনের সংখ্যা: মাস ধরে দিনের তালিকা, আজকেরটা চিহ্নিত');
await c.close();

// ৩. ২১/১১ (১৩ খবর): ৬ পাতা; ফ্যাক্ট-চেক খালি দিনে F-18
({c, p, errs} = await open('/epaper/?d=2026-11-21#p2'));
s = await info(p);
assert.deepEqual(s.pages, ['প্রথম পাতা', 'দেশ', 'বিদেশ', 'সাধারণ জ্ঞান', 'ফ্যাক্ট চেক', 'পরীক্ষার পাতা']);
assert.equal(s.where, 'পাতা ২ / ৬ · দেশ'); check(s, errs, '২১ দেশ'); await shot(p, '21-p2');
const tot = await p.evaluate(() => Object.keys(window.EP.items).length); assert.equal(tot, 13);
const fact = await p.evaluate(() => document.getElementById('p5').innerText); assert.match(fact, /আজ প্রকাশের মতো প্রশ্ন নেই। আপনার প্রশ্ন পাঠান।/);
ok('২১/১১: ৬ পাতা, #p2 থেকে খোলে, ১৩ খবরই আছে, খালি দিনে F-18');
await c.close();

// ৪. ২৭/১১ (৬টাই দেশ) + ফ্যাক্ট সার্ভার বন্ধ: ফ্যাক্টের পাতা বাদ
({c, p, errs} = await open('/epaper/?d=2026-11-27', {fact: false}));
s = await info(p); assert.deepEqual(s.pages, ['প্রথম পাতা', 'দেশ', 'পরীক্ষার পাতা']); check(s, errs, '২৭');
ok('২৭/১১: ফ্যাক্ট-চেক না পেলে সেই পাতা বাদ; বাকি পাতা ঠিক');
await c.close();

// ৫. ভুল দিন → সর্বশেষ; JS বন্ধে বার্তা আর /news/ লিংক
({c, p, errs} = await open('/epaper/?d=1999-01-01')); s = await info(p);
{ const L = JSON.parse(readFileSync(join(ROOT, 'news', 'index.json'), 'utf8')).latest; const dd = +String(L).slice(8, 10); assert.ok(s.ed.includes(' ' + String(dd).replace(/[0-9]/g, x => '০১২৩৪৫৬৭৮৯'[x]) + ' '), s.ed); } ok('অজানা দিন → সর্বশেষ সংখ্যা'); await c.close();
({c, p, errs} = await open('/epaper/', {js: false}));
const nos = await p.evaluate(() => document.body.innerText); assert.match(nos, /অনলাইনে পড়ুন/); assert.match(nos, /দৈনিক লিয়ানা/);
await shot(p, 'nojs'); ok('JS বন্ধে নামফলক + "অনলাইনে পড়ুন" (/news/)'); await c.close();

// ৬. রাতের মোড
({c, p, errs} = await open('/epaper/?d=2026-11-28', {dark: true})); check(await info(p), errs, 'রাত'); await shot(p, '28-dark'); ok('রাতের মোড'); await c.close();

{
  for (const w of [1280, 1440]) {
    ({c, p, errs} = await open('/epaper/?d=2026-11-21', {vp: {width: w, height: 900}}));
    s = await info(p); assert.deepEqual(errs, []); assert.equal(s.sw, w, 'ডেস্কটপ গড়ায় ' + w);
    const g = await p.evaluate(() => { const pg = document.getElementById('p1'), l = pg.querySelector('.pp-lead'), st = pg.querySelector('.pp-st');
      return {pw: pg.getBoundingClientRect().width, lw: l.getBoundingClientRect().width, sx: st.getBoundingClientRect().left - pg.getBoundingClientRect().left, h1: parseFloat(getComputedStyle(document.querySelector('.pp-np h1')).fontSize),
        arr: getComputedStyle(document.getElementById('anext')).display, nav: getComputedStyle(document.getElementById('nav')).display}; });
    assert.ok(g.pw <= 1100, 'সর্বোচ্চ ১১০০'); assert.ok(g.lw > g.pw * 0.6, 'প্রধান খবর ৩ কলাম'); assert.ok(g.sx > g.pw * 0.7, 'পাশের খবর ৪র্থ কলামে');
    assert.equal(g.h1, 64); assert.equal(g.arr, 'flex'); assert.equal(g.nav, 'none');
    await p.click('#anext'); await p.waitForTimeout(600); assert.match((await info(p)).where, /পাতা ২ \/ ৬/);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); assert.match((await info(p)).where, /পাতা ৩ \/ ৬/);
    await p.click('#aprev'); await p.click('#aprev'); await p.waitForTimeout(700);
    await shot(p, 'desk-' + w); ok('ডেস্কটপ ' + w + ': ৪ কলাম, নামফলক ৬৪px, তীর আর ← → চাবি');
    await c.close();
  }
}
// ছাপা (A4): প্রতিটা ভাগ নতুন পাতায়
({c, p, errs} = await open('/epaper/?d=2026-11-21'));
await p.emulateMedia({media: 'print'});
const pdf = await p.pdf({format: 'A4', printBackground: true});
const pdfPages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
assert.ok(pdfPages >= 6 && pdfPages <= 12, 'PDF পাতা ' + pdfPages);
if (OUT) { const fs = await import('node:fs'); fs.writeFileSync(join(OUT, 'ep-21.pdf'), pdf); }
const pr = await p.evaluate(() => ({nav: getComputedStyle(document.getElementById('nav')).display, brk: getComputedStyle(document.getElementById('p2')).breakAfter}));
assert.equal(pr.nav, 'none'); assert.equal(pr.brk, 'page');
ok('ছাপা A4: ৬ ভাগ, প্রতিটা নতুন পাতায় (মোট PDF পাতা ' + pdfPages + '), বোতাম লুকানো'); await c.close();
await b.close();
console.log('সব', n, 'পরীক্ষা পাশ');
