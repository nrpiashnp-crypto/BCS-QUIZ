// গ-৩: js/fact-box.js + css/paper.css-এর পরীক্ষা, হেডলেস ব্রাউজারে নকল JSON দিয়ে (সার্ভার লাগে না; ফাইল রিপো থেকে)।
// চালানো: node tools/redesign/test_factbox.mjs [ছবির-ফোল্ডার]
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
import {readFileSync, existsSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = process.argv[2] || '';
const ROWS = [
  {id: 1, claim: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে', subj: 'bangla', verdict: 'false', ans: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫। ভাষা আন্দোলন ১৯৫২ সালে।', src: [], name: 'একজন শিক্ষার্থী', day: '2026-11-28'},
  {id: 2, claim: 'জাতিসংঘের সদস্য দেশ ১৯৩টি, আর বাংলাদেশ সদস্য হয় ১৯৭৫ সালে', subj: 'international', verdict: 'part', ans: 'বাংলাদেশ সদস্য হয় ১৭ সেপ্টেম্বর ১৯৭৪।', src: [], name: 'একজন শিক্ষার্থী', day: '2026-11-28'},
  {id: 3, claim: 'বাংলাদেশের সংবিধান প্রথম সংশোধন হয় ১৯৭৩ সালে', subj: 'bangladesh', verdict: 'true', ans: '', src: [], name: 'একজন শিক্ষার্থী', day: '2026-11-28'},
  {id: 4, claim: '<img src=x onerror=alert(1)> লেখা', subj: 'other', verdict: 'maybe', ans: 'x', src: [], name: '', day: '2026-11-28'}
];
const PAGES = {
  paper: '<main class="paper" style="padding:16px;min-height:100vh"><p class="pp-p">… দিনের খবর …</p><div data-fact-day="2026-11-28"></div></main>',
  plain: '<main style="padding:16px;background:#fff;font-family:sans-serif"><p>সাধারণ সাদা পাতা</p><div data-fact-day="2026-11-27" data-fact-max="2"></div></main>',
  empty: '<main class="paper" style="padding:16px;min-height:100vh"><div data-fact-day="2026-11-26"></div></main>',
  down: '<main class="paper" style="padding:16px;min-height:100vh"><p class="pp-p">নেট নেই</p><div data-fact-day="2026-11-25"></div></main>'
};
const DATA = {'2026-11-28': ROWS, '2026-11-27': ROWS, '2026-11-26': []};
const html = k => '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title><style>body{margin:0}</style></head><body>' +
  PAGES[k] + '<script src="/js/fact-box.js" defer></script></body></html>';

const b = await chromium.launch();
let n = 0; const ok = s => { n++; console.log('পাশ', n, s); };
for (const dark of [false, true]) for (const k of Object.keys(PAGES)) {
  if (dark && k !== 'paper') continue;
  const c = await b.newContext({viewport: {width: 390, height: 844}, colorScheme: dark ? 'dark' : 'light'});
  const p = await c.newPage(), errs = [], api = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
  await p.route('http://t.local/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/api/fact/day')) {
      api.push(u.search);
      if (k === 'down') return r.fulfill({status: 503, body: '{}'});
      return r.fulfill({contentType: 'application/json', body: JSON.stringify({d: u.searchParams.get('d'), rows: DATA[u.searchParams.get('d')] || []})});
    }
    if (u.pathname === '/t/') return r.fulfill({contentType: 'text/html', body: html(k)});
    const f = join(ROOT, u.pathname);
    if (existsSync(f)) return r.fulfill({body: readFileSync(f), contentType: f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream'});
    return r.fulfill({status: 404, body: ''});
  });
  await p.goto('http://t.local/t/'); await p.waitForTimeout(600);
  const s = await p.evaluate(() => {
    const el = document.querySelector('[data-fact-day]');
    const taps = [...el.querySelectorAll('a,button')].map(a => Math.round(a.getBoundingClientRect().height));
    return {hidden: el.hidden, fc: el.querySelectorAll('.pp-fc').length, text: el.innerText, html: el.innerHTML, taps, sw: document.documentElement.scrollWidth,
      css: !!document.querySelector('link[href*="/css/paper.css"]'), paper: !!el.closest('.paper'), font: getComputedStyle(el.querySelector('q') || el).fontFamily,
      bg: getComputedStyle(el.closest('.paper') || el).backgroundColor};
  });
  assert.deepEqual(errs.filter(e => !(k === 'down' && /status of 503/.test(e))), [], k + ': কনসোলে ভুল');
  assert.equal(s.sw, 390, k + ': গড়ায়');
  assert.ok(s.taps.every(h => h >= 44), k + ': ৪৪px ' + s.taps);
  if (k === 'paper') {
    assert.equal(s.fc, 3, 'অজানা রায় বাদ, বাকি ৩'); assert.match(s.text, /আজকের ফ্যাক্ট চেক/); assert.match(s.text, /আংশিক ঠিক/);
    assert.match(s.text, /আপনার প্রশ্ন পাঠান →/); assert.ok(!/<img/.test(s.html)); assert.ok(!/ভাষা আন্দোলন/.test(s.text), 'ব্যাখ্যার প্রথম বাক্যই');
    assert.equal(api[0], '?d=2026-11-28'); assert.ok(s.css); assert.match(s.font, /LY Paper/);
    if (dark) assert.equal(s.bg, 'rgb(31, 28, 23)');
    ok('কাগজের পাতায় ৩ রায়, অজানা রায় আর HTML বাদ, প্রথম বাক্য' + (dark ? ' (রাতের মোড)' : ''));
  }
  if (k === 'plain') { assert.equal(s.fc, 2, 'data-fact-max'); assert.ok(s.paper, 'নিজেই .paper'); ok('সাদা পাতায় খোপ নিজেই কাগজ, data-fact-max = ২'); }
  if (k === 'empty') { assert.equal(s.fc, 0); assert.match(s.text, /আজ প্রকাশের মতো প্রশ্ন নেই। আপনার প্রশ্ন পাঠান।/); ok('খালি দিনে F-18'); }
  if (k === 'down') { assert.equal(s.hidden, true); ok('নেট/সার্ভার না থাকলে খোপ লুকায়'); }
  if (OUT) await p.screenshot({path: join(OUT, 'fbx-' + k + (dark ? '-dark' : '') + '.png'), fullPage: true});
  await c.close();
}
await b.close();
console.log('সব', n, 'পরীক্ষা পাশ');
