/* লগইন করা প্রার্থীর ফোন আর সার্ভার মেলানো (কাজ খ-৫খ)। লগইন না থাকলে ('lb:u' খালি) কিছুই করে না, সার্ভারে কিছু যায় না।
   js/topic.js আর js/rev.js লগইন থাকলে এটা একবার আনে। সার্ভার: /api/me/progress, /api/me/mistakes (functions/api/me/progress.js)।
   কী মেলে: 'subj:v2'.t (টপিক ধরে অগ্রগতি) আর 'subj:w' (ভুলের খাতা)। দুই দিকের নতুনটা থাকে; কিছু মোছা হয় না:
   খাতা থেকে বাদ যাওয়া ভুল সার্ভারে gone চিহ্নে থাকে আর অন্য ফোনেও বাদ যায়।
   ফোনে কোনটা বদলেছে, তা বোঝা হয় শেষ মেলানোর ছাপ (hash) দেখে: 'subj:sync' = {ph,pt,mh,mt,ms}
   (ph/mh = ছাপ, pt/mt = সার্ভারের সময়, ms = ভুলের খাতা শেষ কোন সময় পর্যন্ত আনা)।
   পাতা খোলার একটু পরে একবার মেলে, আর পাতা আড়ালে গেলে শুধু পাঠায়। সার্ভার থেকে কিছু এলে 'ly:sync' ঘটনা। ফোনে ভুলের খাতা ৪০০-র বেশি নয়। */
(function () {
  'use strict';
  if (window.LYS) return;
  var V2 = 'subj:v2', W = 'subj:w', S = 'subj:sync', WMAX = 400, CH = 200, BODY = 250000, busy = false;
  function get(k, d) { try { var s = localStorage.getItem(k); return (s && JSON.parse(s)) || d; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function hs(o) { return hash(JSON.stringify(o)); }
  function cnt(t) { return t ? (t.ok || 0) + (t.no || 0) : 0; }
  function on() { return !!get('lb:u', null); }
  function api(path, body, keep) {
    var o = { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
    if (body) { o.method = 'POST'; o.body = JSON.stringify(body); if (keep && o.body.length < 60000) o.keepalive = true; }
    return fetch('/api/me/' + path, o).then(function (r) {
      if (r.status === 401) { put('lb:u', null); throw new Error('login'); }
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  /* সারিগুলো ২০০টা বা ~২৫০ KB করে ভাগ */
  function chunks(rows) {
    var out = [], cur = [], size = 0;
    rows.forEach(function (r) { var n = JSON.stringify(r).length; if (cur.length && (cur.length >= CH || size + n > BODY)) { out.push(cur); cur = []; size = 0; } cur.push(r); size += n; });
    if (cur.length) out.push(cur);
    return out;
  }
  function send(path, rows, keep) {
    var parts = chunks(rows), i = 0;
    function next() { if (i >= parts.length) return Promise.resolve(); return api(path, { rows: parts[i++] }, keep).then(next); }
    return next();
  }
  function st() { var s = get(S, null) || {}; ['ph', 'pt', 'mh', 'mt'].forEach(function (k) { s[k] = s[k] || {}; }); s.ms = s.ms || 0; return s; }

  /* ফোনে বদলানো সারি (শেষ মেলানোর পরে) */
  function dirty(s) {
    var P = (get(V2, null) || {}).t || {}, Wb = get(W, {}), now = Date.now(), p = [], m = [];
    Object.keys(P).forEach(function (t) { if (hs(P[t]) !== s.ph[t]) p.push([t, now, P[t]]); });
    Object.keys(Wb).forEach(function (q) { if (hs(Wb[q]) !== s.mh[q]) m.push([q, now, 0, Wb[q]]); });
    Object.keys(s.mh).forEach(function (q) { if (!(q in Wb)) m.push([q, now, 1]); });
    return { p: p, m: m };
  }
  function mark(s, d) {
    d.p.forEach(function (r) { s.ph[r[0]] = hs(r[2]); s.pt[r[0]] = r[1]; });
    d.m.forEach(function (r) { if (r[2]) delete s.mh[r[0]]; else s.mh[r[0]] = hs(r[3]); s.mt[r[0]] = r[1]; });
  }
  function push(keep) {
    if (!on() || busy) return Promise.resolve();
    var s = st(), d = dirty(s);
    if (!d.p.length && !d.m.length) return Promise.resolve();
    busy = true;
    return send('progress', d.p, keep).then(function () { return send('mistakes', d.m, keep); })
      .then(function () { var s2 = st(); mark(s2, d); put(S, s2); }).catch(function () {}).then(function () { busy = false; });
  }
  /* সার্ভার থেকে আনা: ফোনে না-বদলানো সারিতে সার্ভারের নতুনটা বসে */
  function pull() {
    var s = st(), d = dirty(s), dp = {}, dm = {}, got = 0;
    d.p.forEach(function (r) { dp[r[0]] = 1; }); d.m.forEach(function (r) { dm[r[0]] = 1; });
    return api('progress').then(function (j) {
      var P = get(V2, null) || { v: 2, t: {} }; P.t = P.t || {};
      (j.rows || []).forEach(function (r) {
        var t = r[0], ts = r[1];
        if (ts <= (s.pt[t] || 0)) return;
        try {
          var sv = JSON.parse(r[2]);
          /* এই টপিক এই ফোনে আগে কখনো মেলেনি (যেমন নতুন ফোনে প্রথম লগইন): যেটায় বেশি প্রশ্ন হয়েছে সেটা থাকে */
          if (dp[t] && ((t in s.pt) || cnt(P.t[t]) >= cnt(sv))) return;
          P.t[t] = sv; s.ph[t] = hs(sv); s.pt[t] = ts; got++;
        } catch (e) {}
      });
      if (got) put(V2, P);
      return api('mistakes?since=' + s.ms);
    }).then(function (j) {
      var Wb = get(W, {}), n = Object.keys(Wb).length, g0 = got;
      (j.rows || []).forEach(function (r) {
        var q = r[0], ts = r[1];
        if (ts > s.ms) s.ms = ts;
        if (dm[q] || ts <= (s.mt[q] || 0)) return;
        if (r[2]) { if (q in Wb) { delete Wb[q]; n--; got++; } delete s.mh[q]; s.mt[q] = ts; return; }
        if (!(q in Wb) && n >= WMAX) return;
        try { if (!(q in Wb)) n++; Wb[q] = JSON.parse(r[3]); s.mh[q] = hs(Wb[q]); s.mt[q] = ts; got++; } catch (e) {}
      });
      if (got > g0) put(W, Wb);
      put(S, s);
      if (got) try { window.dispatchEvent(new CustomEvent('ly:sync', { detail: { n: got } })); } catch (e) {}
      return got;
    });
  }
  function sync() {
    if (!on() || busy) return Promise.resolve(0);
    busy = true;
    return pull().catch(function () { return 0; }).then(function (n) { busy = false; return push().then(function () { return n; }); });
  }
  window.LYS = { sync: sync, push: push, pull: pull, dirty: function () { return dirty(st()); } };
  if (!on()) return;
  setTimeout(sync, 1200);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') push(true); });
})();
