// গ-২: /api/fact আর /api/admin/fact-এর পরীক্ষা, Node-এর sqlite দিয়ে বানানো নকল D1-এ (test_me.mjs-এর ধাঁচে)।
// চালানো: node tools/redesign/test_fact.mjs   (Node ২২+; wrangler বা Cloudflare লাগে না)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {handle, LIM, ANON, dayOf, hasContact} from '../../functions/api/fact/[[p]].js';
import * as A from '../../functions/api/admin/fact.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    all: async () => ({results: db.prepare(sql).all(...args)}),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: r.changes, last_row_id: Number(r.lastInsertRowid)}}; }
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } }};
}
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const AT = '@', EM = n => n + AT + 'example.org';  // রিপো পাবলিক: ইমেইলের মতো লেখা সরাসরি নয়
const D = fakeD1(), NOW = Date.UTC(2026, 10, 29, 6), ENV = {ADMIN_EMAILS: EM('boss')};
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT UNIQUE NOT NULL, email TEXT, name TEXT, pic TEXT, created INTEGER, seen INTEGER); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
const iu = D.raw.prepare('INSERT INTO users(id, sub, email, name) VALUES(?,?,?,?)');
iu.run(1, 'a', EM('stud-a'), 'রাহাত ইসলাম'); iu.run(2, 'b', EM('stud-b'), 'মিতু'); iu.run(3, 'c', EM('boss'), 'অ্যাডমিন');
for (const [t, id] of [['tokA', 1], ['tokB', 2], ['tokC', 3]]) D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha(t), id, Date.now() + 864e5 * 9e3);
const before = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all();

const O = 'https://lyannabooks.com';
const req = (path, {tok, method = 'GET', body, origin} = {}) => new Request(O + path, {
  method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  headers: {...(tok ? {Cookie: 'x=1; lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}
});
const call = async (path, o, now = NOW) => { const r = await handle(req(path, o), D, ENV, now); return {s: r.status, b: await r.json(), h: r.headers}; };
const send = (tok, claim, x = {}) => call('/api/fact', {tok, method: 'POST', origin: O, body: {claim, subj: 'bangladesh', ...x}});
let n = 0; const ok = name => { n++; console.log('পাশ', n, name); };
const C1 = 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে', C2 = 'বাংলাদেশের সংবিধান প্রথম সংশোধন হয় ১৯৭৩ সালে';

// ১. লগইন ছাড়া পাঠানো, নিজের তালিকা আর অ্যাডমিন পথ 401
assert.equal((await call('/api/fact', {method: 'POST', body: {claim: C1}})).s, 401);
assert.equal((await call('/api/fact/mine')).s, 401);
assert.equal((await call('/api/fact', {tok: 'nope', method: 'POST', body: {claim: C1}})).s, 401);
assert.equal((await call('/api/admin/fact')).s, 401);
ok('লগইন ছাড়া 401 (পাঠানো, mine, admin)');

// ২. অন্য সাইটের POST 403, ভুল পথ 404, অন্য method 405, admin/fact.js একই কোড
assert.equal((await call('/api/fact', {tok: 'tokA', method: 'POST', origin: 'https://evil.example', body: {claim: C1}})).s, 403);
assert.equal((await call('/api/fact/other')).s, 404);
assert.equal((await call('/api/fact/day', {method: 'POST', origin: O, body: {}})).s, 405);
assert.equal((await call('/api/fact', {method: 'DELETE'})).s, 405);
assert.equal(typeof A.onRequest, 'function');
ok('অন্য সাইট 403, ভুল পথ 404, method 405');

// ৩. ভুল লেখা 400: ছোট, বড়, লিংক, ফোন, ইমেইল, বড় seen
assert.equal((await send('tokA', 'ছোট')).s, 400);
assert.equal((await send('tokA', 'ক'.repeat(301))).s, 400);
assert.equal((await send('tokA', 'এই খবর https://x.com/a দেখুন, সত্য কি না')).b.error, 'link');
let r = await send('tokA', 'আমার নম্বর ০১৭০০ ০০০ ০০০, তথ্যটা কি ঠিক');
assert.equal(r.s, 400); assert.equal(r.b.msg, 'ফোন নম্বর বা ইমেইল লিখবেন না');
assert.equal((await send('tokA', 'লিখুন ' + EM('me') + '-এ, সংবিধান কবে হয়')).b.error, 'contact');
assert.equal((await send('tokA', C1, {seen: 'ফোন +88019' + '00000000'})).b.error, 'contact');
assert.equal((await send('tokA', C1, {seen: 'ক'.repeat(121)})).s, 400);
assert.equal(hasContact('১৯৭১ সালের ২৬ মার্চ'), false);
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM fcq').get().n, 0);
ok('ভুল লেখা 400 (১০-৩০০ অক্ষর, লিংক, ফোন, ইমেইল, seen ১২০); সাল ফোন ধরা হয় না');

// ৪. পাঠানো আর দিনে ৩টার সীমা (429); পরের দিন আবার চলে
r = await send('tokA', C1, {show_name: true, seen: 'একটা গাইড বইয়ে'});
assert.equal(r.s, 200); assert.ok(r.b.id > 0);
assert.equal((await send('tokA', C2)).s, 200);
assert.equal((await send('tokA', 'জাতিসংঘের সদস্য দেশ ১৯৩টি, আর বাংলাদেশ সদস্য হয় ১৯৭৫ সালে', {subj: 'nonsense'})).s, 200);
assert.equal(D.raw.prepare("SELECT subj FROM fcq WHERE id = 3").get().subj, 'other');
assert.equal((await send('tokA', 'চতুর্থ প্রশ্ন আজকের দিনে, সীমা পেরোবে')).s, 429);
assert.equal((await call('/api/fact', {tok: 'tokA', method: 'POST', body: {claim: 'পরের দিনের প্রশ্ন, এখন চলবে'}}, NOW + 864e5)).s, 200);
assert.equal((await send('tokB', 'অন্য ছাত্রের প্রশ্ন, তার সীমা আলাদা', {show_name: false})).s, 200);
ok('পাঠানো চলে; দিনে ৩টা পেরোলে 429; অজানা বিষয় → other; পরের দিন আবার');

// ৫. নিজের তালিকা: শুধু নিজের সারি
r = await call('/api/fact/mine', {tok: 'tokB'});
assert.equal(r.b.rows.length, 1); assert.equal(r.b.rows[0].st, 'new');
assert.ok(!('uid' in r.b.rows[0]));
r = await call('/api/fact/mine', {tok: 'tokA'}, NOW + 864e5);
assert.equal(r.b.rows.length, 4);
ok('অন্যের সারি দেখা যায় না');

// ৬. অ্যাডমিন ছাড়া admin পথ 403
assert.equal((await call('/api/admin/fact', {tok: 'tokA'})).s, 403);
assert.equal((await call('/api/admin/fact', {tok: 'tokB', method: 'POST', origin: O, body: {id: 1, st: 'no'}})).s, 403);
ok('অ্যাডমিন ছাড়া admin পথ 403');

// ৭. অ্যাডমিন: তালিকা (ছাত্রের নাম আগে থেকে), প্রকাশ, বাদ, ভুল রায় 400
r = await call('/api/admin/fact', {tok: 'tokC'});
assert.equal(r.s, 200); assert.equal(r.b.rows.length, 5);
assert.equal(r.b.rows[0].name, 'রাহাত ইসলাম'); assert.equal(r.b.rows[1].name, '');
assert.equal(r.b.rows[0].tomorrow, '2026-11-30');
const P = (body) => call('/api/admin/fact', {tok: 'tokC', method: 'POST', origin: O, body});
const SRC = [{t: 'বাংলা একাডেমি', u: 'https://banglaacademy.gov.bd/'}, {t: 'বাজে', u: 'javascript:alert(1)'}];
assert.equal((await P({id: 1, st: 'pub', verdict: 'maybe', ans: 'x', src: SRC})).s, 400);
assert.equal((await P({id: 1, st: 'pub', verdict: 'false', ans: 'x', src: [{t: 'বাজে', u: 'http://x'}]})).b.error, 'src');
assert.equal((await P({id: 99, st: 'no'})).s, 404);
assert.equal((await P({id: 1, st: 'pub', verdict: 'false', ans: 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ৩ ডিসেম্বর ১৯৫৫।', src: SRC, pub_day: '2026-11-29', name: 'রাহাত ইসলাম'})).s, 200);
assert.equal((await P({id: 2, st: 'pub', verdict: 'true', ans: 'প্রথম সংশোধনী পাস হয় ১৫ জুলাই ১৯৭৩।', src: SRC, pub_day: '2026-11-29', name: 'চেষ্টা করা নাম'})).s, 200);
assert.equal((await P({id: 5, st: 'pub', verdict: 'part', ans: 'আংশিক।', src: SRC, pub_day: '2026-11-30', name: 'মিতু'})).s, 200);
assert.equal((await P({id: 3, st: 'no'})).s, 200);
assert.deepEqual(JSON.parse(D.raw.prepare('SELECT src FROM fcq WHERE id = 1').get().src), [SRC[0]]);
ok('অ্যাডমিন: তালিকা, প্রকাশ, বাদ; ভুল রায়/উৎস 400; অজানা id 404');

// ৮. দিনের রায়: খোলা, uid/ইমেইল নেই, show_name=0 হলে "একজন শিক্ষার্থী", ১০ মিনিট cache
r = await call('/api/fact/day?d=2026-11-29');
assert.equal(r.s, 200); assert.equal(r.b.rows.length, 2);
assert.match(r.h.get('Cache-Control'), /max-age=600/);
const txt = JSON.stringify(r.b);
assert.ok(!/uid|email|example|seen|show_name/.test(txt), 'খোলা উত্তরে uid/ইমেইল/seen নেই');
assert.equal(r.b.rows.find(x => x.id === 1).name, 'রাহাত ইসলাম');
assert.equal(r.b.rows.find(x => x.id === 2).name, ANON, 'show_name = 0 হলে অ্যাডমিন নাম দিলেও দেখায় না');
assert.equal(r.b.rows.find(x => x.id === 1).verdict, 'false');
ok('দিনের রায়: খোলা, uid/ইমেইল নেই, নাম না চাইলে "একজন শিক্ষার্থী"');

// ৯. আগামীকালের রায় আজ দেখা যায় না (day, list, mine); কাল দেখা যায়
assert.equal((await call('/api/fact/day?d=2026-11-30')).b.rows.length, 0);
assert.equal((await call('/api/fact/list')).b.rows.length, 2);
r = await call('/api/fact/mine', {tok: 'tokB'});
assert.equal(r.b.rows[0].st, 'new'); assert.equal(r.b.rows[0].verdict, null);
assert.equal((await call('/api/fact/day?d=2026-11-30', {}, NOW + 864e5)).b.rows[0].name, ANON, 'নাম না চাইলে অ্যাডমিনের দেওয়া নামও নয়');
assert.equal((await call('/api/fact/mine', {tok: 'tokB'}, NOW + 864e5)).b.rows[0].st, 'pub');
assert.equal((await call('/api/fact/day?d=bad')).s, 400);
ok('প্রকাশের দিনের আগে রায় খোলা নয়');

// ১০. তালিকা: বিষয়, খোঁজা, পাতা (before), বাদ দেওয়াগুলো নেই
for (let i = 0; i < 25; i++) D.raw.prepare("INSERT INTO fcq(uid, ts, claim, subj, st, verdict, ans, src, pub_day) VALUES(2, ?, ?, 'science', 'pub', 'true', 'ঠিক', '[]', '2026-11-28')").run(NOW, 'বিজ্ঞানের তথ্য নম্বর ' + i);
r = await call('/api/fact/list?subj=science');
assert.equal(r.b.rows.length, 20); assert.equal(r.b.more, true);
const r2 = await call('/api/fact/list?subj=science&before=' + r.b.rows[19].id);
assert.equal(r2.b.rows.length, 5); assert.equal(r2.b.more, false);
assert.equal((await call('/api/fact/list?q=' + encodeURIComponent('একাডেমি'))).b.rows.length, 1);
assert.equal((await call('/api/fact/list?q=' + encodeURIComponent('জাতিসংঘ'))).b.rows.length, 0, 'বাদ দেওয়াটা তালিকায় নেই');
assert.equal((await call('/api/fact/list?subj=xx')).s, 400);
assert.equal((await call('/api/fact/list?id=1')).b.rows[0].claim, 'বাংলা একাডেমি প্রতিষ্ঠিত হয় ১৯৫২ সালে');
assert.equal((await call('/api/fact/list?id=3')).b.rows.length, 0, 'বাদ দেওয়াটা একা খুললেও নেই');
assert.equal((await call('/api/fact/list?id=5')).b.rows.length, 0, 'আগামীকালেরটা আজ নেই');
ok('তালিকা: বিষয়, খোঁজা, ২০টা করে পাতা, ?id= একটা রায়');

// ১১. ঢাকার দিন: ১৮:৩০ UTC = পরের দিন
assert.equal(dayOf(Date.UTC(2026, 10, 28, 18, 30)), '2026-11-29');
assert.equal(LIM.day, 3);
ok('দিন গোনা ঢাকার সময়ে');

// ১২. চালু টেবিলের গড়ন অক্ষত, নতুন টেবিল শুধু fcq
const after = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all();
assert.deepEqual(after, before);
const tabs = D.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x => x.name);
assert.deepEqual(tabs, ['fcq', 'sessions', 'users']);
ok('চালু টেবিল অক্ষত; নতুন টেবিল শুধু fcq');

console.log('সব', n, 'পরীক্ষা পাশ');
