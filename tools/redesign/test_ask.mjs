// লেখককে প্রশ্ন: /api/ask, /api/ask/mine আর /api/admin/ask-এর পরীক্ষা, Node-এর sqlite দিয়ে বানানো নকল D1-এ (test_fact.mjs-এর ধাঁচে)।
// চালানো: node tools/redesign/test_ask.mjs   (Node ২২+; wrangler বা Cloudflare লাগে না)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {handle, LIM} from '../../functions/api/ask/[[p]].js';
import * as A from '../../functions/api/admin/ask.js';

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
const D = fakeD1(), NOW = Date.UTC(2026, 11, 7, 6), ENV = {ADMIN_EMAILS: EM('boss')};
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT UNIQUE NOT NULL, email TEXT, name TEXT, pic TEXT, created INTEGER, seen INTEGER); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
const iu = D.raw.prepare('INSERT INTO users(id, sub, email, name) VALUES(?,?,?,?)');
iu.run(1, 'a', EM('stud-a'), 'রাহাত ইসলাম'); iu.run(2, 'b', EM('stud-b'), 'মিতু'); iu.run(3, 'c', EM('boss'), 'অ্যাডমিন');
for (const [t, id] of [['tokA', 1], ['tokB', 2], ['tokC', 3]]) D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha(t), id, Date.now() + 864e5 * 9e3);

const O = 'https://lyannabooks.com';
const req = (path, {tok, method = 'GET', body, origin} = {}) => new Request(O + path, {
  method, body: body === undefined ? undefined : JSON.stringify(body),
  headers: {...(tok ? {Cookie: 'x=1; lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}
});
const call = async (path, o, now = NOW) => { const r = await handle(req(path, o), D, ENV, now); return {s: r.status, b: await r.json()}; };
const send = (tok, q, name = 'রাহাত', now) => call('/api/ask', {tok, method: 'POST', origin: O, body: {name, q}}, now);
let n = 0; const ok = s => { n++; console.log('পাশ', n, s); };
const Q1 = 'শব্দ অধ্যায়ের প্রতিধ্বনির অংশটা বুঝিনি, আরেকটু সহজ করে বলবেন?';

assert.equal((await call('/api/ask', {method: 'POST', body: {name: 'ক খ', q: Q1}})).s, 401);
assert.equal((await call('/api/ask/mine')).s, 401);
assert.equal((await call('/api/admin/ask')).s, 401);
ok('লগইন ছাড়া 401');

assert.equal((await call('/api/ask', {tok: 'tokA', method: 'POST', origin: 'https://evil.example', body: {name: 'ক খ', q: Q1}})).s, 403);
assert.equal((await call('/api/ask/other')).s, 404);
assert.equal((await call('/api/ask', {tok: 'tokA'})).s, 405);
assert.equal((await call('/api/ask/mine', {tok: 'tokA', method: 'POST', origin: O, body: {}})).s, 405);
assert.equal(typeof A.onRequest, 'function');
ok('অন্য সাইট 403, ভুল পথ 404, method 405');

assert.equal((await send('tokA', 'ছোট')).b.error, 'q');
assert.equal((await send('tokA', 'ক'.repeat(LIM.q[1] + 1))).b.error, 'q');
assert.equal((await send('tokA', Q1, 'ক')).b.error, 'name');
ok('ছোট/বড় প্রশ্ন আর নাম ছাড়া 400');

let r = await send('tokA', 'প্রথম লাইন\n\n\n\nদ্বিতীয়   লাইন, এটা প্রশ্ন', '  রাহাত   ইসলাম ');
assert.equal(r.s, 200); assert.ok(r.b.id);
const id1 = r.b.id;
assert.deepEqual({...D.raw.prepare('SELECT name, q, st FROM askq WHERE id = ?').get(id1)}, {name: 'রাহাত ইসলাম', q: 'প্রথম লাইন\n\nদ্বিতীয় লাইন, এটা প্রশ্ন', st: 'new'});
r = await send('tokA', 'প্রথম লাইন\n\nদ্বিতীয় লাইন, এটা প্রশ্ন', 'রাহাত ইসলাম');
assert.equal(r.b.dup, 1); assert.equal(r.b.id, id1);
ok('জমা, লেখা পরিষ্কার, একই প্রশ্ন দুবার একবারই');

for (let i = 0; i < LIM.day - 1; i++) assert.equal((await send('tokA', Q1 + ' ' + i)).s, 200);
assert.equal((await send('tokA', Q1 + ' আরও')).s, 429);
assert.equal((await send('tokA', Q1 + ' পরের দিন', 'রাহাত', NOW + 864e5)).s, 200);
assert.equal((await send('tokB', Q1, 'মিতু')).s, 200);
ok('দিনে ' + LIM.day + 'টা, পরের দিন আবার; অন্যজনের আলাদা গোনা');

r = await call('/api/ask/mine', {tok: 'tokB'});
assert.equal(r.b.rows.length, 1); assert.equal(r.b.rows[0].q, Q1); assert.equal(r.b.rows[0].uid, undefined);
r = await call('/api/ask/mine', {tok: 'tokA'});
assert.equal(r.b.rows.length, LIM.day + 1);
ok('নিজের তালিকায় শুধু নিজের প্রশ্ন');

assert.equal((await call('/api/admin/ask', {tok: 'tokA'})).s, 403);
r = await call('/api/admin/ask', {tok: 'tokC'});
assert.equal(r.s, 200); assert.equal(r.b.rows.length, LIM.day + 2); assert.equal(r.b.rows[0].id, id1); assert.equal(r.b.rows[0].email, EM('stud-a'));
assert.equal(r.b.fresh, LIM.day + 2);
ok('অ্যাডমিন তালিকা (ইমেইলসহ), অন্যে 403');

const adm = b => call('/api/admin/ask', {tok: 'tokC', method: 'POST', origin: O, body: b});
assert.equal((await adm({id: id1, st: 'ans', ans: ''})).b.error, 'ans');
assert.equal((await adm({id: 99999, st: 'ans', ans: 'x'})).s, 404);
assert.equal((await adm({id: id1, st: 'zzz'})).b.error, 'st');
assert.equal((await adm({id: id1, st: 'ans', ans: 'প্রতিধ্বনি শুনতে প্রতিফলক অন্তত ১৭ মিটার দূরে থাকা লাগে।'}, NOW + 5)).s, 200);
r = await call('/api/ask/mine', {tok: 'tokA'});
const a1 = r.b.rows.find(x => x.id === id1);
assert.equal(a1.st, 'ans'); assert.ok(a1.ans.includes('প্রতিধ্বনি')); assert.ok(a1.ats);
ok('উত্তর লেখা, ছাত্র নিজের তালিকায় উত্তর দেখে');

const id2 = (await call('/api/ask/mine', {tok: 'tokB'})).b.rows[0].id;
assert.equal((await adm({id: id2, st: 'no'})).s, 200);
assert.equal((await call('/api/ask/mine', {tok: 'tokB'})).b.rows.length, 0);
assert.equal((await call('/api/admin/ask?st=no', {tok: 'tokC'})).b.rows.length, 1);
assert.equal((await adm({id: id2, st: 'new'})).s, 200);
assert.equal((await call('/api/ask/mine', {tok: 'tokB'})).b.rows.length, 1);
assert.equal((await call('/api/admin/ask?st=ans', {tok: 'tokC'})).b.rows.length, 1);
ok('বাদ দিলে ছাত্রের তালিকা থেকে সরে, ফেরত আনা যায়');

console.log('সব পাশ:', n);
