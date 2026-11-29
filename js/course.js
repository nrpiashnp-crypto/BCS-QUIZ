/* সাজানো কোর্সের ইঞ্জিন (কাজ ক-২): window.LC, Node-এ module.exports। পাতা নেই, শুধু হিসাব।
   ডেটা: courses/pool.json (tools/course_pool.py) — দলের টপিক-ক্রম, বিষয়ের ভার, টপিকে কটা প্রশ্ন।
   প্রশ্ন: সেদিনের টপিকের বিগত প্রশ্নের ফাইল (subject/data/t/<টপিক>/[bx]*.json, তালিকা subject/idx/<বিষয়>.json-এর
   sets-এ) দরকারমতো নামানো; লেখা ধরে এক করা (LQ.norm, course_pool.py-এর একই নিয়ম), n = কটা পরীক্ষায় এসেছে।
   এলোমেলো কিছু নেই: একই কোর্সে একই দিনে একই কাজ।

   কোর্স (localStorage-এ রাখার মতো ছোট বস্তু):
     {cv, id, g, v, subj, days, per, start, T:[[টপিক, বিষয়, নেওয়া]], cur:{টপিক: কটা নতুন নেওয়া},
      cards:{id: [টপিক, ধাপ, ফেরার দিন, চেষ্টা, ঠিক, পাকা]}, log:{দিন: [উত্তর, ঠিক]}, td}
   দিন = ঢাকার তারিখের দিন-সংখ্যা (১৯৭০-০১-০১ থেকে)। কোর্স নিজের টপিক-তালিকা রাখে, তাই pool.json বদলালেও
   পুরোনো কোর্স একই থাকে।
   ফিরে আসা: ভুল → ১, ৩, ৭, ২১ দিন পরে (ধাপ ০-৩); প্রথমবারেই ঠিক → ২১ দিন পরে (ধাপ ৩); ধাপ ৩-এ ঠিক = পাকা,
   আর ফেরে না; যেকোনো ধাপে ভুল → আবার ধাপ ০। "আন্দাজে ঠিক" = ঠিক গোনা হয়, কিন্তু ফেরে ভুলের মতো। */
(function (root) {
  'use strict';
  var CV = 1;
  var STEP = [1, 3, 7, 21];
  var MAX_OLD = 15;     // রোজ পুরোনো সর্বোচ্চ
  var MAX_NEW = 45;     // রোজ নতুন সর্বোচ্চ (পুরোনো মিলিয়ে দিনে ৫০-৬০)
  var CHUNK = 10;
  var DAY = 86400000, DHAKA = 6 * 3600000;

  function dayOf(t) { return Math.floor(((t == null ? Date.now() : +t) + DHAKA) / DAY); }
  function dateOf(d) { return new Date(d * DAY).toISOString().slice(0, 10); }
  function dayFrom(s) { return Math.floor(Date.parse(s + 'T00:00:00Z') / DAY); }

  function subjOf(pool, g) { return (pool.groups[g] || {}).subj || []; }

  /* জল-ভরা ভাগ: R-কে w-এর অনুপাতে ভাগ, কারও cap-এর বেশি নয়, উদ্বৃত্ত বাকিদের; ক্রম ধরে স্থির। */
  function fill(items, R) {
    items.forEach(function (x) { x.got = 0; });
    var left = R, guard = 0;
    while (left > 0 && guard++ < 1000) {
      var act = items.filter(function (x) { return x.got < x.cap; });
      if (!act.length) break;
      var W = 0; act.forEach(function (x) { W += x.w; });
      var gave = 0;
      act.forEach(function (x) { var k = Math.min(x.cap - x.got, Math.floor(left * x.w / W)); x.got += k; gave += k; });
      if (!gave) for (var i = 0; i < act.length && gave < left; i++) if (act[i].got < act[i].cap) { act[i].got++; gave++; }
      left -= gave;
    }
    return items;
  }

  /* বিষয়ের ভার ধরে টপিক মেশানো ক্রম নয় — টপিক থাকে বিষয়ের ভেতরে জোরের ক্রমে; মেশানো হয় রোজ (today)। */
  function plan(pool, o) {
    var G = pool.groups[o.g];
    if (!G) throw new Error('দল নেই: ' + o.g);
    var days = Math.max(1, o.days | 0 || 30);
    var want = o.subj && o.subj.length ? o.subj : G.subj.map(function (s) { return s[0]; });
    var keep = {}; want.forEach(function (s) { keep[s] = 1; });
    var all = G.t.filter(function (x) { return keep[pool.topics[x[0]][1]]; });
    var total = 0; all.forEach(function (x) { total += pool.topics[x[0]][2]; });
    var cap = days * MAX_NEW, take = Math.min(total, cap), T = [], dropT = 0;
    // ধরে না ধরলে: বিষয়ের ভারে ভাগ, বিষয়ের ভেতরে টপিকের জোরে ভাগ (জল-ভরা নিয়মে, কারও ঘরের বেশি নয়);
    // প্রতিটা টপিকে বেশি-আসা প্রশ্ন আগে আসে, তাই বাদ পড়ে কম জরুরিগুলো (কম আসা টপিক, কম বার আসা প্রশ্ন)।
    var bySub = {}, subs = [];
    all.forEach(function (x) {
      var s = pool.topics[x[0]][1];
      if (!bySub[s]) { bySub[s] = []; subs.push(s); }
      bySub[s].push({ t: x[0], s: s, w: Math.max(1, x[1]), cap: pool.topics[x[0]][2] });
    });
    var wOf = {}; G.subj.forEach(function (s) { wOf[s[0]] = s[2]; });
    var sItems = subs.map(function (s) {
      var c = 0; bySub[s].forEach(function (x) { c += x.cap; });
      return { s: s, w: Math.max(1, wOf[s] || 1), cap: c };
    });
    fill(sItems, take);
    sItems.forEach(function (si) { fill(bySub[si.s], si.got); });
    all.forEach(function (x) {
      var s = pool.topics[x[0]][1], it = bySub[s].filter(function (y) { return y.t === x[0]; })[0];
      if (it.got > 0) T.push([x[0], s, it.got]); else dropT++;
    });
    var dropQ = total - take;
    var per = Math.max(1, Math.ceil(take / days));
    var start = o.start != null ? o.start : dayOf(o.now);
    return {
      cv: CV, id: o.id || (o.g + '-' + start), g: o.g, v: pool.v, subj: want.slice(), days: days, per: per,
      start: start, end: start + Math.ceil(take / per) - 1, total: total, take: take, dropT: dropT, dropQ: dropQ,
      T: T, cur: {}, cards: {}, log: {}, td: null
    };
  }

  function taken(c, tid) { return c.cur[tid] || 0; }
  function newLeft(c) { var n = 0; c.T.forEach(function (x) { n += x[2] - taken(c, x[0]); }); return n; }

  /* আজকের নতুন: সবচেয়ে পিছিয়ে থাকা ২-৩টা বিষয় (নেওয়া/মোট সবচেয়ে কম), প্রতিটা থেকে ভাগ করে,
     বিষয়ের ভেতরে জোরের ক্রমে টপিক ধরে। ফল [[টপিক, কটা]]। */
  function newPlan(c, n) {
    var by = {}, order = [];
    c.T.forEach(function (x) {
      if (!by[x[1]]) { by[x[1]] = { s: x[1], tot: 0, got: 0, t: [] }; order.push(by[x[1]]); }
      by[x[1]].tot += x[2]; by[x[1]].got += taken(c, x[0]); by[x[1]].t.push(x);
    });
    var open = order.filter(function (b) { return b.got < b.tot; });
    open.sort(function (a, b) { return a.got / a.tot - b.got / b.tot || order.indexOf(a) - order.indexOf(b); });
    var k = Math.min(open.length, n >= 30 ? 3 : (n >= 12 ? 2 : 1)), out = [], left = n;
    for (var i = 0; i < k && left > 0; i++) {
      var b = open[i], share = i === k - 1 ? left : Math.ceil(left / (k - i));
      for (var j = 0; j < b.t.length && share > 0; j++) {
        var x = b.t[j], room = x[2] - taken(c, x[0]);
        if (room <= 0) continue;
        var m = Math.min(room, share);
        out.push([x[0], m]); share -= m; left -= m;
      }
    }
    // কোনো বিষয় আগেই ফুরোলে বাকিটা অন্য খোলা বিষয় থেকে
    for (i = k; i < open.length && left > 0; i++)
      open[i].t.forEach(function (x) {
        var room = x[2] - taken(c, x[0]), m = Math.min(room, left);
        if (m > 0) { out.push([x[0], m]); left -= m; }
      });
    return out;
  }

  /* আজকের পুরোনো: ফেরার দিন এসেছে এমন, ≤১৫; আগে ভুলগুলো (নিচের ধাপ), তারপর বেশি আগে ফেরার কথা ছিল। */
  function oldPlan(c, day) {
    var due = [];
    for (var id in c.cards) {
      var r = c.cards[id];
      if (!r[5] && r[2] <= day) due.push([id, r]);
    }
    due.sort(function (a, b) {
      return (a[1][1] === 3) - (b[1][1] === 3) || a[1][1] - b[1][1] || a[1][2] - b[1][2] || (a[0] < b[0] ? -1 : 1);
    });
    return due.slice(0, MAX_OLD).map(function (x) { return x[0]; });
  }

  /* ১০টির খণ্ড: নতুন ক্রম ধরে (একই টপিক পাশাপাশি), পুরোনো সমানভাবে ছড়ানো, নিজের টপিকের খণ্ড এড়িয়ে। */
  function chunks(newIds, oldIds, tidOf) {
    var tot = newIds.length + oldIds.length;
    if (!tot) return [];
    var nc = Math.ceil(tot / CHUNK), out = [], i, ni = 0;
    var oldPer = [];
    for (i = 0; i < nc; i++) oldPer.push(Math.floor(oldIds.length * (i + 1) / nc) - Math.floor(oldIds.length * i / nc));
    var pool = oldIds.slice();
    for (i = 0; i < nc; i++) {
      var last = i === nc - 1;
      var nw = Math.min(newIds.length - ni, last ? newIds.length : CHUNK - oldPer[i]);
      var no = last ? pool.length : Math.min(pool.length, CHUNK - nw);
      var ch = newIds.slice(ni, ni + nw); ni += nw;
      var here = {}; ch.forEach(function (id) { here[tidOf(id)] = 1; });
      var olds = [];
      for (var k = 0; k < no; k++) {
        var pick = 0;
        for (var j = 0; j < pool.length; j++) if (!here[tidOf(pool[j])]) { pick = j; break; }
        olds.push(pool.splice(pick, 1)[0]);
      }
      // পুরোনো মাঝে মাঝে: ৩, ৬, ৯-এর জায়গায়
      var mix = ch.slice();
      olds.forEach(function (id, q) { mix.splice(Math.min(mix.length, 2 + q * 3), 0, id); });
      out.push(mix);
    }
    return out;
  }

  /* আজকের কাজ। getTopic(tid) → Promise<[{id, n, ...}]> (loadTopic-এর ফল)। একদিনে একবার বানানো, তারপর রাখা। */
  function today(c, day, getTopic) {
    if (c.td && c.td.d === day) return Promise.resolve(c.td);
    var old = oldPlan(c, day);
    var n = Math.min(c.per, newLeft(c));
    var np = newPlan(c, n);
    return Promise.all(np.map(function (x) { return getTopic(x[0]); })).then(function (lists) {
      var ids = [], tid = {};
      np.forEach(function (x, i) {
        var got = 0;
        for (var j = 0; j < lists[i].length && got < x[1]; j++) {
          var q = lists[i][j];
          if (c.cards[q.id] || tid[q.id]) continue;
          ids.push(q.id); tid[q.id] = x[0]; got++;
        }
      });
      old.forEach(function (id) { tid[id] = c.cards[id][0]; });
      c.td = { d: day, nw: ids, old: old, tid: tid, ch: chunks(ids, old, function (id) { return tid[id]; }), a: {} };
      return c.td;
    });
  }

  /* উত্তর। ok = ঠিক কি না; guess = "আন্দাজে ঠিক" চাপা। একই প্রশ্নে আজ দ্বিতীয় উত্তর গোনা নয় (প্রথম ট্যাপে লক)। */
  function answer(c, id, ok, day, guess) {
    var td = c.td, tid = td && td.tid[id];
    if (td && td.d === day && td.a[id] != null) {
      if (guess && td.a[id] === 1) { var r0 = c.cards[id]; r0[1] = 0; r0[2] = day + STEP[0]; td.a[id] = 2; }
      return c.cards[id];
    }
    var r = c.cards[id];
    if (!r) {
      r = c.cards[id] = [tid, 0, day, 0, 0, 0];
      c.cur[tid] = (c.cur[tid] || 0) + 1;
      if (ok && !guess) { r[1] = 3; r[2] = day + STEP[3]; } else { r[1] = 0; r[2] = day + STEP[0]; }
    } else if (ok && !guess) {
      if (r[1] >= 3) r[5] = 1; else { r[1]++; r[2] = day + STEP[r[1]]; }
    } else { r[1] = 0; r[2] = day + STEP[0]; }
    r[3]++; if (ok) r[4]++;
    var L = c.log[day] || (c.log[day] = [0, 0]); L[0]++; if (ok) L[1]++;
    if (td && td.d === day) td.a[id] = ok ? (guess ? 2 : 1) : 0;
    return r;
  }

  /* শেষের তারিখ: শুধু নতুনের হারে (আজ শেষ হলে কাল থেকে)। দিন বাদ গেলে নিজে থেকেই পিছায়। */
  function endDay(c, day) {
    var left = newLeft(c);
    var doneToday = c.td && c.td.d === day && c.td.nw.every(function (id) { return c.td.a[id] != null; });
    if (!left) { var last = c.start; for (var d in c.log) last = Math.max(last, +d); return last; }
    return (doneToday ? day + 1 : day) + Math.ceil(left / c.per) - 1;
  }

  function progress(c, day) {
    var seen = 0, ripe = 0, by = {}, i;
    c.T.forEach(function (x) { var b = by[x[1]] || (by[x[1]] = [0, 0, 0, 0]); b[0] += x[2]; });
    for (var id in c.cards) {
      var r = c.cards[id], s = null;
      for (i = 0; i < c.T.length; i++) if (c.T[i][0] === r[0]) { s = c.T[i][1]; break; }
      seen++; if (r[5]) ripe++;
      if (s && by[s]) { by[s][1]++; by[s][2] += r[3]; by[s][3] += r[4]; }
    }
    var week = [];
    for (i = 6; i >= 0; i--) { var L = c.log[day - i]; week.push(L ? L[0] : 0); }
    return {
      seen: seen, take: c.take, pct: c.take ? Math.floor(seen * 100 / c.take) : 0, ripe: ripe,
      // বিষয়: [বিষয়, মোট, দেখা, ঠিকের হার %]
      subj: Object.keys(by).map(function (s) { var b = by[s]; return [s, b[0], b[1], b[2] ? Math.round(b[3] * 100 / b[2]) : null]; }),
      week: week, end: endDay(c, day)
    };
  }

  /* টপিকের বিগত প্রশ্ন নামানো আর এক করা। fetchJSON(path) → Promise<json>; norm = LQ.norm।
     ক্রম: বেশি পরীক্ষায় আসা আগে, তারপর ফাইলের ক্রম। দুই রকম উত্তরওয়ালা বাদ (course_pool.py-এর মতো)। */
  var idxCache = {};
  function loadTopic(tid, subj, fetchJSON, norm) {
    norm = norm || (root.LQ && root.LQ.norm);
    var ix = idxCache[subj] || (idxCache[subj] = fetchJSON('subject/idx/' + subj + '.json'));
    return ix.then(function (doc) {
      var t = (doc.t || []).filter(function (x) { return x.id === tid; })[0];
      var sets = t ? t.sets.map(function (s) { return s[0]; }).filter(function (s) { return /^[bx]\d/.test(s); }) : [];
      return Promise.all(sets.map(function (s) {
        return fetchJSON('subject/data/t/' + tid + '/' + s + '.json').catch(function () { return []; });
      }));
    }).then(function (files) {
      var seen = {}, list = [], pos = 0;
      files.forEach(function (f) {
        (f || []).forEach(function (q) {
          if (!q || !q.id || !q.q) return;
          var o = q.o || [], key = norm(q.q + ' ' + o.join(' '));
          if (key.length < 3) return;
          var ans = typeof q.a === 'number' && q.a >= 0 && q.a < o.length ? String(o[q.a]) : '?';
          var r = seen[key];
          if (!r) { r = seen[key] = { q: q, src: {}, ans: {}, p: pos++ }; list.push(r); }
          r.src[q.s || ''] = 1; r.ans[ans] = 1;
        });
      });
      return list.filter(function (r) { var a = Object.keys(r.ans); return a.length === 1 && a[0] !== '?'; })
        .map(function (r) { var x = {}; for (var k in r.q) x[k] = r.q[k]; x.n = Object.keys(r.src).length; x._p = r.p; return x; })
        .sort(function (a, b) { return b.n - a.n || a._p - b._p; });
    });
  }

  var LC = {
    CV: CV, STEP: STEP, MAX_OLD: MAX_OLD, MAX_NEW: MAX_NEW, CHUNK: CHUNK,
    dayOf: dayOf, dateOf: dateOf, dayFrom: dayFrom, subjOf: subjOf,
    plan: plan, newLeft: newLeft, newPlan: newPlan, oldPlan: oldPlan, chunks: chunks,
    today: today, answer: answer, endDay: endDay, progress: progress, loadTopic: loadTopic
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LC; else root.LC = LC;
})(typeof window !== 'undefined' ? window : this);
