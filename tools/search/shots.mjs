// খ-৪-এর ছবি: node --no-warnings tools/search/shots.mjs <ছবির ফোল্ডার>  (আগে python3 -m http.server 8765 আর python3 tools/search_build.py)
// /api/search-এর উত্তর আসে functions/api/search.js থেকেই, নকল D1-এ (আসল বিগত প্রশ্নে)।
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {search, setup, setNames} from '../../functions/api/search.js';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const OUT = process.argv[2] || '.';
const db = new DatabaseSync(':memory:');
const st = (sql, a = []) => ({bind: (...x) => st(sql, x), all: async () => ({results: db.prepare(sql).all(...a)}), first: async () => db.prepare(sql).get(...a) || null, run: async () => db.prepare(sql).run(...a)});
const D = {prepare: s => st(s), batch: async l => { for (const s of l) await s.run(); }};
await setup(D);
setNames(JSON.parse(readFileSync(new URL('../../search/idx.json', import.meta.url))));
const F = '/tmp/lyanna_search_docs.jsonl';
if (existsSync(F)) {
  const ins = db.prepare('INSERT INTO qs_doc(id, kind, tid, src, txt, nrm, h) VALUES(?,?,?,?,?,?,?)');
  db.exec('BEGIN'); for (const l of readFileSync(F, 'utf8').trim().split('\n')) ins.run(...JSON.parse(l), 'h'); db.exec('COMMIT');
  db.exec('INSERT INTO qs(rowid, nrm) SELECT rid, nrm FROM qs_doc');
}
const B = 'http://localhost:8765';
const b = await chromium.launch();
const states = [['topic', 'সমাস'], ['banglish', 'songbidhan'], ['typo', 'দুষন'], ['exam', '৪৫তম বিসিএস'], ['none', 'ঝঝঝঝ'], ['offline', 'chumbok']];
const report = [];
async function shot(name, url, {w = 390, h = 844, offline = false, after} = {}) {
  const ctx = await b.newContext({viewport: {width: w, height: h}});
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (offline) { await p.addInitScript(() => Object.defineProperty(navigator, 'onLine', {get: () => false})); await p.route('**/api/**', r => r.abort('internetdisconnected')); }
  else await p.route('**/api/search?**', async r => { const res = await search(new Request(r.request().url()), D, {}, Date.now()); r.fulfill({status: res.status, contentType: 'application/json', body: await res.text()}); });
  await p.route('**/api/**', r => r.fallback ? r.fallback() : r.continue());
  await p.goto(B + url, {waitUntil: 'networkidle'});
  if (after) await after(p);
  await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, els = [...document.querySelectorAll('a[href],button,input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.top < vh && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; });
    return {over: document.documentElement.scrollWidth > vw, taps: els.length, small: els.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 && e.tagName !== 'INPUT'; }).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20))};
  });
  await p.screenshot({path: `${OUT}/${name}.png`});
  report.push([name, 'ভুল ' + errs.length, 'পাশে গড়ায় ' + m.over, 'চাপার জিনিস ' + m.taps, '৪৪px-এর ছোট: ' + JSON.stringify(m.small)].join(' · ') + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}
for (const [n, q] of states) await shot('search-' + n, '/search/?q=' + encodeURIComponent(q), {offline: n === 'offline'});
await shot('search-open-q', '/search/?q=' + encodeURIComponent('সংবিধান'), {after: async p => { await p.click('#gq button.r'); }});
await shot('search-desktop', '/search/?q=' + encodeURIComponent('জাতিসংঘ'), {w: 1280, h: 800});
await shot('menu-search', '/subject/', {after: async p => { await p.click('.lys-mb'); await p.fill('.lys-s input', 'samas'); await p.waitForTimeout(900); }});
console.log(report.join('\n'));
await b.close();
