/* টপিকের ইঞ্জিন (পর্দা ছাড়া)। নতুন টপিকের পাতা (/topic/) আর বিষয়ের নতুন পাতা এটা ব্যবহার করে।
   সূচি: /subject/idx/<বিষয়>.json (tools/topic_index.py) — প্রতিটা টপিকে sets = [[সেট, প্রশ্নসংখ্যা], …],
   পড়ার ক্রমে (বিসিএস → অন্য পরীক্ষা → সম্ভাব্য)। প্রশ্ন: /subject/data/t/<টপিক>/<সেট>.json (বদলানো হয় না)।

   অগ্রগতি এই ফোনে 'subj:v2' = {v:2, mig:1, t:{<টপিক>:{
       ds:[শেষ হওয়া সেট], c:{all|b|x:[সেট, সেটের ভেতরে পরের প্রশ্নের ক্রম]}, ok, no, at,
       r:{src, at:[সেট,i], res:[1|0,…]} (চলতি ১০ প্রশ্নের রাউন্ড; পাতা আবার খুললে এখান থেকেই)}}}
   পুরোনো 'subj:v1' মোছা হয় না; প্রথমবার তার শেষ-করা সেটগুলো ds-এ তোলা হয় (mig)।
   ভুল প্রশ্ন আগের মতোই 'subj:w' = {<id>: প্রশ্ন + tp, সঙ্গে wd (ভুলের তারিখ YYYY-MM-DD) আর lv (রিভিশনের ধাপ, js/rev.js)}; সীমা ৪০০।
   ব্রাউজারে window.LT; Node-এ module.exports (পরীক্ষা: node tools/redesign/test_topic.mjs)। */
(function (root) {
  'use strict';
  var V2 = 'subj:v2', V1 = 'subj:v1', W = 'subj:w', WMAX = 400, ROUND = 10;
  var PRE = { ca: 'samprotik', sci: 'science', bn: 'bangla', eng: 'english', bda: 'bangladesh', intl: 'international',
    geo: 'geography', ict: 'ict', math: 'math', mental: 'mental', ethics: 'ethics', law: 'law', econ: 'economics' };

  var mem = {};
  var store = {
    get: function (k, d) {
      try { var s = root.localStorage ? root.localStorage.getItem(k) : mem[k]; return (s && JSON.parse(s)) || d; } catch (e) { return d; }
    },
    put: function (k, v) {
      try { var s = JSON.stringify(v); if (root.localStorage) root.localStorage.setItem(k, s); else mem[k] = s; } catch (e) {}
    }
  };

  function subjectOf(tid) { return PRE[String(tid || '').split('-')[0]] || null; }
  function today(now) { var d = new Date(now == null ? Date.now() : now); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function kindOf(set) { var k = set.charAt(0); return k === 'b' || k === 'x' || k === 'l' ? k : 'o'; }

  /* সূচির টপিক থেকে উৎস ধরে সেটের ক্রম: all = সব; b = শুধু বিসিএস; x = শুধু অন্য পরীক্ষা */
  function order(topic, src) {
    return topic.sets.filter(function (s) { return !src || src === 'all' || kindOf(s[0]) === src; });
  }

  function state() {
    var P = store.get(V2, null);
    if (!P || P.v !== 2) P = { v: 2, t: {} };
    if (!P.mig) { migrate(P); P.mig = 1; store.put(V2, P); }
    return P;
  }
  function tstate(P, tid) {
    var t = P.t[tid];
    if (!t) t = P.t[tid] = { ds: [], c: {}, ok: 0, no: 0 };
    t.ds = t.ds || []; t.c = t.c || {}; t.ok = t.ok || 0; t.no = t.no || 0;
    return t;
  }

  /* subj:v1 → subj:v2: শেষ-করা সেট ds-এ, তাদের ঠিক-ভুল ok/no-তে। দুই ধরনের চাবি:
     t[<টপিক>].s[<সেট>] আর t[<উপসর্গ>-all].s[<b|x|l|yYYYY-><ক্রম>] (/subject/data/sets/<বিষয়>.json-এর g ধরে)। */
  function migrate(P, setsFiles) {
    var V = store.get(V1, null); if (!V || !V.t) return 0;
    var n = 0;
    Object.keys(V.t).forEach(function (key) {
      var s = (V.t[key] || {}).s || {};
      Object.keys(s).forEach(function (set) {
        var tid = key, sid = set, m = /^(.+)-all$/.exec(key);
        if (m) {
          var g = setsFiles && setsFiles[m[1]], hit = g && resolveAll(m[1], g, set);
          if (!hit) { (P.pend = P.pend || {})[key + '|' + set] = s[set]; return; }
          tid = hit[0]; sid = hit[1];
        }
        n += addDone(P, tid, sid, s[set]);
      });
    });
    return n;
  }
  function addDone(P, tid, sid, rec) {
    var t = tstate(P, tid);
    if (t.ds.indexOf(sid) >= 0) return 0;
    t.ds.push(sid);
    if (rec && rec.length >= 2) { t.ok += rec[0] || 0; t.no += Math.max(0, (rec[1] || 0) - (rec[0] || 0)); }
    return 1;
  }
  /* '<উপসর্গ>-all' সেট-আইডি (যেমন b12, x3, y2026-4) → [টপিক, সেট] */
  function resolveAll(pre, file, set) {
    var m = /^([a-z])(\d+)$/.exec(set) || /^y(\d{4})-(\d+)$/.exec(set);
    if (!m) return null;
    var kind = m[1], k = +m[2], g = (file.g || []).filter(function (x) { return String(x.kind) === kind; })[0];
    var x = g && g.s[k - 1];
    return x ? [pre + '-' + x[0], x[1]] : null;
  }
  /* '-all' চাবির পুরোনো অগ্রগতি তুলতে বিষয়ের সেট-ফাইল লাগে; বিষয়ের পাতা খোলার সময় একবার ডাকা হয় */
  function migrateAll(pre, file) {
    var P = state(), pend = P.pend || {}, n = 0, files = {}; files[pre] = file;
    Object.keys(pend).forEach(function (k) {
      var p = k.split('|');
      if (p[0] !== pre + '-all') return;
      var hit = resolveAll(pre, file, p[1]);
      if (hit) n += addDone(P, hit[0], hit[1], pend[k]);
      delete pend[k];
    });
    if (!Object.keys(pend).length) delete P.pend;
    store.put(V2, P);
    return n;
  }

  /* কতটা হলো: শেষ সেটের প্রশ্ন + চলতি সেটগুলোর ভেতরে যতটা এগিয়েছে */
  function progress(topic, P) {
    P = P || state();
    var t = P.t[topic.id] || { ds: [], c: {}, ok: 0, no: 0 }, done = 0, part = {};
    topic.sets.forEach(function (s) { if ((t.ds || []).indexOf(s[0]) >= 0) done += s[1]; });
    Object.keys(t.c || {}).forEach(function (src) {
      var c = t.c[src]; if (!c || (t.ds || []).indexOf(c[0]) >= 0) return;
      part[c[0]] = Math.max(part[c[0]] || 0, c[1]);
    });
    Object.keys(part).forEach(function (k) { done += part[k]; });
    done = Math.min(done, topic.n);
    return { done: done, n: topic.n, ok: t.ok || 0, no: t.no || 0, bubbles: topic.n ? Math.min(10, Math.floor(done * 10 / topic.n)) : 0,
      started: done > 0 || !!(t.r) };
  }

  /* পরের রাউন্ডের জায়গা: কার্সর থেকে শুরু, শেষ-করা সেট বাদ। ফেরত [{s:সেট, i:শুরু, j:শেষ(না-ধরে)}], মোট ≤ size */
  function plan(topic, src, P, size) {
    P = P || state(); size = size || ROUND;
    var t = P.t[topic.id] || { ds: [], c: {} }, L = order(topic, src), cur = (t.c || {})[src || 'all'], out = [], need = size;
    var k = 0, at = 0;
    if (cur) { for (var z = 0; z < L.length; z++) if (L[z][0] === cur[0]) { k = z; at = cur[1]; break; } }
    for (; k < L.length && need > 0; k++, at = 0) {
      var s = L[k];
      if ((t.ds || []).indexOf(s[0]) >= 0 && !(cur && cur[0] === s[0])) continue;
      if (at >= s[1]) continue;
      var j = Math.min(s[1], at + need);
      out.push({ s: s[0], i: at, j: j });
      need -= j - at;
    }
    return out;
  }

  /* রাউন্ডের প্রশ্ন আনা: get(url) → Promise<json>। একই সেট একবারই আনা হয়। */
  function load(topic, segs, get) {
    var cache = {};
    return Promise.all(segs.map(function (g) {
      cache[g.s] = cache[g.s] || get('/subject/data/t/' + topic.id + '/' + g.s + '.json');
      return cache[g.s].then(function (L) {
        return L.slice(g.i, g.j).map(function (q, n) { return Object.assign({}, q, { _s: g.s, _i: g.i + n }); });
      });
    })).then(function (parts) { return [].concat.apply([], parts); });
  }

  /* রাউন্ড শুরু বা চলতিটা ফেরত */
  function round(topic, src) {
    src = src || 'all';
    var P = state(), t = tstate(P, topic.id);
    if (t.r && t.r.src === src && t.r.res.length < t.r.size) return t.r;
    var segs = plan(topic, src, P);
    if (!segs.length) return null;
    var size = segs.reduce(function (a, g) { return a + g.j - g.i; }, 0);
    t.r = { src: src, at: [segs[0].s, segs[0].i], size: size, res: [] };
    store.put(V2, P);
    return t.r;
  }
  /* চলতি রাউন্ডের জায়গাগুলো (রাউন্ডের শুরু থেকে size পর্যন্ত) */
  /* পুরোনো '-all' সেটের লিংক (খ-৯): টপিকের ওই সেটের প্রথম প্রশ্নে কার্সর বসানো, চলতি রাউন্ড বাদ।
     সেট এই উৎসের ক্রমে না থাকলে null (পাতা তখন উৎস 'all' দিয়ে ডাকে)। অগ্রগতি (ds, ok, no) মোছে না। */
  function seek(topic, src, set) {
    src = src || 'all';
    if (!order(topic, src).some(function (s) { return s[0] === set; })) return null;
    var P = state(), t = tstate(P, topic.id);
    t.c[src] = [set, 0]; delete t.r;
    store.put(V2, P);
    return t.c[src];
  }
  function roundSegs(topic, r, P) {
    P = P || state();
    var t = tstate(P, topic.id), save = t.c[r.src];
    t.c[r.src] = r.at;
    var segs = plan(topic, r.src, P, r.size);
    t.c[r.src] = save;
    return segs;
  }

  /* একটা উত্তর: q = প্রশ্ন (_s, _i সহ), good = ঠিক কি না। কার্সর এক ঘর এগোয়, সেট শেষ হলে ds-এ যায়। */
  function answer(topic, q, good, now) {
    var P = state(), t = tstate(P, topic.id), r = t.r, src = (r && r.src) || 'all';
    if (good) t.ok++; else t.no++;
    var n = (topic.sets.filter(function (s) { return s[0] === q._s; })[0] || [0, 0])[1];
    var nx = q._i + 1;
    if (nx >= n) { if (t.ds.indexOf(q._s) < 0) t.ds.push(q._s); t.c[src] = nextStart(topic, src, q._s, t); }
    else t.c[src] = [q._s, nx];
    if (r) { r.res.push(good ? 1 : 0); if (r.res.length >= r.size) t.last = r, delete t.r; }
    t.at = now == null ? Date.now() : now;
    store.put(V2, P);
    if (!good) markWrong(q, topic.id, now);
    return t;
  }
  function nextStart(topic, src, after, t) {
    var L = order(topic, src), k = -1;
    for (var z = 0; z < L.length; z++) if (L[z][0] === after) k = z;
    for (k++; k < L.length; k++) if (t.ds.indexOf(L[k][0]) < 0) return [L[k][0], 0];
    return null;
  }

  function markWrong(q, tid, now) {
    var B = store.get(W, {}), x = {}, old = B[q.id];
    Object.keys(q).forEach(function (k) { if (k.charAt(0) !== '_') x[k] = q[k]; });
    x.tp = tid; x.wd = today(now); x.lv = 0;
    /* ভুলের খাতার জন্য (খ-৫): u = দাগানো বিকল্প (পাতা q._u দিলে), wn = কতবার ভুল */
    if (typeof q._u === 'number') x.u = q._u;
    x.wn = (old ? (old.wn || 1) : 0) + 1;
    delete B[q.id]; B[q.id] = x;
    var ks = Object.keys(B);
    if (ks.length > WMAX) ks.slice(0, ks.length - WMAX).forEach(function (k) { delete B[k]; });
    store.put(W, B);
    return x;
  }
  function wrongs(tid) {
    var B = store.get(W, {});
    return Object.keys(B).map(function (k) { return B[k]; }).filter(function (q) { return !tid || q.tp === tid; });
  }

  var LT = { ROUND: ROUND, KEY: V2, subjectOf: subjectOf, order: order, state: state, migrate: migrate, migrateAll: migrateAll,
    resolveAll: resolveAll, progress: progress, plan: plan, load: load, round: round, seek: seek, roundSegs: roundSegs, answer: answer,
    markWrong: markWrong, wrongs: wrongs, today: today, store: store, _mem: mem };
  if (typeof module === 'object' && module.exports) module.exports = LT; else root.LT = LT;
  /* লগইন থাকলে ফোন আর সার্ভার মেলাতে js/sync.js একবার আনা (খ-৫খ); লগইন না থাকলে কিছুই নয় */
  try { if (root.document && root.localStorage && JSON.parse(root.localStorage.getItem('lb:u') || 'null') && !root.document.getElementById('ly-sync')) { var sy = root.document.createElement('script'); sy.id = 'ly-sync'; sy.src = '/js/sync.js?v=1'; sy.defer = true; root.document.head.appendChild(sy); } } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
