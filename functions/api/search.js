/* সারা সাইটের খোঁজা: প্রশ্নের লেখা আর শিটের অংশ (কাজ খ-৩)। মেনুর খোঁজার ঘর আর /search/ পাতা এটা ডাকে।
   টপিক, পরীক্ষা আর নামের ছোট সূচি (search/idx.json) ফোনেই খোঁজা হয়; এখানে শুধু লেখার ভেতরে খোঁজা।
   সমান-করা নিয়ম js/search-norm.js (ফোন, এই ফাইল আর tools/search_norm.py — তিন জায়গায় একই)।

   GET /api/search?q=<লেখা>&k=all|q|sheet&off=<০,২০,…>
     → {q, n, rows:[[id, kind, tid, src, txt], …], tops:[[tid, কতটা], …], short?, wide?}
     kind: q = বিগত প্রশ্ন (txt = {q,o,a,e} JSON), s = শিটের অংশ (tid = শিট, src = শিরোনাম, txt = প্রথম ১০০ অক্ষর)
     সমান-করা লেখা ৩ অক্ষরের কম হলে short: true, খালি ফল। কিছু না এলে শব্দ ভেঙে আবার (wide: true)।
     বাংলিশ লেখা হলে বাংলায় রূপান্তর করেও খোঁজে; নামের তালিকা (idx.json-এর e) দিয়ে ভিন্ন বানানেও।
     প্রান্তে ক্যাশ ১ ঘণ্টা; আইপি-প্রতি মিনিটে ৪০টা (বেশি হলে 429)।
   POST /api/admin/search/load   (চাবি: Authorization: Bearer <তোলার চাবি>, /admin/diag/-এর upkey; functions/api/admin/search/load.js)
     {rows:[[id, kind, tid, src, txt, nrm], …]}  (এক বারে ২০০) → {ok, add, upd, same}
     {op:'sheets', off}  D1-এর rd_part থেকে ২০০টা অংশ খোঁজায় তোলে → {ok, n, next}  (next null হলে শেষ)
     {op:'count'}  → {docs, miss}
   GET  /api/admin/search/load?days=7  (চাবিতে, বা অ্যাডমিন লগইনে; /admin/search/ পাতা) → {zero:[[q, n]], top:[[q, n]]}  শূন্য-ফল আর বেশি খোঁজা (খ-৫-এর খাতা)
   নতুন টেবিল (কোড থেকে CREATE … IF NOT EXISTS; চালু কোনো টেবিল বদলায় না, কিছু মোছে না):
     qs_doc(rid, id, kind, tid, src, txt, nrm, h)  খোঁজার দলিল; id এক থাকলে হালনাগাদ
     qs (fts5, trigram, external content = qs_doc)  খোঁজার সূচি
     qs_q(q, day, n, zero)   কোন লেখা কতবার খোঁজা হলো, কতবার কিছু আসেনি (শুধু সমান-করা লেখা; কে খুঁজল তা নয়)
     qs_rate(k, win, n)      আইপির ছাপ ধরে মিনিটের গোনা */
import LQ from '../../js/search-norm.js';

export const LIM = {rows: 200, body: 900000, page: 20, perMin: 40, txt: 6000, sheetTxt: 100};
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS qs_doc(rid INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, tid TEXT NOT NULL, src TEXT NOT NULL, txt TEXT NOT NULL, nrm TEXT NOT NULL, h TEXT NOT NULL)',
  "CREATE VIRTUAL TABLE IF NOT EXISTS qs USING fts5(nrm, content='qs_doc', content_rowid='rid', tokenize='trigram')",
  'CREATE TABLE IF NOT EXISTS qs_q(q TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, zero INTEGER NOT NULL, PRIMARY KEY(q, day))',
  'CREATE TABLE IF NOT EXISTS qs_rate(k TEXT PRIMARY KEY, win INTEGER NOT NULL, n INTEGER NOT NULL)'
];
const json = (o, status = 200, cache = 'no-store') => new Response(JSON.stringify(o), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache}
});
const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const dayOf = now => Math.floor((now + 6 * 3600e3) / 864e5);   // ঢাকার দিন

let ready = false;
export async function setup(db) { if (!ready) { await db.batch(SCHEMA.map(x => db.prepare(x))); ready = true; } }

/* নামের তালিকা: idx.json থেকে একবার (ASSETS না থাকলে বা পরীক্ষায় বাইরে থেকে দেওয়া) */
let NAMES = null;
export function setNames(idx) {
  NAMES = new Map();
  for (const r of (idx && idx.e) || []) {
    const ns = r[0].split('|');
    for (const n of ns) { const k = LQ.norm(n); if (k) NAMES.set(k, ns); const l = LQ.lat(n); if (l && l.length >= 4) NAMES.set('~' + l, ns); }
  }
}
async function names(env, req) {
  if (NAMES) return NAMES;
  try {
    if (env && env.ASSETS) { const r = await env.ASSETS.fetch(new URL('/search/idx.json', req.url)); if (r.ok) setNames(await r.json()); }
  } catch (e) { /* নাম ছাড়াই চলে */ }
  if (!NAMES) NAMES = new Map();
  return NAMES;
}

/* কোন কোন লেখা খুঁজব: সমান-করা লেখা, বাংলিশ হলে বাংলা রূপ, নামের ভিন্ন বানান */
export function terms(q, N) {
  const out = [], add = t => { t = LQ.norm(t); if (t.length >= 3 && !out.includes(t)) out.push(t); };
  const nq = LQ.norm(q);
  add(nq);
  if (LQ.isLatin(q)) add(LQ.toBn(q));
  const hit = N && (N.get(nq) || N.get('~' + LQ.lat(q)));
  if (hit) hit.slice(0, 6).forEach(add);
  return out.slice(0, 8);
}
const quote = t => '"' + t.replace(/"/g, '""') + '"';

async function limited(req, db, now) {
  const ip = req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'x';
  const k = (await sha('qs:' + ip)).slice(0, 16), win = Math.floor(now / 60000);
  const r = await db.prepare('INSERT INTO qs_rate(k, win, n) VALUES(?, ?, 1) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN win = excluded.win THEN n + 1 ELSE 1 END, win = excluded.win RETURNING n')
    .bind(k, win).first();
  return r && r.n > LIM.perMin;
}

async function run(db, list, kind, off) {
  const m = list.map(quote).join(' OR ');
  const where = 'qs MATCH ?' + (kind ? ' AND d.kind = ?' : '');
  const args = kind ? [m, kind] : [m];
  const rows = await db.prepare('SELECT d.id, d.kind, d.tid, d.src, d.txt FROM qs JOIN qs_doc d ON d.rid = qs.rowid WHERE ' + where + ' ORDER BY rank LIMIT ? OFFSET ?')
    .bind(...args, LIM.page, off).all();
  const tops = off ? {results: []} : await db.prepare("SELECT d.tid, count(*) AS c FROM qs JOIN qs_doc d ON d.rid = qs.rowid WHERE " + where + " AND d.kind = 'q' GROUP BY d.tid ORDER BY c DESC LIMIT 5")
    .bind(...args).all();
  return {rows: rows.results.map(r => [r.id, r.kind, r.tid, r.src, r.txt]), tops: tops.results.map(r => [r.tid, r.c])};
}

export async function search(req, db, env, now = Date.now()) {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').slice(0, 120);
  const k = {q: 'q', sheet: 's'}[url.searchParams.get('k')] || '';
  const off = Math.max(0, Math.min(200, parseInt(url.searchParams.get('off'), 10) || 0));
  const nq = LQ.norm(q);
  if (nq.length < 3) return json({q: nq, n: 0, rows: [], tops: [], short: true}, 200, 'public, max-age=3600');
  await setup(db);
  if (await limited(req, db, now)) return json({error: 'slow'}, 429);
  const list = terms(q, await names(env, req));
  let r = await run(db, list, k, off), wide = false;
  if (!r.rows.length && !off) {
    const ws = [];
    for (const t of list) for (const w of t.split(' ')) if (w.length >= 3 && !ws.includes(w) && !list.includes(w)) ws.push(w);
    if (ws.length) { r = await run(db, ws.slice(0, 8), k, off); wide = r.rows.length > 0; }
  }
  if (!off) {
    const z = r.rows.length ? 0 : 1;
    await db.prepare('INSERT INTO qs_q(q, day, n, zero) VALUES(?, ?, 1, ?) ON CONFLICT(q, day) DO UPDATE SET n = n + 1, zero = zero + excluded.zero')
      .bind(nq.slice(0, 80), dayOf(now), z).run();
  }
  return json({q: nq, n: r.rows.length, rows: r.rows, tops: r.tops, ...(wide ? {wide: true} : {})}, 200, 'public, max-age=300, s-maxage=3600');
}

/* ---------- তোলা (অ্যাডমিনের চাবিতে) ---------- */
async function keyOk(req, db) {
  const k = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/, '').trim();
  if (k.length < 30 || k.length > 100) return false;
  await db.prepare('CREATE TABLE IF NOT EXISTS upkey(id INTEGER PRIMARY KEY CHECK(id = 1), hash TEXT NOT NULL, created INTEGER)').run();
  const r = await db.prepare('SELECT hash FROM upkey WHERE id = 1').first();
  return !!r && r.hash === await sha(k);
}

export function cleanDocs(rows) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows.slice(0, LIM.rows) : []) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const [id, kind, tid, src, txt, nrm] = r.map(x => typeof x === 'string' ? x : '');
    if (!/^[A-Za-z0-9_.:-]{1,120}$/.test(id) || !/^[qs]$/.test(kind) || !/^[A-Za-z0-9_.-]{1,80}$/.test(tid)) continue;
    if (!txt || txt.length > LIM.txt || src.length > 300 || nrm.length < 3 || nrm.length > LIM.txt) continue;
    out.set(id, [id, kind, tid, src, txt, nrm]);
  }
  return [...out.values()];
}

async function upsert(db, docs) {
  let add = 0, upd = 0, same = 0;
  for (const d of docs) {
    const h = (await sha(d.join('\u0001'))).slice(0, 16);
    const old = await db.prepare('SELECT rid, nrm, h FROM qs_doc WHERE id = ?').bind(d[0]).first();
    if (old && old.h === h) { same++; continue; }
    const st = [];
    if (old) {
      // সূচির পুরোনো চিহ্ন তুলে নতুনটা বসানো (fts5-এর নিজের 'delete' আদেশ; দলিল মোছা নয়, একই সারি হালনাগাদ)
      st.push(db.prepare("INSERT INTO qs(qs, rowid, nrm) VALUES('delete', ?, ?)").bind(old.rid, old.nrm));
      st.push(db.prepare('UPDATE qs_doc SET kind = ?, tid = ?, src = ?, txt = ?, nrm = ?, h = ? WHERE rid = ?').bind(d[1], d[2], d[3], d[4], d[5], h, old.rid));
      st.push(db.prepare('INSERT INTO qs(rowid, nrm) VALUES(?, ?)').bind(old.rid, d[5]));
      upd++;
    } else {
      st.push(db.prepare('INSERT INTO qs_doc(id, kind, tid, src, txt, nrm, h) VALUES(?, ?, ?, ?, ?, ?, ?)').bind(d[0], d[1], d[2], d[3], d[4], d[5], h));
      st.push(db.prepare('INSERT INTO qs(rowid, nrm) SELECT rid, nrm FROM qs_doc WHERE id = ?').bind(d[0]));
      add++;
    }
    await db.batch(st);
  }
  return {add, upd, same};
}

/* অ্যাডমিন লগইন (ADMIN_EMAILS-এর ইমেইল): শুধু খাতা দেখতে (GET) */
async function adminUser(req, db, env) {
  const m = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)lb_s=([A-Za-z0-9_-]+)/);
  if (!m || !env) return false;
  try {
    const u = await db.prepare('SELECT u.email FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.exp > ?').bind(await sha(m[1]), Date.now()).first();
    return !!(u && u.email) && String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes(u.email.toLowerCase());
  } catch (e) { return false; }
}

export async function admin(req, db, now = Date.now(), env = null) {
  const viaKey = /^Bearer /.test(req.headers.get('Authorization') || '') && await keyOk(req, db);
  if (!viaKey && !(req.method === 'GET' && await adminUser(req, db, env))) return json({error: 'key'}, 403);
  await setup(db);
  if (req.method === 'GET') {
    const url = new URL(req.url), days = Math.max(1, Math.min(60, parseInt(url.searchParams.get('days'), 10) || 7));
    const d0 = dayOf(now) - days + 1;
    const zero = await db.prepare('SELECT q, sum(zero) AS z FROM qs_q WHERE day >= ? GROUP BY q HAVING z > 0 ORDER BY z DESC, q LIMIT 100').bind(d0).all();
    const top = await db.prepare('SELECT q, sum(n) AS c FROM qs_q WHERE day >= ? GROUP BY q ORDER BY c DESC, q LIMIT 100').bind(d0).all();
    return json({days, zero: zero.results.map(r => [r.q, r.z]), top: top.results.map(r => [r.q, r.c])});
  }
  if (req.method !== 'POST') return json({error: 'method'}, 405);
  const raw = await req.text();
  if (raw.length > LIM.body) return json({error: 'big'}, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({error: 'json'}, 400); }
  if (b.op === 'count') {
    const a = await db.prepare('SELECT kind, count(*) AS c FROM qs_doc GROUP BY kind').all();
    const m = await db.prepare('SELECT count(*) AS c FROM qs_q').first();
    return json({docs: Object.fromEntries(a.results.map(r => [r.kind, r.c])), miss: m.c});
  }
  if (b.op === 'sheets') {
    const off = Math.max(0, parseInt(b.off, 10) || 0);
    let parts = {results: []};
    try {
      parts = await db.prepare('SELECT s, pid, title, body FROM rd_part ORDER BY s, pid LIMIT ? OFFSET ?').bind(LIM.rows, off).all();
    } catch (e) { return json({ok: true, n: 0, next: null, note: 'rd_part নেই'}); }
    const docs = cleanDocs(parts.results.map(p => {
      const body = String(p.body || '').replace(/[#*_>`|\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
      return ['s:' + p.s + ':' + p.pid, 's', String(p.s).replace(/[^A-Za-z0-9_.-]/g, '-').slice(0, 80), String(p.title || '').slice(0, 300),
        body.slice(0, LIM.sheetTxt), LQ.norm(p.title + ' ' + body).slice(0, LIM.txt)];
    }));
    const r = await upsert(db, docs);
    return json({ok: true, n: parts.results.length, ...r, next: parts.results.length === LIM.rows ? off + LIM.rows : null});
  }
  const docs = cleanDocs(b.rows);
  return json({ok: true, ...(await upsert(db, docs))});
}

export async function onRequest({request, env}) {
  const db = env.DB;
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  try {
    if (path === '/api/admin/search/load') return await admin(request, db, Date.now(), env);
    if (path === '/api/search' && request.method === 'GET') {
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const key = new Request(request.url, {method: 'GET'});
      if (cache) { const hit = await cache.match(key); if (hit) return hit; }
      const res = await search(request, db, env);
      if (cache && res.status === 200) await cache.put(key, res.clone());
      return res;
    }
    return json({error: 'not found'}, 404);
  } catch (e) {
    return json({error: 'server'}, 500);
  }
}
