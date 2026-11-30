// গ-১: /api/dep/* (জামানতের দিনের পরীক্ষা) — Node-এর sqlite-এ নকল D1, আসল স্থির ফাইল (courses/pool.json, subject/...)।
// চালানো: node tools/course/test_dep.mjs   (রিপোর মাথা থেকে; Node ২২+)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handle, dayQs, secretQs, _clear, dayOf, dayEnd, CFG, SCHEMA, goal, TICKS, TV, HOLD, ended} from '../../functions/api/dep/[[path]].js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    sql, args, bind: (...a) => stmt(sql, a),
    all: async () => ({results: db.prepare(sql).all(...args)}),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: r.changes}}; }
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { const out = []; for (const s of list) out.push(/^\s*SELECT/i.test(s.sql) ? {...await s.all(), meta: {}} : await s.run()); return out; }};
}
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
let loads = 0;
let noOpen = false; // গ-৫গ-২-এর পরীক্ষায়: খোলা টপিক-ফাইল না পাওয়ার অবস্থা
const load = p => { loads++; if (noOpen && p.startsWith('/subject/')) throw new Error('asset ' + p); return JSON.parse(readFileSync('.' + p, 'utf8')); };
const D = fakeD1(), MIN = 60e3;
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT, email TEXT, name TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
D.raw.exec("INSERT INTO users(id, sub, email) VALUES(1,'a','a@x.test'),(2,'b','b@x.test'),(3,'c','boss@x.test')");
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, Date.now() + 864e5 * 9e3);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokB'), 2, Date.now() + 864e5 * 9e3);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokC'), 3, Date.now() + 864e5 * 9e3);
for (const s of SCHEMA) D.raw.exec(s);
// গ-২ এই সারিগুলো বানাবে; এখানে হাতে: ক চালু (দিন ১ = ১ ডিসেম্বর), খ জামানত বাকি
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(1,'bcs-20261201-30','bcs',?, '2026-12-01','on',0)").run(JSON.stringify({days: 30}));
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(1,'bank-1','bank',?, NULL,'wait',0)").run(JSON.stringify({days: 30}));
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(2,'bcs-20261201-30','bcs',?, '2026-12-01','on',0)").run(JSON.stringify({days: 30}));
// গ-৫খ: গোপন ঝুড়িতে নকল প্রশ্ন (আসল প্রশ্নের লেখা রিপোতে নয়): প্রতি টপিকে ৪০টি "গোপন-প্রশ্ন-n"
const POOL = JSON.parse(readFileSync('./courses/pool.json', 'utf8'));
{ const ins = D.raw.prepare("INSERT INTO dep_q(id, t, s, q, o, a, e, src, ts) VALUES(?,?,?,?,?,?,?,'test',0)"); let k = 0;
  for (const [t, x] of Object.entries(POOL.topics)) for (let i = 0; i < 40; i++) { k++;
    ins.run('s' + k, t, x[1], 'গোপন-প্রশ্ন-' + k, JSON.stringify(['ক' + k, 'খ' + k, 'গ' + k, 'ঘ' + k]), k % 4, 'ব্যাখ্যা-' + k); } }
const KEYQ = new Map(D.raw.prepare('SELECT id, o, a FROM dep_q').all().map(r => [r.id, JSON.parse(r.o)[r.a]]));
// বসার উত্তর-চাবি qd থেকে (বিকল্প এলোমেলো, তাই dep_q-এর a নয়)
const keyOf = (uid, day, cid = 'bcs-20261201-30') => new Map(JSON.parse(D.raw.prepare('SELECT qd FROM dep_sit WHERE uid = ? AND cid = ? AND day = ?').get(uid, cid, day).qd).map(x => [x[0], x[3]]));

const O = 'https://lyannabooks.com';
const T = (d, h, mi = 0) => Date.UTC(2026, 11, d, h - 6, mi); // ঢাকার সময়
const ENV = {ADMIN_EMAILS: 'boss@x.test'};
const call = async (path, {tok = 'tokA', method, body, origin, now = T(1, 10)} = {}) => {
  method = method || (body ? 'POST' : 'GET');
  const r = await handle(new Request(O + path, {method, body: body ? JSON.stringify(body) : undefined,
    headers: {...(tok ? {Cookie: 'lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}}), D, load, now, ENV);
  return {s: r.status, b: await r.json()};
};
let n = 0; const ok = name => { n++; console.log('পাশ', n, name); };
const C = 'bcs-20261201-30';

// ১. দরজা
assert.equal((await call('/api/dep/me?c=' + C, {tok: null})).s, 401);
assert.equal((await call('/api/dep/start', {body: {c: C}, origin: 'https://evil.example'})).s, 403);
assert.equal((await call('/api/dep/start?c=' + C)).s, 405);
assert.equal((await call('/api/dep/xyz')).s, 404);
assert.equal((await call('/api/dep/me?c=nope')).s, 404);
assert.equal((await call('/api/dep/me?c=BAD!')).s, 400);
ok('লগইন, অন্য সাইট, পথ, ভুল কোর্স');

// ২. ঢাকার দিন
assert.equal(dayOf('2026-12-01', T(1, 0, 1)), 1);
assert.equal(dayOf('2026-12-01', T(1, 23, 59)), 1);
assert.equal(dayOf('2026-12-01', T(2, 0, 0)), 2);
assert.equal(dayOf('2026-12-01', T(1, 5) - 6 * 3600e3), 0); // ৩০/১১ রাত ১১টা ঢাকা
assert.equal(dayEnd('2026-12-01', 1), T(2, 0));
ok('দিন = ঢাকার তারিখ (মাঝরাতে বদলায়)');

// ৩. চালু না হলে বা দিনের আগে পরীক্ষা নয়
assert.equal((await call('/api/dep/start', {body: {c: 'bank-1'}})).b.error, 'off');
assert.equal((await call('/api/dep/start', {body: {c: C}, now: T(30, 22) - 864e5 * 0 - 864e5 * 30})).b.error, 'soon');
assert.equal((await call('/api/dep/start', {body: {c: C}, now: T(31, 10) + 864e5})).b.error, 'over');
ok('জামানত বাকি / আগে / কোর্স শেষে বন্ধ');

// ৪. কোর্সের ভাগ সার্ভারে একবার, আর দিনের প্রশ্ন স্থির
const me = await call('/api/dep/me?c=' + C);
assert.equal(me.s, 200); assert.equal(me.b.day, 1); assert.equal(me.b.today.done, null);
const row = D.raw.prepare('SELECT al, opt, v FROM dep_c WHERE uid = 1 AND cid = ?').get(C);
assert.ok(row.al && JSON.parse(row.opt).per > 0 && row.v);
const c1 = {...row, uid: 1, cid: C};
const d1 = await dayQs(load, c1, 1), d2 = await dayQs(load, c1, 2), per = JSON.parse(row.opt).per;
assert.equal(d1.length, Math.min(per, CFG.max)); assert.equal(d2.length, Math.min(per, CFG.max));
const ids1 = new Set(d1.map(q => q.id));
assert.ok(d2.every(q => !ids1.has(q.id)), 'দিন ২-এ দিন ১-এর প্রশ্ন নয়');
assert.deepEqual((await dayQs(load, c1, 1)).map(q => q.id), d1.map(q => q.id));
ok('al একবার লেখা (per ' + per + '), দিন ১ আর ২-এ আলাদা ' + d1.length + 'টি, আবার চাইলে একই');

// ৫. শুরু: উত্তর আর ব্যাখ্যা যায় না, ক্রম এলোমেলো কিন্তু স্থির, আবার খুললে একই
const st = await call('/api/dep/start', {body: {c: C}, now: T(1, 10)});
assert.equal(st.s, 200); assert.equal(st.b.qs.length, d1.length);
assert.ok(st.b.qs.every(q => !('a' in q) && !('e' in q)));
assert.equal(st.b.left, CFG.mins * MIN);
assert.notDeepEqual(st.b.qs.map(q => q.id), d1.map(q => q.id));
const st2 = await call('/api/dep/start', {body: {c: C}, now: T(1, 10, 5)});
assert.deepEqual(st2.b.qs.map(q => q.id), st.b.qs.map(q => q.id)); assert.equal(st2.b.left, 25 * MIN);
const other = await call('/api/dep/start', {tok: 'tokB', body: {c: C}, now: T(1, 10)});
assert.notDeepEqual(other.b.qs.map(q => q.id), st.b.qs.map(q => q.id));
assert.notDeepEqual(new Set(other.b.qs.map(q => q.id)), new Set(st.b.qs.map(q => q.id)), 'দুজনের প্রশ্ন-সেট ভিন্ন');
const qd = D.raw.prepare('SELECT length(qd) n, qd FROM dep_sit WHERE uid = 1 AND day = 1').get();
assert.equal(JSON.parse(qd.qd).length, d1.length); assert.ok(qd.n < 400000, 'qd ' + qd.n);
ok('উত্তর ছাড়া প্রশ্ন, সময় সার্ভারে, জনপ্রতি ভিন্ন ক্রম; সেদিনের প্রশ্ন dep_sit.qd-তে ' + Math.round(qd.n / 1024) + ' KB');

// ৬. দাগ: প্রথমটাই থাকে, ঠিক/ভুল ফেরত নয়, বাইরের প্রশ্ন নয়
const A = keyOf(1, 1);
const qs = st.b.qs;
let want = {ok: 0, no: 0};
for (let i = 0; i < 20; i++) {
  const q = qs[i], right = i % 3 !== 0, pick = right ? A.get(q.id) : (A.get(q.id) + 1) % q.o.length;
  const r = await call('/api/dep/ans', {body: {c: C, qid: q.id, pick}, now: T(1, 10, 6)});
  assert.deepEqual(r.b, {ok: true}); right ? want.ok++ : want.no++;
}
await call('/api/dep/ans', {body: {c: C, qid: qs[0].id, pick: A.get(qs[0].id)}, now: T(1, 10, 7)}); // বদলানোর চেষ্টা
assert.equal((await call('/api/dep/ans', {body: {c: C, qid: 'x-not-here', pick: 0}, now: T(1, 10, 7)})).s, 400);
assert.equal((await call('/api/dep/ans', {body: {c: C, qid: qs[1].id, pick: 9}, now: T(1, 10, 7)})).s, 400);
const firstPick = D.raw.prepare('SELECT ok FROM dep_ans WHERE uid = 1 AND qid = ?').get(qs[0].id).ok;
assert.equal(firstPick, 0);
ok('প্রথম দাগেই লক, ঠিক-ভুল সার্ভারে, ভুল দাগ ৪০০');

// ৭. চলার মাঝে ব্যাখ্যা নয়; অ্যাপ বদল শুধু গোনা
assert.equal((await call('/api/dep/review?c=' + C, {now: T(1, 10, 8)})).s, 403);
await call('/api/dep/sw', {body: {c: C}, now: T(1, 10, 8)}); await call('/api/dep/sw', {body: {c: C}, now: T(1, 10, 8)});
assert.equal(D.raw.prepare('SELECT sw FROM dep_sit WHERE uid = 1').get().sw, 2);
ok('চলতি পরীক্ষায় উত্তর দেখা যায় না, অ্যাপ বদল ২');

// ৮. এক-তৃতীয়াংশের আগে জমা: আগে সাবধানবাণী, নিশ্চিত করলে জমা কিন্তু গোনা নয়
const early = await call('/api/dep/done', {body: {c: C}, now: T(1, 10, 8)});
assert.equal(early.s, 409); assert.equal(early.b.warn, 'early'); assert.equal(early.b.need, 2 * MIN);
const sure = await call('/api/dep/done', {body: {c: C, sure: true}, now: T(1, 10, 8)});
assert.equal(sure.b.r.cnt, 0); assert.equal(sure.b.r.ok, want.ok); assert.equal(sure.b.r.no, want.no);
assert.equal(sure.b.r.sk, qs.length - 20); assert.equal(sure.b.r.sc, want.ok - 0.5 * want.no);
assert.equal((await call('/api/dep/start', {body: {c: C}, now: T(1, 10, 9)})).b.error, 'done');
assert.equal((await call('/api/dep/ans', {body: {c: C, qid: qs[25].id, pick: 0}, now: T(1, 10, 9)})).b.error, 'done');
ok('৮ মিনিটে জমা: ৪০৯ সাবধানবাণী, তারপর cnt ০; নম্বর ঠিক − ০.৫ × ভুল');

// ৯. জমার পরে ফল আর ব্যাখ্যা
const rv = await call('/api/dep/review?c=' + C, {now: T(1, 10, 9)});
assert.equal(rv.s, 200); assert.equal(rv.b.qs.length, qs.length);
assert.ok(rv.b.qs.every(q => Number.isInteger(q.a) && 'e' in q));
assert.equal(rv.b.qs.find(q => q.id === qs[0].id).pick, (A.get(qs[0].id) + 1) % qs[0].o.length);
ok('জমার পরে উত্তর, ব্যাখ্যা আর নিজের দাগ');

// ১০. খ সময় পেরিয়ে গেলে নিজে থেকে জমা, পুরো সময় = গোনা হয়; দেরির দাগ late চিহ্নে
const B = other.b.qs, AB = keyOf(2, 1);
for (let i = 0; i < B.length; i++) await call('/api/dep/ans', {tok: 'tokB', body: {c: C, qid: B[i].id, pick: AB.get(B[i].id)}, now: T(1, 10, 20)});
assert.equal((await call('/api/dep/ans', {tok: 'tokB', body: {c: C, qid: B[0].id, pick: 0}, now: T(1, 10, 45)})).b.error, 'late');
const meB = await call('/api/dep/me?c=' + C, {tok: 'tokB', now: T(1, 11)});
assert.equal(meB.b.today.done, 1); assert.equal(meB.b.today.r.cnt, 1); assert.equal(meB.b.today.r.pass, 1);
assert.equal(meB.b.today.r.ok, B.length); assert.equal(meB.b.att, 1);
assert.deepEqual(meB.b.goal, {att: [1, 24], pass: [1, 15], ok: 0, back: 190});
ok('সময় শেষে নিজে থেকে জমা, সব ঠিক = পাশ, হাজিরা ১; ১০ মিনিটের বেশি দেরিতে দাগ নয়');

// ১১. পরের দিন নতুন পরীক্ষা; আগের দিন আর খোলে না; ক-এর হাজিরা ০ (আগে জমা)
const meA2 = await call('/api/dep/me?c=' + C, {now: T(2, 9)});
assert.equal(meA2.b.day, 2); assert.equal(meA2.b.today.done, null); assert.equal(meA2.b.att, 0);
const s2 = await call('/api/dep/start', {body: {c: C}, now: T(2, 9)});
const K2 = keyOf(1, 2);
assert.equal(s2.b.qs.length, d2.length); assert.ok(s2.b.qs.every(q => K2.has(q.id) && !A.has(q.id)), 'দিন ২-এ দিন ১-এর প্রশ্ন নয়');
ok('দিন ২-এ নতুন গোপন প্রশ্ন, দিন ১-এর গোনা অক্ষত');
// গ-৪চ: সময় শেষের পরের (late) দাগ জমা হয়, কিন্তু নম্বরে নয়
{ const q0 = s2.b.qs[0], q1 = s2.b.qs[1];
  assert.equal((await call('/api/dep/ans', {body: {c: C, qid: q0.id, pick: K2.get(q0.id)}, now: T(2, 9, 20)})).s, 200);
  assert.equal((await call('/api/dep/ans', {body: {c: C, qid: q1.id, pick: K2.get(q1.id)}, now: T(2, 9, 35)})).s, 200); // দেরিতে
  assert.equal(D.raw.prepare("SELECT late FROM dep_ans WHERE uid = 1 AND day = 2 AND qid = ?").get(q1.id).late, 1);
  const dn = await call('/api/dep/done', {body: {c: C}, now: T(2, 9, 36)});
  assert.equal(dn.b.r.ok, 1); assert.equal(dn.b.r.no, 0); assert.equal(dn.b.r.sk, s2.b.qs.length - 1);
  ok('দেরির দাগ নম্বরে নয় (দাগানো হয়নি গোনা), সময়ের দাগ গোনা'); }

// ১২. অন্যের কোর্স বা সারি দেখা যায় না; চালু টেবিল (users/sessions) অক্ষত
assert.equal((await call('/api/dep/me?c=bank-1', {tok: 'tokB'})).s, 404);
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM users').get().n, 3);
ok('অন্যের কোর্স ৪০৪, চালু টেবিল অক্ষত');

// ১৩. ফেরতের শর্ত: ৮০% দিন হাজির, অর্ধেক দিনে ৫০% নম্বর (৩০ দিনে ২৪ আর ১৫; ৯০ দিনে ৭২ আর ৪৫)
assert.deepEqual(goal(30, 24, 15), {att: [24, 24], pass: [15, 15], ok: 1, back: 190});
assert.equal(goal(30, 23, 30).ok, 0); assert.equal(goal(30, 30, 14).ok, 0);
assert.deepEqual([goal(90, 0, 0).att[1], goal(90, 0, 0).pass[1], goal(60, 0, 0).att[1]], [72, 45, 48]);
// পাশের সীমা ৫০%: ৪৫টিতে ২৫ ঠিক ৩ ভুল = ২৩.৫ (পাশ), ২৪ ঠিক ৪ ভুল = ২২ (ফেল)
assert.ok(25 - 1.5 >= CFG.pass * 45 && !(24 - 2 >= CFG.pass * 45));
ok('ফেরতের শর্ত: ৮০% হাজিরা + অর্ধেক পরীক্ষায় ৫০% নম্বর, ১৯০ টাকা');
// ১৪. বাদ পড়া পরীক্ষা নতুন তারিখে (পিয়াস ৩০/১১): খ ৫ ডিসেম্বরে, দিন ২-৪ বাদ
const m5 = await call('/api/dep/me?c=' + C, {tok: 'tokB', now: T(5, 9)});
assert.deepEqual(m5.b.rs, {used: 0, max: 10, today: [], missed: [[2, null], [3, null], [4, null]]});
const rs = (day, at, now = T(5, 9)) => call('/api/dep/rs', {tok: 'tokB', body: {c: C, day, at}, now});
assert.equal((await rs(2, '2026-12-05')).b.left, 9);
assert.equal((await rs(3, '2026-12-05')).b.error, 'busy');      // এক তারিখে একটাই
assert.equal((await rs(3, '2026-12-13')).b.error, 'date');      // ৭ দিনের বেশি পরে
assert.equal((await rs(3, '2026-12-04')).b.error, 'date');      // আগের তারিখ
assert.equal((await rs(3, '2026-12-31')).b.error, 'date');
assert.equal((await rs(2, '2026-12-07')).b.error, 'set');       // একবারই
assert.equal((await rs(5, '2026-12-07')).s, 400);               // আজকেরটা বাদ নয়
assert.equal((await rs(1, '2026-12-07')).b.error, 'took');      // দেওয়া পরীক্ষা নয়
assert.equal((await rs(3, '2026-12-06')).b.ok, true);
ok('নতুন তারিখ: এক দিনে একটা, ৭ দিনের মধ্যে, একবারই, শুধু বাদ পড়াগুলো');

const go = (day, now) => call('/api/dep/start', {tok: 'tokB', body: {c: C, day}, now});
assert.equal((await go(3, T(5, 10))).b.error, 'notday');         // দিন ৩-এর তারিখ ৬ ডিসেম্বর
const sOwn = await go(undefined, T(5, 10)), s2b = await go(2, T(5, 11));
assert.equal(sOwn.b.day, 5); assert.equal(s2b.b.day, 2);
const A2 = keyOf(2, 2);
assert.ok(s2b.b.qs.length === d2.length && s2b.b.qs.every(q => A2.has(q.id) && !AB.has(q.id)));
for (const q of s2b.b.qs) await call('/api/dep/ans', {tok: 'tokB', body: {c: C, day: 2, qid: q.id, pick: A2.get(q.id)}, now: T(5, 11, 5)});
assert.equal((await call('/api/dep/done', {tok: 'tokB', body: {c: C, day: 2}, now: T(5, 11, 20)})).b.r.pass, 1);
const m6 = await call('/api/dep/me?c=' + C, {tok: 'tokB', now: T(6, 9)});
assert.deepEqual(m6.b.rs.today, [3]); assert.deepEqual(m6.b.rs.missed, [[3, '2026-12-06'], [4, null]]);
assert.equal(m6.b.goal.att[0], 3); // দিন ১, ২ (নতুন তারিখে), ৫
ok('নতুন তারিখে দিন ২-এর পরীক্ষা (গোপন ঝুড়ি থেকে), দিলে হাজিরায় গোনা; অন্য দিনে খোলে না');

for (let i = 0; i < 8; i++) D.raw.prepare('INSERT INTO dep_rs VALUES(2,?,?,?,0)').run(C, 20 + i, '2027-01-0' + (i + 1));
assert.equal((await rs(4, '2026-12-08', T(6, 9))).b.error, 'max');
ok('কোর্সে সর্বোচ্চ ১০টা নতুন তারিখ');
// গ-২ক: জামানত নেওয়া — টিক, লেনদেন, অ্যাডমিনে মেলানো
{
  const N = 'bank-20261201-60', K = TICKS.map(([k]) => k), J = (x = {}) => ({c: N, g: 'bank', subj: null, days: 60, ticks: K, tv: TV, ...x});
  const t0 = T(1, 9);
  const pay0 = await call('/api/dep/pay', {tok: 'tokB', now: t0});
  assert.equal(pay0.s, 200); assert.equal(pay0.b.to, null); assert.equal(pay0.b.ticks.length, TICKS.length); assert.equal(pay0.b.back, 190);
  assert.equal((await call('/api/dep/pay', {tok: null})).s, 401);
  ok('টিক-লাইন আর টাকা; বিকাশ বসানো না থাকলে to = null');

  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J({ticks: K.slice(1)}), now: t0})).b.error, 'ticks');
  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J({tv: 'old'}), now: t0})).b.error, 'ticks');
  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J({g: 'nope'}), now: t0})).s, 400);
  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J({days: 45}), now: t0})).s, 400);
  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J(), origin: 'https://evil.example', now: t0})).s, 403);
  // খ-র (uid 2) আগেই একটা চালু কোর্স আছে → নতুনটা নয়
  assert.equal((await call('/api/dep/join', {tok: 'tokB', body: J(), now: t0})).b.error, 'has');
  ok('সব টিক না দিলে, পুরোনো সংস্করণ, ভুল দল/দিন, অন্য সাইট, আগে চালু কোর্স → নয়');

  const jn = await call('/api/dep/join', {body: J(), now: t0});
  assert.equal(jn.s, 409); // ক-এরও (uid 1) চালু কোর্স আছে
  D.raw.exec("INSERT INTO users(id, sub, email) VALUES(4,'d','d@x.test'), (5,'e','e@x.test')");
  D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokD'), 4, Date.now() + 864e5 * 9e3);
  D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokE'), 5, Date.now() + 864e5 * 9e3);
  const j4 = await call('/api/dep/join', {tok: 'tokD', body: J(), now: t0});
  assert.equal(j4.s, 200); assert.equal(j4.b.until, t0 + HOLD);
  const r4 = D.raw.prepare('SELECT c.st, c.od, c.opt, t.tv, t.ticks FROM dep_c c JOIN dep_tick t USING(uid, cid) WHERE c.uid = 4').get();
  assert.equal(r4.st, 'wait'); assert.equal(r4.od, null); assert.equal(r4.tv, TV); assert.deepEqual(JSON.parse(r4.ticks), K);
  assert.equal((await call('/api/dep/join', {tok: 'tokD', body: J({days: 90}), now: t0 + 60e3})).s, 200); // টাকা পাঠানোর আগে বদলানো যায়
  assert.equal(JSON.parse(D.raw.prepare('SELECT opt FROM dep_c WHERE uid = 4').get().opt).days, 90);
  assert.equal((await call('/api/dep/start', {tok: 'tokD', body: {c: N}, now: t0})).b.error, 'off');
  ok('সব টিকে কোর্স রাখা (wait, od নেই, টিক আর সংস্করণ D1-এ), টাকার আগে বদলানো যায়, পরীক্ষা খোলে না');

  const P = (x = {}, tok = 'tokD', now = T(1, 12)) => call('/api/dep/paid', {tok, body: {c: N, txn: 'AB12CD34EF', from: '01300000001', ...x}, now});
  assert.equal((await P()).b.error, 'nopay'); // বিকাশ বসানো হয়নি
  assert.equal((await call('/api/dep/admcfg', {tok: 'tokD', body: {to: '01300000009'}})).s, 403);
  assert.equal((await call('/api/dep/adm', {tok: 'tokD'})).s, 403);
  assert.equal((await call('/api/dep/admcfg', {tok: 'tokC', body: {to: '123'}})).s, 400);
  assert.equal((await call('/api/dep/admcfg', {tok: 'tokC', body: {to: '০১৩০০০০০০০৯'}})).b.to, '01300000009');
  assert.equal((await call('/api/dep/pay', {tok: 'tokD'})).b.to, '01300000009');
  ok('অ্যাডমিন ছাড়া ৪০৩; অ্যাডমিন বিকাশ বসান (বাংলা অঙ্কেও), তখন পাতায় আসে');

  assert.equal((await P({txn: 'ab'})).b.error, 'txn');
  assert.equal((await P({from: '0171234'})).b.error, 'from');
  assert.equal((await P({c: 'nope-1'})).s, 404);
  assert.equal((await P({}, 'tokD', t0 + HOLD + 5 * MIN)).b.error, 'expired');
  assert.equal((await P({txn: 'ab12cd34ef', from: '+880 1300-000001'})).s, 200);
  const p4 = D.raw.prepare('SELECT txn, frm, amt, st FROM dep_pay WHERE uid = 4').get();
  assert.deepEqual({...p4}, {txn: 'AB12CD34EF', frm: '01300000001', amt: 200, st: 'sent'});
  assert.equal((await P()).b.error, 'sent');
  const mw = await call('/api/dep/me?c=' + N, {tok: 'tokD', now: T(1, 12)});
  assert.equal(mw.b.st, 'wait'); assert.equal(mw.b.pay.st, 'sent'); assert.equal(mw.b.until, t0 + 60e3 + HOLD); assert.equal(mw.b.day, null);
  assert.equal((await call('/api/dep/join', {tok: 'tokD', body: J(), now: T(1, 13)})).b.error, 'set'); // টাকার পরে কোর্স বদলায় না
  await call('/api/dep/join', {tok: 'tokE', body: J(), now: t0});
  assert.equal((await P({}, 'tokE')).b.error, 'dup'); // একই লেনদেন নম্বর অন্য জনের নয়
  ok('লেনদেন নম্বর ও বিকাশের গড়ন, ৩ দিন পেরোলে নয়, একবারই, একই নম্বর দুজনে নয়, তারপর কোর্স স্থির');

  const L = await call('/api/dep/adm?st=sent', {tok: 'tokC'});
  assert.equal(L.s, 200); assert.equal(L.b.rows.length, 1); assert.equal(L.b.rows[0].uid, 4); assert.equal(L.b.rows[0].email, 'd@x.test');
  assert.equal((await call('/api/dep/adm?st=wait', {tok: 'tokC'})).b.rows.length, 2); // bank-1 (uid 1) আর ই-এর
  assert.equal((await call('/api/dep/admok', {tok: 'tokC', body: {uid: 4, c: N, od: '2026-11-01'}, now: T(1, 20)})).b.error, 'date');
  assert.equal((await call('/api/dep/admok', {tok: 'tokC', body: {uid: 5, c: N}, now: T(1, 20)})).s, 404); // টাকা পাঠায়নি
  const okk = await call('/api/dep/admok', {tok: 'tokC', body: {uid: 4, c: N}, now: T(1, 20)});
  assert.equal(okk.b.od, '2026-12-02'); // রাতে মেলালে পরের দিন
  const c4 = D.raw.prepare('SELECT st, od FROM dep_c WHERE uid = 4').get();
  assert.equal(c4.st, 'on'); assert.equal(c4.od, '2026-12-02');
  assert.equal((await call('/api/dep/admok', {tok: 'tokC', body: {uid: 4, c: N}, now: T(1, 21)})).b.error, 'on');
  const m4 = await call('/api/dep/me?c=' + N, {tok: 'tokD', now: T(2, 9)});
  assert.equal(m4.b.day, 1); assert.equal(m4.b.days, 90);
  ok('অ্যাডমিনের তালিকা, মেলানো → চালু (সন্ধ্যার পরে কাল দিন ১), দুবার নয়, তারপর দিন ১ খোলে');

  await call('/api/dep/paid', {tok: 'tokE', body: {c: N, txn: 'ZZ99YY88XX', from: '01300000002'}, now: T(1, 12)});
  const no = await call('/api/dep/admno', {tok: 'tokC', body: {uid: 5, c: N, why: 'নম্বর মেলেনি'}, now: T(1, 13)});
  assert.equal(no.s, 200);
  assert.equal(D.raw.prepare('SELECT st FROM dep_pay WHERE uid = 5').get().st, 'bad');
  assert.equal((await call('/api/dep/admok', {tok: 'tokC', body: {uid: 5, c: N}, now: T(1, 13, 30)})).b.error, 'notsent'); // মেলেনি, নতুন নম্বর জমা হয়নি
  assert.equal((await call('/api/dep/paid', {tok: 'tokE', body: {c: N, txn: 'ZZ99YY88XW', from: '01300000002'}, now: T(1, 14)})).s, 200); // আবার পাঠানো যায়
  const ok9 = await call('/api/dep/admok', {tok: 'tokC', body: {uid: 5, c: N}, now: T(1, 15)});
  assert.equal(ok9.b.od, '2026-12-01'); // দিনে মেলালে আজই
  ok('মেলেনি → আবার লেনদেন নম্বর দেওয়া যায়; দিনে মেলালে আজই দিন ১');
}

// গ-৩খ: কোর্স শেষে ফেরতের তালিকা, "Refunded", সন্দেহের চিহ্ন
{
  D.raw.exec("INSERT INTO users(id, sub, email, name) VALUES(6,'f','f@x.test','Fa'),(7,'g','g@x.test','Ga')");
  D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokF'), 6, Date.now() + 864e5 * 9e3);
  D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokG'), 7, Date.now() + 864e5 * 9e3);
  const opt = JSON.stringify({days: 30, per: 45, subj: null});
  for (const [u, c] of [[6, 'r-1'], [7, 'r-2']]) {
    D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, al, od, st, ts) VALUES(?,?,'bcs',?,'[]','2026-11-01','on',0)").run(u, c, opt);
    D.raw.prepare("INSERT INTO dep_pay(uid, cid, txn, frm, amt, st, ts, at) VALUES(?,?,?,?,200,'ok',0,0)").run(u, c, 'RF' + u + '0000000', '0130000000' + u);
  }
  const qs = Array.from({length: 45}, (_, i) => 'q' + i).join(',');
  const sit = D.raw.prepare('INSERT INTO dep_sit(uid, cid, day, ts, dl, qs, done, cnt, ok, no, sk, sc, sw) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for (let d = 1; d <= 25; d++) { // ফ: ২৪টা গোনা (৮০% = ২৪), তার ২০টায় ৫০%+; একটা আগে-জমা; একটায় ৪ বার অ্যাপ বদল
    const t = Date.UTC(2026, 10, d, 4), early = d === 25;
    sit.run(6, 'r-1', d, t, t + 30 * MIN, qs, t + (early ? 2 : 20) * MIN, early ? 0 : 1, d <= 20 ? 30 : 10, 4, 11, (d <= 20 ? 30 : 10) - 2, d === 3 ? 4 : 0);
  }
  for (let d = 1; d <= 10; d++) { const t = Date.UTC(2026, 10, d, 4); sit.run(7, 'r-2', d, t, t + 30 * MIN, qs, t + 20 * MIN, 1, 40, 2, 3, 39, 0); }
  D.raw.prepare("INSERT INTO dep_ans(uid, cid, day, qid, pick, ok, ts, late) VALUES(6,'r-1',2,'q0',1,1,0,1)").run();

  const c6 = D.raw.prepare("SELECT * FROM dep_c WHERE uid = 6").get();
  assert.equal(ended(c6, T(7, 23)), false); assert.equal(ended(c6, T(8, 0, 1)), true); // শেষ দিন ৩০/১১ + নতুন তারিখের ৭ দিন
  const run = await call('/api/dep/adm?st=run', {tok: 'tokC', now: T(1, 10)});
  const r6 = run.b.rows.find(r => r.uid === 6);
  assert.ok(r6 && r6.day === 31 && r6.end === '2026-11-30');
  assert.equal((await call('/api/dep/admref', {tok: 'tokC', body: {uid: 6, c: 'r-1'}, now: T(1, 10)})).b.error, 'notend');
  assert.equal((await call('/api/dep/join', {tok: 'tokF', body: {c: 'n-6', g: 'bcs', subj: null, days: 30, tv: TV, ticks: TICKS.map(x => x[0])}, now: T(1, 10)})).b.error, 'has');
  ok('শেষের আগে: চলতির তালিকায়, ফেরত নয়, নতুন কোর্স নয়');

  const E = await call('/api/dep/adm?st=end', {tok: 'tokC', now: T(8, 10)});
  assert.equal(E.s, 200);
  const e6 = E.b.rows.find(r => r.uid === 6), e7 = E.b.rows.find(r => r.uid === 7);
  assert.deepEqual(e6.goal.att, [24, 24]); assert.deepEqual(e6.goal.pass, [20, 15]); assert.equal(e6.goal.ok, 1);
  assert.equal(e6.frm, '01300000006');
  assert.deepEqual(e6.sus, {sw: 4, swDays: 1, early: 1, late: 1});
  assert.equal(e7.goal.ok, 0); assert.deepEqual(e7.goal.att, [10, 24]);
  assert.ok(!E.b.rows.some(r => r.cid === C)); // ডিসেম্বরের কোর্স এখনো চলছে
  assert.equal(E.b.rows[0].uid, 6); // ফেরত বাকি আর শর্ত মেলা আগে
  ok('শেষের তালিকা: হাজিরা ২৪/২৪, ৫০% ২০/১৫, ফেরতের বিকাশ, সন্দেহ (অ্যাপ বদল, আগে-জমা, দেরির দাগ), শর্ত না মেলা আলাদা');

  assert.equal((await call('/api/dep/admref', {tok: 'tokF', body: {uid: 6, c: 'r-1'}, now: T(8, 10)})).s, 403);
  assert.equal((await call('/api/dep/admref', {tok: 'tokC', body: {uid: 7, c: 'r-2'}, now: T(8, 10)})).b.error, 'goal');
  const rf = await call('/api/dep/admref', {tok: 'tokC', body: {uid: 6, c: 'r-1', note: 'bKash TrxID ABC'}, now: T(8, 11)});
  assert.equal(rf.s, 200); assert.equal(rf.b.amt, 190);
  assert.equal((await call('/api/dep/admref', {tok: 'tokC', body: {uid: 6, c: 'r-1'}, now: T(8, 12)})).b.error, 'done');
  const E2 = await call('/api/dep/adm?st=end', {tok: 'tokC', now: T(8, 13)});
  const f6 = E2.b.rows.find(r => r.uid === 6);
  assert.equal(f6.rat, T(8, 11)); assert.equal(f6.rby, 'boss@x.test'); assert.equal(f6.rnote, 'bKash TrxID ABC');
  const m6 = await call('/api/dep/me?c=r-1', {tok: 'tokF', now: T(8, 14)});
  assert.equal(m6.b.fin, 1); assert.equal(m6.b.ref.amt, 190); assert.equal(m6.b.day, null);
  assert.equal((await call('/api/dep/me?c=r-2', {tok: 'tokG', now: T(8, 14)})).b.ref, null);
  assert.equal((await call('/api/dep/join', {tok: 'tokF', body: {c: 'n-6', g: 'bcs', subj: null, days: 30, tv: TV, ticks: TICKS.map(x => x[0])}, now: T(8, 15)})).s, 200);
  ok('ফেরত: অ্যাডমিন ছাড়া নয়, শর্ত না মিললে নয়, একবারই; কে কখন; প্রার্থী দেখে; শেষের পরে নতুন কোর্স');
}
// রাত ১২টা পেরোনো: ২৩:৫০-এ শুরু, ০০:০৫-এ দাগ আর জমা — শুরু করা দিনেরই থাকে (Fable-যাচাই, PR৩-এর আগে)
{
  const st = await call('/api/dep/start', {tok: 'tokB', body: {c: C}, now: T(20, 23, 50)});
  assert.equal(st.s, 200); assert.equal(st.b.day, 20);
  const q = st.b.qs[0];
  assert.equal((await call('/api/dep/ans', {tok: 'tokB', body: {c: C, qid: q.id, pick: 0}, now: T(21, 0, 5)})).b.error, 'nosit', 'দিন না দিলে নতুন দিন');
  assert.equal((await call('/api/dep/ans', {tok: 'tokB', body: {c: C, day: 20, qid: q.id, pick: 0}, now: T(21, 0, 5)})).s, 200);
  assert.equal((await call('/api/dep/sw', {tok: 'tokB', body: {c: C, day: 20}, now: T(21, 0, 6)})).s, 200);
  assert.equal((await call('/api/dep/start', {tok: 'tokB', body: {c: C, day: 20}, now: T(21, 0, 7)})).b.error, 'notday', 'নতুন শুরু শুধু সেদিন');
  const dn = await call('/api/dep/done', {tok: 'tokB', body: {c: C, day: 20, sure: true}, now: T(21, 0, 10)});
  assert.equal(dn.s, 200); assert.equal(dn.b.r.ok + dn.b.r.no, 1);
  assert.equal((await call('/api/dep/ans', {tok: 'tokB', body: {c: C, day: 20, qid: st.b.qs[1].id, pick: 0}, now: T(21, 0, 12)})).s, 403, 'জমার পরে নয়');
  assert.equal((await call('/api/dep/ans', {tok: 'tokB', body: {c: C, day: 19, qid: q.id, pick: 0}, now: T(21, 0, 12)})).s, 403, 'না-শুরু দিনে নয়');
  ok('রাত ১২টা পেরোলেও চলতি পরীক্ষার দাগ আর জমা শুরুর দিনে; নতুন শুরু শুধু সেদিন');
}
// গ-৪গ: দিনের প্রশ্ন courses/qref.json দিয়ে — পুরো টপিক পড়ার সঙ্গে হুবহু এক, অথচ ফাইল অল্প; সূচি পুরোনো হলে পুরোনো পথ
{
  const {createRequire} = await import('node:module'), req = createRequire(import.meta.url);
  const LC = req('../../js/course.js'), LQ = req('../../js/search-norm.js');
  const pool = load('/courses/pool.json');
  let lists = {}, LD = load;
  const full = tid => lists[tid] || (lists[tid] = (() => {
    const T = pool.topics[tid], t = load('/subject/idx/' + T[1] + '.json').t.find(x => x.id === tid);
    const sets = (t.sets || []).map(x => x[0]).filter(s => /^[bx]\d+$/.test(s));
    return LC.topicList(sets.map(s => [s, LD('/subject/data/t/' + tid + '/' + s + '.json')]), LQ.norm);
  })());
  const ref = (c, d) => {
    const al = JSON.parse(c.al), opt = JSON.parse(c.opt), st = {al, sj: al.map(a => pool.topics[a[0]][1]), subj: opt.subj, per: opt.per, dn: al.map(() => 0)};
    const rt = LC.routine(st, d), off = {}, out = [];
    if (rt.length < d) return [];
    for (let i = 0; i < d - 1; i++) rt[i][1].forEach(([t, k]) => { off[t] = (off[t] || 0) + k; });
    for (const [t, k] of rt[d - 1][1]) full(t).slice(off[t] || 0, (off[t] || 0) + k).forEach(q => out.push([q.id, q.q, q.a, q.e]));
    return out.slice(0, CFG.max);
  };
  let maxF = 0, sumF = 0, days = 0;
  for (let d = 1; d <= 30; d++) {
    _clear();
    const seen = new Set(), L = p => { seen.add(p); return load(p); };
    const got = await dayQs(L, c1, d);
    assert.deepEqual(got.map(q => [q.id, q.q, q.a, q.e]), ref(c1, d), 'দিন ' + d);
    const f = [...seen].filter(p => p.startsWith('/subject/')).length;
    maxF = Math.max(maxF, f); sumF += f; days++;
  }
  assert.ok(maxF <= 20, 'এক দিনে ফাইল ' + maxF);
  // সূচি পুরোনো: একটা ফাইলে প্রশ্ন বাড়লে সেই টপিক পুরোনো পথে, ফল তবু হুবহু
  _clear();
  const t1 = JSON.parse(c1.al)[0][0], f1 = load('/courses/qref.json').t[t1][0].split(' ')[0];
  const bump = p => { const x = load(p); return p === '/subject/data/t/' + t1 + '/' + f1 + '.json' ? [...x, {id: 'qzzzzzzzzzz', q: 'নতুন প্রশ্ন', o: ['ক', 'খ'], a: 0}] : x; };
  const g1 = await dayQs(bump, c1, 1), plain = ref(c1, 1);
  lists = {}; LD = bump; const want = ref(c1, 1); lists = {}; LD = load;
  assert.deepEqual(g1.map(q => q.id), want.map(q => q[0]), 'সূচি পুরোনো হলে পুরো পড়ার ফল');
  assert.ok(g1.some(q => q.id === 'qzzzzzzzzzz') === want.some(q => q[0] === 'qzzzzzzzzzz'));
  void plain;
  _clear();
  const noIdx = p => { if (p === '/courses/qref.json') throw new Error('নেই'); return load(p); };
  assert.deepEqual((await dayQs(noIdx, c1, 2)).map(q => q.id), ref(c1, 2).map(q => q[0]), 'সূচি না থাকলে');
  _clear();
  ok('qref: ৩০ দিন পুরো-পড়ার সঙ্গে হুবহু; এক দিনে টপিকের ফাইল সর্বোচ্চ ' + maxF + ', গড় ' + (sumF / days).toFixed(1) + '; সূচি পুরোনো বা না থাকলে পুরোনো পথ');
}
// গ-৪ঘ: অ্যাডমিনের Running/Finished-এ কোর্সপ্রতি কোয়েরি নয় — ২০টা বাড়তি কোর্সেও কোয়েরি-সংখ্যা একই, গোনা ঠিক
{
  const count = async st => {
    let q = 0; const orig = D.prepare; D.prepare = sql => { q++; return orig(sql); };
    try { const r = await call('/api/dep/adm?st=' + st, {tok: 'tokC', now: T(10, 10)}); return {q, r}; } finally { D.prepare = orig; }
  };
  await count('run'); const base = await count('run'); // প্রথম ডাকে পুরোনো বসা বন্ধ হয়, তাই দ্বিতীয়টা ভিত্তি
  const ins = D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(?,?,'bcs',?, '2026-12-03','on',0)");
  const sit = D.raw.prepare('INSERT INTO dep_sit(uid, cid, day, ts, dl, qs, done, cnt, ok, no, sk, sc, sw, qd) VALUES(?,?,?,?,?,?,?,1,?,?,0,?,?,?)');
  for (let i = 0; i < 20; i++) {
    const uid = 100 + i, cid = 'bcs-x' + i;
    ins.run(uid, cid, JSON.stringify({days: 30}));
    for (let d = 1; d <= 3; d++) sit.run(uid, cid, d, 0, 1, 'a,b,c,d', 2, 4, 0, 4, d === 2 ? 4 : 0, 'BIG'.repeat(1000));
    if (i % 2) D.raw.prepare('INSERT INTO dep_ans(uid, cid, day, qid, pick, ok, ts, late) VALUES(?,?,1,?,0,1,0,1)').run(uid, cid, 'qa' + i);
    if (i % 5 === 0) D.raw.prepare('INSERT INTO dep_rs(uid, cid, day, at, ts) VALUES(?,?,4,?,0)').run(uid, cid, '2026-12-11');
  }
  const more = await count('run');
  assert.equal(more.q, base.q, 'কোয়েরি ' + base.q + ' → ' + more.q);
  const X = more.r.b.rows.filter(r => r.cid.startsWith('bcs-x'));
  assert.equal(X.length, 20);
  assert.ok(X.every(r => r.sat === 3 && r.goal.att[0] === 3 && r.sus.swDays === 1 && r.sus.sw === 4 && !('qd' in r)));
  assert.equal(X.filter(r => r.sus.late === 1).length, 10); assert.equal(X.filter(r => r.rs === 1).length, 4);
  const endq = await count('end');
  assert.equal(endq.r.s, 200); assert.ok(endq.q <= base.q + 1);
  ok('অ্যাডমিন Running/Finished: কোয়েরি ' + more.q + 'টা, ২০টা বাড়তি কোর্সেও একই; বসা/দেরি/নতুন তারিখের গোনা ঠিক, qd আনা হয় না');
}
// গ-৫গ-২ (পিয়াস ৩০/১১ রাত): দিনের পরীক্ষা খোলা + গোপন মিশিয়ে, crypto-বাছাই; অনুশীলনের সেদিনের ক্রম নয়; বিকল্প এলোমেলো;
// দুজনের সেট ভিন্ন; গোপন খালি হলেও পরীক্ষা হয়; দুটোই খালি হলে noqs আর বসা নয়
{
  const {results} = await (D.prepare('SELECT uid, day, qd FROM dep_sit WHERE cid = ? AND qd IS NOT NULL').bind(C).all());
  const pr = new Map(), okey = new Map();
  for (const d of [1, 2]) pr.set(d, new Set((await dayQs(load, c1, d)).map(q => q.id)));
  let n = 0, moved = 0, sec = 0, opn = 0;
  for (const r of results) for (const x of JSON.parse(r.qd)) {
    n++; assert.ok(!(pr.get(r.day) || new Set()).has(x[0]), 'অনুশীলনের সেদিনের ক্রমের প্রশ্ন: ' + x[0]);
    if (KEYQ.has(x[0])) { sec++; assert.equal(x[2][x[3]], KEYQ.get(x[0]), 'গোপন প্রশ্নে উত্তর-চাবি ঠিক'); if (x[2][0][0] !== 'ক') moved++; }
    else { opn++; okey.set(x[0], x[2][x[3]]); }
  }
  assert.ok(n > 100 && sec > 0 && opn > 0, 'দুই রকম মেশানো: গোপন ' + sec + ', খোলা ' + opn);
  assert.ok(moved > sec / 2, 'বিকল্পের ক্রম এলোমেলো ' + moved + '/' + sec);
  // খোলা প্রশ্নের উত্তর-চাবি আসল টপিক-ফাইলের সঙ্গে মেলে (এলোমেলো বিকল্পেও)
  const al1 = JSON.parse(row.al), real = new Map();
  for (const [t] of al1.slice(0, 40)) { const T0 = POOL.topics[t]; if (!T0) continue;
    const ix = load('/subject/idx/' + T0[1] + '.json'), tt = (ix.t || []).find(x => x.id === t);
    for (const [nm] of (tt && tt.sets || [])) if (/^[bx]\d+$/.test(nm)) for (const q of load('/subject/data/t/' + t + '/' + nm + '.json')) if (q && q.id && Array.isArray(q.o)) real.set(q.id, q.o[q.a]); }
  let chk = 0; for (const [id, v] of okey) if (real.has(id)) { chk++; assert.equal(v, real.get(id), 'খোলা প্রশ্নের উত্তর-চাবি: ' + id); }
  assert.ok(chk > 0, 'খোলা প্রশ্নের চাবি মেলানো হলো ' + chk);
  // দুজনের দিন ১-এর সেট ভিন্ন
  const s1 = new Set(D.raw.prepare("SELECT qs FROM dep_sit WHERE uid = 1 AND cid = ? AND day = 1").get(C).qs.split(','));
  const s2 = D.raw.prepare("SELECT qs FROM dep_sit WHERE uid = 2 AND cid = ? AND day = 1").get(C).qs.split(',');
  assert.ok(s2.filter(x => s1.has(x)).length < s2.length, 'দুজনের সেট একই');
  // একই কোর্সে আগের বসার প্রশ্ন আবার নয়
  const seen = D.raw.prepare('SELECT qs FROM dep_sit WHERE uid = 2 AND cid = ?').all(C).flatMap(r => r.qs.split(','));
  assert.equal(new Set(seen).size, seen.length, 'এক কোর্সে একই প্রশ্ন দুবার নয়');
  // একই কোর্স-দিনে আবার বাছলে ভিন্ন সেট; অনুশীলনের দিন ৩-এর তালিকা নয়
  const one = {...row, uid: 1, cid: 'x-none'}, p3 = new Set((await dayQs(load, one, 3)).map(q => q.id));
  const sets = []; for (let i = 0; i < 3; i++) { const q3 = await secretQs(D, load, one, 3); assert.ok(q3.length > 0 && q3.every(q => !p3.has(q.id))); sets.push(q3.map(q => q.id).join(',')); }
  assert.ok(new Set(sets).size > 1, 'প্রতিবার নতুন বাছাই');
  // গোপন ঝুড়ি খালি → তবুও পরীক্ষা (শুধু খোলা)
  D.raw.exec('ALTER TABLE dep_q RENAME TO dep_q_keep'); D.raw.exec(SCHEMA.find(x => x.includes('dep_q(')));
  const onlyOpen = await secretQs(D, load, one, 3);
  assert.ok(onlyOpen.length > 0 && onlyOpen.every(q => !KEYQ.has(q.id)), 'গোপন খালি হলেও পরীক্ষা হয়');
  // দুটোই খালি → noqs, বসা নয়
  noOpen = true; _clear();
  assert.deepEqual(await secretQs(D, load, one, 3), []);
  const e = await call('/api/dep/start', {body: {c: C}, now: T(3, 10)});
  assert.equal(e.s, 404); assert.equal(e.b.error, 'noqs');
  assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM dep_sit WHERE uid = 1 AND day = 3').get().n, 0, 'বসা তৈরি নয়');
  // সেই দিন হিসাবের বাইরে: me-তে void আর today.noqs, পরের দিন বাদ-পড়ার তালিকায় নয়, goal-এর দিন এক কম
  const m3 = await call('/api/dep/me?c=' + C, {now: T(3, 11)});
  assert.equal(m3.b.today.noqs, 1); assert.deepEqual(m3.b.void, [3]);
  const m4 = await call('/api/dep/me?c=' + C, {now: T(4, 11)});
  assert.ok(!m4.b.rs.missed.some(x => x[0] === 3), 'void দিন বাদ-পড়ার তালিকায়');
  assert.deepEqual(m4.b.goal.att[1], Math.ceil(CFG.att * 29)); assert.deepEqual(m4.b.goal.pass[1], Math.ceil(CFG.passDays * 29));
  const rr = (await call('/api/dep/adm?st=run', {tok: 'tokC', now: T(4, 11)})).b;
  const mine1 = (rr.rows || rr.list || rr).find ? (rr.rows || rr.list || rr).find(r => r.uid === 1 && (r.cid === C || r.c === C)) : null;
  assert.ok(mine1 && mine1.vd === 1, 'অ্যাডমিনের হিসাবে void ' + JSON.stringify(mine1 && mine1.vd));
  // খোলা নেই আর গোপন শুধু অন্য টপিকে: কোর্সের ভেতরের টপিক নেয়, বাইরের নয়
  const al = JSON.parse(row.al), inC = new Set(al.map(a => a[0])), outT = Object.keys(POOL.topics).find(t => !inC.has(t));
  const ins = D.raw.prepare("INSERT INTO dep_q(id, t, s, q, o, a, e, src, ts) VALUES(?,?,?,?,?,?,'','test',0)");
  ins.run('z1', al[al.length - 1][0], 'x', 'গোপন-প্রশ্ন-z1', '["ক","খ"]', 0); if (outT) ins.run('z2', outT, 'x', 'গোপন-প্রশ্ন-z2', '["ক","খ"]', 1);
  const few = await secretQs(D, load, one, 3);
  assert.deepEqual(few.map(q => q.id), ['z1'], 'কম পড়লে কোর্সের অন্য টপিক, বাইরের নয়');
  noOpen = false; _clear();
  D.raw.exec('DROP TABLE dep_q'); D.raw.exec('ALTER TABLE dep_q_keep RENAME TO dep_q');
  ok('খোলা + গোপন মেশানো (গোপন ' + sec + ', খোলা ' + opn + '), অনুশীলনের ক্রম নয়, চাবি ঠিক (' + chk + '), দুজনের সেট ভিন্ন, গোপন খালিতেও পরীক্ষা, দুটোই খালি হলে noqs');
}
// গ-৫গ: গোপন ঝুড়িতে তোলা (/api/dep/admq, তোলার চাবিতে; লগইন লাগে না)
{
  const KEY = 'k'.repeat(40);
  D.raw.exec('CREATE TABLE IF NOT EXISTS upkey(id INTEGER PRIMARY KEY CHECK(id = 1), hash TEXT NOT NULL, created INTEGER)');
  D.raw.prepare('INSERT OR REPLACE INTO upkey(id, hash, created) VALUES(1, ?, 0)').run(await sha(KEY));
  const up = async (body, auth = 'Bearer ' + KEY, method = 'POST') => {
    const r = await handle(new Request(O + '/api/dep/admq', {method, body: method === 'POST' ? JSON.stringify(body) : undefined,
      headers: {'Content-Type': 'application/json', ...(auth ? {Authorization: auth} : {})}}), D, load, T(1, 10), ENV);
    return {s: r.status, b: await r.json()};
  };
  const t0 = Object.keys(POOL.topics)[0], before = D.raw.prepare('SELECT COUNT(*) n FROM dep_q').get().n;
  assert.equal((await up({rows: []}, null)).s, 403, 'চাবি ছাড়া নয়');
  assert.equal((await up({rows: []}, 'Bearer ' + 'x'.repeat(40))).s, 403, 'ভুল চাবি নয়');
  assert.equal((await up({}, 'Bearer ' + KEY, 'GET')).s, 405);
  const good = i => ({id: 'up' + i, t: t0, q: 'গোপন-প্রশ্ন-up' + i, o: ['ক', 'খ', 'গ', 'ঘ'], a: i % 4, e: 'ব্যাখ্যা', src: 'made/x'});
  const rows = [...Array(150)].map((_, i) => good(i)).concat([
    {...good(900), t: 'no-such-topic'}, {...good(901), a: 4}, {...good(902), o: ['একটাই']}, {...good(903), id: 'bad id!'}, {...good(904), q: ''}]);
  const r1 = await up({rows});
  assert.deepEqual(r1.b, {add: 150, upd: 0, same: 0, bad: 5});
  const r2 = await up({rows: [good(0), {...good(1), a: 2}, good(500)]});
  assert.deepEqual(r2.b, {add: 1, upd: 1, same: 1, bad: 0}, 'আবার পাঠালে একই, বদলালে বদল');
  const row1 = D.raw.prepare('SELECT t, s, o, a FROM dep_q WHERE id = ?').get('up1');
  assert.equal(row1.a, 2); assert.equal(row1.s, POOL.topics[t0][1], 'বিষয় pool থেকে'); assert.deepEqual(JSON.parse(row1.o), ['ক', 'খ', 'গ', 'ঘ']);
  assert.equal((await up({rows: [...Array(260)].map((_, i) => good(1000 + i))})).b.bad, 60, '২০০-র বেশি এক খেপে নয়');
  const cnt = await up({op: 'count'});
  assert.equal(cnt.b.n, before + 151 + 200); assert.ok(cnt.b.by[POOL.topics[t0][1]] >= 191);
  const old = await up({rows: []});
  assert.deepEqual(old.b, {add: 0, upd: 0, same: 0, bad: 0});
  ok('গোপন ঝুড়িতে তোলা: চাবি ছাড়া ৪০৩, ভাঙা সারি বাতিল, আবার পাঠালে একই, ২০০-র সীমা, গোনা');
}
console.log('সব', n, 'পাশ · স্থির ফাইল নামানো', loads, 'বার (একই চালনায় একবার করে)');
