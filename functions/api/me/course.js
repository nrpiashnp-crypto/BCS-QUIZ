/* লগইন করা প্রার্থীর সাজানো কোর্স D1-এ (কাজ ক-৬)। ফোনের 'lc_course' = {st, rs, on, ts} (course/index.html) আগের মতোই থাকে;
   লগইন থাকলে ফোন আর সার্ভার মেলে, দুই দিকের যেটা নতুন (ts, মিলিসেকেন্ড) সেটা থাকে। কিছু মোছা হয় না।
   নতুন টেবিল (কোড থেকে CREATE TABLE IF NOT EXISTS; চালু কোনো টেবিল বদলায় না):
     ucrs(uid, cid, v, ts, d) — কোর্সপ্রতি এক সারি; d = ঠাসা অবস্থা (JSON লেখা, সর্বোচ্চ ~৪০০ KB), v = ঝুড়ির সংস্করণ। প্রতি জনে সর্বোচ্চ ২০টা কোর্স।
   GET  /api/me/course                    → {rows:[[cid, v, ts, d], …]} (নতুনটা আগে)
   POST /api/me/course {cid, v, ts, d}    → {ok, kept}  (kept: false মানে সার্ভারের সারিটা নতুন, তাই বদলায়নি)
   লগইন না থাকলে 401 {error:'login'}; অন্য সাইটের POST 403; বড় অনুরোধ 413।
   জামানতে চালু হওয়া (on) এখানে শুধু রাখা হয়, বিশ্বাস করা নয়: আসল চালু-চিহ্ন জামানতের খাতায় (গ-২)। */
const COOKIE = 'lb_s';
export const LIM = {body: 450000, d: 400000, courses: 20};
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS ucrs(uid INTEGER NOT NULL, cid TEXT NOT NULL, v TEXT, ts INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY(uid, cid))'
];
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}
});
const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

let ready = false;
async function setup(db) { if (!ready) { await db.batch(SCHEMA.map(x => db.prepare(x))); ready = true; } }

async function who(req, db) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([A-Za-z0-9_-]+)'));
  if (!m) return null;
  return db.prepare('SELECT u.id FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.exp > ?')
    .bind(await sha(m[1]), Date.now()).first();
}

const T0 = Date.UTC(2025, 0, 1);
/* আসা কোর্স ছেঁকে নেওয়া; ভুল গড়ন হলে null */
export function clean(b, now) {
  if (!b || typeof b !== 'object') return null;
  const {cid, v, ts} = b, d = typeof b.d === 'string' ? b.d : b.d && typeof b.d === 'object' ? JSON.stringify(b.d) : null;
  if (typeof cid !== 'string' || !/^[a-z0-9-]{1,60}$/.test(cid)) return null;
  if (!Number.isInteger(ts) || ts < T0 || ts > now + 60000) return null;
  if (!d || d.length > LIM.d) return null;
  try { const o = JSON.parse(d); if (!o || typeof o !== 'object' || !o.st || o.st.id !== cid) return null; } catch (e) { return null; }
  const ver = v == null ? null : String(v).slice(0, 40);
  return [cid, ver, ts, d];
}

const UP = 'INSERT INTO ucrs(uid, cid, v, ts, d) VALUES(?, ?, ?, ?, ?) ' +
  'ON CONFLICT(uid, cid) DO UPDATE SET v = excluded.v, ts = excluded.ts, d = excluded.d WHERE excluded.ts > ucrs.ts';

export async function handle(req, db, now = Date.now()) {
  const url = new URL(req.url), m = req.method;
  if (url.pathname.replace(/\/+$/, '') !== '/api/me/course') return json({error: 'not found'}, 404);
  if (m === 'POST') {
    const o = req.headers.get('Origin');
    if (o && o !== url.origin) return json({error: 'origin'}, 403);
  } else if (m !== 'GET') return json({error: 'method'}, 405);
  if (!db) return json({error: 'setup'}, 503);
  const u = await who(req, db).catch(() => null);
  if (!u) return json({error: 'login'}, 401);
  await setup(db);
  if (m === 'GET') {
    const r = await db.prepare('SELECT cid, v, ts, d FROM ucrs WHERE uid = ? ORDER BY ts DESC').bind(u.id).all();
    return json({rows: r.results.map(x => [x.cid, x.v, x.ts, x.d])});
  }
  const len = +(req.headers.get('Content-Length') || 0);
  if (len > LIM.body) return json({error: 'size'}, 413);
  let text = '';
  try { text = await req.text(); } catch (e) { return json({error: 'body'}, 400); }
  if (text.length > LIM.body) return json({error: 'size'}, 413);
  let b; try { b = JSON.parse(text); } catch (e) { return json({error: 'json'}, 400); }
  const row = clean(b, now);
  if (!row) return json({error: 'bad'}, 400);
  const have = await db.prepare('SELECT ts FROM ucrs WHERE uid = ? AND cid = ?').bind(u.id, row[0]).first();
  if (!have) {
    const n = (await db.prepare('SELECT COUNT(*) AS n FROM ucrs WHERE uid = ?').bind(u.id).first()).n;
    if (n >= LIM.courses) return json({ok: false, full: true});
  } else if (have.ts >= row[2]) return json({ok: true, kept: false});
  await db.prepare(UP).bind(u.id, ...row).run();
  return json({ok: true, kept: true});
}

export async function onRequest({request, env}) {
  try { return await handle(request, env.DB); }
  catch (e) { return json({error: 'server'}, 500); }
}
