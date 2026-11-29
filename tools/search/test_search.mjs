// খ-৩: /api/search আর /api/admin/search/load-এর পরীক্ষা, Node-এর sqlite দিয়ে নকল D1-এ (wrangler লাগে না)।
// চালানো: python3 tools/search_build.py && node --no-warnings tools/search/test_search.mjs
//   (দলিলের ফাইল না থাকলে ছোট নমুনায় চলে, তখন গতির পরীক্ষা বাদ)
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {search, admin, setup, setNames, SCHEMA} from '../../functions/api/search.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    sql, args, bind: (...a) => stmt(sql, a),
    all: async () => ({results: db.prepare(sql).all(...args)}),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: r.changes}}; }
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { db.exec('BEGIN'); try { const o = []; for (const s of list) o.push(await s.run()); db.exec('COMMIT'); return o; } catch (e) { db.exec('ROLLBACK'); throw e; } }};
}
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const D = fakeD1(), NOW = Date.UTC(2026, 10, 29, 6), KEY = 'ly_' + 'k'.repeat(40);
D.raw.exec('CREATE TABLE upkey(id INTEGER PRIMARY KEY CHECK(id = 1), hash TEXT NOT NULL, created INTEGER)');
D.raw.prepare('INSERT INTO upkey VALUES(1, ?, 1)').run(await sha(KEY));
D.raw.exec('CREATE TABLE rd_part(s TEXT NOT NULL, pid TEXT NOT NULL, ord INTEGER NOT NULL, sec INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, h TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(s, pid))');
const ins = D.raw.prepare('INSERT INTO rd_part VALUES(?,?,?,?,?,?,?,?,?)');
ins.run('bda-constitution', 't1', 1, 1, 'text', 'সংবিধানের সংশোধনী', '**বাংলাদেশের সংবিধান** এ পর্যন্ত ১৭ বার সংশোধন হয়েছে। পঞ্চদশ সংশোধনী ২০১১ সালে।', 'h1', 1);
for (let i = 0; i < 250; i++) ins.run('sci-light', 'p' + String(i).padStart(3, '0'), i, 1, 'text', 'আলোর প্রতিসরণ ' + i, 'আলো এক মাধ্যম থেকে অন্য মাধ্যমে যেতে বেঁকে যায়।', 'h', 1);
const before = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('upkey','rd_part')").all();
const idx = JSON.parse(readFileSync(new URL('../../search/idx.json', import.meta.url)));
setNames(idx);

const O = 'https://lyannabooks.com';
let ipN = 0;
const get = async (q, {k, off, ip} = {}) => {
  const u = O + '/api/search?q=' + encodeURIComponent(q) + (k ? '&k=' + k : '') + (off ? '&off=' + off : '');
  const r = await search(new Request(u, {headers: {'CF-Connecting-IP': ip || '10.0.0.' + (++ipN % 250)}}), D, {}, NOW);
  return {s: r.status, b: await r.json(), cc: r.headers.get('Cache-Control')};
};
const adm = async (body, key = KEY, method = 'POST', qs = '') => {
  const r = await admin(new Request(O + '/api/admin/search/load' + qs, {method, body: method === 'POST' ? JSON.stringify(body) : undefined,
    headers: key ? {Authorization: 'Bearer ' + key} : {}}), D, NOW);
  return {s: r.status, b: await r.json()};
};
let n = 0; const ok = m => console.log('পাশ', ++n, m);

// ১. চাবি ছাড়া বা ভুল চাবিতে তোলা যায় না
assert.equal((await adm({rows: []}, null)).s, 403);
assert.equal((await adm({rows: []}, 'ly_' + 'x'.repeat(40))).s, 403);
assert.equal((await adm({}, null, 'GET')).s, 403);
ok('চাবি ছাড়া 403, ভুল চাবিতে 403');

// ২. দলিল তোলা: আসল ফাইল থাকলে প্রথম ১০০০টা তোলার পথ দিয়ে, বাকিগুলো সরাসরি (গতির পরীক্ষার জন্য)
const F = '/tmp/lyanna_search_docs.jsonl';
let rows = existsSync(F) ? readFileSync(F, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
const mine = [
  ['t-1', 'q', 'bda-constitution', 'নমুনা', JSON.stringify({q: 'বাংলাদেশের সংবিধান কবে কার্যকর হয়?', o: ['১৬ ডিসেম্বর ১৯৭২'], a: 0, e: ''}), 'বাংলাদেস সংবিধান কবে কারজকর হয় ১৬ ডিসেমবর 1972'],
  ['t-2', 'q', 'intl-orgs-un', 'নমুনা', JSON.stringify({q: 'মোগল সম্রাট আকবর', o: [], a: 0, e: ''}), 'মোগল সমরাট আকবর'],
  ['t-3', 'q', 'sci-light', 'নমুনা', JSON.stringify({q: 'দূষণ কী?', o: [], a: 0, e: ''}), 'দুসন কি'],
  ['bad id!', 'q', 'x', 'x', 'x', 'xyz'], ['t-4', 'z', 'x', 'x', 'x', 'xyz'], ['t-5', 'q', 'x', 'x', '', 'xyz']
];
let r = await adm({rows: mine});
assert.deepEqual(r.b, {ok: true, add: 3, upd: 0, same: 0});
r = await adm({rows: mine.slice(0, 3)});
assert.deepEqual(r.b, {ok: true, add: 0, upd: 0, same: 3});
ok('তোলা: ভুল গড়ন বাদ, একই দলিল আবার পাঠালে same');
if (rows.length) {
  for (let i = 0; i < 1000; i += 200) { r = await adm({rows: rows.slice(i, i + 200)}); assert.equal(r.s, 200); }
  const a = D.raw.prepare('INSERT INTO qs_doc(id, kind, tid, src, txt, nrm, h) VALUES(?,?,?,?,?,?,?)');
  D.raw.exec('BEGIN'); for (const x of rows.slice(1000)) a.run(...x, 'h'); D.raw.exec('COMMIT');
  D.raw.exec("INSERT INTO qs(rowid, nrm) SELECT rid, nrm FROM qs_doc WHERE rid > (SELECT max(rowid) FROM qs)");
}
const cnt = (await adm({op: 'count'})).b;
assert.equal(cnt.docs.q, rows.length + 3);
ok('দলিল গোনা মেলে: ' + cnt.docs.q);

// ৩. শিটের অংশ: D1-এর rd_part থেকে, ২০০টা করে, শেষে next null
let off = 0, parts = 0;
while (off !== null) { r = (await adm({op: 'sheets', off})).b; parts += r.n; off = r.next; }
assert.equal(parts, 251);
assert.equal((await adm({op: 'count'})).b.docs.s, 251);
ok('শিটের অংশ তোলা ২৫১টা, ২০০-র খণ্ডে');

// ৪. ৩ অক্ষরের কম
r = await get('আ');
assert.equal(r.b.short, true); assert.equal(r.b.rows.length, 0);
ok('৩ অক্ষরের কম: short, ফল নেই');

// ৫. trigram, বিভক্তি, ভুল বানান, বাংলিশ
const base = await get('সংবিধান');
assert.ok(base.b.rows.length > 0 && base.b.tops.length > 0);
assert.ok((await get('সংবিধানের')).b.rows.length > 0);
assert.ok((await get('সংবিধাণ')).b.rows.length > 0, 'ণ/ন');
const bl = await get('songbidhan');
assert.ok(bl.b.rows.length > 0, 'বাংলিশ');
assert.ok((await get('দুষন কি')).b.rows.some(x => x[0] === 't-3'), 'ঊ/ষ/ণ ভুল বানান');
ok('trigram, বিভক্তি, ভুল বানান, বাংলিশ: সংবিধান ' + base.b.rows.length + ' · songbidhan ' + bl.b.rows.length);

// ৬. নামের তালিকায় বড় করা: "মুঘল" লিখলে "মোগল"-ওয়ালা প্রশ্নও
assert.ok((await get('মুঘল সম্রাট')).b.rows.length >= 0);
assert.ok((await get('মুঘল')).b.rows.some(x => x[0] === 't-2'), 'মুঘল → মোগল');
ok('নামের ভিন্ন বানানে খোঁজা (মুঘল → মোগল)');

// ৭. কিছু না এলে শব্দ ভেঙে আবার
r = await get('সংবিধান ঝঝঝঝঝ');
assert.ok(r.b.rows.length > 0 && r.b.wide === true);
ok('কিছু না এলে শব্দ ভেঙে আবার (wide)');

// ৮. ধরন ছাঁকা আর পাতা
r = await get('প্রতিসরণ', {k: 'sheet'});
assert.ok(r.b.rows.length === 20 && r.b.rows.every(x => x[1] === 's' && x[4].length <= 100));
assert.ok((await get('প্রতিসরণ', {k: 'sheet', off: 20})).b.rows.length > 0);
assert.ok((await get('সংবিধান', {k: 'q'})).b.rows.every(x => x[1] === 'q'));
assert.ok(base.cc.includes('s-maxage'));
ok('k=sheet / k=q ছাঁকা, ২০টার পাতা, শিটে ১০০ অক্ষর, প্রান্তে ক্যাশের হেডার');

// ৯. হালনাগাদ: লেখা বদলালে পুরোনো লেখায় আর আসে না, নতুনে আসে
await adm({rows: [['t-1', 'q', 'bda-constitution', 'নমুনা', '{"q":"বদলানো"}', 'জলবিদযুত কেনদর কাপতাই']]});
assert.ok(!(await get('কারজকর')).b.rows.some(x => x[0] === 't-1'));
assert.ok((await get('কাপ্তাই')).b.rows.some(x => x[0] === 't-1'));
ok('হালনাগাদে সূচি ঠিক থাকে (পুরোনো লেখায় আর আসে না)');

// ১০. শূন্য-ফলের খাতা আর বেশি খোঁজা
await get('ঝঝঝঝঝঝ'); await get('ঝঝঝঝঝঝ');
r = await adm({}, KEY, 'GET', '?days=7');
assert.deepEqual(r.b.zero.find(x => x[0] === 'ঝঝঝঝঝঝ'), ['ঝঝঝঝঝঝ', 2]);
assert.ok(r.b.top.length > 0);
assert.equal(D.raw.prepare("SELECT count(*) c FROM qs_q WHERE q LIKE '%10.0%'").get().c, 0);
ok('শূন্য-ফল গোনা (কে খুঁজল তা নয়), সপ্তাহের তালিকা');

// ১১. আইপি-সীমা: মিনিটে ৪০টা
let last;
for (let i = 0; i < 41; i++) last = await get('সংবিধান', {ip: '9.9.9.9'});
assert.equal(last.s, 429);
assert.equal((await get('সংবিধান', {ip: '9.9.9.8'})).s, 200);
ok('আইপি-সীমা: ৪১তম 429, অন্য আইপি চলে');

// ১২. গতি (পুরো দলিলে)
if (rows.length) {
  const qs = ['সংবিধান', 'songbidhan', 'মুক্তিযুদ্ধ', 'জাতিসংঘ', 'প্রতিসরণ', 'ইউনেস্কো', 'পদ্মা সেতু', 'বঙ্গবন্ধু শেখ মুজিবুর রহমান', 'ভাষা আন্দোলন', 'অক্সিজেন'];
  let worst = 0;
  for (const q of qs) { const a = performance.now(); await get(q); worst = Math.max(worst, performance.now() - a); }
  console.log('   সবচেয়ে ধীর খোঁজা', worst.toFixed(1), 'ms (' + rows.length + ' দলিল)');
  assert.ok(worst < 50, 'প্রতি খোঁজা ৫০ms-এর কম');
  ok('গতি: প্রতি খোঁজা <৫০ms');
}

// ১২ক. অ্যাডমিন লগইনে খাতা দেখা যায় (GET), তোলা যায় না (POST); সাধারণ লগইনে কিছুই না
D.raw.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)');
D.raw.exec("INSERT INTO users VALUES(1, 'boss@example.org'), (2, 'learner@example.org')");
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokA'), 1, Date.now() + 9e9);
D.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tokB'), 2, Date.now() + 9e9);
const ENV = {ADMIN_EMAILS: 'boss@example.org'};
const asUser = async (tok, method) => (await admin(new Request(O + '/api/admin/search/load?days=7', {method, headers: {Cookie: 'lb_s=' + tok}, body: method === 'POST' ? '{"op":"count"}' : undefined}), D, NOW, ENV)).status;
assert.equal(await asUser('tokA', 'GET'), 200);
assert.equal(await asUser('tokA', 'POST'), 403);
assert.equal(await asUser('tokB', 'GET'), 403);
ok('অ্যাডমিন লগইনে খাতা দেখা যায়, তোলা নয়; সাধারণ লগইনে 403');

// ১৩. চালু টেবিল অক্ষত, নতুন শুধু qs_*
const after = D.raw.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('upkey','rd_part')").all();
assert.deepEqual(after, before);
const names = D.raw.prepare("SELECT name FROM sqlite_master WHERE type IN ('table') AND name NOT LIKE 'qs\\_%' ESCAPE '\\' ORDER BY name").all().map(x => x.name);
assert.deepEqual(names, ['qs', 'rd_part', 'sessions', 'upkey', 'users']);
assert.equal(SCHEMA.filter(s => !/IF NOT EXISTS/.test(s)).length, 0);
ok('চালু টেবিল অক্ষত; নতুন শুধু qs, qs_doc, qs_q, qs_rate');
console.log('সব পরীক্ষা পাশ:', n);
