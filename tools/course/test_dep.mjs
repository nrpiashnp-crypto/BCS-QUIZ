// গ-১: /api/dep/* (জামানতের দিনের পরীক্ষা) — Node-এর sqlite-এ নকল D1, আসল স্থির ফাইল (courses/pool.json, subject/...)।
// চালানো: node tools/course/test_dep.mjs   (রিপোর মাথা থেকে; Node ২২+)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handle, dayQs, dayOf, dayEnd, CFG, SCHEMA, goal} from '../../functions/api/dep/[[path]].js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    sql, args, bind: (...a) => stmt(sql, a),
    all: async () => ({results: db.prepare(sql).all(...args)}),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: r.changes}}; }
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; }};
}
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
let loads = 0;
const load = p => { loads++; return JSON.parse(readFileSync('.' + p, 'utf8')); };
const D = fakeD1(), MIN = 60e3;
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
D.raw.exec("INSERT INTO users(id, sub) VALUES(1,'a'),(2,'b')");
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, Date.now() + 864e5 * 9e3);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokB'), 2, Date.now() + 864e5 * 9e3);
for (const s of SCHEMA) D.raw.exec(s);
// গ-২ এই সারিগুলো বানাবে; এখানে হাতে: ক চালু (দিন ১ = ১ ডিসেম্বর), খ জামানত বাকি
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(1,'bcs-20261201-30','bcs',?, '2026-12-01','on',0)").run(JSON.stringify({days: 30}));
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(1,'bank-1','bank',?, NULL,'wait',0)").run(JSON.stringify({days: 30}));
D.raw.prepare("INSERT INTO dep_c(uid, cid, g, opt, od, st, ts) VALUES(2,'bcs-20261201-30','bcs',?, '2026-12-01','on',0)").run(JSON.stringify({days: 30}));

const O = 'https://lyannabooks.com';
const T = (d, h, mi = 0) => Date.UTC(2026, 11, d, h - 6, mi); // ঢাকার সময়
const call = async (path, {tok = 'tokA', method, body, origin, now = T(1, 10)} = {}) => {
  method = method || (body ? 'POST' : 'GET');
  const r = await handle(new Request(O + path, {method, body: body ? JSON.stringify(body) : undefined,
    headers: {...(tok ? {Cookie: 'lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}}), D, load, now);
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
assert.deepEqual(new Set(other.b.qs.map(q => q.id)), new Set(st.b.qs.map(q => q.id)));
const qd = D.raw.prepare('SELECT length(qd) n, qd FROM dep_sit WHERE uid = 1 AND day = 1').get();
assert.equal(JSON.parse(qd.qd).length, d1.length); assert.ok(qd.n < 400000, 'qd ' + qd.n);
ok('উত্তর ছাড়া প্রশ্ন, সময় সার্ভারে, জনপ্রতি ভিন্ন ক্রম; সেদিনের প্রশ্ন dep_sit.qd-তে ' + Math.round(qd.n / 1024) + ' KB');

// ৬. দাগ: প্রথমটাই থাকে, ঠিক/ভুল ফেরত নয়, বাইরের প্রশ্ন নয়
const A = new Map(d1.map(q => [q.id, q.a]));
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
const B = other.b.qs, AB = new Map((await dayQs(load, {...row, uid: 2, cid: C}, 1)).map(q => [q.id, q.a]));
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
assert.deepEqual(new Set(s2.b.qs.map(q => q.id)), new Set(d2.map(q => q.id)));
ok('দিন ২-এ দিন ২-এর প্রশ্ন, দিন ১-এর গোনা অক্ষত');

// ১২. অন্যের কোর্স বা সারি দেখা যায় না; চালু টেবিল (users/sessions) অক্ষত
assert.equal((await call('/api/dep/me?c=bank-1', {tok: 'tokB'})).s, 404);
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM users').get().n, 2);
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
assert.deepEqual(new Set(s2b.b.qs.map(q => q.id)), new Set(d2.map(q => q.id)));
const A2 = new Map(d2.map(q => [q.id, q.a]));
for (const q of s2b.b.qs) await call('/api/dep/ans', {tok: 'tokB', body: {c: C, day: 2, qid: q.id, pick: A2.get(q.id)}, now: T(5, 11, 5)});
assert.equal((await call('/api/dep/done', {tok: 'tokB', body: {c: C, day: 2}, now: T(5, 11, 20)})).b.r.pass, 1);
const m6 = await call('/api/dep/me?c=' + C, {tok: 'tokB', now: T(6, 9)});
assert.deepEqual(m6.b.rs.today, [3]); assert.deepEqual(m6.b.rs.missed, [[3, '2026-12-06'], [4, null]]);
assert.equal(m6.b.goal.att[0], 3); // দিন ১, ২ (নতুন তারিখে), ৫
ok('নতুন তারিখে দিন ২-এর প্রশ্নই, দিলে হাজিরায় গোনা; অন্য দিনে খোলে না');

for (let i = 0; i < 8; i++) D.raw.prepare('INSERT INTO dep_rs VALUES(2,?,?,?,0)').run(C, 20 + i, '2027-01-0' + (i + 1));
assert.equal((await rs(4, '2026-12-08', T(6, 9))).b.error, 'max');
ok('কোর্সে সর্বোচ্চ ১০টা নতুন তারিখ');
console.log('সব', n, 'পাশ · স্থির ফাইল নামানো', loads, 'বার (একই চালনায় একবার করে)');
