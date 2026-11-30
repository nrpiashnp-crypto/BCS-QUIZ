/* জামানতের কোর্সের দিনের পরীক্ষা (কাজ গ-১)। পেট্রোবাংলা পাইলটের (pilot_sit/pilot_ans, functions/api/[[path]].js) ধাঁচে:
   প্রশ্ন সার্ভার থেকে উত্তর ছাড়া, ঠিক/ভুল আর নম্বর সার্ভারে, সময় সার্ভারে, দিন = ঢাকার তারিখ।
   কোন দিনে কোন প্রশ্ন: চালুর দিনে সার্ভার নিজেই LC.make (js/course.js) দিয়ে কোর্সের ভাগ (al) বানিয়ে dep_c-তে রাখে;
   দিন d-এর প্রশ্ন = LC.routine-এর দিন d-এর টপিক আর কটা, প্রতিটা টপিকের এক-করা তালিকায় (LC.topicList) আগের দিনগুলোর পরে।
   ফোনের অনুশীলনও একই ক্রমে নতুন প্রশ্ন নেয়, তাই রোজের পরীক্ষাই সেদিনের নতুন কাজ। এলোমেলো শুধু প্রশ্নের ক্রম (জন+দিন ধরে স্থির)।
   নতুন টেবিল (CREATE TABLE IF NOT EXISTS; চালু টেবিল বদলায় না):
     dep_c(uid, cid, g, opt, v, al, od, st, ts) — কোর্সের জামানত। st: wait (জামানত বাকি) | on (চালু) | end | out; od = দিন ১-এর ঢাকার তারিখ।
       সারি বানানো আর চালু করা গ-২-এর কাজ (টিক-পাতা, লেনদেন, অ্যাডমিন); এখানে শুধু পড়া, আর al না থাকলে একবার লেখা।
     dep_sit(uid, cid, day, ts, dl, qs, done, cnt, ok, no, sk, sc, sw, qd) — দিনের বসা: খোলা/শেষ/জমা সার্ভারের সময়, qd = সেদিনের প্রশ্ন (উত্তরসহ, বাইরে যায় না),
       cnt = গোনা হবে কি না (এক-তৃতীয়াংশ সময়ের আগে জমা = ০), sc = নম্বর (ঠিক − ০.৫ × ভুল; পাশ ≥৫০%), sw = অ্যাপ বদলের সংকেত (শুধু গোনা)।
     dep_rs(uid, cid, day, at, ts) — বাদ পড়া দিন d-এর পরীক্ষার নতুন তারিখ at (ঢাকা); (uid, cid, at) এক।
     dep_ans(uid, cid, day, qid, pick, ok, ts, late) — একটি উত্তর = একটি সারি, প্রথম দাগই থাকে।
   GET  /api/dep/me?c=            → কোর্সের অবস্থা, আজ দিন কত, আজকের বসা, আগের দিনগুলোর হিসাব, ফেরতের পথ (goal)
   POST /api/dep/start {c}        → আজকের পরীক্ষা শুরু বা চলতিটা আবার খোলা: প্রশ্ন (উত্তর ছাড়া), বাকি সময়, আগে দেওয়া দাগ
   POST /api/dep/ans {c,qid,pick} → দাগ রাখা; ঠিক/ভুল ফেরত যায় না
   POST /api/dep/sw {c}           → অ্যাপ বদলের সংকেত (ফোন এলেও হয়; নিজে থেকে কিছু বাতিল নয়)
   POST /api/dep/rs {c,day,at}    → বাদ পড়া দিনের পরীক্ষা নতুন তারিখে (একবারই, কোর্সে ১০টা, এক তারিখে একটা; ৬০টা ৩ দিনে জমানো যায় না)
   start/ans/sw/done-এ {day} দিলে সেই দিনের পরীক্ষা — শুধু আজ যদি সেটার নতুন তারিখ হয়
   POST /api/dep/done {c,sure}    → জমা। এক-তৃতীয়াংশ সময়ের আগে sure ছাড়া 409 {warn:'early'}; sure দিলে জমা, কিন্তু গোনা নয়
   GET  /api/dep/review?c=&day=   → জমা বা সময় শেষের পরে ফল, উত্তর আর ব্যাখ্যা
   জামানত নেওয়া (কাজ গ-২ক):
   GET  /api/dep/pay              → টিক-লাইন (TICKS, সংস্করণ TV), টাকা, কোন বিকাশে পাঠাবেন (to: অ্যাডমিন D1-এ বসান; রিপোতে নয়; না থাকলে null)
   POST /api/dep/join {c,g,subj,days,ticks,tv} → সব টিক দিলে কোর্স রাখা (dep_c st wait) আর টিক dep_tick-এ; ৩ দিন রাখা
   POST /api/dep/paid {c,txn,from} → লেনদেন নম্বর আর যে বিকাশ থেকে পাঠালেন (from শুধু D1-এ; ফেরত সেখানেই) → dep_pay st sent
   অ্যাডমিন (ADMIN_EMAILS): GET /api/dep/adm?st=sent|ok|bad|all → তালিকা; POST /api/dep/admok {uid,cid,od?} → মিলল, কোর্স চালু
     (od না দিলে ঢাকায় সন্ধ্যা ৬টার আগে আজ, পরে কাল); POST /api/dep/admno {uid,cid,why} → মেলেনি; POST /api/dep/admcfg {to} → টাকা নেওয়ার বিকাশ
     নতুন টেবিল: dep_tick(uid, cid, tv, ticks, ts) · dep_pay(uid, cid, txn, frm, amt, st, why, ts, at, by) · dep_cfg(k, v)
   কোর্স শেষে ফেরত (কাজ গ-৩খ): কোর্স "শেষ" = শেষ দিনের পরে নতুন-তারিখের ৭ দিনও পেরিয়েছে (dep_c-এর st বদলায় না, হিসাব করে বের হয়)।
   GET /api/dep/adm?st=end → শেষ হওয়া কোর্স: শর্ত মিলল কি না, ফেরতের বিকাশ (dep_pay.frm), ফেরত দেওয়া হলো কি না, সন্দেহের চিহ্ন;
   GET /api/dep/adm?st=run → চলতি কোর্সের একই হিসাব; POST /api/dep/admref {uid,c,note?} → ১৯০ টাকা পাঠানো হলো (dep_ref)।
     সন্দেহ শুধু দেখানো (কিছু নিজে বাতিল নয়): sw (অ্যাপ বদল, মোট আর ≥৩ বারের দিন), early (এক-তৃতীয়াংশের আগে জমা), late (সময় শেষের পরের দাগ)।
     নতুন টেবিল: dep_ref(uid, cid, amt, at, by, note)
   গোপন ঝুড়ি (কাজ গ-৫খ, পিয়াস ৩০/১১: "কেউ যেন আগে দেখে না ফেলে"): দিনের পরীক্ষার প্রশ্ন আর সাইটের খোলা টপিক-ফাইল থেকে নয়।
     dep_q(id, t, s, q, o, a, e, src, ts) — সাইটে নেই এমন প্রশ্ন (কুইজ-মেকারের বানানো), শুধু D1-এ; পাবলিক রিপোতে কখনো নয়।
     start-এর মুহূর্তে secretQs(): সেদিনের রুটিনের টপিক থেকে crypto দিয়ে এলোমেলো বাছা (এই কোর্সের আগের বসার প্রশ্ন বাদ),
     কম পড়লে কোর্সের একই বিষয়ের অন্য টপিক, তারপর কোর্সের যেকোনো টপিক; বিকল্পের ক্রমও জনপ্রতি এলোমেলো (qd-তে নতুন o আর a)।
     গ-৫গ-২ (পিয়াস ৩০/১১ রাত): খোলা + গোপন মিশিয়ে — সেদিনের টপিকের পুরো খোলা তালিকা থেকে crypto-বাছাই (অনুশীলনের সেদিনের ক্রম বাদ),
     গোপন থাকলে সেগুলোও মেশে; দুটোই খালি হলে 404 {error:'noqs'}, বসা নয়, আর দিনটা dep_void(uid, cid, day, ts)-এ —
     সেই দিন হাজিরা/৫০%-এর হিসাবে (goal-এর দিন) গোনা হয় না, বাদ-পড়ার তালিকাতেও নয়; me-তে void আর today.noqs। (dayQs থাকে শুধু অনুশীলনের ক্রমের পরীক্ষায়।)
   লগইন না থাকলে 401; অন্য সাইটের POST 403। */
import LC from '../../../js/course.js';
import LQ from '../../../js/search-norm.js';

const COOKIE = 'lb_s', H = 3600e3;
/* ফেরতের শর্ত (পিয়াস ৩০/১১): কোর্সের দিনের ৮০% পরীক্ষা দেওয়া (গোনা হওয়া) আর মোট দিনের অর্ধেক পরীক্ষায় ৫০% নম্বর
   (নম্বর = ঠিক − ০.৫ × ভুল)। জামানত ২০০, ফেরত ১৯০ একই বিকাশে, ১০ টাকা লেনদেনের খরচ। */
export const CFG = {mins: 30, max: 50, grace: 60e3, late: 10 * 60e3, pass: 0.5, att: 0.8, passDays: 0.5, dep: 200, back: 190,
  rs: 10, rsAhead: 7, rsAfter: 7}; // বাদ পড়া পরীক্ষা: কোর্সে সর্বোচ্চ ১০টা নতুন তারিখে; তারিখ আজ থেকে ৭ দিনের মধ্যে, কোর্স শেষের ৭ দিন পর্যন্ত; এক তারিখে একটাই
export const goal = (days, att, pass) => {
  const na = Math.ceil(CFG.att * days), np = Math.ceil(CFG.passDays * days);
  return {att: [att, na], pass: [pass, np], ok: att >= na && pass >= np ? 1 : 0, back: CFG.back};
};
/* টিক-পাতার লাইন (পিয়াসের ৩০/১১-এর শর্ত থেকে খসড়া; বদলালে TV বাড়ান — পুরোনো টিক পুরোনো সংস্করণেই থাকে) */
export const TV = '2026-11-30';
export const TICKS = [
  ['aim', 'জামানত ২০০ টাকা। এর উদ্দেশ্য শুধু আমাকে রোজ পড়ায় রাখা, আয় নয়।'],
  ['att', 'কোর্সের দিনের পরীক্ষার অন্তত ৮০% আমাকে দিতে হবে।'],
  ['pass', 'মোট দিনের অর্ধেক পরীক্ষায় অন্তত ৫০% নম্বর পেতে হবে। প্রতিটি ভুলে ০.৫ নম্বর কাটা যায়।'],
  ['back', 'দুই শর্ত পূরণ হলে কোর্স শেষে ১৯০ টাকা ফেরত পাব, যে বিকাশ নম্বর থেকে পাঠিয়েছি সেখানেই। ১০ টাকা যায় টাকা পাঠানোর খরচে।'],
  ['miss', 'কোনো দিনের পরীক্ষা বাদ পড়লে নতুন তারিখে দেওয়া যায়, পুরো কোর্সে ১০টা পর্যন্ত।'],
  ['fast', 'সময়ের এক-তৃতীয়াংশ পার হওয়ার আগে জমা দেওয়া পরীক্ষা দেওয়া হিসেবে গোনা হয় না।'],
  ['lose', 'শর্ত পূরণ না হলে জামানত ফেরত হয় না।']
];
export const HOLD = 3 * 864e5;
export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS dep_c(uid INTEGER NOT NULL, cid TEXT NOT NULL, g TEXT NOT NULL, opt TEXT NOT NULL, v TEXT, al TEXT, od TEXT, st TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(uid, cid))',
  'CREATE TABLE IF NOT EXISTS dep_sit(uid INTEGER NOT NULL, cid TEXT NOT NULL, day INTEGER NOT NULL, ts INTEGER NOT NULL, dl INTEGER NOT NULL, qs TEXT NOT NULL, done INTEGER, cnt INTEGER, ok INTEGER, no INTEGER, sk INTEGER, sc REAL, sw INTEGER NOT NULL DEFAULT 0, qd TEXT, PRIMARY KEY(uid, cid, day))',
  'CREATE TABLE IF NOT EXISTS dep_rs(uid INTEGER NOT NULL, cid TEXT NOT NULL, day INTEGER NOT NULL, at TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(uid, cid, day))',
  'CREATE UNIQUE INDEX IF NOT EXISTS dep_rs_at ON dep_rs(uid, cid, at)',
  'CREATE TABLE IF NOT EXISTS dep_tick(uid INTEGER NOT NULL, cid TEXT NOT NULL, tv TEXT NOT NULL, ticks TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(uid, cid))',
  'CREATE TABLE IF NOT EXISTS dep_pay(uid INTEGER NOT NULL, cid TEXT NOT NULL, txn TEXT NOT NULL, frm TEXT NOT NULL, amt INTEGER NOT NULL, st TEXT NOT NULL, why TEXT, ts INTEGER NOT NULL, at INTEGER, by TEXT, PRIMARY KEY(uid, cid))',
  'CREATE UNIQUE INDEX IF NOT EXISTS dep_pay_txn ON dep_pay(txn)',
  'CREATE TABLE IF NOT EXISTS dep_cfg(k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS dep_ref(uid INTEGER NOT NULL, cid TEXT NOT NULL, amt INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT, note TEXT, PRIMARY KEY(uid, cid))',
  'CREATE TABLE IF NOT EXISTS dep_void(uid INTEGER NOT NULL, cid TEXT NOT NULL, day INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(uid, cid, day))',
  'CREATE TABLE IF NOT EXISTS dep_q(id TEXT PRIMARY KEY, t TEXT NOT NULL, s TEXT, q TEXT NOT NULL, o TEXT NOT NULL, a INTEGER NOT NULL, e TEXT, src TEXT, ts INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS dep_q_t ON dep_q(t)',
  'CREATE TABLE IF NOT EXISTS dep_ans(uid INTEGER NOT NULL, cid TEXT NOT NULL, day INTEGER NOT NULL, qid TEXT NOT NULL, pick INTEGER NOT NULL, ok INTEGER NOT NULL, ts INTEGER NOT NULL, late INTEGER, PRIMARY KEY(uid, cid, day, qid))'
];
const CID = /^[a-z0-9-]{1,60}$/, QID = /^[A-Za-z0-9_.:-]{1,80}$/, TXN = /^[A-Z0-9]{8,12}$/, BK = /^01[3-9]\d{8}$/;
const isAdmin = (u, env) => !!u && !!u.email &&
  String((env && env.ADMIN_EMAILS) || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes(String(u.email).toLowerCase());
const bn = s => String(s).replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)); // বাংলা অঙ্কে লিখলেও চলে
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
  return db.prepare('SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.exp > ?')
    .bind(await sha(m[1]), Date.now()).first();
}

/* ঢাকার দিন: চালুর তারিখ od-তে দিন ১; দিন d চলে ঢাকার সেই তারিখের ০০:০০ থেকে ২৪:০০ */
export const dayOf = (od, now) => LC.dnum(LC.today(now)) - LC.dnum(od) + 1;
export const dayEnd = (od, d) => (LC.dnum(od) + d) * 864e5 - 6 * H;

/* স্থির এলোমেলো: একই জন, কোর্স আর দিনে একই ক্রম */
function seeded(list, key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ডেটা: load(path) → JSON (সাইটের স্থির ফাইল; Pages-এ env.ASSETS)। একই চালনায় একবারই নামানো। */
const CACHE = new Map();
function cached(load, p) { if (!CACHE.has(p)) CACHE.set(p, Promise.resolve(load(p)).catch(e => { CACHE.delete(p); throw e; })); return CACHE.get(p); }
const LISTS = new Map();
export function _clear() { CACHE.clear(); LISTS.clear(); } // শুধু পরীক্ষায়
function topicQs(load, pool, tid) {
  if (!LISTS.has(tid)) LISTS.set(tid, topicRead(load, pool, tid).catch(e => { LISTS.delete(tid); throw e; }));
  return LISTS.get(tid);
}
/* গ-৪গ: courses/qref.json (tools/course/build_qref.mjs) থেকে টপিকের i…i+k ঘরের প্রশ্ন — শুধু যে ফাইলে সেগুলো আছে সেগুলোই নামে।
   সূচির ফাইল-দৈর্ঘ্য আসল ফাইলের সঙ্গে না মিললে (প্রশ্ন তোলার পরে সূচি পুরোনো) পুরো টপিক পড়া (topicRead)। */
async function topicSlice(load, pool, tid, s, k) {
  let R = null;
  try { R = (await cached(load, '/courses/qref.json')); } catch (e) { R = null; }
  const r = R && R.v === pool.v && R.t && R.t[tid];
  if (r) {
    const names = r[0] ? r[0].split(' ') : [], lens = r[1] ? r[1].split(' ').map(Number) : [];
    const want = (r[2] ? r[2].split(' ') : []).slice(s, s + k).map(x => x.split('.').map(Number));
    const need = [...new Set(want.map(w => w[0]))];
    const got = new Map(await Promise.all(need.map(async fi => [fi, await cached(load, '/subject/data/t/' + tid + '/' + names[fi] + '.json')])));
    if (need.every(fi => Array.isArray(got.get(fi)) && got.get(fi).length === lens[fi])) {
      const out = want.map(([fi, pos]) => got.get(fi)[pos]).filter(q => q && q.id && q.q)
        .map(q => ({id: q.id, q: q.q, o: q.o, a: q.a, e: q.e}));
      if (out.length === want.length) return out;
    }
  }
  return (await topicQs(load, pool, tid)).slice(s, s + k).map(({id, q, o, a, e}) => ({id, q, o, a, e}));
}
async function topicRead(load, pool, tid) {
  const T = pool.topics[tid];
  if (!T) return [];
  const ix = await cached(load, '/subject/idx/' + T[1] + '.json'), t = (ix.t || []).find(x => x.id === tid);
  const sets = (t && t.sets || []).map(x => x[0]).filter(n => /^[bx]\d+$/.test(n));
  const files = await Promise.all(sets.map(async n => [n, await cached(load, '/subject/data/t/' + tid + '/' + n + '.json')]));
  return LC.topicList(files, LQ.norm);
}

/* দিন d-এর প্রশ্ন: [{id, q, o, a, e, t}] (সার্ভারের ভেতরে; বাইরে যায় a/e ছাড়া) */
export async function dayQs(load, c, d) {
  const pool = await cached(load, '/courses/pool.json'), al = JSON.parse(c.al), opt = JSON.parse(c.opt);
  const st = {al, sj: al.map(a => (pool.topics[a[0]] || [])[1]), subj: opt.subj, per: opt.per, dn: al.map(() => 0)};
  const rt = LC.routine(st, d), off = {};
  if (rt.length < d) return [];
  for (let i = 0; i < d - 1; i++) rt[i][1].forEach(([t, k]) => { off[t] = (off[t] || 0) + k; });
  const out = [];
  for (const [t, k] of rt[d - 1][1]) {
    (await topicSlice(load, pool, t, off[t] || 0, k)).forEach(q => out.push({...q, t}));
  }
  return out.slice(0, CFG.max);
}

/* গ-৫খ: crypto দিয়ে এলোমেলো (আগে থেকে আন্দাজ করা যায় না; Math.random নয়) */
const rint = n => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; };
function mix(list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* দিন d-এর পরীক্ষা: সেদিনের টপিকের খোলা প্রশ্ন + গোপন ঝুড়ি (dep_q) মিশিয়ে, crypto দিয়ে এলোমেলো: [{id, q, o, a, e, t}]।
   গ-৫গ-২ (পিয়াস ৩০/১১ রাত: "৮০ হাজার খোলা প্রশ্ন থেকে মিশিয়ে এলে কেউ আগে বের করতে পারবে না"):
   প্রতি টপিকের ভাগ k-তে গোপন প্রশ্ন থাকলে অর্ধেক পর্যন্ত গোপন, বাকি টপিকের পুরো খোলা তালিকা থেকে এলোমেলো;
   অনুশীলনের সেদিনের ক্রমের প্রশ্ন আর এই কোর্সের আগের বসার প্রশ্ন বাদ। কম পড়লে কোর্সের একই বিষয়ের, তারপর যেকোনো টপিকের গোপন প্রশ্ন।
   বিকল্পের ক্রম জনপ্রতি এলোমেলো (a সেই ক্রমে)। দুটোই খালি হলে [] → noqs। */
const shuf = r => {
  let o = r.o; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return null; } }
  if (!Array.isArray(o) || o.length < 2 || !(r.a >= 0 && r.a < o.length) || !r.q) return null;
  const ord = mix(o.map((_, i) => i));
  return {id: r.id, q: r.q, o: ord.map(i => o[i]), a: ord.indexOf(r.a), e: r.e || '', t: r.t};
};
/* টপিকের খোলা প্রশ্ন থেকে ঝুড়ি: qref থাকলে টপিকের সর্বোচ্চ ২টা ফাইল এলোমেলো বেছে (গ-৪গ-এর সীমা: এক start-এ অল্প ফাইল),
   অনুশীলনের সেদিনের ক্রম (s…s+k) বাদ; সূচি না মিললে পুরো টপিক পড়া। */
async function openPool(load, pool, tid, s, k) {
  let R = null;
  try { R = await cached(load, '/courses/qref.json'); } catch (e) { R = null; }
  const r = R && R.v === pool.v && R.t && R.t[tid];
  if (r) {
    const names = r[0] ? r[0].split(' ') : [], lens = r[1] ? r[1].split(' ').map(Number) : [];
    const pos = (r[2] ? r[2].split(' ') : []).map((x, i) => [i, ...x.split('.').map(Number)]).filter(x => x[0] < s || x[0] >= s + k);
    const fis = mix([...new Set(pos.map(x => x[1]))]), pickF = [];
    for (const fi of fis) { if (pickF.length >= 2 && pos.filter(x => pickF.includes(x[1])).length >= 3 * k) break; if (pickF.length >= 3) break; pickF.push(fi); }
    const got = new Map(await Promise.all(pickF.map(async fi => [fi, await cached(load, '/subject/data/t/' + tid + '/' + names[fi] + '.json')])));
    if (pickF.every(fi => Array.isArray(got.get(fi)) && got.get(fi).length === lens[fi]))
      return pos.filter(x => got.has(x[1])).map(x => got.get(x[1])[x[2]]).filter(q => q && q.id && q.q);
  }
  return (await topicQs(load, pool, tid)).filter((q, i) => (i < s || i >= s + k) && q && q.id && q.q);
}
export async function secretQs(db, load, c, d) {
  const pool = await cached(load, '/courses/pool.json'), al = JSON.parse(c.al), opt = JSON.parse(c.opt);
  const st = {al, sj: al.map(a => (pool.topics[a[0]] || [])[1]), subj: opt.subj, per: opt.per, dn: al.map(() => 0)};
  const rt = LC.routine(st, d);
  if (rt.length < d) return [];
  const plan = rt[d - 1][1], want = Math.min(CFG.max, plan.reduce((x, p) => x + p[1], 0)), off = {};
  for (let i = 0; i < d - 1; i++) rt[i][1].forEach(([t, k]) => { off[t] = (off[t] || 0) + k; });
  const sj = t => (pool.topics[t] || [])[1], mine = new Set(al.map(a => a[0])), subs = new Set(plan.map(p => sj(p[0])));
  const old = (await db.prepare('SELECT qs FROM dep_sit WHERE uid = ? AND cid = ?').bind(c.uid, c.cid).all()).results;
  const used = new Set(old.flatMap(r => String(r.qs || '').split(',')));
  const sec = [], opn = new Map(), n = () => sec.length + opn.size;
  const take = (rows, k, to) => { let got = 0; for (const r of mix(rows)) { if (got >= k || n() >= want) break; if (!used.has(r.id)) { used.add(r.id); to(r); got++; } } return got; };
  const tops = plan.map(p => p[0]);
  const near = tops.length ? (await db.prepare('SELECT id, t FROM dep_q WHERE t IN (' + tops.map(() => '?').join(',') + ')').bind(...tops).all()).results : [];
  for (const [t, k] of plan) {
    let list = [];
    const s = off[t] || 0;
    try { list = await openPool(load, pool, t, s, k); } catch (e) { list = []; } // অনুশীলনের সেদিনের ক্রম নয়
    const g = take(near.filter(r => r.t === t), Math.ceil(k / 2), r => sec.push(r.id));
    const h = take(list, k - g, q => opn.set(q.id, {...q, t}));
    if (g + h < k) take(near.filter(r => r.t === t), k - g - h, r => sec.push(r.id));
  }
  if (n() < want) {
    const all = (await db.prepare('SELECT id, t FROM dep_q').all()).results.filter(r => mine.has(r.t));
    take(all.filter(r => subs.has(sj(r.t))), want, r => sec.push(r.id));      // কোর্সের একই বিষয়ের অন্য টপিক (গোপন)
    take(all, want, r => sec.push(r.id));                                     // কোর্সের যেকোনো টপিক (গোপন)
  }
  const full = sec.length ? (await db.prepare('SELECT id, t, q, o, a, e FROM dep_q WHERE id IN (' + sec.map(() => '?').join(',') + ')').bind(...sec).all()).results : [];
  return mix([...full, ...opn.values()].map(shuf).filter(Boolean));
}

/* কোর্সের ভাগ একবারই, চালুর পরে প্রথম ডাকে (তারপর ঝুড়ির সংস্করণ বদলালেও কোর্স একই থাকে) */
async function course(db, load, uid, cid) {
  const c = await db.prepare('SELECT uid, cid, g, opt, v, al, od, st, ts FROM dep_c WHERE uid = ? AND cid = ?').bind(uid, cid).first();
  if (!c || c.al || c.st !== 'on' || !c.od) return c;
  const pool = await cached(load, '/courses/pool.json'), o = JSON.parse(c.opt);
  const st = LC.make(pool, {g: c.g, subj: o.subj || null, days: o.days, start: c.od, id: cid});
  const opt = JSON.stringify({subj: st.subj, days: st.days, per: st.per});
  await db.prepare('UPDATE dep_c SET al = ?, opt = ?, v = ? WHERE uid = ? AND cid = ? AND al IS NULL').bind(JSON.stringify(st.al), opt, pool.v, uid, cid).run();
  return db.prepare('SELECT uid, cid, g, opt, v, al, od, st, ts FROM dep_c WHERE uid = ? AND cid = ?').bind(uid, cid).first();
}

/* বসার প্রশ্ন (উত্তরসহ) শুরুতেই dep_sit.qd-তে রাখা: পরে ঝুড়ি বা টপিকের ফাইল বদলালেও সেদিনের পরীক্ষা একই,
   আর দাগ/জমা/ফলে আবার শত শত ফাইল নামাতে হয় না */
function sitQs(sit) {
  const M = new Map();
  try { JSON.parse(sit.qd || '[]').forEach(x => M.set(x[0], {id: x[0], q: x[1], o: x[2], a: x[3], e: x[4], t: x[5]})); } catch (e) { /* ফাঁকা */ }
  return M;
}

/* জমা: সময় শেষ হলে নিজে থেকে; নম্বর সার্ভারে */
async function close(db, load, c, sit, now, at) {
  if (sit.done) return sit;
  const A = sitQs(sit), ids = sit.qs.split(',');
  // সময় শেষের পরের (late) দাগ নম্বরে নয় — শুধু অ্যাডমিনের সন্দেহের তালিকায় গোনা; সেগুলো "দাগানো হয়নি"
  const {results} = await db.prepare('SELECT qid, ok FROM dep_ans WHERE uid = ? AND cid = ? AND day = ? AND (late IS NULL OR late = 0)').bind(c.uid, c.cid, sit.day).all();
  const ok = results.filter(r => r.ok).length, no = results.length - ok, sk = ids.filter(id => A.has(id)).length - results.length;
  const done = at == null ? Math.min(now, sit.dl + CFG.grace) : at;
  const cnt = done - sit.ts >= CFG.mins * 60e3 / 3 ? 1 : 0, sc = ok - 0.5 * no;
  await db.prepare('UPDATE dep_sit SET done = ?, cnt = ?, ok = ?, no = ?, sk = ?, sc = ? WHERE uid = ? AND cid = ? AND day = ? AND done IS NULL')
    .bind(done, cnt, ok, no, sk, sc, c.uid, c.cid, sit.day).run();
  return db.prepare('SELECT * FROM dep_sit WHERE uid = ? AND cid = ? AND day = ?').bind(c.uid, c.cid, sit.day).first();
}
const summary = (s, n) => s && s.done ? {ok: s.ok, no: s.no, sk: s.sk, sc: s.sc, n, cnt: s.cnt, pass: s.cnt && s.sc >= CFG.pass * n ? 1 : 0} : null;

/* কোর্সের শেষ দিন আর "শেষ" (নতুন-তারিখের পরীক্ষার ৭ দিনও পেরোলে) */
const lastDay = c => LC.dnum(c.od) + (+JSON.parse(c.opt).days || 0) - 1;
export const ended = (c, now) => !!(c && c.st === 'on' && c.od && LC.dnum(LC.today(now)) > lastDay(c) + CFG.rsAfter);
/* এক জনের এখনকার চলতি কোর্স (শেষ হওয়াটা নয়) */
async function liveOf(db, uid, now) {
  const {results} = await db.prepare("SELECT cid, st, od, opt FROM dep_c WHERE uid = ? AND st = 'on'").bind(uid).all();
  return results.find(c => !ended(c, now)) || null;
}
/* কোর্সের হিসাব: হাজিরা, ৫০% পাওয়া, শর্ত, সন্দেহের চিহ্ন (সময় পেরোনো খোলা বসা আগে বন্ধ করে) */
export const SUS = {sw: 3}; // এক বসায় এতবার বা বেশি অ্যাপ বদল = চিহ্ন
/* pre (গ-৪ঘ): অ্যাডমিনের তালিকায় সব কোর্সের বসা/দেরি/নতুন তারিখ তিনটা GROUP-কোয়েরিতে আগেই আনা — কোর্সপ্রতি কোয়েরি নয়।
   বসার সারি qd ছাড়া (বড়); শেষ না হওয়া পুরোনো বসা বন্ধ করতে তখনই পুরো সারি। */
const SIT_COLS = 'uid, cid, day, ts, dl, qs, done, cnt, ok, no, sk, sc, sw';
const key2 = (u, c) => u + '\u0001' + c;
async function reportPre(db) {
  const [a, b, d, v] = await db.batch([
    db.prepare("SELECT " + SIT_COLS.split(', ').map(x => 's.' + x).join(', ') + " FROM dep_sit s JOIN dep_c c ON c.uid = s.uid AND c.cid = s.cid WHERE c.st = 'on' ORDER BY s.uid, s.cid, s.day"),
    db.prepare('SELECT uid, cid, COUNT(*) AS n FROM dep_ans WHERE late = 1 GROUP BY uid, cid'),
    db.prepare('SELECT uid, cid, COUNT(*) AS n FROM dep_rs GROUP BY uid, cid'),
    db.prepare('SELECT uid, cid, COUNT(*) AS n FROM dep_void GROUP BY uid, cid')]);
  const sits = new Map(), late = new Map(), rs = new Map(), vd = new Map();
  for (const r of ((v && v.results) || [])) vd.set(key2(r.uid, r.cid), r.n);
  for (const r of (a.results || [])) { const k = key2(r.uid, r.cid); if (!sits.has(k)) sits.set(k, []); sits.get(k).push(r); }
  for (const r of (b.results || [])) late.set(key2(r.uid, r.cid), r.n);
  for (const r of (d.results || [])) rs.set(key2(r.uid, r.cid), r.n);
  return {sits, late, rs, vd};
}
async function report(db, load, c, now, pre) {
  const days = +JSON.parse(c.opt).days || 0, k = key2(c.uid, c.cid);
  const results = pre ? (pre.sits.get(k) || [])
    : (await db.prepare('SELECT ' + SIT_COLS + ' FROM dep_sit WHERE uid = ? AND cid = ? ORDER BY day').bind(c.uid, c.cid).all()).results;
  const S = [];
  for (let s of results) {
    if (!s.done && now >= s.dl + CFG.grace) {
      const full = await db.prepare('SELECT * FROM dep_sit WHERE uid = ? AND cid = ? AND day = ?').bind(c.uid, c.cid, s.day).first();
      s = full ? await close(db, load, c, full, now) : s;
    }
    S.push(s);
  }
  const sum = S.map(s => summary(s, s.qs.split(',').length)).filter(Boolean);
  const att = sum.filter(r => r.cnt).length, pass = sum.filter(r => r.pass).length;
  const lt = pre ? (pre.late.get(k) || 0) : ((await db.prepare('SELECT COUNT(*) AS n FROM dep_ans WHERE uid = ? AND cid = ? AND late = 1').bind(c.uid, c.cid).first()) || {}).n || 0;
  const rn = pre ? (pre.rs.get(k) || 0) : ((await db.prepare('SELECT COUNT(*) AS n FROM dep_rs WHERE uid = ? AND cid = ?').bind(c.uid, c.cid).first()) || {}).n || 0;
  const vn = pre ? (pre.vd.get(k) || 0) : ((await db.prepare('SELECT COUNT(*) AS n FROM dep_void WHERE uid = ? AND cid = ?').bind(c.uid, c.cid).first()) || {}).n || 0;
  return {days, sat: S.length, goal: goal(days - vn, att, pass), rs: rn, vd: vn,
    sus: {sw: S.reduce((a, s) => a + (s.sw || 0), 0), swDays: S.filter(s => (s.sw || 0) >= SUS.sw).length,
      early: S.filter(s => s.done && !s.cnt).length, late: lt}};
}

/* জামানত নেওয়া আর অ্যাডমিনে মেলানো (গ-২ক); কোর্সের সারি এখানেই জন্মায় */
async function pay(path, url, body, db, load, u, env, now) {
  if (path === 'pay') {
    const r = await db.prepare("SELECT v FROM dep_cfg WHERE k = 'to'").first();
    return json({tv: TV, ticks: TICKS, dep: CFG.dep, back: CFG.back, hold: HOLD, to: r ? r.v : null});
  }
  if (path === 'join') {
    const cid = String(body.c || ''), g = String(body.g || ''), days = body.days;
    if (!CID.test(cid) || !Number.isInteger(days)) return json({error: 'bad'}, 400);
    const pool = await cached(load, '/courses/pool.json');
    if (!pool.groups || !pool.groups[g] || ![30, 60, 90].includes(days)) return json({error: 'bad'}, 400);
    const subj = body.subj == null ? null : body.subj;
    if (subj !== null && !(Array.isArray(subj) && subj.length && subj.length <= 20 && subj.every(x => typeof x === 'string' && x.length <= 40))) return json({error: 'bad'}, 400);
    const t = Array.isArray(body.ticks) ? body.ticks : [];
    if (body.tv !== TV || TICKS.some(([k]) => !t.includes(k))) return json({error: 'ticks'}, 400);
    const live = await liveOf(db, u.id, now);
    if (live && live.cid !== cid) return json({error: 'has', c: live.cid}, 409);
    const old = await db.prepare('SELECT st FROM dep_c WHERE uid = ? AND cid = ?').bind(u.id, cid).first();
    const paid = await db.prepare("SELECT st FROM dep_pay WHERE uid = ? AND cid = ? AND st <> 'bad'").bind(u.id, cid).first();
    if (old && (old.st !== 'wait' || paid)) return json({error: 'set'}, 409); // টাকা পাঠানোর পরে কোর্স আর বদলায় না
    const opt = JSON.stringify({subj, days});
    await db.batch([
      db.prepare('INSERT INTO dep_c(uid, cid, g, opt, st, ts) VALUES(?,?,?,?,?,?) ON CONFLICT(uid, cid) DO UPDATE SET g = excluded.g, opt = excluded.opt, ts = excluded.ts')
        .bind(u.id, cid, g, opt, 'wait', now),
      db.prepare('INSERT INTO dep_tick(uid, cid, tv, ticks, ts) VALUES(?,?,?,?,?) ON CONFLICT(uid, cid) DO UPDATE SET tv = excluded.tv, ticks = excluded.ticks, ts = excluded.ts')
        .bind(u.id, cid, TV, JSON.stringify(TICKS.map(([k]) => k)), now)]);
    return json({ok: true, until: now + HOLD});
  }
  if (path === 'paid') {
    const cid = String(body.c || ''), txn = bn(body.txn || '').trim().toUpperCase(), frm = bn(body.from || '').replace(/[\s-]/g, '').replace(/^\+?88/, '');
    if (!CID.test(cid)) return json({error: 'bad'}, 400);
    if (!TXN.test(txn)) return json({error: 'txn'}, 400);
    if (!BK.test(frm)) return json({error: 'from'}, 400);
    const to = await db.prepare("SELECT v FROM dep_cfg WHERE k = 'to'").first();
    if (!to) return json({error: 'nopay'}, 503);
    const c = await db.prepare('SELECT st, ts FROM dep_c WHERE uid = ? AND cid = ?').bind(u.id, cid).first();
    if (!c || c.st !== 'wait') return json({error: 'nocourse'}, 404);
    const p = await db.prepare('SELECT st FROM dep_pay WHERE uid = ? AND cid = ?').bind(u.id, cid).first();
    if (p && p.st !== 'bad') return json({error: 'sent'}, 409);
    if (!p && now - c.ts > HOLD) return json({error: 'expired'}, 410);
    const dup = await db.prepare('SELECT uid, cid FROM dep_pay WHERE txn = ?').bind(txn).first();
    if (dup && !(dup.uid === u.id && dup.cid === cid)) return json({error: 'dup'}, 409);
    await db.prepare("INSERT INTO dep_pay(uid, cid, txn, frm, amt, st, ts) VALUES(?,?,?,?,?,'sent',?) ON CONFLICT(uid, cid) DO UPDATE SET txn = excluded.txn, frm = excluded.frm, st = 'sent', why = NULL, ts = excluded.ts, at = NULL, by = NULL")
      .bind(u.id, cid, txn, frm, CFG.dep, now).run();
    return json({ok: true});
  }
  /* অ্যাডমিন */
  if (!isAdmin(u, env)) return json({error: 'admin'}, 403);
  if (path === 'adm' && ['end', 'run'].includes(url.searchParams.get('st'))) {
    const st = url.searchParams.get('st');
    const {results} = await db.prepare('SELECT c.uid, c.cid, c.g, c.opt, c.st AS cst, c.od, c.ts AS cts, p.txn, p.frm, p.amt, p.st, ' +
      'r.amt AS ramt, r.at AS rat, r.by AS rby, r.note AS rnote, us.name, us.email FROM dep_c c LEFT JOIN dep_pay p ON p.uid = c.uid AND p.cid = c.cid ' +
      "LEFT JOIN dep_ref r ON r.uid = c.uid AND r.cid = c.cid LEFT JOIN users us ON us.id = c.uid WHERE c.st = 'on' AND c.od IS NOT NULL ORDER BY c.od LIMIT 500").all();
    const rows = [], pre = await reportPre(db);
    for (const c of results.filter(c => ended({...c, st: c.cst}, now) === (st === 'end'))) {
      const r = await report(db, load, c, now, pre);
      rows.push({...c, ...r, end: LC.dstr(lastDay(c)), day: st === 'run' ? dayOf(c.od, now) : null});
    }
    if (st === 'end') rows.sort((a, b) => (a.rat ? 1 : 0) - (b.rat ? 1 : 0) || b.goal.ok - a.goal.ok); // ফেরত বাকি আর শর্ত মেলা আগে
    return json({rows: rows.slice(0, 300), back: CFG.back});
  }
  if (path === 'adm') {
    const st = url.searchParams.get('st') || 'sent';
    if (!['sent', 'ok', 'bad', 'all', 'wait'].includes(st)) return json({error: 'bad'}, 400);
    const sql = 'SELECT c.uid, c.cid, c.g, c.opt, c.st AS cst, c.od, c.ts AS cts, p.txn, p.frm, p.amt, p.st, p.why, p.ts, p.at, p.by, us.name, us.email ' +
      'FROM dep_c c LEFT JOIN dep_pay p ON p.uid = c.uid AND p.cid = c.cid LEFT JOIN users us ON us.id = c.uid ' +
      (st === 'all' ? '' : st === 'wait' ? "WHERE p.st IS NULL AND c.st = 'wait' " : 'WHERE p.st = ? ') + 'ORDER BY COALESCE(p.ts, c.ts) DESC LIMIT 300';
    const q = db.prepare(sql), {results} = await (st === 'all' || st === 'wait' ? q : q.bind(st)).all();
    const to = await db.prepare("SELECT v FROM dep_cfg WHERE k = 'to'").first();
    return json({to: to ? to.v : null, rows: results});
  }
  if (path === 'admcfg') {
    const to = bn(body.to || '').replace(/[\s-]/g, '');
    if (!BK.test(to)) return json({error: 'bad'}, 400);
    await db.prepare("INSERT INTO dep_cfg(k, v) VALUES('to', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(to).run();
    return json({ok: true, to});
  }
  const uid = body.uid, cid = String(body.c || body.cid || '');
  if (!Number.isInteger(uid) || !CID.test(cid)) return json({error: 'bad'}, 400);
  const p = await db.prepare('SELECT st FROM dep_pay WHERE uid = ? AND cid = ?').bind(uid, cid).first();
  const c = await db.prepare('SELECT st FROM dep_c WHERE uid = ? AND cid = ?').bind(uid, cid).first();
  if (!p || !c) return json({error: 'nopay'}, 404);
  if (path === 'admref') {
    const cc = await db.prepare('SELECT uid, cid, g, opt, st, od FROM dep_c WHERE uid = ? AND cid = ?').bind(uid, cid).first();
    if (!ended(cc, now)) return json({error: 'notend'}, 409);
    if (p.st !== 'ok') return json({error: 'nopay'}, 404);
    const r = await report(db, load, cc, now);
    if (!r.goal.ok) return json({error: 'goal'}, 409);
    const w = await db.prepare('INSERT OR IGNORE INTO dep_ref(uid, cid, amt, at, by, note) VALUES(?,?,?,?,?,?)')
      .bind(uid, cid, CFG.back, now, u.email, String(body.note || '').slice(0, 200)).run();
    if (!w.meta || !w.meta.changes) return json({error: 'done'}, 409);
    return json({ok: true, amt: CFG.back, at: now});
  }
  if (path === 'admno') {
    if (c.st !== 'wait') return json({error: 'on'}, 409);
    await db.prepare("UPDATE dep_pay SET st = 'bad', why = ?, at = ?, by = ? WHERE uid = ? AND cid = ?")
      .bind(String(body.why || '').slice(0, 200), now, u.email, uid, cid).run();
    return json({ok: true});
  }
  if (path === 'admok') {
    if (c.st !== 'wait') return json({error: 'on'}, 409);
    if (p.st !== 'sent') return json({error: 'notsent'}, 409); // লেনদেন নম্বর জমা না থাকলে (বা মেলেনি বলে ফেরত দেওয়াটা আবার না জমা হলে) চালু নয়
    const t = LC.today(now), h = new Date(now + 6 * H).getUTCHours();
    let od = body.od == null ? (h < 18 ? t : LC.dstr(LC.dnum(t) + 1)) : String(body.od);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(od) || LC.dstr(LC.dnum(od)) !== od || LC.dnum(od) < LC.dnum(t) || LC.dnum(od) > LC.dnum(t) + 7) return json({error: 'date'}, 400);
    const on = await liveOf(db, uid, now);
    if (on) return json({error: 'has', c: on.cid}, 409);
    await db.batch([
      db.prepare("UPDATE dep_pay SET st = 'ok', why = NULL, at = ?, by = ? WHERE uid = ? AND cid = ?").bind(now, u.email, uid, cid),
      db.prepare("UPDATE dep_c SET st = 'on', od = ? WHERE uid = ? AND cid = ? AND st = 'wait'").bind(od, uid, cid)]);
    return json({ok: true, od});
  }
  return json({error: 'not found'}, 404);
}
const PAYP = ['pay', 'join', 'paid', 'adm', 'admok', 'admno', 'admcfg', 'admref'];

/* গ-৫গ: গোপন ঝুড়িতে তোলা — POST /api/dep/admq, Authorization: Bearer <তোলার চাবি> (খোঁজা আর শিট তোলার একই upkey; লগইন লাগে না)।
   {rows:[{id,t,s,q,o,a,e,src}]} (≤২০০) → {add, upd, same, bad}; {op:'count'} → {n, by:{বিষয়: সংখ্যা}}। যন্ত্র: tools/dep_q_upload.py।
   টপিক courses/pool.json-এ না থাকলে বা বিকল্প/উত্তর ভাঙা হলে সেই সারি বাতিল। কিছু মোছে না। */
export const QLIM = {rows: 200, q: 3000, o: 600, e: 6000};
export function cleanQ(rows, topics) {
  const out = new Map();
  let bad = 0;
  for (const r of Array.isArray(rows) ? rows.slice(0, QLIM.rows) : []) {
    const o = r && Array.isArray(r.o) ? r.o.map(x => typeof x === 'string' ? x : '') : null;
    if (!r || !QID.test(String(r.id || '')) || !topics[r.t] || typeof r.q !== 'string' || !r.q.trim() || r.q.length > QLIM.q ||
      !o || o.length < 2 || o.length > 6 || o.some(x => !x || x.length > QLIM.o) || !Number.isInteger(r.a) || r.a < 0 || r.a >= o.length ||
      (r.e != null && (typeof r.e !== 'string' || r.e.length > QLIM.e))) { bad++; continue; }
    out.set(r.id, {id: r.id, t: r.t, s: topics[r.t][1] || null, q: r.q, o: JSON.stringify(o), a: r.a, e: r.e || '', src: String(r.src || '').slice(0, 80)});
  }
  return {rows: [...out.values()], bad: bad + Math.max(0, (Array.isArray(rows) ? rows.length : 0) - QLIM.rows)};
}
async function keyOk(req, db) {
  const k = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/, '').trim();
  if (k.length < 30 || k.length > 100) return false;
  await db.prepare('CREATE TABLE IF NOT EXISTS upkey(id INTEGER PRIMARY KEY CHECK(id = 1), hash TEXT NOT NULL, created INTEGER)').run();
  const r = await db.prepare('SELECT hash FROM upkey WHERE id = 1').first();
  return !!r && r.hash === await sha(k);
}
async function admq(req, db, load, now) {
  if (!/^Bearer /.test(req.headers.get('Authorization') || '') || !await keyOk(req, db)) return json({error: 'key'}, 403);
  const body = await req.json().catch(() => ({})) || {};
  if (body.op === 'count') {
    const {results} = await db.prepare('SELECT s, COUNT(*) AS n FROM dep_q GROUP BY s').all();
    const by = {};
    for (const r of results) by[r.s || '?'] = r.n;
    return json({n: results.reduce((x, r) => x + r.n, 0), by});
  }
  const pool = await cached(load, '/courses/pool.json'), {rows, bad} = cleanQ(body.rows, pool.topics || {});
  const old = new Map();
  for (let i = 0; i < rows.length; i += 90) { // D1-এ এক কোয়েরিতে ১০০-র কম বাঁধা মান
    const ids = rows.slice(i, i + 90).map(r => r.id);
    const {results} = await db.prepare('SELECT id, t, s, q, o, a, e FROM dep_q WHERE id IN (' + ids.map(() => '?').join(',') + ')').bind(...ids).all();
    for (const r of results) old.set(r.id, r);
  }
  const st = [], n = {add: 0, upd: 0, same: 0, bad};
  for (const r of rows) {
    const x = old.get(r.id);
    if (x && x.t === r.t && x.s === r.s && x.q === r.q && x.o === r.o && x.a === r.a && (x.e || '') === r.e) { n.same++; continue; }
    n[x ? 'upd' : 'add']++;
    st.push(db.prepare('INSERT INTO dep_q(id, t, s, q, o, a, e, src, ts) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ' +
      't = excluded.t, s = excluded.s, q = excluded.q, o = excluded.o, a = excluded.a, e = excluded.e, src = excluded.src, ts = excluded.ts')
      .bind(r.id, r.t, r.s, r.q, r.o, r.a, r.e, r.src, now));
  }
  if (st.length) await db.batch(st);
  return json(n);
}

export async function handle(req, db, load, now = Date.now(), env = {}) {
  const url = new URL(req.url), m = req.method, path = url.pathname.replace(/^\/api\/dep\/?/, '').replace(/\/+$/, '');
  if (!['me', 'start', 'ans', 'sw', 'done', 'review', 'rs', 'admq', ...PAYP].includes(path)) return json({error: 'not found'}, 404);
  if (path === 'admq') {
    if (m !== 'POST') return json({error: 'method'}, 405);
    if (!db) return json({error: 'setup'}, 503);
    await setup(db);
    return admq(req, db, load, now);
  }
  const post = ['start', 'ans', 'sw', 'done', 'rs', 'join', 'paid', 'admok', 'admno', 'admcfg', 'admref'].includes(path);
  if (m !== (post ? 'POST' : 'GET')) return json({error: 'method'}, 405);
  if (post) { const o = req.headers.get('Origin'); if (o && o !== url.origin) return json({error: 'origin'}, 403); }
  if (!db) return json({error: 'setup'}, 503);
  const u = await who(req, db).catch(() => null);
  if (!u) return json({error: 'login'}, 401);
  await setup(db);
  const body = post ? await req.json().catch(() => ({})) : {};
  if (PAYP.includes(path)) return pay(path, url, body || {}, db, load, u, env, now);
  const cid = String(url.searchParams.get('c') || body.c || '');
  if (!CID.test(cid)) return json({error: 'bad'}, 400);
  const c = await course(db, load, u.id, cid);
  if (!c) return json({error: 'nocourse'}, 404);
  const opt = JSON.parse(c.opt), days = +opt.days || 0;
  const day = c.od ? dayOf(c.od, now) : 0, open = c.st === 'on' && c.od && day >= 1 && day <= days;
  const getSit = d => db.prepare('SELECT * FROM dep_sit WHERE uid = ? AND cid = ? AND day = ?').bind(u.id, cid, d).first();
  const tstr = LC.today(now), tn = LC.dnum(tstr), lastOk = c.od ? LC.dnum(c.od) + days - 1 + CFG.rsAfter : 0;
  const RS = c.od ? (await db.prepare('SELECT day, at FROM dep_rs WHERE uid = ? AND cid = ? ORDER BY day').bind(u.id, cid).all()).results : [];

  if (path === 'me') {
    const {results} = await db.prepare('SELECT day, ts, dl, done, cnt, ok, no, sk, sc, qs FROM dep_sit WHERE uid = ? AND cid = ? ORDER BY day').bind(u.id, cid).all();
    const past = [];
    for (let s of results) {
      if (!s.done && now >= s.dl + CFG.grace) s = await close(db, load, c, await getSit(s.day), now);
      past.push([s.day, summary(s, s.qs.split(',').length)]);
    }
    const V = new Set((await db.prepare('SELECT day FROM dep_void WHERE uid = ? AND cid = ?').bind(u.id, cid).all()).results.map(r => r.day));
    const t = past.find(x => x[0] === day), took = new Set(past.map(x => x[0])), rsd = new Map(RS.map(r => [r.day, r.at]));
    const missed = [];
    if (c.st === 'on' && c.od) for (let d = 1; d < Math.min(day, days + 1); d++) if (!took.has(d) && !V.has(d)) missed.push([d, rsd.get(d) || null]);
    const py = await db.prepare('SELECT st, why, ts FROM dep_pay WHERE uid = ? AND cid = ?').bind(u.id, cid).first();
    const rf = await db.prepare('SELECT amt, at FROM dep_ref WHERE uid = ? AND cid = ?').bind(u.id, cid).first();
    return json({fin: ended(c, now) ? 1 : 0, ref: rf ? {amt: rf.amt, at: rf.at} : null, pay: py ? {st: py.st, why: py.why || '', ts: py.ts} : null, until: c.st === 'wait' ? c.ts + HOLD : null, rs: {used: RS.length, max: CFG.rs, today: RS.filter(r => r.at === tstr && !took.has(r.day)).map(r => r.day), missed},
st: c.st, od: c.od, days, day: open ? day : null, mins: CFG.mins,
      today: open ? (t ? (t[1] ? {done: 1, r: t[1]} : {done: 0}) : V.has(day) ? {done: null, noqs: 1} : {done: null, ends: dayEnd(c.od, day)}) : null,
      att: past.filter(x => x[1] && x[1].cnt).length, past, void: [...V].sort((a, b) => a - b),
      goal: goal(days - V.size, past.filter(x => x[1] && x[1].cnt).length, past.filter(x => x[1] && x[1].pass).length)});
  }
  if (path === 'review') {
    const d = parseInt(url.searchParams.get('day'), 10) || day;
    let s = await getSit(d);
    if (!s) return json({error: 'nosit'}, 404);
    if (!s.done) { if (now < s.dl + CFG.grace) return json({error: 'running'}, 403); s = await close(db, load, c, s, now); }
    const Q = sitQs(s);
    const {results} = await db.prepare('SELECT qid, pick, ok FROM dep_ans WHERE uid = ? AND cid = ? AND day = ?').bind(u.id, cid, d).all();
    const A = new Map(results.map(r => [r.qid, r])), ids = s.qs.split(',').filter(id => Q.has(id));
    return json({day: d, r: summary(s, ids.length), qs: ids.map(id => { const q = Q.get(id), a = A.get(id);
      return {id, q: q.q, o: q.o, a: q.a, e: q.e || '', t: q.t, pick: a ? a.pick : -1}; })});
  }
  if (path === 'rs') {
    const d = body.day, at = String(body.at || '');
    if (c.st !== 'on' || !c.od) return json({error: 'off'}, 403);
    if (!Number.isInteger(d) || d < 1 || d > days || d >= day || !/^\d{4}-\d{2}-\d{2}$/.test(at)) return json({error: 'bad'}, 400);
    if (await getSit(d)) return json({error: 'took'}, 409);
    if (RS.some(r => r.day === d)) return json({error: 'set'}, 409);
    if (RS.length >= CFG.rs) return json({error: 'max'}, 409);
    const an = LC.dnum(at);
    if (!(an >= tn && an <= tn + CFG.rsAhead && an <= lastOk) || LC.dstr(an) !== at) return json({error: 'date'}, 400);
    if (RS.some(r => r.at === at)) return json({error: 'busy'}, 409);
    const r = await db.prepare('INSERT OR IGNORE INTO dep_rs(uid, cid, day, at, ts) VALUES(?,?,?,?,?)').bind(u.id, cid, d, at, now).run();
    if (!r.meta || !r.meta.changes) return json({error: 'busy'}, 409);
    return json({ok: true, day: d, at, left: CFG.rs - RS.length - 1});
  }
  /* কোন দিনের পরীক্ষা: আজকের নিজেরটা, নয়তো আজ যার নতুন তারিখ */
  const td = Number.isInteger(body.day) ? body.day : day;
  const moved = td !== day && RS.some(r => r.day === td && r.at === tstr);
  /* শুরু হওয়া বসা (ঘড়ি চলছে) রাত ১২টা পেরোলেও শেষ করা যায়: দিনের শর্ত শুধু নতুন start-এ */
  const running = path !== 'start' && Number.isInteger(body.day) && c.st === 'on' ? await getSit(td) : null;
  const goOn = !!(running && !running.done && now <= running.dl + CFG.grace + CFG.late);
  if (!goOn && (td === day ? !open : !(moved && c.st === 'on' && tn <= lastOk))) {
    if (td !== day) return json({error: 'notday'}, 403);
    return json({error: c.st === 'on' ? (day < 1 ? 'soon' : 'over') : 'off'}, 403);
  }
  const sit = await getSit(td);

  if (path === 'start') {
    let s = sit;
    if (!s) {
      const Q = await secretQs(db, load, c, td); // গ-৫গ-২: খোলা + গোপন মিশিয়ে, crypto-বাছাই
      if (!Q.length) { // প্রশ্ন নেই: বসা নয়; দিনটা হাজিরা আর ৫০%-এর হিসাব থেকে বাদ (dep_void)
        await db.prepare('INSERT OR IGNORE INTO dep_void(uid, cid, day, ts) VALUES(?,?,?,?)').bind(u.id, cid, td, now).run();
        return json({error: 'noqs'}, 404);
      }
      const qs = seeded(Q.map(q => q.id), u.id + ':' + cid + ':' + td).join(',');
      const qd = JSON.stringify(Q.map(q => [q.id, q.q, q.o, q.a, q.e || '', q.t]));
      const r = await db.prepare('INSERT OR IGNORE INTO dep_sit(uid, cid, day, ts, dl, qs, sw, qd) VALUES(?,?,?,?,?,?,0,?)')
        .bind(u.id, cid, td, now, now + CFG.mins * 60e3, qs, qd).run();
      s = await getSit(td); // দুই ফোনে একসঙ্গে শুরু হলে আগে লেখাটাই
      if (!r.meta || !r.meta.changes) { /* অন্যটা আগে লিখেছে */ }
    }
    if (s.done || now >= s.dl + CFG.grace) return json({error: 'done'}, 403);
    const Q = sitQs(s), ids = s.qs.split(',').filter(id => Q.has(id));
    const {results} = await db.prepare('SELECT qid, pick FROM dep_ans WHERE uid = ? AND cid = ? AND day = ?').bind(u.id, cid, td).all();
    return json({day: td, left: s.dl - now, mins: CFG.mins, early: Math.max(0, s.ts + CFG.mins * 60e3 / 3 - now),
      qs: ids.map(id => ({id, q: Q.get(id).q, o: Q.get(id).o})), done: results.map(r => [r.qid, r.pick])});
  }
  if (!sit) return json({error: 'nosit'}, 403);
  if (path === 'sw') {
    if (!sit.done) await db.prepare('UPDATE dep_sit SET sw = sw + 1 WHERE uid = ? AND cid = ? AND day = ? AND done IS NULL').bind(u.id, cid, td).run();
    return json({ok: true});
  }
  if (path === 'ans') {
    if (sit.done) return json({error: 'done'}, 403);
    if (now > sit.dl + CFG.grace + CFG.late) return json({error: 'late'}, 403);
    const qid = String(body.qid || ''), pick = body.pick, ids = sit.qs.split(',');
    if (!QID.test(qid) || !ids.includes(qid) || !Number.isInteger(pick)) return json({error: 'bad'}, 400);
    const q = sitQs(sit).get(qid);
    if (!q || pick < 0 || pick >= q.o.length) return json({error: 'bad'}, 400);
    await db.prepare('INSERT OR IGNORE INTO dep_ans(uid, cid, day, qid, pick, ok, ts, late) VALUES(?,?,?,?,?,?,?,?)')
      .bind(u.id, cid, td, qid, pick, pick === q.a ? 1 : 0, now, now > sit.dl + CFG.grace ? 1 : 0).run();
    return json({ok: true});
  }
  if (path === 'done') {
    if (sit.done) return json({ok: true, r: summary(sit, sit.qs.split(',').length)});
    const need = sit.ts + CFG.mins * 60e3 / 3 - now;
    if (need > 0 && body.sure !== true) return json({warn: 'early', need}, 409);
    const s = await close(db, load, c, sit, now);
    return json({ok: true, r: summary(s, s.qs.split(',').length)});
  }
  return json({error: 'not found'}, 404);
}

export async function onRequest({request, env}) {
  const load = async p => { const r = await env.ASSETS.fetch(new URL(p, request.url)); if (!r.ok) throw new Error('asset ' + p); return r.json(); };
  try { return await handle(request, env.DB, load, Date.now(), env); }
  catch (e) { return json({error: 'server'}, 500); }
}
