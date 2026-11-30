/* লিয়ানা খোঁজা: সমান-করা আর বাংলিশ (window.LQ; Node-এ module.exports)।
   একই নিয়ম tools/search_norm.py-তে; বদলালে দুটোই বদলান, তারপর
   node tools/search/test_norm.mjs আর python3 tools/search/test_norm.py।
   LQ.norm(s)  বাংলা লেখা এক রূপে: য়/ড়/ঢ় এক, ই/ঈ উ/ঊ ন/ণ স/শ/ষ জ/য ং/ঙ এক, হসন্ত বাদ, অঙ্ক 0-9, বিভক্তি ছাঁটা
   LQ.lat(s)   বাংলা বা বাংলিশ, দুটো থেকেই একই লাতিন চাবি (songbidhan = shongbidhan = sangbidhan = সংবিধান)
   LQ.skel(s)  lat থেকে i/u/e/y বাদ: মোটা দাগের চাবি, কাছাকাছি-মিলের প্রথম ছাঁকনি
   LQ.toBn(s)  বাংলিশ → বাংলা (অভ্রর ধ্বনি-নিয়মের ছোট অংশ), "আপনি কি … খুঁজছেন?"-এর জন্য
   LQ.dist(a,b) অক্ষরের দূরত্ব (Levenshtein)
*/
(function (root) {
  'use strict';
  var BN = /[ঀ-৿]/;
  var ZW = new RegExp('[' + String.fromCharCode(0x200B) + '-' + String.fromCharCode(0x200D, 0xFEFF, 0xAD) + ']', 'g');  // শূন্য-প্রস্থ চিহ্ন
  var FOLD = {
    'ঈ': 'ই', 'ী': 'ি', 'ঊ': 'উ', 'ূ': 'ু',
    'ণ': 'ন', 'শ': 'স', 'ষ': 'স', 'য': 'জ',
    'ঙ': 'ং', 'ৎ': 'ত', '্': '', '়': '', 'ঁ': ''
  };
  // ছোট থেকে বড় নয়, বড় থেকে ছোট: প্রথম যে মেলে সেটাই ছাঁটা
  var SUF = ['গুলোকে', 'গুলোর', 'গুলিকে', 'গুলির', 'সমুহের', 'দেরকে', 'গুলো', 'গুলি', 'সমুহে',
    'সমুহ', 'টিকে', 'টির', 'টার', 'দের', 'টি', 'টা', 'ের', 'কে', 'তে', 'ে'];
  var LONE = { 'এর': 1, 'র': 1, 'কে': 1, 'তে': 1, 'ের': 1 };

  function strip1(w) {
    for (var i = 0; i < SUF.length; i++) {
      var s = SUF[i];
      if (w.length - s.length >= 2 && w.slice(-s.length) === s) return w.slice(0, -s.length);
    }
    return w;
  }
  // দুবার পর্যন্ত: "ছেলেকে" → "ছেলে" → "ছেল", যেমন "ছেলের" → "ছেল"
  function stem(w) {
    if (!BN.test(w)) return w;
    return strip1(strip1(w));
  }

  function norm(s) {
    s = String(s == null ? '' : s).normalize('NFC');
    s = s.replace(/য়/g, 'য়').replace(/ড়/g, 'ড়').replace(/ঢ়/g, 'ঢ়');
    s = s.replace(ZW, '').toLowerCase();
    s = s.replace(/ক্ষ/g, 'খ')        // ক্ষ → খ
      .replace(/জ্ঞ/g, 'গ')            // জ্ঞ → গ
      .replace(/র্য/g, 'রজ')       // র্য → রজ (সূর্য)
      .replace(/্য/g, 'য়');                 // য-ফলা → য়
    s = s.replace(/[০-৯]/g, function (d) { return String(d.charCodeAt(0) - 0x09E6); });
    var o = '';
    for (var i = 0; i < s.length; i++) { var c = s[i]; o += (c in FOLD) ? FOLD[c] : c; }
    o = o.replace(/[^ঀ-৿a-z0-9]+/g, ' ').replace(/[।॥]/g, ' ');
    var ws = o.split(' '), out = [];
    for (var j = 0; j < ws.length; j++) {
      var w = ws[j];
      if (!w || LONE[w]) continue;
      out.push(stem(w));
    }
    return out.join(' ');
  }

  var RAW = {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ং': 'ng', 'চ': 'ch', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh',
    'ঞ': 'n', 'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ন': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd',
    'ধ': 'dh', 'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'র': 'r', 'ল': 'l', 'স': 's',
    'হ': 'h', 'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ঃ': 'h',
    'অ': 'a', 'আ': 'a', 'া': 'a', 'ই': 'i', 'ি': 'i', 'উ': 'u', 'ু': 'u', 'ঋ': 'ri', 'ৃ': 'ri',
    'এ': 'e', 'ে': 'e', 'ঐ': 'oi', 'ৈ': 'oi', 'ও': 'o', 'ো': 'o', 'ঔ': 'ou', 'ৌ': 'ou'
  };

  function squeeze(w) {
    w = w.replace(/[ao]/g, '').replace(/(.)\1+/g, '$1');
    var p;
    do { p = w; w = w.replace(/([bcdfgjklmnpqrstvxz])[hy]/g, '$1'); } while (w !== p);
    return w.replace(/ng/g, 'n').replace(/(.)\1+/g, '$1');
  }
  function latWord(w) {
    if (BN.test(w)) {
      var r = '';
      for (var i = 0; i < w.length; i++) { var c = w[i]; r += RAW[c] != null ? RAW[c] : (/[a-z0-9]/.test(c) ? c : ''); }
      w = r;
    } else {
      w = w.replace(/ee/g, 'i').replace(/ei/g, 'e').replace(/oo/g, 'u').replace(/c(?!h)/g, 'k').replace(/q/g, 'k')
        .replace(/x/g, 'ks').replace(/z/g, 'j').replace(/v/g, 'b').replace(/f/g, 'ph').replace(/w/g, 'o');
    }
    return squeeze(w);
  }
  function lat(s) {
    return norm(s).split(' ').map(latWord).filter(Boolean).join(' ');
  }
  function skel(s) {
    return lat(s).split(' ').map(function (w) { return w.replace(/[iuey]/g, '').replace(/(.)\1+/g, '$1'); })
      .filter(Boolean).join(' ');
  }

  // বাংলিশ → বাংলা (অভ্রর ছোট অংশ)
  var CON = [['chh', 'ছ'], ['kh', 'খ'], ['gh', 'ঘ'], ['ng', 'ং'], ['ch', 'চ'], ['jh', 'ঝ'], ['th', 'থ'],
    ['dh', 'ধ'], ['ph', 'ফ'], ['bh', 'ভ'], ['sh', 'শ'], ['k', 'ক'], ['g', 'গ'], ['c', 'চ'], ['j', 'জ'],
    ['t', 'ত'], ['d', 'দ'], ['n', 'ন'], ['p', 'প'], ['f', 'ফ'], ['b', 'ব'], ['v', 'ভ'], ['m', 'ম'],
    ['z', 'য'], ['r', 'র'], ['l', 'ল'], ['s', 'স'], ['h', 'হ'], ['y', 'য়'], ['q', 'ক'], ['x', 'ক্স']];
  var VOW = [['oi', 'ঐ', 'ৈ'], ['ou', 'ঔ', 'ৌ'], ['ee', 'ঈ', 'ী'], ['oo', 'উ', 'ু'], ['a', 'আ', 'া'],
    ['i', 'ই', 'ি'], ['u', 'উ', 'ু'], ['e', 'এ', 'ে'], ['o', 'অ', ''], ['w', 'ও', 'ো']];
  function match(t, w, i) {
    for (var k = 0; k < t.length; k++) if (w.substr(i, t[k][0].length) === t[k][0]) return t[k];
    return null;
  }
  function toBnWord(w) {
    var o = '', prev = '';            // prev: '' শুরু, 'c' ব্যঞ্জন, 'v' স্বর, 'n' ং
    for (var i = 0; i < w.length;) {
      var v = match(VOW, w, i);
      if (v) { o += prev === 'c' ? v[2] : v[1]; prev = 'v'; i += v[0].length; continue; }
      var c = match(CON, w, i);
      if (c) {
        if (c[0] === 'ng') { o += 'ং'; prev = 'n'; }
        else if (c[0] === 'y' && prev === 'c') { o += '্য'; prev = 'c'; }
        else { o += (prev === 'c' ? '্' : '') + c[1]; prev = 'c'; }
        i += c[0].length; continue;
      }
      o += w[i]; prev = ''; i++;
    }
    return o;
  }
  function toBn(s) {
    return String(s == null ? '' : s).toLowerCase().split(/\s+/).map(function (w) {
      return /^[a-z]+$/.test(w) ? toBnWord(w) : w;
    }).filter(Boolean).join(' ');
  }

  function dist(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, p = [], i, j;
    for (j = 0; j <= n; j++) p[j] = j;
    for (i = 1; i <= m; i++) {
      var d = p[0], q; p[0] = i;
      for (j = 1; j <= n; j++) {
        q = p[j];
        p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1));
        d = q;
      }
    }
    return p[n];
  }


  // ছোট সূচিতে খোঁজা (search/idx.json)। prep একবার, find প্রতি খোঁজায়।
  // ফল: [{k:'t'|'x', i: সারির সূচক, s: নম্বর}], বড় নম্বর আগে
  function prep(idx) {
    var items = [];
    function add(k, i, name, w) { var n = norm(name); if (n) items.push({ k: k, i: i, n: n, l: lat(name), w: w }); }
    idx.t.forEach(function (r, i) { add('t', i, r[1], 1); });
    idx.x.forEach(function (r, i) { add('x', i, r[0], 0.95); });
    idx.e.forEach(function (r) {
      r[0].split('|').forEach(function (nm) { for (var j = 1; j < r.length; j++) add('t', r[j], nm, j === 1 ? 0.9 : 0.8); });
    });
    return { idx: idx, items: items };
  }
  function score(it, qn, ql) {
    if (it.n === qn) return 100;
    if (ql.length >= 3 && it.l === ql) return 92;   // খুব ছোট লাতিন চাবি (যেমন ঝঝঝ → j) মেলানো নয়
    if (qn.length >= 2 && it.n.indexOf(qn) === 0) return 85;
    if (qn.length >= 2 && (' ' + it.n).indexOf(' ' + qn) >= 0) return 75;
    if (ql.length >= 3 && (' ' + it.l).indexOf(' ' + ql) >= 0) return 60;   // লাতিন মিল শুধু শব্দের শুরু থেকে
    if (ql.length < 3) return 0;
    var allow = ql.length <= 4 ? 0 : ql.length <= 7 ? 1 : 2, best = 99, ws = it.l.split(' '), qw = ql.split(' ').length;
    for (var a = 0; a + qw <= ws.length; a++) best = Math.min(best, dist(ws.slice(a, a + qw).join(' '), ql));
    best = Math.min(best, dist(it.l, ql));
    return best <= allow ? 45 - best * 8 : 0;
  }
  function find(P, q, n) {
    var qn = norm(q), ql = lat(q), top = {};
    if (!qn) return [];
    P.items.forEach(function (it) {
      var s = score(it, qn, ql) * it.w;
      if (!s) return;
      var key = it.k + it.i;
      if (!top[key] || top[key].s < s) top[key] = { k: it.k, i: it.i, s: s };
    });
    return Object.keys(top).map(function (k) {
      var r = top[k];
      if (r.k === 't') { var t = P.idx.t[r.i]; r.s += (t[5] ? 2 : 0) + Math.log(1 + (t[4] || 0)) / 4; }
      return r;
    }).sort(function (a, b) { return b.s - a.s || (a.k + a.i < b.k + b.i ? -1 : 1); })
      .filter(function (r, i, all) { return r.s >= all[0].s * (all[0].s >= 85 ? 0.8 : 0.55); })   // সেরার তুলনায় দুর্বল মিল বাদ
      .slice(0, n || 10);
  }

  var LQ = { prep: prep, find: find, norm: norm, lat: lat, skel: skel, toBn: toBn, dist: dist, isLatin: function (s) { return !BN.test(s) && /[a-z]/i.test(s); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = LQ; else root.LQ = LQ;
})(typeof window !== 'undefined' ? window : this);
