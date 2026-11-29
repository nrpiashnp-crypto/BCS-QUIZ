// গ-৪: /fact/ পাতার পরীক্ষা, হেডলেস ব্রাউজারে (৩৯০×৮৪৪), /api/fact/* নকল (Playwright route; সার্ভার লাগে না)।
// চালানো: node tools/redesign/test_factpage.mjs [ছবির-ফোল্ডার]
import {createRequire} from 'node:module';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = process.argv[2] || '';
const SRC = [{t: 'বাংলা একাডেমি', u: 'https://banglaacademy.gov.bd/'}];
const ROWS = [
  {id: 3, claim: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে', subj: 'bangla', verdict: 'false', ans: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫। ভাষা আন্দোলন ১৯৫২ সালে; একাডেমি তারই ফল, তাই সাল দুটো গুলিয়ে যায়।', src: SRC, name: 'রাহাত ইসলাম', day: '2026-11-28'},
  {id: 2, claim: 'জাতিসংঘের সদস্য দেশ ১৯৩টি, আর বাংলাদেশ সদস্য হয় ১৯৭৫ সালে', subj: 'international', verdict: 'part', ans: 'সদস্য দেশ ১৯৩টি, এটা ঠিক। তবে বাংলাদেশ সদস্য হয় ১৭ সেপ্টেম্বর ১৯৭৪, জাতিসংঘের ১৩৬তম সদস্য হিসেবে।', src: [{t: 'জাতিসংঘ', u: 'https://www.un.org/en/about-us/member-states'}], name: 'একজন শিক্ষার্থী', day: '2026-11-28'},
  {id: 1, claim: 'বাংলাদেশের সংবিধান প্রথম সংশোধন হয় ১৯৭৩ সালে', subj: 'bangladesh', verdict: 'true', ans: 'প্রথম সংশোধনী আইন পাস হয় ১৫ জুলাই ১৯৭৩।', src: [{t: 'বাংলাদেশের আইন', u: 'https://bdlaws.minlaw.gov.bd/'}], name: 'একজন শিক্ষার্থী', day: '2026-11-27'}
];
const MINE = [{id: 9, claim: 'পদ্মা সেতুর দৈর্ঘ্য ৬.১৫ কিলোমিটার', st: 'new'}, {id: 3, claim: ROWS[0].claim, st: 'pub', verdict: 'false', ans: ROWS[0].ans}, {id: 4, claim: 'একটা অস্পষ্ট প্রশ্ন যা নেওয়া হয়নি', st: 'no'}];
const TYPE = {css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', json: 'application/json', html: 'text/html'};

const CASES = [
  {k: 'out'}, {k: 'in', login: true, act: 'open'}, {k: 'sent', login: true, act: 'send', post: 200}, {k: 'limit', login: true, act: 'send', post: 429},
  {k: 'contact', login: true, act: 'send', post: 400}, {k: 'empty', list: []}, {k: 'one', url: '/fact/?id=3'}, {k: 'mine', login: true, url: '/fact/#mine'}
];
const b = await chromium.launch();
let n = 0; const ok = s => { n++; console.log('পাশ', n, s); };
for (const C of CASES) {
  const c = await b.newContext({viewport: {width: 390, height: 844}});
  if (C.login) await c.addInitScript(() => { try { localStorage.setItem('lb:u', JSON.stringify({name: 'রাহাত'})); } catch (e) {} });
  const p = await c.newPage(), errs = [], posts = [];
  p.on('console', m => { if (m.type() === 'error' && !/status of (429|400)/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://t.local/**', async r => {
    const u = new URL(r.request().url()), path = u.pathname;
    const J = (o, status = 200) => r.fulfill({status, contentType: 'application/json', body: JSON.stringify(o)});
    if (path === '/api/fact' && r.request().method() === 'POST') { posts.push(JSON.parse(r.request().postData())); return C.post === 200 ? J({ok: true, id: 10}) : C.post === 429 ? J({error: 'limit'}, 429) : J({error: 'contact', msg: 'ফোন নম্বর বা ইমেইল লিখবেন না'}, 400); }
    if (path === '/api/fact/list') { const id = +u.searchParams.get('id'); const rows = id ? ROWS.filter(x => x.id === id) : (C.list || ROWS).filter(x => !u.searchParams.get('subj') || x.subj === u.searchParams.get('subj')); return J({rows, more: false}); }
    if (path === '/api/fact/mine') return C.login ? J({rows: MINE}) : J({error: 'login'}, 401);
    if (path.startsWith('/api/')) return J({}, 404);
    let f = join(ROOT, path); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (existsSync(f)) return r.fulfill({body: readFileSync(f), contentType: TYPE[f.split('.').pop()] || 'application/octet-stream'});
    return r.fulfill({status: 404, body: ''});
  });
  await p.goto('http://t.local' + (C.url || '/fact/')); await p.waitForTimeout(700);
  if (C.act) { await p.click('#open'); await p.waitForTimeout(150); }
  if (C.act === 'send') {
    await p.fill('#fq', C.post === 400 ? 'আমার নম্বর দিয়ে দিলাম, তথ্যটা কি ঠিক' : 'পদ্মা সেতুর দৈর্ঘ্য ৬.১৫ কিলোমিটার');
    await p.selectOption('#fs', 'bangladesh'); await p.check('#fn'); await p.click('#send'); await p.waitForTimeout(300);
  }
  const s = await p.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top < 844 && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const all = [...document.querySelectorAll('header a,header button,main a,main button,main input,main select,main textarea')].filter(vis);
    const own = all.filter(e => !e.closest('#chips,.pp-fc'));
    const small = all.filter(e => e.type !== 'checkbox' && e.getBoundingClientRect().height < 44).map(e => (e.textContent || e.id).trim().slice(0, 20));
    return {own: own.length, small, sw: document.documentElement.scrollWidth, text: document.querySelector('main').innerText, title: document.title,
      cards: document.querySelectorAll('#rows .pp-fc').length, form: !document.getElementById('form').hidden};
  });
  assert.deepEqual(errs.filter(e => !/ERR_|Failed to load resource/.test(e)), [], C.k + ': কনসোলে ভুল ' + errs);
  assert.equal(s.sw, 390, C.k + ': গড়ায়');
  assert.deepEqual(s.small, [], C.k + ': ৪৪px-এর ছোট');
  assert.ok(s.own <= 8, C.k + ': চাপার জিনিস ' + s.own);
  assert.ok(!/!|শিগগির|০\.৫/.test(s.text), C.k + ': নিষেধ-শব্দ');
  if (C.k === 'out') { assert.match(s.text, /লগইন করে পাঠান/); assert.match(s.text, /পড়তে লগইন লাগে না।/); assert.equal(s.cards, 3); assert.match(s.text, /জিজ্ঞেস করেছেন: রাহাত ইসলাম · ২৮ নভেম্বর/); assert.match(s.text, /আংশিক ঠিক/); }
  if (C.k === 'in') { assert.ok(s.form); assert.ok(!/লগইন করে পাঠান/.test(s.text)); assert.match(s.text, /প্রকাশের সময় আমার নাম দেখাবেন/); }
  if (C.k === 'sent') { assert.match(s.text, /পেয়েছি। যাচাই করে সাধারণত পরের দিন প্রকাশ করি।/); assert.deepEqual(posts[0], {claim: 'পদ্মা সেতুর দৈর্ঘ্য ৬.১৫ কিলোমিটার', subj: 'bangladesh', seen: '', show_name: true}); }
  if (C.k === 'limit') assert.match(s.text, /আজ ৩টি পাঠানো হয়ে গেছে। কাল আবার পাঠাতে পারবেন।/);
  if (C.k === 'contact') { assert.ok(s.form); assert.match(s.text, /ফোন নম্বর বা ইমেইল লিখবেন না/); }
  if (C.k === 'empty') assert.match(s.text, /আজ প্রকাশের মতো প্রশ্ন নেই। আপনার প্রশ্ন পাঠান।/);
  if (C.k === 'one') { assert.match(s.title, /^বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে · ফ্যাক্ট চেক$/); assert.ok(!/লগইন করে পাঠান/.test(s.text)); assert.match(s.text, /তথ্যসূত্র: বাংলা একাডেমি/); }
  if (C.k === 'mine') { assert.match(s.text, /আমার পাঠানো প্রশ্ন/); assert.match(s.text, /অপেক্ষায়/); assert.match(s.text, /প্রকাশিত/); assert.match(s.text, /এবার নেওয়া হয়নি/); }
  ok(C.k + ' (চাপার জিনিস ' + s.own + ')');
  if (C.k === 'out') { // বিষয়ের চিপ
    await p.click('#chips button[data-s="international"]'); await p.waitForTimeout(300);
    assert.equal(await p.locator('#rows .pp-fc').count(), 1); ok('বিষয়ের চিপে ছাঁকা');
  }
  if (OUT) { if (C.k === 'mine') await p.locator('#mine').scrollIntoViewIfNeeded(); await p.screenshot({path: join(OUT, 'fact-' + C.k + '.png')}); }
  await c.close();
}
await b.close();
console.log('সব', n, 'পরীক্ষা পাশ');
