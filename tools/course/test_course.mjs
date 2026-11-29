// কোর্সের ইঞ্জিনের পরীক্ষা (ক-২): node tools/course/test_course.mjs
// js/course.js — বানানো, আজকের কাজ, ফিরে আসা, দিন বাদ, অগ্রগতি, সংস্করণ; ১৪০ দিনের নকল চালনা; আসল ফাইলে loadTopic।
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const LC = req('../../js/course.js');
const LQ = req('../../js/search-norm.js');
const R = new URL('../../', import.meta.url);
const P = JSON.parse(fs.readFileSync(new URL('courses/pool.json', R)));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ফেল:', m); } };
const clone = o => JSON.parse(JSON.stringify(o));
// নকল টপিক: id = টপিক#i, n কমে
const fake = c => tid => Promise.resolve(Array.from({ length: (c.T.find(x => x[0] === tid) || [, , 0])[2] + 5 }, (_, i) => ({ id: tid + '#' + i, n: 9 - (i % 9) })));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// ১. দিন আর তারিখ
ok(LC.dateOf(LC.dayOf(Date.parse('2026-11-29T20:00:00Z'))) === '2026-11-30', 'ঢাকার রাত ২টা = পরের দিন');
ok(LC.dateOf(LC.dayOf(Date.parse('2026-11-29T17:59:00Z'))) === '2026-11-29', 'ঢাকার রাত ১১:৫৯ = সেই দিন');
ok(LC.dayFrom(LC.dateOf(20786)) === 20786, 'তারিখ ↔ দিন');

// ২. বানানো
const S = LC.dayFrom('2026-12-01');
const c90 = LC.plan(P, { g: 'bcs', days: 90, start: S });
ok(c90.take <= 90 * LC.MAX_NEW && c90.per <= LC.MAX_NEW, 'বিসিএস ৯০ দিন: দিনে নতুন ≤৪৫');
ok(c90.take + c90.dropQ === c90.total && c90.total === P.groups.bcs.u, 'নেওয়া + বাদ = মোট');
ok(c90.T.every((x, i) => i === 0 || P.groups.bcs.t.findIndex(y => y[0] === c90.T[i - 1][0]) < P.groups.bcs.t.findIndex(y => y[0] === x[0])), 'জোরের ক্রমে নেওয়া (বাদ পড়ে কম জরুরি)');
ok(c90.end === S + Math.ceil(c90.take / c90.per) - 1 && c90.v === P.v, 'শেষের দিন নতুনের হারে, সংস্করণ রাখা');
const enU = P.groups.subreg.t.filter(([t]) => P.topics[t][1] === 'english').reduce((a, [t]) => a + P.topics[t][2], 0);
const cEn = LC.plan(P, { g: 'subreg', subj: ['english'], days: Math.ceil(enU / 45) + 5, start: S });
ok(cEn.T.every(x => x[1] === 'english') && cEn.dropQ === 0 && cEn.take === cEn.total, 'এক বিষয়, লম্বা সময়ে কিছু বাদ নেই');
console.log(`বিসিএস ৯০ দিন: মোট ${c90.total}, নেওয়া ${c90.take}, দিনে ${c90.per}, টপিক ${c90.T.length}, বাদ টপিক ${c90.dropT}; সাব-রেজিস্ট্রার ইংরেজি ${cEn.days} দিন: ${cEn.take}, দিনে ${cEn.per}`);
ok(c90.T.reduce((a, x) => a + x[2], 0) === c90.take && new Set(c90.T.map(x => x[1])).size === P.groups.bcs.subj.length, 'ভাগ: যোগ মেলে, সব বিষয় আছে');
{ const by = {}; c90.T.forEach(x => by[x[1]] = (by[x[1]] || 0) + x[2]); ok(Math.abs(by.bangla / by.geography - 3) < 0.2, `বিষয়ের ভারে ভাগ (বাংলা ${by.bangla} : ভূগোল ${by.geography} ≈ ৩০:১০)`); }

// ৩. আজকের নতুনে ২-৩ বিষয়, যোগ = দিনের মাপ
const np = LC.newPlan(c90, c90.per);
const subs = new Set(np.map(([t]) => c90.T.find(x => x[0] === t)[1]));
ok(np.reduce((a, x) => a + x[1], 0) === c90.per && subs.size >= 2 && subs.size <= 3, 'নতুনে ২-৩ বিষয়, যোগ মেলে');

// ৪. ফিরে আসার ধাপ
{
  const c = clone(c90); c.td = { d: S, nw: ['a'], old: [], tid: { a: 'x' }, ch: [], a: {} };
  let r = LC.answer(c, 'a', false, S); ok(r[1] === 0 && r[2] === S + 1, 'ভুল → ১ দিন পরে');
  LC.answer(c, 'a', true, S); ok(c.cards.a[2] === S + 1 && c.cards.a[3] === 1, 'একই দিনে দ্বিতীয় উত্তর গোনা নয় (লক)');
  const seq = []; let d = S + 1;
  for (let i = 0; i < 4; i++) { c.td = { d, nw: [], old: ['a'], tid: { a: 'x' }, ch: [], a: {} }; r = LC.answer(c, 'a', true, d); seq.push(r[2] - d); d = r[2]; }
  ok(JSON.stringify(seq.slice(0, 3)) === '[3,7,21]' && c.cards.a[5] === 1, 'ঠিক হলে ৩, ৭, ২১; তারপর পাকা');
  const c2 = clone(c90); c2.td = { d: S, nw: ['b', 'g'], old: [], tid: { b: 'x', g: 'x' }, ch: [], a: {} };
  ok(LC.answer(c2, 'b', true, S)[2] === S + 21, 'প্রথমবারেই ঠিক → ২১ দিন পরে');
  c2.td.d = S + 21; c2.td.a = {}; ok(LC.answer(c2, 'b', true, S + 21)[5] === 1, '২১ দিন পরেও ঠিক → পাকা');
  c2.td = { d: S, nw: ['g'], old: [], tid: { g: 'x' }, ch: [], a: {} };
  LC.answer(c2, 'g', true, S); LC.answer(c2, 'g', true, S, true);
  ok(c2.cards.g[2] === S + 1 && c2.cards.g[4] === 1, 'আন্দাজে ঠিক → ঠিক গোনা, কিন্তু কাল আবার');
}

// ৫. ১৪০ দিনের নকল চালনা (৯০ দিনের কোর্স; প্রতি ৭ দিনে ১ দিন বাদ, ৬০-৬৯ দিন পুরো বাদ)
{
  const c = clone(c90), get = fake(c);
  let maxOld = 0, maxNew = 0, dup = 0, badCh = 0, endOk = true; const seenNew = new Set();
  for (let d = S; d < S + 140; d++) {
    const k = d - S;
    if (k % 7 === 6 || (k >= 60 && k < 70)) continue;
    const before = LC.endDay(c, d);
    const td = await LC.today(c, d, get);
    const again = await LC.today(c, d, get);
    if (again !== td) dup++;
    maxOld = Math.max(maxOld, td.old.length); maxNew = Math.max(maxNew, td.nw.length);
    td.nw.forEach(id => { if (seenNew.has(id)) dup++; seenNew.add(id); });
    if (td.ch.some((ch, i) => ch.length > 10 || (i < td.ch.length - 1 && ch.length !== 10))) badCh++;
    if (td.ch.flat().length !== td.nw.length + td.old.length) badCh++;
    for (const id of td.ch.flat()) LC.answer(c, id, rnd() < 0.7, d);
    if (LC.newLeft(c) && LC.endDay(c, d) !== before) endOk = false; // নিয়মিত দিনে তারিখ নড়ে না
  }
  ok(maxOld <= 15, `পুরোনো রোজ ≤১৫ (সর্বোচ্চ ${maxOld})`);
  ok(maxNew <= c.per, `নতুন রোজ ≤দিনের মাপ (${maxNew}/${c.per})`);
  ok(dup === 0, 'একই নতুন প্রশ্ন দুবার নয়, একই দিনে একই কাজ');
  ok(badCh === 0, '১০টির খণ্ড, সবকটা প্রশ্ন খণ্ডে');
  ok(endOk, 'যেদিন পড়া হয়, শেষের তারিখ নড়ে না');
  ok(LC.newLeft(c) === 0 && seenNew.size === c.take, `১৪০ দিনে সব নতুন শেষ (${seenNew.size}/${c.take})`);
  const pr = LC.progress(c, S + 139);
  ok(pr.seen === c.take && pr.pct === 100 && pr.subj.length === P.groups.bcs.subj.length, `অগ্রগতি: দেখা ১০০%, পাকা ${pr.ripe}`);
  console.log(`  ১৪০ দিন পরে: পাকা ${pr.ripe}, ফেরার পালা পেরিয়ে জমে আছে ${LC.oldPlan(c, S + 139).length >= 15 ? Object.values(c.cards).filter(r => !r[5] && r[2] <= S + 139).length : 'কম'}`);
  const last = Math.max(...Object.keys(c.log).map(Number));
  ok(last > c90.end, `দিন বাদে শেষ পিছিয়েছে (${LC.dateOf(c90.end)} → ${LC.dateOf(last)})`);
}

// ৬. দিন বাদ: শেষের তারিখ ঠিক ততদিন পিছায়
{
  const c = clone(c90), get = fake(c);
  for (let d = S; d < S + 5; d++) { const td = await LC.today(c, d, get); td.ch.flat().forEach(id => LC.answer(c, id, true, d)); }
  const e1 = LC.endDay(c, S + 4);
  ok(e1 === S + 4 + Math.ceil(LC.newLeft(c) / c.per), 'আজ শেষ হলে কাল থেকে গোনা');
  ok(LC.endDay(c, S + 8) === e1 + 3, '৩ দিন বাদ (৫-৭) → তারিখ ৩ দিন পিছায়');
  const p = LC.progress(c, S + 4);
  ok(p.week.slice(2).every(x => x > 0) && p.week.slice(0, 2).every(x => x === 0), '৭ দিনের বাবল');
}

// ৭. খণ্ডে পুরোনো নিজের টপিকের খণ্ড এড়ায়
{
  const only = LC.chunks([], Array.from({ length: 15 }, (_, i) => 'o#' + i), id => id);
  ok(only.length === 2 && only[0].length === 10 && only[1].length === 5, 'শুধু পুরোনো ১৫টা → ১০ + ৫');
  const tidOf = id => id.split('#')[0];
  const ch = LC.chunks(['a#1', 'a#2', 'a#3', 'a#4', 'a#5', 'a#6', 'a#7', 'b#1', 'b#2', 'b#3'], ['a#9', 'b#9', 'c#9'], tidOf);
  ok(ch.length === 2 && ch[0].length === 10 && ch[1].length === 3, 'খণ্ডের মাপ');
  ok(ch[0].filter(x => x.endsWith('#9')).every(x => tidOf(x) !== 'a'), 'পুরোনো ভিন্ন টপিকের');
}

// ৮. সংস্করণ বদল: pool.json বদলালেও পুরোনো কোর্স একই
{
  const c = clone(c90), P2 = clone(P);
  P2.v = 'ffffffff'; P2.groups.bcs.t.reverse(); P2.topics[c.T[0][0]][2] = 1;
  const keep = JSON.stringify(c.T);
  const td = await LC.today(c, S, fake(c));
  ok(JSON.stringify(c.T) === keep && c.v === P.v && td.nw.length === c.per, 'পুরোনো কোর্স নিজের টপিক-তালিকায় চলে');
  const cn = LC.plan(P2, { g: 'bcs', days: 90, start: S });
  ok(cn.v === 'ffffffff' && cn.T[0][0] !== c.T[0][0], 'নতুন কোর্স নতুন সংস্করণে');
  const a = LC.plan(P, { g: 'bcs', days: 90, start: S }), b = LC.plan(P, { g: 'bcs', days: 90, start: S });
  ok(JSON.stringify(a) === JSON.stringify(b), 'একই বাছাইয়ে একই কোর্স');
}

// ৯. আসল ফাইলে টপিক নামানো: গোনা pool.json-এর সঙ্গে মেলে
{
  const fj = p => fs.promises.readFile(new URL(p, R), 'utf8').then(JSON.parse);
  for (const tid of ['sci-light', 'bda-colonial-partition-1905', Object.keys(P.topics)[200]]) {
    const L = await LC.loadTopic(tid, P.topics[tid][1], fj, LQ.norm);
    ok(L.length === P.topics[tid][2], `${tid}: ${L.length} = pool.json-এর u`);
    ok(L.every((q, i) => i === 0 || L[i - 1].n >= q.n) && L.filter(q => q.n >= 2).length === P.topics[tid][3], `${tid}: বেশি-আসা আগে, r মেলে`);
  }
}

console.log(`পাশ ${pass}, ফেল ${fail}`);
process.exit(fail ? 1 : 0);
