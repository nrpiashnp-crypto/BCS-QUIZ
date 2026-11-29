/* ফ্যাক্ট চেক (কাজ গ-২; PIASH-এর সায় ২৯/১১ দুপুর; নকশা প্রজেক্ট-নথি claude/fact-epaper/plan.md §৪)।
   ছাত্র সন্দেহের তথ্য পাঠায় (লগইন লাগে), আমরা যাচাই করে পরের দিন রায়সহ প্রকাশ করি (পড়তে লগইন লাগে না)।
   নতুন টেবিল (কোড থেকে CREATE TABLE IF NOT EXISTS; চালু কোনো টেবিল বদলায় না):
     fcq(id, uid, ts, claim, subj, seen, show_name, st, verdict, ans, src, pub_day, name)
       st = new | pub | no ; verdict = true | false | part ; src = JSON [{t, u}] ১-৩টা ; name = প্রকাশের নাম (show_name = 1 হলে), নইলে NULL
   POST /api/fact {claim, subj, seen, show_name}  → {ok, id}     লগইন লাগে (401); দিনে ৩টা (429); অন্য সাইট 403; ভুল লেখা 400
   GET  /api/fact/mine                            → {rows:[{id, ts, claim, subj, st, verdict, ans, src, pub_day}]}  লগইন লাগে
   GET  /api/fact/day?d=YYYY-MM-DD                → {d, rows:[{id, claim, subj, verdict, ans, src, name, day}]}     খোলা, ১০ মিনিট cache
   GET  /api/fact/list?subj=&q=&before=<id>       → {rows:[…], more}  খোলা, ২০টা করে, নতুনটা আগে; ?id=<n> = একটা রায় (তার নিজের পাতার জন্য)
   GET  /api/admin/fact?st=new|pub|no             → {rows:[…]}   শুধু অ্যাডমিন (ADMIN_EMAILS); অন্যে 403
   POST /api/admin/fact {id, st, verdict, ans, src, pub_day, name} → {ok}
   খোলা উত্তরে uid বা ইমেইল কখনো নয়; আজকের (ঢাকার সময়) পরের দিনের রায় খোলা উত্তরে আসে না।
   /api/admin/fact আসে functions/api/admin/fact.js থেকে (এই কোডই রপ্তানি)। */
const COOKIE = 'lb_s';
export const LIM = {day: 3, claim: [10, 300], seen: 120, ans: 600, name: 80, page: 20, body: 20000, adminRows: 200};
export const SUBJ = ['bangla', 'bangladesh', 'economics', 'english', 'ethics', 'geography', 'ict', 'international', 'law', 'math', 'mental', 'samprotik', 'science', 'other'];
export const ANON = 'একজন শিক্ষার্থী';
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS fcq(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, ts INTEGER NOT NULL, claim TEXT NOT NULL, subj TEXT, seen TEXT, ' +
    "show_name INTEGER NOT NULL DEFAULT 0, st TEXT NOT NULL DEFAULT 'new', verdict TEXT, ans TEXT, src TEXT, pub_day TEXT, name TEXT)",
  'CREATE INDEX IF NOT EXISTS fcq_day ON fcq(pub_day)',
  'CREATE INDEX IF NOT EXISTS fcq_uid ON fcq(uid, ts)'
];
const json = (o, status = 200, cache = 'no-store') => new Response(JSON.stringify(o), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache}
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

/* ঢাকার (UTC+6) দিন */
const DHAKA = 6 * 3600e3;
export const dayOf = ms => new Date(ms + DHAKA).toISOString().slice(0, 10);
const dayStart = ms => Date.parse(dayOf(ms) + 'T00:00:00Z') - DHAKA;
const okDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'));

const nfc = v => typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|bd|io|info|me)\b)/i;
const toLatin = s => s.replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09E6));
/* ফোন (১১ অঙ্কের মোবাইল, +৮৮০) বা ইমেইলের মতো লেখা */
export const hasContact = s => {
  const t = toLatin(s);
  return /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(\+?88)?01[3-9]\d{8}/.test(t.replace(/[\s.-]/g, ''));
};
const V = ['true', 'false', 'part'];
function cleanSrc(v) {
  let a = v; if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { return null; } }
  if (!Array.isArray(a)) return null;
  const out = a.slice(0, 3).map(x => ({t: nfc(x && x.t).slice(0, 80), u: String((x && x.u) || '').trim()}))
    .filter(x => x.t && /^https:\/\/[^\s"<>]{4,400}$/.test(x.u));
  return out.length ? out : null;
}
const parseSrc = s => { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
/* খোলা উত্তরের সারি: uid, ইমেইল, seen কখনো নয় */
const pubRow = x => ({id: x.id, claim: x.claim, subj: x.subj, verdict: x.verdict, ans: x.ans, src: parseSrc(x.src),
  name: x.show_name && x.name ? x.name : ANON, day: x.pub_day});

async function body(req) {
  const len = +(req.headers.get('Content-Length') || 0);
  if (len > LIM.body) return {err: json({error: 'size'}, 413)};
  let t = ''; try { t = await req.text(); } catch (e) { return {err: json({error: 'body'}, 400)}; }
  if (t.length > LIM.body) return {err: json({error: 'size'}, 413)};
  try { return {b: JSON.parse(t) || {}}; } catch (e) { return {err: json({error: 'json'}, 400)}; }
}

export async function handle(req, db, env = {}, now = Date.now()) {
  const url = new URL(req.url), m = req.method, path = url.pathname.replace(/\/+$/, '');
  const admin = path === '/api/admin/fact';
  const sub = admin ? 'admin' : path === '/api/fact' ? '' : path.startsWith('/api/fact/') ? path.slice(10) : null;
  if (sub === null || !['', 'mine', 'day', 'list', 'admin'].includes(sub)) return json({error: 'not found'}, 404);
  if (m === 'POST') {
    const o = req.headers.get('Origin');
    if (o && o !== url.origin) return json({error: 'origin'}, 403);
    if (sub !== '' && sub !== 'admin') return json({error: 'method'}, 405);
  } else if (m !== 'GET') return json({error: 'method'}, 405);
  if (!db) return json({error: 'setup'}, 503);
  await setup(db);
  const today = dayOf(now);

  // খোলা পথ
  if (sub === 'day') {
    const d = url.searchParams.get('d') || today;
    if (!okDay(d)) return json({error: 'day'}, 400);
    if (d > today) return json({d, rows: []}, 200, 'public, max-age=600');
    const r = await db.prepare("SELECT * FROM fcq WHERE st = 'pub' AND pub_day = ? ORDER BY id LIMIT 10").bind(d).all();
    return json({d, rows: r.results.map(pubRow)}, 200, 'public, max-age=600');
  }
  if (sub === 'list') {
    const subj = url.searchParams.get('subj') || '', q = nfc(url.searchParams.get('q') || '').slice(0, 60);
    const before = parseInt(url.searchParams.get('before') || '0', 10) || 0;
    const one = parseInt(url.searchParams.get('id') || '0', 10) || 0;
    if (one > 0) {
      const x = await db.prepare("SELECT * FROM fcq WHERE id = ? AND st = 'pub' AND pub_day <= ?").bind(one, today).first();
      return json({rows: x ? [pubRow(x)] : [], more: false}, 200, 'public, max-age=600');
    }
    if (subj && !SUBJ.includes(subj)) return json({error: 'subj'}, 400);
    let sql = "SELECT * FROM fcq WHERE st = 'pub' AND pub_day <= ?", args = [today];
    if (subj) { sql += ' AND subj = ?'; args.push(subj); }
    if (q) { sql += ' AND (claim LIKE ? OR ans LIKE ?)'; const lk = '%' + q.replace(/[%_]/g, '') + '%'; args.push(lk, lk); }
    if (before > 0) { sql += ' AND id < ?'; args.push(before); }
    sql += ' ORDER BY id DESC LIMIT ?'; args.push(LIM.page + 1);
    const r = (await db.prepare(sql).bind(...args).all()).results;
    return json({rows: r.slice(0, LIM.page).map(pubRow), more: r.length > LIM.page}, 200, 'public, max-age=600');
  }

  // লগইন লাগে
  const u = await who(req, db).catch(() => null);
  if (!u) return json({error: 'login'}, 401);

  if (sub === 'mine') {
    const r = await db.prepare('SELECT id, ts, claim, subj, st, verdict, ans, src, pub_day FROM fcq WHERE uid = ? ORDER BY id DESC LIMIT 50').bind(u.id).all();
    return json({rows: r.results.map(x => ({...x, src: parseSrc(x.src),
      // প্রকাশের দিন না এলে রায় দেখানো নয়
      ...(x.st === 'pub' && x.pub_day > today ? {st: 'new', verdict: null, ans: null, src: [], pub_day: null} : {})}))});
  }

  if (sub === '') {
    const {b, err} = await body(req); if (err) return err;
    const claim = nfc(b.claim), seen = nfc(b.seen || ''), subj = SUBJ.includes(b.subj) ? b.subj : 'other';
    if (claim.length < LIM.claim[0] || claim.length > LIM.claim[1]) return json({error: 'claim'}, 400);
    if (seen.length > LIM.seen) return json({error: 'seen'}, 400);
    if (hasContact(claim) || hasContact(seen)) return json({error: 'contact', msg: 'ফোন নম্বর বা ইমেইল লিখবেন না'}, 400);
    if (LINK.test(claim)) return json({error: 'link'}, 400);
    const c = await db.prepare('SELECT COUNT(*) AS n FROM fcq WHERE uid = ? AND ts >= ?').bind(u.id, dayStart(now)).first();
    if (c.n >= LIM.day) return json({error: 'limit'}, 429);
    const r = await db.prepare('INSERT INTO fcq(uid, ts, claim, subj, seen, show_name) VALUES(?,?,?,?,?,?)')
      .bind(u.id, now, claim, subj, seen || null, b.show_name ? 1 : 0).run();
    return json({ok: true, id: r.meta && r.meta.last_row_id});
  }

  // অ্যাডমিন
  if (!isAdmin(u, env)) return json({error: 'admin'}, 403);
  if (m === 'GET') {
    const st = ['new', 'pub', 'no'].includes(url.searchParams.get('st')) ? url.searchParams.get('st') : 'new';
    const r = await db.prepare('SELECT f.*, u.name AS uname FROM fcq f LEFT JOIN users u ON u.id = f.uid WHERE f.st = ? ORDER BY f.id ' + (st === 'new' ? 'ASC' : 'DESC') + ' LIMIT ?')
      .bind(st, LIM.adminRows).all();
    return json({rows: r.results.map(x => ({id: x.id, ts: x.ts, claim: x.claim, subj: x.subj, seen: x.seen, show_name: x.show_name, st: x.st,
      verdict: x.verdict, ans: x.ans, src: parseSrc(x.src), pub_day: x.pub_day, name: x.name || (x.show_name ? x.uname || '' : ''),
      tomorrow: dayOf(now + 864e5)}))});
  }
  const {b, err} = await body(req); if (err) return err;
  const id = parseInt(b.id, 10);
  const row = id > 0 ? await db.prepare('SELECT id, show_name FROM fcq WHERE id = ?').bind(id).first() : null;
  if (!row) return json({error: 'id'}, 404);
  if (b.st === 'no') { await db.prepare("UPDATE fcq SET st = 'no' WHERE id = ?").bind(id).run(); return json({ok: true}); }
  if (b.st === 'new') { await db.prepare("UPDATE fcq SET st = 'new' WHERE id = ?").bind(id).run(); return json({ok: true}); }
  if (b.st !== 'pub') return json({error: 'st'}, 400);
  const ans = nfc(b.ans), src = cleanSrc(b.src), day = b.pub_day || dayOf(now + 864e5);
  const name = row.show_name ? nfc(b.name).slice(0, LIM.name) || null : null;
  if (!V.includes(b.verdict)) return json({error: 'verdict'}, 400);
  if (!ans || ans.length > LIM.ans) return json({error: 'ans'}, 400);
  if (!src) return json({error: 'src'}, 400);
  if (!okDay(day)) return json({error: 'day'}, 400);
  await db.prepare("UPDATE fcq SET st = 'pub', verdict = ?, ans = ?, src = ?, pub_day = ?, name = ? WHERE id = ?")
    .bind(b.verdict, ans, JSON.stringify(src), day, name, id).run();
  return json({ok: true});
}

export async function onRequest({request, env}) {
  try { return await handle(request, env.DB, env); }
  catch (e) { return json({error: 'server'}, 500); }
}
