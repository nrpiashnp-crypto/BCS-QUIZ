/* লেখককে প্রশ্ন (PIASH, ২০২৬-১২-০৭): হোমের "লেখককে প্রশ্ন করুন" বোতাম আর মেনু এখানে আসে (পাতা /ask/)।
   ছাত্র Google দিয়ে লগইন করে নাম আর প্রশ্ন পাঠায়; লেখক অ্যাডমিন পাতায় (/admin/ask/) পড়েন আর উত্তর লেখেন;
   ছাত্র নিজের পাতায় শুধু নিজের প্রশ্নের উত্তর দেখে। খোলা তালিকা নেই (ফ্যাক্ট চেকের ধাঁচ, functions/api/fact/[[p]].js)।
   নতুন টেবিল (কোড থেকে CREATE TABLE IF NOT EXISTS; চালু কোনো টেবিল বদলায় না):
     askq(id, uid, ts, name, q, st, ans, ats)   st = new | ans (উত্তর দেওয়া) | no (বাদ) ; ats = উত্তরের সময়
   POST /api/ask {name, q}        → {ok, id}   লগইন লাগে (401); দিনে ৫টা (429); অন্য সাইট 403; ভুল লেখা 400
   GET  /api/ask/mine             → {rows:[{id, ts, name, q, st, ans, ats}]}   লগইন লাগে
   GET  /api/admin/ask?st=new|ans|no → {rows:[… + email]}   শুধু অ্যাডমিন (ADMIN_EMAILS)
   POST /api/admin/ask {id, st, ans}  → {ok}   st = ans হলে ans লাগে
   /api/admin/ask আসে functions/api/admin/ask.js থেকে (এই কোডই রপ্তানি)। নিজের সব তথ্য মোছায় (/api/delete) askq-ও মোছে। */
const COOKIE = 'lb_s';
export const LIM = {day: 5, q: [10, 1500], name: [2, 60], ans: 4000, body: 20000, mine: 50, adminRows: 300};
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS askq(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, ts INTEGER NOT NULL, name TEXT NOT NULL, q TEXT NOT NULL, " +
    "st TEXT NOT NULL DEFAULT 'new', ans TEXT, ats INTEGER)",
  'CREATE INDEX IF NOT EXISTS askq_uid ON askq(uid, ts)',
  'CREATE INDEX IF NOT EXISTS askq_st ON askq(st, id)'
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
  return db.prepare('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.exp > ?')
    .bind(await sha(m[1]), Date.now()).first();
}
const isAdmin = (u, env) => !!u && !!u.email &&
  String((env && env.ADMIN_EMAILS) || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes(u.email.toLowerCase());

/* ঢাকার (UTC+6) দিনের শুরু: দিনের সীমা গোনার জন্য */
const DHAKA = 6 * 3600e3;
const dayStart = ms => Date.parse(new Date(ms + DHAKA).toISOString().slice(0, 10) + 'T00:00:00Z') - DHAKA;
// নাম এক লাইনে; প্রশ্ন আর উত্তরে লাইন ভাঙা থাকে (বেশি ফাঁকা লাইন এক করে)
const line = v => typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const para = v => typeof v === 'string' ? v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[ \t\f\v]+/g, ' ')
  .replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';

async function body(req) {
  const len = +(req.headers.get('Content-Length') || 0);
  if (len > LIM.body) return {err: json({error: 'size'}, 413)};
  let t = ''; try { t = await req.text(); } catch (e) { return {err: json({error: 'body'}, 400)}; }
  if (t.length > LIM.body) return {err: json({error: 'size'}, 413)};
  try { return {b: JSON.parse(t) || {}}; } catch (e) { return {err: json({error: 'json'}, 400)}; }
}

export async function handle(req, db, env = {}, now = Date.now()) {
  const url = new URL(req.url), m = req.method, path = url.pathname.replace(/\/+$/, '');
  const sub = path === '/api/admin/ask' ? 'admin' : path === '/api/ask' ? '' : path === '/api/ask/mine' ? 'mine' : null;
  if (sub === null) return json({error: 'not found'}, 404);
  if (m === 'POST') {
    const o = req.headers.get('Origin');
    if (o && o !== url.origin) return json({error: 'origin'}, 403);
    if (sub === 'mine') return json({error: 'method'}, 405);
  } else if (m !== 'GET' || sub === '') return json({error: 'method'}, 405);
  if (!db) return json({error: 'setup'}, 503);

  const u = await who(req, db).catch(() => null);
  if (!u) return json({error: 'login'}, 401);
  await setup(db);

  if (sub === 'mine') {
    const r = await db.prepare("SELECT id, ts, name, q, st, ans, ats FROM askq WHERE uid = ? AND st != 'no' ORDER BY id DESC LIMIT ?")
      .bind(u.id, LIM.mine).all();
    return json({rows: r.results});
  }

  if (sub === '') {
    const {b, err} = await body(req); if (err) return err;
    const name = line(b.name), q = para(b.q);
    if (name.length < LIM.name[0] || name.length > LIM.name[1]) return json({error: 'name'}, 400);
    if (q.length < LIM.q[0] || q.length > LIM.q[1]) return json({error: 'q'}, 400);
    const c = await db.prepare('SELECT COUNT(*) AS n FROM askq WHERE uid = ? AND ts >= ?').bind(u.id, dayStart(now)).first();
    if (c.n >= LIM.day) return json({error: 'limit'}, 429);
    // একই প্রশ্ন দুবার চাপলে (ধীর নেট) একটাই থাকে
    const same = await db.prepare('SELECT id FROM askq WHERE uid = ? AND q = ? AND ts > ?').bind(u.id, q, now - 864e5).first();
    if (same) return json({ok: true, id: same.id, dup: 1});
    const r = await db.prepare('INSERT INTO askq(uid, ts, name, q) VALUES(?,?,?,?)').bind(u.id, now, name, q).run();
    return json({ok: true, id: r.meta && r.meta.last_row_id});
  }

  // অ্যাডমিন
  if (!isAdmin(u, env)) return json({error: 'admin'}, 403);
  if (m === 'GET') {
    const st = ['new', 'ans', 'no'].includes(url.searchParams.get('st')) ? url.searchParams.get('st') : 'new';
    const r = await db.prepare('SELECT a.id, a.ts, a.name, a.q, a.st, a.ans, a.ats, u.name AS gname, u.email FROM askq a LEFT JOIN users u ON u.id = a.uid ' +
      'WHERE a.st = ? ORDER BY a.id ' + (st === 'new' ? 'ASC' : 'DESC') + ' LIMIT ?').bind(st, LIM.adminRows).all();
    const cnt = await db.prepare("SELECT COUNT(*) AS n FROM askq WHERE st = 'new'").first();
    return json({rows: r.results, fresh: cnt ? cnt.n : 0});
  }
  const {b, err} = await body(req); if (err) return err;
  const id = parseInt(b.id, 10);
  const row = id > 0 ? await db.prepare('SELECT id FROM askq WHERE id = ?').bind(id).first() : null;
  if (!row) return json({error: 'id'}, 404);
  if (b.st === 'no' || b.st === 'new') {
    await db.prepare('UPDATE askq SET st = ? WHERE id = ?').bind(b.st, id).run();
    return json({ok: true});
  }
  if (b.st !== 'ans') return json({error: 'st'}, 400);
  const ans = para(b.ans);
  if (!ans || ans.length > LIM.ans) return json({error: 'ans'}, 400);
  await db.prepare("UPDATE askq SET st = 'ans', ans = ?, ats = ? WHERE id = ?").bind(ans, now, id).run();
  return json({ok: true});
}

export async function onRequest({request, env}) {
  try { return await handle(request, env.DB, env); }
  catch (e) { return json({error: 'server'}, 500); }
}
