// ক-৬: /api/me/course-এর পরীক্ষা, Node-এর sqlite দিয়ে বানানো নকল D1-এ (tools/redesign/test_me.mjs-এর ধাঁচ)।
// চালানো: node tools/course/test_ucrs.mjs   (Node ২২+; wrangler বা Cloudflare লাগে না)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {handle, LIM, SCHEMA} from '../../functions/api/me/course.js';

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
const D = fakeD1(), NOW = Date.UTC(2026, 10, 30, 6);
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, sub TEXT, email TEXT, name TEXT, pic TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
D.raw.exec("INSERT INTO users(id, sub) VALUES(1,'a'),(2,'b')");
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, NOW + 864e5 * 9e3);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokB'), 2, NOW + 864e5 * 9e3);
const before = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all();

const O = 'https://lyannabooks.com';
const req = (path, {tok, method = 'GET', body, origin} = {}) => new Request(O + path, {
  method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  headers: {...(tok ? {Cookie: 'x=1; lb_s=' + tok} : {}), ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json'}
});
const call = async (path, o) => { const r = await handle(req(path, o), D, NOW); return {s: r.status, b: await r.json()}; };
let n = 0; const ok = name => { n++; console.log('পাশ', n, name); };
const C = (id, extra = {}) => ({st: {id, g: 'bcs', v: 'x1', dn: [3, 4], tot: 90, q: {a: [0, 1, 5]}}, rs: NOW - 5000, on: 1, ...extra});

// ১. লগইন, অন্য সাইট, ভুল পথ
assert.equal((await call('/api/me/course')).s, 401);
assert.equal((await call('/api/me/course', {tok: 'nope'})).s, 401);
assert.equal((await call('/api/me/course', {tok: 'tokA', method: 'POST', origin: 'https://evil.example', body: {}})).s, 403);
assert.equal((await call('/api/me/courses', {tok: 'tokA'})).s, 404);
assert.equal((await call('/api/me/course', {tok: 'tokA', method: 'DELETE'})).s, 405);
ok('লগইন ছাড়া 401, অন্য সাইট 403, ভুল পথ 404, DELETE 405');

// ২. জমা আর পড়া
let r = await call('/api/me/course', {tok: 'tokA', method: 'POST', origin: O, body: {cid: 'bcs-20261130-90', v: 'x1', ts: NOW - 4000, d: C('bcs-20261130-90')}});
assert.deepEqual(r.b, {ok: true, kept: true});
r = await call('/api/me/course', {tok: 'tokA'});
assert.equal(r.b.rows.length, 1);
assert.deepEqual(JSON.parse(r.b.rows[0][3]), C('bcs-20261130-90'));
assert.equal(r.b.rows[0][1], 'x1'); assert.equal(r.b.rows[0][2], NOW - 4000);
ok('জমা দিয়ে পড়লে একই অবস্থা');

// ৩. নতুনটা থাকে, পুরোনো বা সমান সময়ের সারি ঢাকে না
r = await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'bcs-20261130-90', v: 'x1', ts: NOW - 9000, d: C('bcs-20261130-90', {on: 0})}});
assert.deepEqual(r.b, {ok: true, kept: false});
r = await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'bcs-20261130-90', v: 'x1', ts: NOW - 4000, d: C('bcs-20261130-90', {on: 0})}});
assert.deepEqual(r.b, {ok: true, kept: false});
assert.equal(JSON.parse((await call('/api/me/course', {tok: 'tokA'})).b.rows[0][3]).on, 1);
r = await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'bcs-20261130-90', v: 'x2', ts: NOW - 1000, d: JSON.stringify(C('bcs-20261130-90', {rs: 7}))}});
assert.deepEqual(r.b, {ok: true, kept: true});
r = await call('/api/me/course', {tok: 'tokA'});
assert.equal(JSON.parse(r.b.rows[0][3]).rs, 7); assert.equal(r.b.rows[0][1], 'x2');
ok('দুই দিকের নতুনটা থাকে (d লেখা বা বস্তু দুটোই চলে)');

// ৪. একজনের কোর্স আরেকজন দেখে না; একাধিক কোর্স নতুনটা আগে
assert.equal((await call('/api/me/course', {tok: 'tokB'})).b.rows.length, 0);
await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'bank-20261130-60', ts: NOW - 500, d: C('bank-20261130-60')}});
r = await call('/api/me/course', {tok: 'tokA'});
assert.deepEqual(r.b.rows.map(x => x[0]), ['bank-20261130-60', 'bcs-20261130-90']);
ok('অন্যের সারি দেখা যায় না; কোর্সপ্রতি এক সারি, নতুনটা আগে');

// ৫. ভুল গড়ন: cid, ts, d-এর ভেতরের id না মেলা, ভবিষ্যতের সময়, খারাপ JSON, বড় অনুরোধ
const bad = [
  {cid: 'BAD ID', ts: NOW, d: C('BAD ID')},
  {cid: 'bcs-1', ts: 5, d: C('bcs-1')},
  {cid: 'bcs-1', ts: NOW + 864e5, d: C('bcs-1')},
  {cid: 'bcs-1', ts: NOW, d: C('bcs-2')},
  {cid: 'bcs-1', ts: NOW, d: '{bad'},
  {cid: 'bcs-1', ts: NOW, d: {rs: 1}},
  {cid: 'bcs-1', ts: NOW, d: 'x'.repeat(LIM.d + 1)}
];
for (const b of bad) assert.equal((await call('/api/me/course', {tok: 'tokB', method: 'POST', body: b})).s, 400, JSON.stringify(b).slice(0, 60));
assert.equal((await call('/api/me/course', {tok: 'tokB', method: 'POST', body: '{bad'})).s, 400);
assert.equal((await call('/api/me/course', {tok: 'tokB', method: 'POST', body: 'x'.repeat(LIM.body + 1)})).s, 413);
assert.equal((await call('/api/me/course', {tok: 'tokB'})).b.rows.length, 0);
ok('ভুল গড়ন ৪০০, বড় অনুরোধ ৪১৩, কিছুই জমা হয়নি');

// ৬. ৯০ দিনের কোর্সের আকারে চলে (~১৩০ KB)
const big = C('bcs-20261201-90'); for (let i = 0; i < 4500; i++) big.st.q['bcs_' + i + '_q' + i] = [i % 10, i % 4, 20400 + i];
const bs = JSON.stringify(big); assert.ok(bs.length > 120000 && bs.length < LIM.d, 'আকার ' + bs.length);
r = await call('/api/me/course', {tok: 'tokB', method: 'POST', body: {cid: 'bcs-20261201-90', ts: NOW, d: bs}});
assert.deepEqual(r.b, {ok: true, kept: true});
ok('৯০ দিনের কোর্সের আকার (' + Math.round(bs.length / 1000) + ' KB) জমা হয়');

// ৭. প্রতি জনে ২০টা কোর্সের সীমা; পুরোনো কোর্সের হালনাগাদ তবু চলে
for (let i = 0; i < LIM.courses; i++) await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'c-' + i, ts: NOW - 100, d: C('c-' + i)}});
assert.equal(D.raw.prepare('SELECT COUNT(*) n FROM ucrs WHERE uid = 1').get().n, LIM.courses);
r = await call('/api/me/course', {tok: 'tokA', method: 'POST', body: {cid: 'bcs-20261130-90', ts: NOW, d: C('bcs-20261130-90', {rs: 9})}});
assert.deepEqual(r.b, {ok: true, kept: true});
ok('২০টা কোর্সের সীমা, পুরোনো কোর্স তবু হালনাগাদ');

// ৮. চালু টেবিল বদলায়নি; নতুন শুধু ucrs
assert.deepEqual(D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('users','sessions')").all(), before);
assert.deepEqual(D.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(x => x.name), ['sessions', 'ucrs', 'users']);
assert.ok(SCHEMA.every(s => s.startsWith('CREATE TABLE IF NOT EXISTS')));
ok('চালু টেবিল অক্ষত, নতুন শুধু ucrs');
console.log('সব পরীক্ষা পাশ:', n);
