// কোর্সের ঝুড়ির পরীক্ষা (ক-১): node tools/course/test_pool.mjs
// courses/pool.json-এর গোনা আসল ফাইলের সঙ্গে মেলে কি না, ক্রম, ভার, আকার দেখে। এক করার নিয়ম JS-এ (LQ.norm) আবার চালায়।
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const LQ = createRequire(import.meta.url)('../../js/search-norm.js');
const R = new URL('../../', import.meta.url);
const raw = fs.readFileSync(new URL('courses/pool.json', R));
const P = JSON.parse(raw);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ফেল:', m); } };
ok(/^[0-9a-f]{8}$/.test(P.v), 'v আছে');
ok(zlib.gzipSync(raw, { level: 9 }).length <= 60 * 1024, 'gzip ≤৬০ KB');
const ex = JSON.parse(fs.readFileSync(new URL('subject/idx/exams.json', R)));
ok(JSON.stringify(Object.keys(P.groups)) === JSON.stringify(ex.exams.map(e => e.id)), '৮টা দল, exams.json-এর ক্রমে');
for (const [g, G] of Object.entries(P.groups)) {
  ok(G.u === G.t.reduce((a, [t]) => a + P.topics[t][2], 0), `${g}: দলের গোনা = টপিকের যোগ`);
  ok(G.t.every((x, i) => i === 0 || G.t[i - 1][1] >= x[1]), `${g}: জোরের ক্রম`);
  ok(new Set(G.t.map(x => x[0])).size === G.t.length, `${g}: টপিক একবারই`);
  const subs = new Set(G.subj.map(s => s[0]));
  ok(G.t.every(([t]) => subs.has(P.topics[t][1])) && [...subs].every(s => G.t.some(([t]) => P.topics[t][1] === s)), `${g}: প্রতিটা বিষয়ে টপিক আছে, বাইরের বিষয় নেই`);
  const e = ex.exams.find(x => x.id === g), marks = e.subj.some(s => s[2]);
  ok(G.subj.every(([s, , w]) => w === (marks ? e.subj.find(x => x[0] === s)[2] : e.subj.find(x => x[0] === s)[1])), `${g}: ভার exams.json থেকে`);
}
// নমুনা ২০টা টপিকে গোনা আবার (JS-এর norm দিয়ে, পাইথনের সঙ্গে মেলে কি না)
const tids = Object.keys(P.topics).filter((_, i) => i % 19 === 0);
let same = 0;
for (const t of tids) {
  const seen = new Map(), dir = new URL(`subject/data/t/${t}/`, R);
  for (const f of fs.readdirSync(dir).filter(f => /^[bx]\d+\.json$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    for (const q of JSON.parse(fs.readFileSync(new URL(f, dir)))) {
      if (!q.id || !q.q) continue;
      const o = q.o || [], key = LQ.norm(q.q + ' ' + o.map(String).join(' '));
      if (key.length < 3) continue;
      const a = Number.isInteger(q.a) && q.a >= 0 && q.a < o.length ? String(o[q.a]) : '?';
      const r = seen.get(key) || { a: new Set() }; r.a.add(a); seen.set(key, r);
    }
  }
  const u = [...seen.values()].filter(r => r.a.size === 1 && !r.a.has('?')).length;
  if (u === P.topics[t][2]) same++; else console.log('  মেলেনি', t, u, P.topics[t][2]);
}
ok(same === tids.length, `নমুনা ${tids.length}টা টপিকে JS-এর গোনা = পাইথনের`);
console.log(`পাশ ${pass}, ফেল ${fail}`);
process.exit(fail ? 1 : 0);
