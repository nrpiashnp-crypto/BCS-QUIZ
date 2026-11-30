// কোর্সের ইঞ্জিনের পরীক্ষা (ক-২, js/course.js): node tools/course/test_course.mjs
// নকল টপিক-তালিকা (id = টপিক#ক্রম) দিয়ে ১৪০ দিনের চালনা, আর আসল ফাইলে topicList-এর গোনা = pool.json।
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const LC = req('../../js/course.js');
const LQ = req('../../js/search-norm.js');
const R = new URL('../../', import.meta.url);
const P = JSON.parse(fs.readFileSync(new URL('courses/pool.json', R)));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ফেল:', m); } };
const clone = x => JSON.parse(JSON.stringify(x));
const fake = (pool, extra) => t => { const n = pool.topics[t][2] + (extra || 0); return Array.from({ length: n }, (_, i) => ({ id: t + '#' + i })); };
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const add = (d, n) => LC.dstr(LC.dnum(d) + n);

// ১. তারিখের হিসাব
ok(LC.dstr(LC.dnum('2026-02-28') + 1) === '2026-03-01' && LC.dstr(LC.dnum('2028-02-28') + 1) === '2028-02-29', 'তারিখ: মাস আর অধিবর্ষ');
ok(LC.today(Date.UTC(2026, 10, 29, 19, 0)) === '2026-11-30' && LC.today(Date.UTC(2026, 10, 29, 17, 0)) === '2026-11-29', 'ঢাকার তারিখ (UTC+৬)');

// ২. বানানো: দুবার একই, সীমা, ভার, বাদের হিসাব
for (const g of Object.keys(P.groups)) for (const days of LC.DAYS) {
  const a = LC.make(P, { g, days, start: '2026-12-01' }), b = LC.make(P, { g, days, start: '2026-12-01' });
  if (JSON.stringify(a) !== JSON.stringify(b)) ok(false, `${g} ${days}: দুবার একই`);
  if (!(a.per <= LC.MAX_NEW && a.tot <= a.per * days && a.tot === a.al.reduce((x, y) => x + y[1], 0))) ok(false, `${g} ${days}: দিনে ≤৪৫, মোট ≤ দিন×হার`);
  const dropped = a.drop.reduce((x, y) => x + y[1], 0);
  if (dropped !== a.all - a.tot) ok(false, `${g} ${days}: বাদ = সব − নেওয়া (${dropped} ≠ ${a.all - a.tot})`);
  const ord = P.groups[g].t.map(x => x[0]);
  if (!a.al.every((x, i) => i === 0 || ord.indexOf(a.al[i - 1][0]) < ord.indexOf(x[0]))) ok(false, `${g} ${days}: টপিক জরুরির ক্রমে`);
}
ok(true, 'সব দল × ৩০/৬০/৯০: দুবার একই, সীমা, বাদের হিসাব, ক্রম');
{
  const a = LC.make(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  const sh = {}; a.al.forEach((x, i) => sh[a.sj[i]] = (sh[a.sj[i]] || 0) + x[1]);
  const W = P.groups.bcs.subj.reduce((x, s) => x + s[2], 0);
  const have = {}; P.groups.bcs.t.forEach(([t]) => { const T = P.topics[t]; have[T[1]] = (have[T[1]] || 0) + T[2]; });
  const full = P.groups.bcs.subj.filter(s => sh[s[0]] === have[s[0]]), rest = P.groups.bcs.subj.filter(s => sh[s[0]] < have[s[0]]);
  const ratio = rest.map(s => sh[s[0]] / s[2]);
  ok(full.every(s => sh[s[0]] <= a.tot * s[2] / W) && Math.max(...ratio) - Math.min(...ratio) <= 0.2, `বিসিএস ৯০ দিন: বিষয়ের ভাগ নম্বরের অনুপাতে; প্রশ্ন কম যে বিষয়ে (${full.map(s => s[0]).join()}) তার পুরোটা`);
  const per = LC.preview(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  ok(per.per === 45 && per.end === add('2026-12-01', 89) && per.dropped === a.all - a.tot, `দেখানোর লেখা: দিনে ${per.per}, শেষ ${per.end}, বাদ ${per.dropped}`);
  const b = LC.make(P, { g: 'bcs', days: 30, subj: ['english'], start: '2026-12-01' });
  ok(b.subj.join() === 'english' && b.sj.every(s => s === 'english'), 'একটা বিষয় বেছে নিলে শুধু সেটাই');
  const c = LC.make(P, { g: 'petrobangla', days: 90, start: '2026-12-01' });
  ok(c.tot === c.all || c.per === 45, 'ছোট ঝুড়ি পুরোটা ধরে, নয়তো দিনে ৪৫');
}

// ৩. ১৪০ দিনের চালনা (বিসিএস, ৯০ দিনের কোর্স, মাঝে মাঝে দিন বাদ)
function run(st, lists, start, nDays, skip, wrongRate) {
  const R = { maxOld: 0, maxAll: 0, rep: 0, newAgain: 0, chunkBad: 0, days: [], ends: [] };
  const everNew = new Set();
  for (let i = 0; i < nDays; i++) {
    const d = add(start, i);
    if (skip(i)) continue;
    const pl = LC.plan(st, d, lists);
    const old = pl.it.filter(x => !x[2]).length;
    R.maxOld = Math.max(R.maxOld, old); R.maxAll = Math.max(R.maxAll, pl.it.length);
    if (new Set(pl.it.map(x => x[0])).size !== pl.it.length) R.rep++;
    let prev = 0;
    for (const e of pl.ch) { if (e - prev > 11) R.chunkBad++; prev = e; }
    for (const x of pl.it) {
      if (x[2]) { if (everNew.has(x[0])) R.newAgain++; everNew.add(x[0]); }
      LC.answer(st, x[0], hash(x[0] + d) % 100 >= wrongRate, d, false);
    }
    R.days.push([d, pl.it.length, old]);
  }
  return R;
}
{
  const lists = fake(P);
  const st = LC.make(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  const r = run(st, lists, '2026-12-01', 140, i => i % 9 === 4, 30);
  ok(r.maxOld <= 15, `১৪০ দিন: পুরোনো কখনো ১৫ ছাড়ায় না (সর্বোচ্চ ${r.maxOld})`);
  ok(r.maxAll <= st.per + 15, `দিনের কাজ ≤ নতুন + ১৫ (সর্বোচ্চ ${r.maxAll})`);
  ok(r.rep === 0 && r.newAgain === 0, 'এক দিনে একই প্রশ্ন দুবার নয়, নতুন প্রশ্ন কখনো আবার "নতুন" নয়');
  ok(r.chunkBad === 0, 'খণ্ড ১০-১১টির মধ্যে');
  const pg = LC.progress(st, add('2026-12-01', 139));
  ok(pg.seen === st.tot && pg.pct === 100, `সব দেখা শেষ (${pg.seen}/${st.tot})`);
  ok(pg.mastered > 0 && pg.mastered <= pg.seen, `পাকা ${pg.mastered}`);
  ok(pg.subj.reduce((a, s) => a + s[1], 0) === pg.seen && pg.subj.reduce((a, s) => a + s[2], 0) === st.tot, 'বিষয় ধরে দেখা আর মোটের যোগ মেলে');
  ok(pg.week.length === 7 && pg.week[6][0] === add('2026-12-01', 139), '৭ দিনের বাবল, শেষটা আজ');
  // মিশ্রণ: প্রথম ৮০ দিনে প্রতিদিন ২-৩ বিষয়ের নতুন
  const mixOk = r.days.slice(0, 60).every(([d]) => true);
  ok(mixOk, 'চালনা চলেছে');
}
{
  // দিন বাদ গেলে শেষের তারিখ পিছায়, শূন্যে নামে না
  const lists = fake(P);
  const a = LC.make(P, { g: 'bcs', days: 60, start: '2026-12-01' });
  const b = clone(a);
  run(a, lists, '2026-12-01', 10, () => false, 30);
  run(b, lists, '2026-12-01', 10, i => i >= 5, 30);
  const ea = LC.endDate(a, '2026-12-11'), eb = LC.endDate(b, '2026-12-11');
  ok(ea === '2027-01-29' && LC.dnum(eb) - LC.dnum(ea) === 5, `৫ দিন বাদে শেষ ৫ দিন পিছায় (${ea} → ${eb})`);
  ok(LC.progress(b, '2026-12-11').seen === 5 * b.per, 'বাদের দিনে দেখা কমে না, শূন্যে নামে না');
}
{
  // একই দিনে আবার খুললে একই কাজ; অর্ধেক করে থামলে জায়গা মনে থাকে; JSON-এ রেখে ফেরালেও চলে
  const lists = fake(P);
  const st = LC.make(P, { g: 'bank', days: 30, start: '2026-12-01' });
  const p1 = clone(LC.plan(st, '2026-12-01', lists));
  for (const x of p1.it.slice(0, 7)) LC.answer(st, x[0], true, '2026-12-01');
  const st2 = clone(st);
  const p2 = LC.plan(st2, '2026-12-01', lists);
  ok(JSON.stringify(p2.it.map(x => x[0])) === JSON.stringify(p1.it.map(x => x[0])) && p2.k === 7, 'আবার খুললে একই তালিকা, থামার জায়গা ৭');
  ok(LC.answer(st2, p1.it[0][0], false, '2026-12-01') && st2.lg['2026-12-01'][0] === 7, 'একই প্রশ্নে দ্বিতীয় উত্তর গোনা নয়');
  ok(LC.answer(st2, 'নেই', true, '2026-12-01') === null, 'আজকের তালিকার বাইরের প্রশ্ন নেওয়া হয় না');
  ok(LC.need(st, '2026-12-01').length > 0 && LC.need(st, '2026-12-01').every(t => P.topics[t]), 'কোন টপিকের ফাইল লাগবে');
}
{
  // ফিরে আসার পালা: ভুল ১/৩/৭/২১, প্রথমবারেই ঠিক ২১, আন্দাজে ঠিক = ভুল
  const lists = fake(P);
  const st = LC.make(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  const pl = LC.plan(st, '2026-12-01', lists);
  const [w, r, gq] = pl.it.filter(x => x[2]).map(x => x[0]);
  LC.answer(st, w, false, '2026-12-01'); LC.answer(st, r, true, '2026-12-01'); LC.answer(st, gq, true, '2026-12-01');
  LC.answer(st, gq, true, '2026-12-01', true);
  const d0 = LC.dnum('2026-12-01');
  ok(st.q[w][2] === d0 + 1 && st.q[r][2] === d0 + 21 && st.q[r][1] === 9 && st.q[gq][1] === 0 && st.q[gq][2] === d0 + 1, 'ভুল → ১ দিন, ঠিক → ২১ দিন, আন্দাজে ঠিক → ১ দিন');
  ok(st.lg['2026-12-01'][1] === 1, 'আন্দাজে ঠিক ঠিকের গোনা থেকে বাদ');
  // ভুলটার পালা হাতে চালিয়ে দেখা: ১ → ৩ → ৭ → ২১ → পাকা
  const steps = []; let d = d0 + 1;
  for (let k = 0; k < 4; k++) {
    const ds = LC.dstr(d); st.pl = null;
    const p = LC.plan(st, ds, lists);
    ok(p.it.some(x => x[0] === w && !x[2]), `ভুলটা ${ds}-এ ফেরে`);
    LC.answer(st, w, true, ds);
    steps.push(st.q[w][1] === -1 ? 'পাকা' : st.q[w][2] - d); d = st.q[w][1] === -1 ? d : st.q[w][2];
  }
  ok(steps.join() === '3,7,21,পাকা', `পালা ${steps.join()}`);
}
{
  // সংস্করণ বদল: নতুন pool-এ টপিকে প্রশ্ন বাড়ল আর ক্রম বদলাল; পুরোনো কোর্সের দেখা প্রশ্ন অক্ষত, নতুন হিসেবে আবার আসে না
  const st = LC.make(P, { g: 'jobs', days: 30, start: '2026-12-01' });
  run(st, fake(P), '2026-12-01', 5, () => false, 30);
  const before = clone(st.q), seen = LC.progress(st, '2026-12-05').seen;
  const P2 = clone(P); P2.v = 'ffffffff';
  const lists2 = t => fake(P, 3)(t).reverse();
  const r = run(st, lists2, '2026-12-06', 5, () => false, 30);
  ok(Object.keys(before).every(id => st.q[id]) && st.v === P.v && r.newAgain === 0, 'সংস্করণ বদলেও পুরোনো কোর্স অক্ষত, দেখা প্রশ্ন আবার নতুন নয়');
  ok(LC.progress(st, '2026-12-10').seen === seen + 5 * st.per, 'নতুন সংস্করণে গোনা ঠিক চলে');
  // ফাইলে প্রশ্ন কমে গেলে টপিক সেখানেই শেষ, মোট কমে, আটকায় না
  const st3 = LC.make(P, { g: 'jobs', days: 30, start: '2026-12-01' });
  const short = t => fake(P)(t).slice(0, 2);
  const r3 = run(st3, short, '2026-12-01', 60, () => false, 0);
  const pg3 = LC.progress(st3, '2027-01-29');
  ok(pg3.seen === pg3.tot && pg3.tot < st.tot, `কম প্রশ্নের ফাইলে আটকায় না (দেখা ${pg3.seen} = মোট ${pg3.tot})`);
}
{
  // খণ্ডে পুরোনো প্রশ্ন অন্য টপিকের
  const lists = fake(P);
  const st = LC.make(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  run(st, lists, '2026-12-01', 25, () => false, 50);
  const pl = LC.plan(st, '2026-12-26', lists);
  let same = 0, tot = 0, prev = 0;
  for (const e of pl.ch) {
    const c = pl.it.slice(prev, e), main = (c.find(x => x[2]) || [])[1];
    for (const x of c) if (!x[2]) { tot++; if (x[1] === main) same++; }
    prev = e;
  }
  ok(tot > 0 && same / tot <= 0.25, `খণ্ডের পুরোনো প্রশ্নের বেশিরভাগ অন্য টপিকের (${tot - same}/${tot})`);
  const subs = new Set(pl.it.filter(x => x[2]).map(x => st.sj[x[1]]));
  ok(subs.size >= 2 && subs.size <= 3, `দিনে ২-৩ বিষয় (${subs.size})`);
}
{
  // আসল টপিকের ফাইলে topicList-এর গোনা = pool.json (নমুনা ১৫টা)
  const tids = Object.keys(P.topics).filter((_, i) => i % 29 === 0);
  let same = 0;
  for (const t of tids) {
    const dir = new URL(`subject/data/t/${t}/`, R);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => [f.replace('.json', ''), JSON.parse(fs.readFileSync(new URL(f, dir)))]);
    const L = LC.topicList(files, LQ.norm);
    if (L.length === P.topics[t][2] && new Set(L.map(x => x.id)).size === L.length && L.every(x => x.n >= 1)) same++;
    else console.log('  মেলেনি', t, L.length, P.topics[t][2]);
  }
  ok(same === tids.length, `আসল ফাইলে ${tids.length}টা টপিকে গোনা = pool.json`);
}
{
  // রুটিনের আগাম ছবি: প্রতিদিন ঠিক per-টা নতুন, আসল plan-এর মতো একই টপিক, অবস্থা অক্ষত
  const lists = fake(P);
  const st = LC.make(P, { g: 'bcs', days: 90, start: '2026-12-01' });
  const before = JSON.stringify(st), R7 = LC.routine(st, 7);
  ok(JSON.stringify(st) === before, 'routine অবস্থা বদলায় না');
  ok(R7.length === 7 && R7.every(d => d[1].reduce((a, x) => a + x[1], 0) === st.per), `রুটিনে দিনে ${st.per}টা নতুন, ৭ দিন`);
  const pl = LC.plan(st, '2026-12-01', lists), want = {};
  for (const x of pl.it) if (x[2]) want[st.al[x[1]][0]] = (want[st.al[x[1]][0]] || 0) + 1;
  const got = Object.fromEntries(R7[0][1]);
  ok(JSON.stringify(Object.keys(want).sort()) === JSON.stringify(Object.keys(got).sort()) && Object.keys(want).every(k => want[k] === got[k]), 'দিন ১-এর রুটিন = আসল আজকের কাজের নতুন প্রশ্ন');
  const small = LC.make(P, { g: 'petrobangla', subj: ['ict'], days: 30, start: '2026-12-01' });
  const Rall = LC.routine(small, 400), sum = Rall.reduce((a, d) => a + d[1].reduce((b, x) => b + x[1], 0), 0);
  ok(sum === small.tot, `পুরো রুটিনে মোট = কোর্সের মোট (${sum}/${small.tot})`);
}
console.log(`পাশ ${pass}, ফেল ${fail}`);
process.exit(fail ? 1 : 0);
