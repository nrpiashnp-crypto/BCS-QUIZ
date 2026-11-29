/* সাজানো কোর্সের ইঞ্জিন (কাজ ক-২): window.LC, Node-এ module.exports।
   ডেটা: courses/pool.json (tools/course_pool.py) — দলের বিষয়-ভার আর টপিক-ক্রম, টপিকে এক-করা প্রশ্নের গোনা।
   প্রশ্ন নিজে আসে টপিকের ফাইল থেকে (subject/data/t/<টপিক>/[bx]*.json), দরকারমতো; LC.topicList এক করে।
   এলোমেলো কিছু নেই: একই অবস্থা আর একই তারিখে একই কাজ।
   অবস্থা (st) ছোট রাখা, যাতে ফোনে আর পরে D1-এ (ক-৬) এক সারিতে ধরে:
     st.q[id] = [টপিকের ক্রম-নম্বর, ধাপ, পরের দিন (দিন-সংখ্যা)]
       ধাপ ০-৩ = ভুলের পালা (১/৩/৭/২১ দিন), ৯ = প্রথমবারেই ঠিক (২১ দিন পরে একবার), -১ = পাকা (আর আসে না)
     st.dn[i] = টপিক i-এর কটা নতুন দেখা হলো; st.lg[তারিখ] = [উত্তর, ঠিক]; st.pl = আজকের কাজ (একবার বানানো)। */
(function (root) {
  'use strict';
  var GAP = [1, 3, 7, 21], FIRST_OK = 21, MAX_OLD = 15, MAX_NEW = 45, CHUNK = 10;
  var DAYS = [30, 60, 90];

  /* তারিখ: 'YYYY-MM-DD' ⇄ দিন-সংখ্যা (১৯৭০ থেকে, UTC ধরে; ঢাকার তারিখ পাতা দেয়)। */
  function dnum(s) { var p = s.split('-'); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
  function dstr(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function today(now) { // ঢাকা = UTC+৬
    return dstr(Math.floor(((now == null ? Date.now() : now) + 6 * 36e5) / 864e5));
  }

  /* ---------- কোর্স বানানো ---------- */
  /* opt: {g, subj: [বিষয়…] বা null (সব), days: ৩০/৬০/৯০, start: 'YYYY-MM-DD', per (ঐচ্ছিক)}
     ফল: নতুন অবস্থা; st.al = [[টপিক, কটা]] (জরুরির ক্রমে), st.tot = মোট, st.per = দিনে নতুন, st.drop = বাদ পড়া। */
  function make(pool, opt) {
    var G = pool.groups[opt.g];
    if (!G) throw new Error('দল নেই: ' + opt.g);
    var days = +opt.days || 60;
    var want = opt.subj && opt.subj.length ? opt.subj : null;
    var subj = G.subj.filter(function (s) { return !want || want.indexOf(s[0]) >= 0; });
    if (!subj.length) throw new Error('বিষয় নেই');
    var have = {}, list = {};
    subj.forEach(function (s) { have[s[0]] = 0; list[s[0]] = []; });
    G.t.forEach(function (x) {
      var T = pool.topics[x[0]];
      if (T && list[T[1]] && T[2] > 0) { list[T[1]].push(x[0]); have[T[1]] += T[2]; }
    });
    var all = 0; subj.forEach(function (s) { all += have[s[0]]; });
    var per = opt.per ? Math.max(1, Math.min(MAX_NEW, +opt.per)) : Math.min(MAX_NEW, Math.max(1, Math.ceil(all / days)));
    var cap = Math.min(all, per * days);
    /* বিষয়ের ভাগ: ভার ধরে, যে বিষয়ে প্রশ্ন কম তার বাকিটা অন্যদের (জল ভরার মতো) */
    var share = {}, left = cap, open = subj.filter(function (s) { return have[s[0]] > 0; }), k;
    subj.forEach(function (s) { share[s[0]] = 0; });
    for (k = 0; k < 20 && left > 0 && open.length; k++) {
      var W = 0; open.forEach(function (s) { W += s[2] || 1; });
      var given = 0;
      open.forEach(function (s) {
        var x = Math.min(have[s[0]] - share[s[0]], Math.floor(left * (s[2] || 1) / W));
        share[s[0]] += x; given += x;
      });
      left -= given;
      open = open.filter(function (s) { return share[s[0]] < have[s[0]]; });
      if (!given) { // গোলের বাকি: ভারী বিষয় আগে, একটা একটা করে
        for (var j = 0; j < open.length && left > 0; j++) { share[open[j][0]]++; left--; }
        open = open.filter(function (s) { return share[s[0]] < have[s[0]]; });
      }
    }
    /* টপিক ধরে ভাগ: বিষয়ের ভেতরে জরুরির ক্রমে, শেষ টপিক আংশিক */
    var al = [], drop = [];
    subj.forEach(function (s) {
      var r = share[s[0]];
      list[s[0]].forEach(function (t) {
        var n = pool.topics[t][2], x = Math.min(n, r);
        if (x > 0) { al.push([t, x]); r -= x; }
        if (x < n) drop.push([t, n - x]);
      });
    });
    var order = {}; G.t.forEach(function (x, i) { order[x[0]] = i; });
    al.sort(function (a, b) { return order[a[0]] - order[b[0]]; });
    var tot = 0; al.forEach(function (a) { tot += a[1]; });
    var start = opt.start || today();
    return {
      id: opt.id || (opt.g + '-' + start.replace(/-/g, '') + '-' + days),
      g: opt.g, v: pool.v, subj: subj.map(function (s) { return s[0]; }), days: days, start: start,
      per: per, tot: tot, all: all, al: al, drop: drop,
      sj: al.map(function (a) { return pool.topics[a[0]][1]; }),
      dn: al.map(function () { return 0; }), q: {}, lg: {}, pl: null
    };
  }

  /* বানানোর আগে দেখানোর লেখা: দিনে কত, শেষ কবে, কটা বাদ। */
  function preview(pool, opt) {
    var st = make(pool, opt);
    return { per: st.per, tot: st.tot, all: st.all, end: endDate(st, st.start), dropped: st.all - st.tot, days: st.days };
  }

  /* ---------- টপিকের প্রশ্ন এক করা (course_pool.py আর test_pool.mjs-এর একই নিয়ম) ---------- */
  /* files: [[নাম, প্রশ্নের তালিকা]…]; ফল: [{id, q, o, a, e, n}] — n = একই প্রশ্ন কতবার এসেছে। */
  function topicList(files, norm) {
    var seen = {}, keys = [];
    files.filter(function (f) { return /^[bx]\d+(\.json)?$/.test(f[0]); })
      .sort(function (a, b) { return a[0].localeCompare(b[0], 'en', { numeric: true }); })
      .forEach(function (f) {
        (f[1] || []).forEach(function (q) {
          if (!q || !q.id || !q.q) return;
          var o = q.o || [], key = norm(q.q + ' ' + o.map(String).join(' '));
          if (key.length < 3) return;
          var a = (typeof q.a === 'number' && q.a % 1 === 0 && q.a >= 0 && q.a < o.length) ? String(o[q.a]) : '?';
          var r = seen[key];
          if (!r) { r = seen[key] = { q: q, a: {}, n: 0 }; keys.push(key); }
          r.a[a] = 1; r.n++;
        });
      });
    var out = [];
    keys.forEach(function (k) {
      var r = seen[k], as = Object.keys(r.a);
      if (as.length === 1 && as[0] !== '?') out.push({ id: r.q.id, q: r.q.q, o: r.q.o, a: r.q.a, e: r.q.e, n: r.n });
    });
    return out;
  }

  /* রুটিনের আগাম ছবি (কাজ ক-৩): প্রথম n দিনে নতুন কোন টপিক থেকে কটা, ধরে নিয়ে প্রতিদিনের কাজ শেষ হয়।
     অবস্থা বদলায় না। ফল: [[দিন (১ থেকে), [[টপিক, কটা]…]]…]; পুরোনোর পালা এখানে নেই (উত্তরের ওপর নির্ভর করে)। */
  function routine(st, n) {
    var cp = { al: st.al, sj: st.sj, subj: st.subj, per: st.per, dn: st.dn.slice() }, out = [], d, P;
    for (d = 1; d <= n; d++) {
      P = newPlan(cp);
      if (!P.length) break;
      out.push([d, P.map(function (x) { cp.dn[x[0]] += x[1]; return [st.al[x[0]][0], x[1]]; })]);
    }
    return out;
  }

  /* ---------- আজকের কাজ ---------- */
  /* পালা-আসা পুরোনো: ভুলের পালা আগে (ধাপ ছোট আগে), তারপর পুরোনো তারিখ, তারপর id। সর্বোচ্চ ১৫। */
  function dueOld(st, d) {
    var out = [], id, x;
    for (id in st.q) { x = st.q[id]; if (x[1] >= 0 && x[2] <= d) out.push(id); }
    out.sort(function (a, b) {
      var A = st.q[a], B = st.q[b], wa = A[1] === 9 ? 1 : 0, wb = B[1] === 9 ? 1 : 0;
      return wa - wb || A[2] - B[2] || A[1] - B[1] || (a < b ? -1 : a > b ? 1 : 0);
    });
    return out;
  }

  /* আজ নতুন কোন টপিক থেকে কটা: যে বিষয় সবচেয়ে পিছিয়ে, সেগুলোর ২-৩টা মিশিয়ে। ফল [[টপিক-নম্বর, কটা]] */
  function newPlan(st) {
    var cap = {}, done = {}, i, s;
    st.al.forEach(function (a, i) { s = st.sj[i]; cap[s] = (cap[s] || 0) + a[1]; done[s] = (done[s] || 0) + st.dn[i]; });
    var subs = st.subj.filter(function (s) { return cap[s] > done[s]; });
    subs.sort(function (a, b) { return done[a] / cap[a] - done[b] / cap[b] || st.subj.indexOf(a) - st.subj.indexOf(b); });
    var nS = Math.min(subs.length, st.per >= 36 ? 3 : 2), pick = subs.slice(0, nS);
    var C = 0; pick.forEach(function (s) { C += cap[s]; });
    var q = {}, got = 0, rest = st.per;
    pick.forEach(function (s) { q[s] = Math.min(cap[s] - done[s], Math.floor(st.per * cap[s] / C)); got += q[s]; });
    rest -= got;
    for (i = 0; rest > 0 && i < 50; i++) { // গোলের বাকি আর ফুরোনো বিষয়ের জায়গা: যার বাকি আছে তাকে
      var any = false;
      for (var j = 0; j < subs.length && rest > 0; j++) {
        s = subs[j];
        if ((q[s] || 0) < cap[s] - done[s]) { q[s] = (q[s] || 0) + 1; rest--; any = true; }
      }
      if (!any) break;
    }
    var out = [];
    st.subj.forEach(function (s) {
      var n = q[s] || 0;
      for (var t = 0; t < st.al.length && n > 0; t++) {
        if (st.sj[t] !== s) continue;
        var x = Math.min(n, st.al[t][1] - st.dn[t]);
        if (x > 0) { out.push([t, x]); n -= x; }
      }
    });
    return out;
  }

  /* আজকের জন্য কোন টপিকের ফাইল লাগবে (পাতা আগে এগুলো নামাবে)। */
  function need(st, date) {
    var d = dnum(date), T = {};
    if (st.pl && st.pl.d === date) st.pl.it.forEach(function (x) { T[x[1]] = 1; });
    else {
      newPlan(st).forEach(function (x) { T[x[0]] = 1; });
      dueOld(st, d).slice(0, MAX_OLD).forEach(function (id) { T[st.q[id][0]] = 1; });
    }
    return Object.keys(T).map(function (i) { return st.al[+i][0]; });
  }

  /* আজকের কাজ বানানো (সেদিনের জন্য একবারই; আবার খুললে একই তালিকা)।
     lists(টপিক) → topicList-এর ফল। ফল: st.pl = {d, it: [[id, টপিক-নম্বর, নতুন?১:০]…], ch: খণ্ডের সীমা} */
  function plan(st, date, lists) {
    if (st.pl && st.pl.d === date) return st.pl;
    var d = dnum(date), news = [], olds = [];
    newPlan(st).forEach(function (x) {
      var L = lists(st.al[x[0]][0]) || [], n = x[1];
      for (var i = 0; i < L.length && n > 0; i++) if (!st.q[L[i].id]) { news.push([L[i].id, x[0], 1]); n--; }
      if (n > 0) st.al[x[0]][1] = st.dn[x[0]] + (x[1] - n) ; // ফাইলে কম পাওয়া গেল (নতুন সংস্করণ): টপিক এখানেই শেষ
    });
    dueOld(st, d).slice(0, MAX_OLD).forEach(function (id) { olds.push([id, st.q[id][0], 0]); });
    st.tot = 0; st.al.forEach(function (a) { st.tot += a[1]; });
    /* খণ্ড: প্রতি ১০টিতে ৭-৮টি নতুন (একই টপিক পাশাপাশি) + ২-৩টি পুরোনো (অন্য টপিকের হলে ভালো) */
    var K = Math.max(1, Math.ceil((news.length + olds.length) / CHUNK)), it = [], ch = [];
    var per = [], i, c;
    for (c = 0; c < K; c++) per.push(news.slice(Math.floor(c * news.length / K), Math.floor((c + 1) * news.length / K)));
    var bag = olds.slice(), oc = [];
    for (c = 0; c < K; c++) oc.push([]);
    for (i = 0; i < olds.length; i++) {
      c = i % K;
      var main = per[c].length ? per[c][0][1] : -1, j = 0;
      while (j < bag.length - 1 && bag[j][1] === main) j++;
      oc[c].push(bag.splice(j, 1)[0]);
    }
    for (c = 0; c < K; c++) {
      var N = per[c], O = oc[c], L = N.length + O.length, step = O.length ? Math.floor(L / (O.length + 1)) : 0, ni = 0, oi = 0;
      for (i = 0; i < L; i++) {
        if (oi < O.length && (ni >= N.length || (i + 1) % (step + 1) === 0)) it.push(O[oi++]);
        else it.push(N[ni++]);
      }
      ch.push(it.length);
    }
    st.pl = { d: date, it: it, ch: ch, k: 0 };
    return st.pl;
  }

  /* ---------- উত্তর ---------- */
  /* ok: ঠিক কি না; guess: "আন্দাজে ঠিক" চাপা (ভুলের মতো ফেরে)। একই দিনে একই প্রশ্ন আবার গোনা নয়। */
  function answer(st, id, ok, date, guess) {
    var d = dnum(date), pl = st.pl, x = st.q[id], item = null, i;
    if (pl && pl.d === date) for (i = 0; i < pl.it.length; i++) if (pl.it[i][0] === id) { item = pl.it[i]; break; }
    if (!item) return null;
    if (item[3]) { // আগেই উত্তর দেওয়া: শুধু "আন্দাজে ঠিক" চলে, তাতে ভুলের পালায়
      if (guess && item[3] === 1 && x) { x[1] = 0; x[2] = d + GAP[0]; item[3] = 2; if (st.lg[date]) st.lg[date][1]--; }
      return x;
    }
    var good = ok && !guess;
    if (item[2]) { // নতুন
      st.dn[item[1]]++;
      x = st.q[id] = good ? [item[1], 9, d + FIRST_OK] : [item[1], 0, d + GAP[0]];
    } else if (x) {
      if (!good) { x[1] = 0; x[2] = d + GAP[0]; }
      else if (x[1] === 9 || x[1] >= GAP.length - 1) { x[1] = -1; x[2] = 0; }
      else { x[1]++; x[2] = d + GAP[x[1]]; }
    }
    item[3] = good ? 1 : 2;
    pl.k = Math.max(pl.k, i + 1);
    var g = st.lg[date] || (st.lg[date] = [0, 0]);
    g[0]++; if (good) g[1]++;
    return x;
  }

  /* ---------- তারিখ আর অগ্রগতি ---------- */
  function seenNew(st) { var n = 0; st.dn.forEach(function (x) { n += x; }); return n; }
  /* শেষের তারিখ শুধু নতুনের হারে। আজকের নতুন শেষ না হলে আজও গোনা; দিন বাদ গেলে আপনিই পিছায়। */
  function endDate(st, date) {
    var left = st.tot - seenNew(st);
    if (left <= 0) return date;
    var d = dnum(date), todayDone = st.pl && st.pl.d === date && st.pl.it.every(function (x) { return !x[2] || x[3]; });
    return dstr(d + (todayDone ? 1 : 0) + Math.ceil(left / st.per) - 1);
  }
  function progress(st, date) {
    var seen = seenNew(st), mastered = 0, id, sub = {}, s;
    st.subj.forEach(function (s) { sub[s] = [s, 0, 0, 0, 0]; }); // বিষয়, দেখা, মোট, ঠিক(এখন পাকা/পথে), ভুলের পালায়
    st.al.forEach(function (a, i) { s = sub[st.sj[i]]; s[1] += st.dn[i]; s[2] += a[1]; });
    for (id in st.q) {
      var x = st.q[id]; s = sub[st.sj[x[0]]];
      if (x[1] === -1) mastered++;
      if (s) { if (x[1] === -1 || x[1] === 9) s[3]++; else s[4]++; }
    }
    var d = dnum(date || today()), wk = [], i;
    for (i = 6; i >= 0; i--) { var k = dstr(d - i), g = st.lg[k] || [0, 0]; wk.push([k, g[0], g[1]]); }
    return {
      seen: seen, tot: st.tot, pct: st.tot ? Math.floor(seen * 100 / st.tot) : 0, mastered: mastered,
      subj: st.subj.map(function (s) { return sub[s]; }), week: wk, end: endDate(st, dstr(d)),
      due: dueOld(st, d).length
    };
  }

  var LC = {
    make: make, preview: preview, topicList: topicList, need: need, plan: plan, answer: answer,
    progress: progress, routine: routine, endDate: endDate, dueOld: dueOld, today: today, dnum: dnum, dstr: dstr,
    GAP: GAP, FIRST_OK: FIRST_OK, MAX_OLD: MAX_OLD, MAX_NEW: MAX_NEW, DAYS: DAYS
  };
  if (typeof module === 'object' && module.exports) module.exports = LC;
  else root.LC = LC;
})(this);
