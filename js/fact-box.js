/* দৈনিকের ফ্যাক্ট-খোপ (কাজ গ-৩)। যেকোনো পাতায় <div data-fact-day="YYYY-MM-DD"></div> থাকলে সেদিনের প্রকাশিত রায় (৩-৫টা)
   এঁকে দেয়, নিচে "আপনার প্রশ্ন পাঠান →" /fact/-এ। দিন না দিলে আজ। খালি দিনে F-18। নেট না থাকলে খোপ লুকায়।
   চেহারা css/paper.css-এর .pp-fbx (না থাকলে নিজেই আনে)। লেখা plan.md §৫ (F-12, F-17, F-18) হুবহু।
   /news/ আর /epaper/ দুটোতেই এই এক ফাইল; /news/-এ বসাবে LY News। পরীক্ষার জন্য window.LFB.render(el, data)। */
(function () {
  'use strict';
  var V = {'true': 'ঠিক', 'false': 'ভুল', 'part': 'আংশিক ঠিক'};
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; });
  };
  /* ব্যাখ্যার প্রথম বাক্য (খোপ ছোট রাখতে) */
  var first = function (s) { var m = String(s || '').match(/^[^।?]*[।?]/); return m ? m[0] : String(s || ''); };

  function css() {
    if (document.querySelector('link[href*="/css/paper.css"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/css/paper.css'; document.head.appendChild(l);
  }

  function render(el, data) {
    var rows = (data && data.rows || []).filter(function (r) { return V[r.verdict]; });
    var max = Math.max(1, Math.min(5, parseInt(el.getAttribute('data-fact-max') || '5', 10) || 5));
    el.classList.add('pp-fbx');
    if (!el.closest('.paper')) el.classList.add('paper');
    var h = '<h4>আজকের ফ্যাক্ট চেক</h4>';
    if (!rows.length) {
      h += '<p class="pp-empty">আজ প্রকাশের মতো প্রশ্ন নেই। <a href="/fact/">আপনার প্রশ্ন পাঠান।</a></p>';
    } else {
      rows.slice(0, max).forEach(function (r) {
        h += '<div class="pp-fc"><q>' + esc(r.claim) + '</q><span class="pp-stamp pp-v-' + r.verdict + '">' + V[r.verdict] + '</span>' +
          (r.ans ? '<p>' + esc(first(r.ans)) + '</p>' : '') + '</div>';
      });
      h += '<a class="pp-go" href="/fact/">আপনার প্রশ্ন পাঠান →</a>';
    }
    el.innerHTML = h;
    el.hidden = false;
  }

  function load(el) {
    var d = el.getAttribute('data-fact-day') || '';
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) d = '';
    fetch('/api/fact/day' + (d ? '?d=' + d : ''), {credentials: 'omit'})
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (j) { render(el, j); })
      .catch(function () { el.hidden = true; });
  }

  function start() {
    var list = document.querySelectorAll('[data-fact-day]');
    if (!list.length) return;
    css();
    for (var i = 0; i < list.length; i++) load(list[i]);
  }
  window.LFB = {render: render, start: start};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
