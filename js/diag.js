/* অবস্থা-যাচাইয়ের ইঞ্জিন (কাজ ক-০): window.LD, Node-এ module.exports।
   ডেটা: courses/diag/<দল>.json (tools/diag_build.py)। এলোমেলো কিছু নেই: একই উত্তরে একই প্রশ্ন, একই ফল।
   দুই ধাপ: প্রথম ধাপে প্রতি বিষয়ের অর্ধেক (উপরে গোল) মাঝারি প্রশ্ন; দ্বিতীয় ধাপে প্রথম ধাপের ফল ধরে
   সে বিষয়ে সহজ (≤৪০% ঠিক) বা কঠিন (≥৬০% ঠিক) বা মাঝারি। স্তর: প্রশ্নের L, নয়তো qstat (n ≥ ২০) থেকে।
   উত্তর: সংখ্যা ০-৩ = বেছে নেওয়া বিকল্প, -1 = "জানি না"। */
(function (root) {
  'use strict';
  var MIN_N = 20;

  function level(r, qs) {
    if (r[3]) return r[3];
    var x = qs && qs[r[0]];
    if (!x || x[0] < MIN_N) return '';
    var p = x[1] / x[0];
    return p >= 0.7 ? 'e' : (p >= 0.4 ? 'm' : 'h');
  }

  /* মাপ N-এ প্রতি বিষয়ে কটা প্রশ্ন: seats-এর প্রথম N। */
  function counts(doc, N) {
    var c = {}, i, s;
    for (i = 0; i < N && i < doc.seats.length; i++) { s = doc.subj[doc.seats[i]][0]; c[s] = (c[s] || 0) + 1; }
    return c;
  }

  /* পছন্দের স্তর আগে, তারপর অজানা, তারপর বাকিরা; একই দলে ঝুড়ির ক্রম। */
  var PREF = { m: ['m', '', 'e', 'h'], e: ['e', 'm', '', 'h'], h: ['h', 'm', '', 'e'] };
  function pick(pool, want, n, used, qs) {
    var order = PREF[want], out = [], k, j, r;
    for (k = 0; k < order.length && out.length < n; k++)
      for (j = 0; j < pool.length && out.length < n; j++) {
        r = pool[j];
        if (!used[r[0]] && level(r, qs) === order[k]) { used[r[0]] = 1; out.push(r); }
      }
    return out;
  }

  /* আসনের ক্রমে মেশানো: বিষয়গুলো পালা করে আসে (seats-এর ক্রম)। */
  function mix(doc, N, lists) {
    var pos = {}, out = [], i, s, L;
    for (i = 0; i < N && i < doc.seats.length; i++) {
      s = doc.subj[doc.seats[i]][0]; L = lists[s] || [];
      pos[s] = pos[s] || 0;
      if (pos[s] < L.length) out.push({ s: s, r: L[pos[s]++] });
    }
    for (s in lists) while ((pos[s] || 0) < lists[s].length) out.push({ s: s, r: lists[s][pos[s] = (pos[s] || 0)] }), pos[s]++;
    return out;
  }

  function half(c) { return Math.ceil(c / 2); }

  /* প্রথম ধাপ: [{s, r}] */
  function stage1(doc, N, qs) {
    var c = counts(doc, N), used = {}, lists = {}, s;
    for (s in c) lists[s] = pick(doc.pool[s] || [], 'm', half(c[s]), used, qs);
    return mix(doc, N, lists).slice(0, total(c, half));
  }

  function total(c, f) { var t = 0, s; for (s in c) t += f(c[s]); return t; }

  function tally(items, ans) {
    var by = {}, i, it, a;
    for (i = 0; i < items.length; i++) {
      it = items[i]; a = ans[it.r[0]];
      by[it.s] = by[it.s] || { n: 0, ok: 0, skip: 0, pts: 0, max: 0 };
      by[it.s].n++;
      if (a === -1) by[it.s].skip++;
      if (a === it.r[6]) by[it.s].ok++;
    }
    return by;
  }

  /* দ্বিতীয় ধাপ: প্রথম ধাপের উত্তর ধরে। */
  function stage2(doc, N, qs, first, ans) {
    var c = counts(doc, N), used = {}, lists = {}, by = tally(first, ans), s, i, p, want;
    for (i = 0; i < first.length; i++) used[first[i].r[0]] = 1;
    for (s in c) {
      p = by[s] ? by[s].ok / by[s].n : 0.5;
      want = p >= 0.6 ? 'h' : (p <= 0.4 ? 'e' : 'm');
      lists[s] = pick(doc.pool[s] || [], want, c[s] - half(c[s]), used, qs);
    }
    return mix(doc, N, lists);
  }

  /* ফল: বিষয় ধরে ঠিক/মোট, স্তর-ভারে নম্বর (সহজ ১, মাঝারি/অজানা ২, কঠিন ৩), অবস্থা আর কতটা নিশ্চিত। */
  var W = { e: 1, m: 2, '': 2, h: 3 }, MIN_BAND = 5;
  function result(doc, items, ans, qs) {
    var by = {}, i, it, b, a, w, s, out = [], N = items.length;
    for (i = 0; i < items.length; i++) {
      it = items[i]; a = ans[it.r[0]]; w = W[level(it.r, qs)];
      b = by[it.s] = by[it.s] || { s: it.s, n: 0, ok: 0, skip: 0, pts: 0, max: 0, topics: {} };
      b.n++; b.max += w;
      if (a === -1) b.skip++;
      if (a === it.r[6]) { b.ok++; b.pts += w; } else b.topics[it.r[1]] = (b.topics[it.r[1]] || 0) + 1;
    }
    for (i = 0; i < doc.subj.length; i++) {
      s = doc.subj[i][0]; b = by[s];
      if (!b) continue;
      b.name = doc.subj[i][1];
      b.score = b.max ? Math.round(100 * b.pts / b.max) : 0;
      // ৫টার কম প্রশ্নে বিষয়ের লেবেল নয় (Fable, ৩০/১১): ১-২টা প্রশ্নে "এগিয়ে/আরও সময়" বলা সৎ নয়
      b.band = b.n < MIN_BAND ? '' : (b.score >= 70 ? 'strong' : (b.score >= 40 ? 'mid' : 'weak'));
      b.weakTopics = Object.keys(b.topics).sort(function (x, y) { return b.topics[y] - b.topics[x] || (x < y ? -1 : 1); });
      delete b.topics;
      out.push(b);
    }
    return { n: N, sure: sure(N), subj: out };
  }

  /* কতটা নিশ্চিত: ১৫-৫৯ মোটামুটি আন্দাজ, ৬০-১৪৯ ভালো আন্দাজ, ১৫০+ নির্ভরযোগ্য। */
  function sure(N) { return N >= 150 ? 'high' : (N >= 60 ? 'good' : 'rough'); }

  var LD = { level: level, counts: counts, stage1: stage1, stage2: stage2, result: result, sure: sure, MIN_N: MIN_N };
  if (typeof module === 'object' && module.exports) module.exports = LD; else root.LD = LD;
})(typeof window !== 'undefined' ? window : this);
