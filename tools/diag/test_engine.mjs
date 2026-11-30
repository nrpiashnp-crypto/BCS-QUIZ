// অবস্থা-যাচাইয়ের ইঞ্জিনের পরীক্ষা (js/diag.js): node tools/diag/test_engine.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const LD = createRequire(import.meta.url)('../../js/diag.js');
const D = new URL('../../courses/diag/', import.meta.url);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ফেল:', m); } };
const ids = a => a.map(x => x.r[0]);
const ansAll = (items, f) => { const A = {}; items.forEach((x, i) => A[x.r[0]] = f(x, i)); return A; };
for (const g of ['bcs', 'bank', 'jobs', 'petrobangla']) {
  const doc = JSON.parse(fs.readFileSync(new URL(g + '.json', D)));
  // নকল qstat: id-এর শেষ অঙ্ক ধরে স্তর (n=৫০)
  const qs = {};
  for (const s in doc.pool) doc.pool[s].forEach((r, i) => { qs[r[0]] = [50, [45, 25, 8][i % 3]]; });
  for (const N of doc.sizes) {
    const a = LD.stage1(doc, N, null), b = LD.stage1(doc, N, null);
    ok(JSON.stringify(ids(a)) === JSON.stringify(ids(b)), `${g} ${N}: দুবার একই`);
    const right = ansAll(a, x => x.r[6]);
    const s2 = LD.stage2(doc, N, null, a, right);
    const all = a.concat(s2);
    ok(all.length === N, `${g} ${N}: মোট ${all.length} = ${N}`);
    ok(new Set(ids(all)).size === N, `${g} ${N}: কোনো প্রশ্ন দুবার নয়`);
    const c = LD.counts(doc, N), got = {};
    all.forEach(x => got[x.s] = (got[x.s] || 0) + 1);
    ok(Object.keys(c).every(s => got[s] === c[s]), `${g} ${N}: বিষয়ের বণ্টন আসনের মতো`);
    ok(Object.keys(c).every(s => all.findIndex(x => x.s === s) < N), `${g} ${N}: প্রতি বিষয় আছে`);
  }
  // বড় মাপে ছোটটার প্রথম ধাপ আছে (qstat ছাড়া আর সহ)
  for (const q of [null, qs]) {
    let nest = true;
    for (let k = 1; k < doc.sizes.length; k++) {
      const small = new Set(ids(LD.stage1(doc, doc.sizes[k - 1], q))), big = new Set(ids(LD.stage1(doc, doc.sizes[k], q)));
      for (const x of small) if (!big.has(x)) nest = false;
    }
    ok(nest, `${g}: বড় মাপ ছোটটার প্রথম ধাপ ধরে (${q ? 'qstat' : 'qstat ছাড়া'})`);
  }
  // স্তর: qstat থাকলে প্রথম ধাপ মাঝারি
  const s1 = LD.stage1(doc, 60, qs);
  ok(s1.every(x => LD.level(x.r, qs) === 'm'), `${g}: প্রথম ধাপে মাঝারি`);
  // সব ঠিক → দ্বিতীয় ধাপে কঠিন; সব ভুল → সহজ
  const hard = LD.stage2(doc, 60, qs, s1, ansAll(s1, x => x.r[6]));
  const easy = LD.stage2(doc, 60, qs, s1, ansAll(s1, x => (x.r[6] + 1) % 4));
  ok(hard.filter(x => LD.level(x.r, qs) === 'h').length >= hard.length * 0.8, `${g}: পারলে কঠিন`);
  ok(easy.filter(x => LD.level(x.r, qs) === 'e').length >= easy.length * 0.8, `${g}: না পারলে সহজ`);
  // ফল
  const items = s1.concat(hard), A = ansAll(items, x => x.r[6]);
  const R = LD.result(doc, items, A, qs);
  ok(R.n === 60 && R.sure === 'good' && R.subj.every(b => b.score === 100 && b.band === (b.n < 5 ? '' : 'strong')), `${g}: সব ঠিক = এগিয়ে`);
  const Z = LD.result(doc, items, ansAll(items, () => -1), qs);
  ok(Z.subj.every(b => b.score === 0 && b.band === (b.n < 5 ? '' : 'weak') && b.skip === b.n && b.weakTopics.length > 0), `${g}: সব "জানি না" = দুর্বল, দুর্বল টপিক আছে`);
}
ok(LD.sure(15) === 'rough' && LD.sure(30) === 'rough' && LD.sure(60) === 'good' && LD.sure(150) === 'high', 'কতটা নিশ্চিত');
ok(LD.level([1, 't', 1, '', 'q', [], 0], { 1: [19, 19] }) === '' && LD.level([1, 't', 1, '', 'q', [], 0], { 1: [20, 14] }) === 'e', 'n<২০ অজানা, ৭০% সহজ');
console.log(`পাশ ${pass}, ফেল ${fail}`);
process.exit(fail ? 1 : 0);
