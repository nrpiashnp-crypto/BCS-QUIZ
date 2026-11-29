/* লগইন করা প্রার্থীর টপিকের অগ্রগতি আর ভুলের খাতা D1-এ (কাজ খ-৫খ; PIASH-এর অনুমতি ২৯/১১ ভোর ৪:০৪)।
   ফোনের তথ্য ('subj:v2', 'subj:w') আগের মতোই থাকে; লগইন করলে ফোন আর সার্ভার মেলে: প্রতিটা সারিতে ts (বদলের সময়, মিলিসেকেন্ড),
   দুই দিকের যেটা নতুন সেটা থাকে। কিছু মোছা হয় না: খাতা থেকে বাদ যাওয়া ভুল (শিখে ফেলা) থাকে gone = 1 চিহ্নে।
   এই ফাইল আর mistakes.js একই কোড (mistakes.js এটাকেই রপ্তানি করে); বাকি সব /api/* functions/api/[[path]].js-এ।
   নতুন টেবিল (কোড থেকে CREATE TABLE IF NOT EXISTS; চালু কোনো টেবিল বদলায় না):
     uprog(uid, tid, ts, d)        — এক টপিকের অবস্থা (subj:v2-এর t[<টপিক>], JSON লেখা), প্রতি জনে সর্বোচ্চ ১০০০ টপিক
     umiss(uid, qid, ts, gone, d)  — এক ভুল প্রশ্ন (subj:w[<id>], JSON লেখা), প্রতি জনে সর্বোচ্চ ২০০০ সারি
   GET  /api/me/progress                  → {rows:[[tid, ts, d], …]}
   POST /api/me/progress {rows:[[tid, ts, d], …]}         → {ok, n}   (এক বারে ২০০ সারি পর্যন্ত)
   GET  /api/me/mistakes?since=<ts>       → {rows:[[qid, ts, gone, d], …]}  (since না দিলে সব)
   POST /api/me/mistakes {rows:[[qid, ts, gone, d], …]}   → {ok, n, full?}  (নতুন সারি সীমা ছাড়ালে বাকিগুলো নেওয়া হয় না, full: true)
   লগইন না থাকলে 401 {error:'login'}। অনুরোধ ৩০০ KB-এর বড় হলে 413। */
const COOKIE = 'lb_s';
export const LIM = {rows: 200, body: 300000, prog: 1000, miss: 2000, pd: 4000, md: 6000};
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS uprog(uid INTEGER NOT NULL, tid TEXT NOT NULL, ts INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY(uid, tid))',
  'CREATE TABLE IF NOT EXISTS umiss(uid INTEGER NOT NULL, qid TEXT NOT NULL, ts INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, d TEXT, PRIMARY KEY(uid, qid))'
];
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}
});
const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

let ready = false;
export async function setup(db) { if (!ready) { await db.batch(SCHEMA.map(x => db.prepare(x))); ready = true; } }

async function who(req, db) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([A-Za-z0-9_-]+)'));
  if (!m) return null;
  return db.prepare('SELECT u.id FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.exp > ?')
    .bind(await sha(m[1]), Date.now()).first();
}

const T0 = Date.UTC(2025, 0, 1);
const okTs = (ts, now) => Number.isInteger(ts) && ts >= T0 && ts <= now + 60000;
const str = (d, max) => { if (d == null) return null; const s = typeof d === 'string' ? d : JSON.stringify(d); return s && s.length <= max ? s : null; };

/* আসা সারি ছেঁকে নেওয়া; ভুল গড়নের সারি চুপচাপ বাদ */
export function cleanProg(rows, now) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows.slice(0, LIM.rows) : []) {
    if (!Array.isArray(r)) continue;
    const [tid, ts, d] = r, s = str(d, LIM.pd);
    if (typeof tid !== 'string' || !/^[a-z0-9-]{1,80}$/.test(tid) || !okTs(ts, now) || !s) continue;
    if (!out.has(tid) || out.get(tid)[1] < ts) out.set(tid, [tid, ts, s]);
  }
  return [...out.values()];
}
export function cleanMiss(rows, now) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows.slice(0, LIM.rows) : []) {
    if (!Array.isArray(r)) continue;
    const [qid, ts, g] = r, gone = g ? 1 : 0, s = gone ? null : str(r[3], LIM.md);
    if (typeof qid !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(qid) || !okTs(ts, now) || (!gone && !s)) continue;
    if (!out.has(qid) || out.get(qid)[1] < ts) out.set(qid, [qid, ts, gone, s]);
  }
  return [...out.values()];
}

/* সীমা: নতুন (আগে না থাকা) সারি কয়টা নেওয়া যাবে */
async function room(db, table, key, uid, rows, max) {
  const ids = rows.map(r => r[0]);
  const have = new Set((await db.prepare(`SELECT ${key} AS k FROM ${table} WHERE uid = ? AND ${key} IN (SELECT value FROM json_each(?))`)
    .bind(uid, JSON.stringify(ids)).all()).results.map(x => x.k));
  const cnt = (await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE uid = ?`).bind(uid).first()).n;
  let free = max - cnt, full = false;
  const keep = rows.filter(r => { if (have.has(r[0])) return true; if (free > 0) { free--; return true; } full = true; return false; });
  return {keep, full};
}

/* দুই দিকের নতুনটা থাকে: সার্ভারের সারি পুরোনো হলে তবেই বদলায় (এক কোয়েরিতে, json_each দিয়ে) */
const UP_PROG = 'INSERT INTO uprog(uid, tid, ts, d) SELECT ?, json_extract(value, \'$[0]\'), json_extract(value, \'$[1]\'), json_extract(value, \'$[2]\') FROM json_each(?) WHERE 1 ' +
  'ON CONFLICT(uid, tid) DO UPDATE SET ts = excluded.ts, d = excluded.d WHERE excluded.ts > uprog.ts';
const UP_MISS = 'INSERT INTO umiss(uid, qid, ts, gone, d) SELECT ?, json_extract(value, \'$[0]\'), json_extract(value, \'$[1]\'), json_extract(value, \'$[2]\'), json_extract(value, \'$[3]\') FROM json_each(?) WHERE 1 ' +
  'ON CONFLICT(uid, qid) DO UPDATE SET ts = excluded.ts, gone = excluded.gone, d = excluded.d WHERE excluded.ts > umiss.ts';

export async function handle(req, db, now = Date.now()) {
  const url = new URL(req.url), m = req.method, path = url.pathname.replace(/\/+$/, '');
  const kind = path === '/api/me/progress' ? 'p' : path === '/api/me/mistakes' ? 'm' : '';
  if (!kind) return json({error: 'not found'}, 404);
  if (m === 'POST') {
    const o = req.headers.get('Origin');
    if (o && o !== url.origin) return json({error: 'origin'}, 403);
  } else if (m !== 'GET') return json({error: 'method'}, 405);
  if (!db) return json({error: 'setup'}, 503);
  const u = await who(req, db).catch(() => null);
  if (!u) return json({error: 'login'}, 401);
  await setup(db);
  if (m === 'GET') {
    if (kind === 'p') {
      const r = await db.prepare('SELECT tid, ts, d FROM uprog WHERE uid = ? ORDER BY ts').bind(u.id).all();
      return json({rows: r.results.map(x => [x.tid, x.ts, x.d])});
    }
    const since = Math.max(0, parseInt(url.searchParams.get('since') || '0', 10) || 0);
    const r = await db.prepare('SELECT qid, ts, gone, d FROM umiss WHERE uid = ? AND ts > ? ORDER BY ts').bind(u.id, since).all();
    return json({rows: r.results.map(x => [x.qid, x.ts, x.gone, x.d])});
  }
  const len = +(req.headers.get('Content-Length') || 0);
  if (len > LIM.body) return json({error: 'size'}, 413);
  let text = '';
  try { text = await req.text(); } catch (e) { return json({error: 'body'}, 400); }
  if (text.length > LIM.body) return json({error: 'size'}, 413);
  let b; try { b = JSON.parse(text); } catch (e) { return json({error: 'json'}, 400); }
  const rows = kind === 'p' ? cleanProg(b && b.rows, now) : cleanMiss(b && b.rows, now);
  if (!rows.length) return json({ok: true, n: 0});
  const {keep, full} = await room(db, kind === 'p' ? 'uprog' : 'umiss', kind === 'p' ? 'tid' : 'qid', u.id, rows, kind === 'p' ? LIM.prog : LIM.miss);
  if (keep.length) await db.prepare(kind === 'p' ? UP_PROG : UP_MISS).bind(u.id, JSON.stringify(keep)).run();
  return json(full ? {ok: true, n: keep.length, full: true} : {ok: true, n: keep.length});
}

export async function onRequest({request, env}) {
  try { return await handle(request, env.DB); }
  catch (e) { return json({error: 'server'}, 500); }
}
