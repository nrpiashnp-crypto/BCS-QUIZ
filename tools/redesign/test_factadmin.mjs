// গ-৫: /admin/fact/ পাতা, আসল পথের কোড (functions/api/fact/[[p]].js) + নকল D1 (node:sqlite), হেডলেস ব্রাউজারে ৩৯০×৮৪৪।
// চালানো: node tools/redesign/test_factadmin.mjs [ছবির-ফোল্ডার]
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {handle} from '../../functions/api/fact/[[p]].js';
const {chromium} = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = process.argv[2] || '';
const raw = new DatabaseSync(':memory:');
const stmt = (sql, args = []) => ({bind: (...a) => stmt(sql, a), all: async () => ({results: raw.prepare(sql).all(...args)}),
  first: async () => raw.prepare(sql).get(...args) || null, run: async () => { const r = raw.prepare(sql).run(...args); return {meta: {changes: r.changes, last_row_id: Number(r.lastInsertRowid)}}; }});
const D = {prepare: sql => stmt(sql), batch: async l => { for (const s of l) await s.run(); }};
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const EM = n => n + '@' + 'example.org', ENV = {ADMIN_EMAILS: EM('boss')};
raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT, email TEXT, name TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
const iu = raw.prepare('INSERT INTO users VALUES(?,?,?,?)'); iu.run(1, 'a', EM('stud'), 'রাহাত ইসলাম'); iu.run(3, 'c', EM('boss'), 'অ্যাডমিন');
raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, Date.now() + 9e9);
raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokC'), 3, Date.now() + 9e9);
const O = 'http://t.local';
const api = (path, tok, body) => handle(new Request(O + path, {method: body ? 'POST' : 'GET', headers: {Cookie: 'lb_s=' + tok, Origin: O, 'Content-Type': 'application/json'}, body: body && JSON.stringify(body)}), D, ENV);
// ছাত্রের তিনটা পাঠানো (আসল পথ দিয়ে)
for (const [c, sn] of [['বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে', true], ['জাতিসংঘের সদস্য দেশ ১৯৩টি, আর বাংলাদেশ সদস্য হয় ১৯৭৫ সালে', false], ['একটা অস্পষ্ট প্রশ্ন যা নেওয়া হবে না', false]])
  assert.equal((await api('/api/fact', 'tokA', {claim: c, subj: 'bangla', show_name: sn, seen: 'একটা গাইড বইয়ে'})).status, 200);

const TYPE = {css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', svg: 'image/svg+xml', html: 'text/html'};
const b = await chromium.launch();
let n = 0; const ok = s => { n++; console.log('পাশ', n, s); };
async function open(tok) {
  const c = await b.newContext({viewport: {width: 390, height: 844}});
  await c.addCookies([{name: 'lb_s', value: tok, url: O}]);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/status of 40[03]/.test(m.text())) errs.push(m.text()); });
  await p.route(O + '/**', async r => {
    const q = r.request(), u = new URL(q.url());
    if (u.pathname.startsWith('/api/')) {
      const res = await handle(new Request(q.url(), {method: q.method(), headers: q.headers(), body: q.method() === 'POST' ? q.postData() : undefined}), D, ENV);
      return r.fulfill({status: res.status, contentType: 'application/json', body: await res.text()});
    }
    let f = join(ROOT, u.pathname); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    return existsSync(f) ? r.fulfill({body: readFileSync(f), contentType: TYPE[f.split('.').pop()] || 'application/octet-stream'}) : r.fulfill({status: 404, body: ''});
  });
  await p.goto(O + '/admin/fact/'); await p.waitForTimeout(500);
  return {c, p, errs};
}
const common = async (p, errs, k) => {
  const s = await p.evaluate(() => ({sw: document.documentElement.scrollWidth,
    small: [...document.querySelectorAll('main a,main button,main input,main textarea')].filter(e => e.type !== 'radio' && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44).map(e => e.name || e.textContent)}));
  assert.deepEqual(errs, [], k + ': কনসোল'); assert.equal(s.sw, 390, k + ': গড়ায়'); assert.deepEqual(s.small, [], k + ': ৪৪px');
};

// ১. ছাত্র (অ্যাডমিন নয়) → ৪০৩-এর বার্তা
let {c, p, errs} = await open('tokA');
assert.match(await p.locator('#msg').innerText(), /এই ইমেইল অ্যাডমিন তালিকায় নেই।/);
await common(p, errs, 'ছাত্র'); ok('অ্যাডমিন নয় → "এই ইমেইল অ্যাডমিন তালিকায় নেই।"'); await c.close();

// ২. অ্যাডমিন: নতুন ৩টি, নাম-চাওয়াটায় নাম আগে থেকে, দিন আগামীকাল
({c, p, errs} = await open('tokC'));
assert.equal(await p.locator('form.ad-it').count(), 3);
const f1 = p.locator('form.ad-it').nth(0), f2 = p.locator('form.ad-it').nth(1);
assert.equal(await f1.locator('input[name=name]').inputValue(), 'রাহাত ইসলাম');
assert.equal(await f2.locator('input[name=name]').count(), 0, 'নাম না চাইলে নামের ঘর নেই');
const tomorrow = new Date(Date.now() + 6 * 3600e3 + 864e5).toISOString().slice(0, 10);
assert.equal(await f1.locator('input[name=pub_day]').inputValue(), tomorrow);
await common(p, errs, 'অ্যাডমিন'); ok('অ্যাডমিন: নতুন ৩টি, নাম আর আগামীকালের দিন আগে থেকে');
if (OUT) await p.screenshot({path: join(OUT, 'admin-new.png')});

// ৩. উৎস ছাড়া প্রকাশ → ভুলের বার্তা; তারপর ঠিকঠাক প্রকাশ (আজকের দিন দিয়ে)
await f1.locator('input[value=false]').check();
await f1.locator('textarea[name=ans]').fill('বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫।');
await f1.locator('button[value=pub]').click(); await p.waitForTimeout(200);
assert.match(await f1.locator('.ad-msg').innerText(), /অন্তত একটা উৎস দিন/);
await f1.locator('input[name=t0]').fill('বাংলা একাডেমি'); await f1.locator('input[name=u0]').fill('https://banglaacademy.gov.bd/');
const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
await f1.locator('input[name=pub_day]').fill(today);
await f1.locator('button[value=pub]').click(); await p.waitForTimeout(200);
assert.match(await f1.locator('.ad-msg').innerText(), /প্রকাশ হয়েছে/);
ok('উৎস ছাড়া প্রকাশ হয় না; উৎস দিলে প্রকাশ');

// ৪. বাদ
await p.locator('form.ad-it').nth(2).locator('[data-no]').click(); await p.waitForTimeout(200);
assert.match(await p.locator('form.ad-it').nth(2).locator('.ad-msg').innerText(), /বাদ দেওয়া হয়েছে।/);
ok('বাদ');
if (OUT) await p.screenshot({path: join(OUT, 'admin-done.png'), fullPage: true});

// ৫. D1-এ ফল আর খোলা পথ
assert.deepEqual(raw.prepare('SELECT id, st, verdict, name FROM fcq ORDER BY id').all().map(x => ({...x})),
  [{id: 1, st: 'pub', verdict: 'false', name: 'রাহাত ইসলাম'}, {id: 2, st: 'new', verdict: null, name: null}, {id: 3, st: 'no', verdict: null, name: null}]);
const day = await (await api('/api/fact/day?d=' + today, 'x')).json();
assert.equal(day.rows.length, 1); assert.equal(day.rows[0].name, 'রাহাত ইসলাম');
await p.click('.ad-tabs button[data-st=pub]'); await p.waitForTimeout(300);
assert.equal(await p.locator('form.ad-it').count(), 1);
await common(p, errs, 'প্রকাশিত'); ok('D1-এ প্রকাশ/বাদ ঠিক; খোলা পথে দেখা যায়; "প্রকাশিত" ট্যাব');
await c.close(); await b.close();
console.log('সব', n, 'পরীক্ষা পাশ');
