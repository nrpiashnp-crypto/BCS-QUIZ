/* রিভিশনের হিসাব (পর্দা ছাড়া)। ভুলের খাতা 'subj:w' = {<id>: প্রশ্ন + tp, wd, lv, nd, u (দাগানো বিকল্প), wn (কতবার ভুল)}।
   ভুল হলে পরের দিন (lv 0); রিভিশনে ঠিক হলে ৩ দিন পরে (lv 1), আবার ঠিক হলে ৭ দিন পরে (lv 2), তারপর খাতা থেকে বাদ
   ("শিখে ফেলেছেন" গোনা হয় 'subj:wl'-এ)। মাঝে ভুল হলে আবার ১ দিন। ফাঁক ১, ৩, ৭ দিন (PIASH ২৯/১১)।
   তারিখহীন পুরোনো ভুল (wd নেই) আজই রিভিশনে আসে।
   ব্রাউজারে window.LR; Node-এ module.exports (পরীক্ষা: node tools/redesign/test_rev.mjs)। */
(function (root) {
  'use strict';
  var W = 'subj:w', WL = 'subj:wl', GAP = [1, 3, 7], DAY = 864e5;
  var mem = {};
  var store = {
    get: function (k, d) { try { var s = root.localStorage ? root.localStorage.getItem(k) : mem[k]; return (s && JSON.parse(s)) || d; } catch (e) { return d; } },
    put: function (k, v) { try { var s = JSON.stringify(v); if (root.localStorage) root.localStorage.setItem(k, s); else mem[k] = s; } catch (e) {} }
  };
  function ymd(ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); }
  function addDays(s, n) { return ymd(parse(s) + n * DAY + 12 * 36e5); }
  function today(now) { return ymd(now == null ? Date.now() : now); }

  /* কবে রিভিশনে আসবে */
  function due(q, now) {
    if (q.nd) return q.nd;
    if (!q.wd) return today(now);
    return addDays(q.wd, GAP[Math.min(q.lv || 0, GAP.length - 1)]);
  }
  function isDue(q, now) { return due(q, now) <= today(now); }

  /* আজ কোনগুলো (tid দিলে শুধু সেই টপিক; pre দিলে বিষয়ের উপসর্গ, যেমন 'bda') */
  function todays(opt, now) {
    opt = opt || {};
    var B = store.get(W, {});
    return Object.keys(B).map(function (k) { return B[k]; }).filter(function (q) {
      if (opt.tid && q.tp !== opt.tid) return false;
      if (opt.pre && String(q.tp || '').split('-')[0] !== opt.pre) return false;
      return isDue(q, now);
    }).sort(function (a, b) { return due(a, now) < due(b, now) ? -1 : due(a, now) > due(b, now) ? 1 : 0; });
  }

  /* রিভিশনে একটা উত্তর */
  function review(q, good, now, pick) {
    var B = store.get(W, {}), x = B[q.id] || Object.assign({}, q), d = today(now);
    if (!good) { x.wn = (x.wn || 1) + 1; if (typeof pick === 'number') x.u = pick; x.lv = 0; x.wd = d; x.nd = addDays(d, GAP[0]); B[q.id] = x; store.put(W, B); return x; }
    var lv = (x.lv || 0) + 1;
    if (lv >= GAP.length) {
      delete B[q.id]; store.put(W, B);
      var L = store.get(WL, { n: 0 }); L.n = (L.n || 0) + 1; store.put(WL, L);
      return null;
    }
    x.lv = lv; x.wd = d; x.nd = addDays(d, GAP[lv]); B[q.id] = x; store.put(W, B);
    return x;
  }

  function counts(now) {
    var B = store.get(W, {}), ks = Object.keys(B), t = 0;
    ks.forEach(function (k) { if (isDue(B[k], now)) t++; });
    return { all: ks.length, today: t, learned: (store.get(WL, { n: 0 }).n) || 0 };
  }

  var LR = { GAP: GAP, due: due, isDue: isDue, todays: todays, review: review, counts: counts, addDays: addDays, today: today, store: store, _mem: mem };
  if (typeof module === 'object' && module.exports) module.exports = LR; else root.LR = LR;
  /* লগইন থাকলে ফোন আর সার্ভার মেলাতে js/sync.js একবার আনা (খ-৫খ); লগইন না থাকলে কিছুই নয় */
  try { if (root.document && root.localStorage && JSON.parse(root.localStorage.getItem('lb:u') || 'null') && !root.document.getElementById('ly-sync')) { var sy = root.document.createElement('script'); sy.id = 'ly-sync'; sy.src = '/js/sync.js?v=1'; sy.defer = true; root.document.head.appendChild(sy); } } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
