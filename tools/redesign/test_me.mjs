// খ-৫খ: /api/me/progress আর /api/me/mistakes-এর পরীক্ষা, Node-এর sqlite দিয়ে বানানো নকল D1-এ।
// চালানো: node tools/redesign/test_me.mjs   (Node ২২+; wrangler বা Cloudflare লাগে না)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {handle, LIM, SCHEMA} from '../../functions/api/me/progress.js';
import * as M from '../../functions/api/me/mistakes.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    all: async () => ({results: db.prepare(sql).all(...args)}),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: r.changes}}; }
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } }};
}
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const D = fakeD1(), NOW = Date.UTC(2026, 10, 29, 6);
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT, email TEXT, name TEXT, pic TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
D.raw.exec("INSERT INTO users(id, sub) VALUES(1,'a'),(2,'b')");
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, NOW + 864e5 * 9e3);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokB'), 2, NOW + 864e5 * 9e3);
// চালু টেবিলের গড়ন আগে-পরে এক কি না দেখতে
const before = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all();

const O = 'https://lyannabooks.com';
const req = (path, {tok, method = 'GET', body, origin} = {}) => new Request(O + path, {
  method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  headers: {...(tok ? {Cookie: 'x=1; lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}
});
const call = async (path, o) => { const r = await handle(req(path, o), D, NOW); return {s: r.status, b: await r.json()}; };
let n = 0; const ok = (name) => { n++; console.log('পাশ', n, name); };

// ১. লগইন ছাড়া
assert.equal((await call('/api/me/progress')).s, 401);
assert.equal((await call('/api/me/mistakes', {method: 'POST', body: {rows: []}})).s, 401);
assert.equal((await call('/api/me/progress', {tok: 'wrongtok'})).s, 401);
ok('লগইন ছাড়া 401');

// ২. অন্য সাইটের POST আর ভুল পথ
assert.equal((await call('/api/me/progress', {tok: 'tokA', method: 'POST', origin: 'https://evil.example', body: {rows: []}})).s, 403);
assert.equal((await call('/api/me/other', {tok: 'tokA'})).s, 404);
assert.equal(typeof M.onRequest, 'function');
ok('অন্য সাইটের POST 403, ভুল পথ 404, mistakes.js একই কোড');

// ৩. অগ্রগতি: জমা, পড়া, নতুনটা থাকে, পুরোনোটা বদলায় না
const t1 = {ds: ['b1'], ok: 7, no: 3, at: '2026-11-28'};
let r = await call('/api/me/progress', {tok: 'tokA', method: 'POST', origin: O, body: {rows: [['bda-constitution-amendments', NOW - 5000, t1], ['bad id!', NOW, {}], ['ca-x', 5, {}]]}});
assert.deepEqual(r.b, {ok: true, n: 1});
r = await call('/api/me/progress', {tok: 'tokA'});
assert.equal(r.b.rows.length, 1); assert.deepEqual(JSON.parse(r.b.rows[0][2]), t1);
await call('/api/me/progress', {tok: 'tokA', method: 'POST', body: {rows: [['bda-constitution-amendments', NOW - 9000, {ok: 1}]]}});
assert.deepEqual(JSON.parse((await call('/api/me/progress', {tok: 'tokA'})).b.rows[0][2]), t1, 'পুরোনো সারি নতুনটা ঢাকে না');
await call('/api/me/progress', {tok: 'tokA', method: 'POST', body: {rows: [['bda-constitution-amendments', NOW - 1000, {ok: 9}]]}});
assert.equal(JSON.parse((await call('/api/me/progress', {tok: 'tokA'})).b.rows[0][2]).ok, 9);
ok('অগ্রগতি: জমা, ভুল গড়ন বাদ, দুই দিকের নতুনটা থাকে');

// ৪. একজনের তথ্য আরেকজন দেখে না
assert.equal((await call('/api/me/progress', {tok: 'tokB'})).b.rows.length, 0);
ok('অন্যের সারি দেখা যায় না');

// ৫. ভুলের খাতা: জমা, since, শিখে ফেলা = gone (মোছা নয়), পুরোনো gone নতুন ভুলকে ঢাকে না
const q = {q: 'প্রশ্ন', o: ['ক', 'খ', 'গ', 'ঘ'], a: 1, tp: 'bda-x', wd: '2026-11-28', lv: 0, u: 2, wn: 1};
r = await call('/api/me/mistakes', {tok: 'tokA', method: 'POST', body: {rows: [['bda-1', NOW - 4000, 0, q], ['bda-2', NOW - 3000, 0, q], ['bda-3', NOW - 3000, 0, null]]}});
assert.deepEqual(r.b, {ok: true, n: 2}, 'd ছাড়া জীবিত সারি বাদ');
await call('/api/me/mistakes', {tok: 'tokA', method: 'POST', body: {rows: [['bda-1', NOW - 2000, 1]]}});
r = await call('/api/me/mistakes', {tok: 'tokA'});
assert.equal(r.b.rows.length, 2);
const g = r.b.rows.find(x => x[0] === 'bda-1'); assert.equal(g[2], 1); assert.equal(g[3], null);
assert.equal((await call('/api/me/mistakes?since=' + (NOW - 2500), {tok: 'tokA'})).b.rows.length, 1);
await call('/api/me/mistakes', {tok: 'tokA', method: 'POST', body: {rows: [['bda-2', NOW - 3500, 1]]}});
assert.equal((await call('/api/me/mistakes', {tok: 'tokA'})).b.rows.find(x => x[0] === 'bda-2')[2], 0);
ok('ভুলের খাতা: since, gone চিহ্ন, নতুনটা থাকে');

// ৬. সীমা: ২০০০ সারি; বেশি এলে full, পুরোনো সারির হালনাগাদ তবু চলে
for (let k = 0; k < 10; k++) {
  const rows = Array.from({length: 200}, (_, i) => ['m-' + k + '-' + i, NOW - 100, 0, {q: 'x'}]);
  r = await call('/api/me/mistakes', {tok: 'tokB', method: 'POST', body: {rows}});
}
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM umiss WHERE uid = 2').get().n, LIM.miss);
r = await call('/api/me/mistakes', {tok: 'tokB', method: 'POST', body: {rows: [['m-new', NOW, 0, {q: 'y'}], ['m-0-0', NOW, 1]]}});
assert.deepEqual(r.b, {ok: true, n: 1, full: true});
assert.equal(D.raw.prepare("SELECT gone FROM umiss WHERE uid = 2 AND qid = 'm-0-0'").get().gone, 1);
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM umiss WHERE uid = 2').get().n, LIM.miss);
ok('২০০০ সারির সীমা, full চিহ্ন, পুরোনো সারি তবু হালনাগাদ');

// ৭. এক বারে ২০০ সারির বেশি নেওয়া হয় না; আকারের সীমা; ভবিষ্যতের সময় বাদ
r = await call('/api/me/progress', {tok: 'tokB', method: 'POST', body: {rows: Array.from({length: 250}, (_, i) => ['t-' + i, NOW, {a: 1}])}});
assert.equal(r.b.n, 200);
assert.equal((await call('/api/me/progress', {tok: 'tokB', method: 'POST', body: 'x'.repeat(LIM.body + 1)})).s, 413);
assert.equal((await call('/api/me/progress', {tok: 'tokB', method: 'POST', body: '{bad'})).s, 400);
assert.equal((await call('/api/me/progress', {tok: 'tokB', method: 'POST', body: {rows: [['t-fut', NOW + 864e5, {a: 1}]]}})).b.n, 0);
assert.equal((await call('/api/me/progress', {tok: 'tokB', method: 'POST', body: {rows: [['t-big', NOW, 'x'.repeat(LIM.pd + 1)]]}})).b.n, 0);
ok('২০০ সারি, ৪১৩, ৪০০, ভবিষ্যতের সময় আর বড় সারি বাদ');

// ৮. চালু টেবিল বদলায়নি; নতুন টেবিল দুটো
const after = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all();
assert.deepEqual(after, before);
const tabs = D.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(x => x.name);
assert.deepEqual(tabs, ['sessions', 'umiss', 'uprog', 'users']);
assert.ok(SCHEMA.every(s => s.startsWith('CREATE TABLE IF NOT EXISTS')));
ok('চালু টেবিল অক্ষত, নতুন শুধু uprog আর umiss');
console.log('সব পরীক্ষা পাশ:', n);
