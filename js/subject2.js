/* বিষয়ের নতুন পাতা (/subject/v2/?s=<বিষয়>), কাজ ক-৭, নকশা FinalSubject।
   সূচি /subject/idx/<বিষয়>.json (টপিক, গণনা, hot) আর /subject/idx/chapters.json (অধ্যায়, খসড়া)।
   অগ্রগতি js/topic.js (LT) থেকে: টপিকের সারিতে বাবল, "যেখানে থেমেছিলেন" = এই বিষয়ের সবচেয়ে শেষে ছোঁয়া, অসম্পূর্ণ টপিক।
   প্রথমবার পুরোনো '-all' সেটের অগ্রগতি তুলতে LT.migrateAll(<উপসর্গ>, /subject/data/sets/<বিষয়>.json)।
   সাজানোর বাছাই এই ফোনে 'sj:sort' (0 = পিএসসি সিলেবাস, 1 = গুরুত্ব)।
   লেখা copy-final.md: S-01…S-04, S-06, S-07, S-16…S-23, N-02। */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var bn = function (n) { return String(n).replace(/[0-9]/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var SUBJ = [['samprotik', 'সাম্প্রতিক বিষয়াবলি', 'ca'], ['science', 'সাধারণ বিজ্ঞান', 'sci'], ['bangla', 'বাংলা ভাষা ও সাহিত্য', 'bn'],
    ['english', 'ইংরেজি ভাষা ও সাহিত্য', 'eng'], ['bangladesh', 'বাংলাদেশ বিষয়াবলি', 'bda'], ['international', 'আন্তর্জাতিক বিষয়াবলি', 'intl'],
    ['geography', 'ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা', 'geo'], ['ict', 'কম্পিউটার ও তথ্যপ্রযুক্তি', 'ict'], ['math', 'গাণিতিক যুক্তি', 'math'],
    ['mental', 'মানসিক দক্ষতা', 'mental'], ['ethics', 'নৈতিকতা, মূল্যবোধ ও সুশাসন', 'ethics'], ['law', 'আইন', 'law'],
    ['economics', 'অর্থনীতি, ব্যাংকিং ও ব্যবসায়', 'econ']];
  var SORT_K = 'sj:sort', TOPN = 12;
  var ARROW = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a8f98" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  var CHEV = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#13294b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var get = function (u) { return fetch(u, { cache: 'default' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var href = function (t) { return '/topic/?t=' + encodeURIComponent(t.id); };

  var SID = new URLSearchParams(location.search).get('s');
  if (!SID) { var m = /^\/subject\/(?:v2\/)?([a-z]+)\/?$/.exec(location.pathname); if (m) SID = m[1]; }
  var S = null; SUBJ.forEach(function (x) { if (x[0] === SID) S = x; });

  var I = null, CH = [], ALL = [], P = null, OPEN = -1, MORE = false;

  function miss(net) {
    $('pg').hidden = true; $('miss').hidden = false; $('bcC').hidden = true; $('bcC').previousElementSibling.hidden = true;
    if (net) { $('missH').textContent = 'প্রশ্ন আনা যায়নি।'; $('missP').textContent = 'ইন্টারনেট দেখে আবার চেষ্টা করুন।'; }
    $('missL').innerHTML = SUBJ.map(function (s) { return '<li><a href="/subject/' + s[0] + '/">' + esc(s[1]) + '</a></li>'; }).join('');
  }

  /* অধ্যায়: chapters.json-এর ক্রমে; সূচিতে আছে কিন্তু অধ্যায়ে নেই এমন টপিক শেষে এক অধ্যায়ে (হওয়ার কথা নয়, ক-২খ-এর assert) */
  function chapters(C) {
    var byId = {}, used = {}, out = [];
    I.t.forEach(function (t) { byId[t.id] = t; });
    ((C && C.subjects && C.subjects[I.id]) || []).forEach(function (c) {
      var tp = c.topics.map(function (id) { return byId[id]; }).filter(Boolean);
      tp.forEach(function (t) { used[t.id] = 1; });
      if (tp.length) out.push({ name: c.name, topics: tp });
    });
    var rest = I.t.filter(function (t) { return !used[t.id]; });
    if (rest.length) out.push({ name: out.length ? 'অন্যান্য' : I.name, topics: rest });
    return out;
  }

  function prog(t) { return window.LT ? LT.progress(t, P) : { done: 0, n: t.n, bubbles: 0, started: false }; }

  function meta(t) {
    var p = prog(t);
    if (p.started) return bn(p.done) + ' / ' + bn(t.n) + 'টি প্রশ্ন হয়েছে';
    return bn(t.n) + 'টি প্রশ্ন, বিগত পরীক্ষার ' + bn(t.b + t.x) + 'টি';
  }
  function bubbles(t) {
    var p = prog(t); if (!p.started) return '';
    var h = ''; for (var k = 0; k < 10; k++) h += '<i' + (k < p.bubbles ? ' class="on"' : '') + '></i>';
    return '<span class="sj-bb" role="img" aria-label="দশ ভাগের ' + bn(p.bubbles) + ' ভাগ হয়েছে">' + h + '</span>';
  }
  function row(t, no) {
    return '<li><a href="' + href(t) + '">' + (no ? '<span class="sj-no" aria-hidden="true">' + bn(no) + '</span>' : '') +
      '<span class="sj-tx"><b>' + esc(t.name) + '</b><small>' + meta(t) + '</small>' + bubbles(t) + '</span>' +
      (t.hot ? '<span class="sj-hot">বেশি আসে</span>' : '') + ARROW + '</a></li>';
  }

  /* যেখানে থেমেছিলেন: এই বিষয়ের যে টপিক সবশেষে ছোঁয়া (LT-র t.at) আর এখনো শেষ হয়নি; না থাকলে প্রথম অধ্যায়ের প্রথম টপিক */
  function resume() {
    var best = null, at = -1, st = (P && P.t) || {};
    ALL.forEach(function (t) {
      var s = st[t.id]; if (!s) return;
      var p = prog(t); if (!p.started || p.done >= t.n) return;
      var a = s.at || 0; if (a > at) { at = a; best = t; }
    });
    return best;
  }
  function card() {
    var r = resume(), t = r || (CH[0] && CH[0].topics[0]), c = $('card');
    if (!t) { c.hidden = true; return; }
    c.href = href(t); c.hidden = false;
    $('cdL').textContent = r ? 'যেখানে থেমেছিলেন' : 'এখান থেকে শুরু করুন';
    $('cdT').textContent = t.name;
    $('cdS').textContent = r ? bn(prog(t).done) + 'টি প্রশ্ন হয়েছে' : bn(t.n) + 'টি প্রশ্ন, বিগত পরীক্ষার ' + bn(t.b + t.x) + 'টি';
    $('cdB').textContent = r ? 'চালিয়ে যান' : 'শুরু করুন';
    if (OPEN < 0) CH.forEach(function (ch, k) { if (ch.topics.indexOf(t) >= 0) OPEN = k; });
  }

  function drawChapters() {
    $('byS').innerHTML = CH.map(function (ch, k) {
      var on = k === OPEN;
      return '<div class="sj-ch"><button type="button" data-k="' + k + '" aria-expanded="' + on + '">' +
        '<span class="sj-cn" aria-hidden="true">' + bn(k + 1) + '</span><span class="sj-tx"><b>' + esc(ch.name) + '</b><small>' +
        bn(ch.topics.length) + 'টি টপিক</small></span>' + CHEV + '</button>' +
        (on ? '<ul class="sj-ls sj-in">' + ch.topics.map(function (t) { return row(t); }).join('') + '</ul>' : '') + '</div>';
    }).join('');
    [].forEach.call($('byS').querySelectorAll('.sj-ch>button'), function (b) {
      b.onclick = function () { var k = +b.getAttribute('data-k'); OPEN = OPEN === k ? -1 : k; drawChapters(); var nb = $('byS').querySelector('[data-k="' + k + '"]'); if (nb) nb.focus(); };
    });
  }
  function ranked() { return ALL.slice().sort(function (a, b) { return (b.b + b.x) - (a.b + a.x) || b.n - a.n || a.no - b.no; }); }
  function drawWeight() {
    var L = ranked(), n = MORE ? L.length : Math.min(TOPN, L.length);
    $('byWl').innerHTML = L.slice(0, n).map(function (t, k) { return row(t, k + 1); }).join('');
    var mo = $('more'); mo.hidden = n >= L.length;
    mo.textContent = 'বাকি ' + bn(L.length - n) + 'টি টপিক দেখুন';
  }
  function sortTo(k) {
    store(SORT_K, String(k));
    [].forEach.call(document.querySelectorAll('.sj-sort button'), function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-k') === k ? 'true' : 'false'); });
    $('sortN').textContent = k === 0 ? 'পিএসসির বিসিএস সিলেবাসের ভাগ ধরে সাজানো। লিয়ানা বইও এই ক্রমে লেখা।' : 'বিসিএসসহ বিভিন্ন পরীক্ষায় যে টপিক থেকে বেশি প্রশ্ন এসেছে, সেটা আগে।';
    $('byS').hidden = k !== 0; $('byW').hidden = k !== 1;
    if (k === 0) drawChapters(); else drawWeight();
  }
  function cur() { return store(SORT_K) === '1' ? 1 : 0; }

  /* খোঁজা: টপিকের নামে (সব অধ্যায় মিলিয়ে); খালি হলে আগের সাজানো ফেরে */
  function find() {
    var q = $('q').value.trim(), on = !!q;
    $('srch').hidden = !on; $('sortW').hidden = on;
    if (!on) { sortTo(cur()); return; }
    $('byS').hidden = true; $('byW').hidden = true;
    var qq = q.toLowerCase(), L = ALL.filter(function (t) { return t.name.toLowerCase().indexOf(qq) >= 0; });
    $('srchL').innerHTML = L.map(function (t) { return row(t); }).join('');
    $('srchN').hidden = !!L.length;
  }

  function start(D, C) {
    I = D; CH = chapters(C); ALL = []; CH.forEach(function (ch) { ALL = ALL.concat(ch.topics); });
    P = window.LT ? LT.state() : null;
    document.title = I.name + ' · বিষয়ভিত্তিক প্রস্তুতি · লিয়ানা বুকস';
    $('nm').textContent = I.name; $('bcC').textContent = I.name;
    $('cnt').textContent = bn(CH.length) + 'টি অধ্যায়, ' + bn(ALL.length) + 'টি টপিক। প্রতিটি প্রশ্নের ব্যাখ্যা আছে।';
    card();
    [].forEach.call(document.querySelectorAll('.sj-sort button'), function (b) { b.onclick = function () { sortTo(+b.getAttribute('data-k')); }; });
    $('more').onclick = function () { MORE = true; drawWeight(); };
    $('q').addEventListener('input', find);
    $('fm').addEventListener('submit', function (e) { e.preventDefault(); find(); });
    sortTo(cur());
    $('pg').hidden = false;
  }

  function boot() {
    if (!S) { miss(false); return; }
    Promise.all([get('/subject/idx/' + S[0] + '.json'), get('/subject/idx/chapters.json').catch(function () { return null; })])
      .then(function (r) { start(r[0], r[1]); return get('/subject/data/sets/' + S[0] + '.json'); })
      .then(function (file) {
        if (window.LT && file && LT.migrateAll(S[2], file)) { P = LT.state(); card(); sortTo(cur()); }
      })
      .catch(function () { if (!I) miss(true); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
