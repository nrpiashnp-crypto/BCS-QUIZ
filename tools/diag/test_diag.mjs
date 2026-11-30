// অবস্থা-যাচাইয়ের ঝুড়ির পরীক্ষা (ক-০ক): node tools/diag/test_diag.mjs
// courses/diag/<দল>.json আর <দল>.e.json পড়ে বণ্টন, একমুখী আসন, ঝুড়ি, ব্যাখ্যা, অনন্য id দেখে।
import fs from 'node:fs';
const D = new URL('../../courses/diag/', import.meta.url);
const ex = JSON.parse(fs.readFileSync(new URL('../../subject/idx/exams.json', import.meta.url)));
const GROUPS = ex.exams.map(e => e.id);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ফেল:', m); } };
const count = (doc, n) => { const c = {}; for (const i of doc.seats.slice(0, n)) { const s = doc.subj[i][0]; c[s] = (c[s] || 0) + 1; } return c; };
for (const g of GROUPS) {
  const doc = JSON.parse(fs.readFileSync(new URL(g + '.json', D)));
  const exp = JSON.parse(fs.readFileSync(new URL(g + '.e.json', D)));
  ok(doc.v === exp.v && /^[0-9a-f]{8}$/.test(doc.v), g + ': v মেলে');
  ok(doc.seats.length === 200 && JSON.stringify(doc.sizes) === '[15,30,60,120,150,200]', g + ': ২০০ আসন, ৬ মাপ');
  // ছোট মাপেও প্রতি বিষয়ে অন্তত ১টা
  const c15 = count(doc, 15);
  ok(doc.subj.every(s => c15[s[0]] >= 1), g + ': ১৫-তে প্রতি বিষয়ে ≥১');
  // একমুখী: বড় মাপে কোনো বিষয়ের আসন কমে না
  let mono = true;
  for (let k = 1; k < doc.sizes.length; k++) { const a = count(doc, doc.sizes[k - 1]), b = count(doc, doc.sizes[k]); for (const s in a) if ((b[s] || 0) < a[s]) mono = false; }
  ok(mono, g + ': বড় মাপ ছোটটার ওপর গড়ে');
  // ২০০-তে ভারের অনুপাত (±২)
  const c200 = count(doc, 200), W = doc.subj.reduce((x, s) => x + s[2], 0);
  ok(doc.subj.every(s => Math.abs(c200[s[0]] - 200 * s[2] / W) <= 2), g + ': ২০০-তে ভারের অনুপাত ±২');
  // ঝুড়ি: ৬০ পর্যন্ত প্রতি বিষয়ে আসনের চেয়ে বেশি প্রশ্ন (দুই ধাপে বাছার জায়গা)
  const c60 = count(doc, 60);
  ok(doc.subj.every(s => doc.pool[s[0]].length >= Math.ceil(c60[s[0]] * 1.5)), g + ': ৬০-এ বাছার জায়গা আছে');
  const ids = new Set(); let good = true, dup = false, tn = true, ee = true;
  for (const s of doc.subj) for (const r of doc.pool[s[0]]) {
    const [id, tid, n, L, q, o, a] = r;
    if (ids.has(id)) dup = true; ids.add(id);
    if (!(typeof q === 'string' && q && Array.isArray(o) && o.length === 4 && a >= 0 && a < 4 && n >= 1 && ['', 'e', 'm', 'h'].includes(L))) good = false;
    if (!doc.tn[tid]) tn = false;
    if (!exp.e[id] || exp.e[id].replace(/<[^>]+>/g, '').trim().length < 20) ee = false;
  }
  ok(!dup, g + ': একই প্রশ্ন দুবার নয়'); ok(good, g + ': সারির গড়ন ঠিক'); ok(tn, g + ': টপিকের নাম আছে'); ok(ee, g + ': প্রতিটার ব্যাখ্যা আছে');
  // টপিক ছড়ানো: ১৫-তে একই টপিক ২ বারের বেশি নয়
  const pos = {}, t15 = {};
  for (const i of doc.seats.slice(0, 15)) { const s = doc.subj[i][0]; const r = doc.pool[s][pos[s] = (pos[s] || 0)]; pos[s]++; t15[r[1]] = (t15[r[1]] || 0) + 1; }
  ok(Object.values(t15).every(v => v <= 2), g + ': ১৫-তে টপিক ছড়ানো');
}
// বিসিএস-এ পিএসসির নম্বর-অনুপাত
const bcs = JSON.parse(fs.readFileSync(new URL('bcs.json', D)));
ok(bcs.subj.find(s => s[0] === 'bangla')[2] === 30 && bcs.subj.find(s => s[0] === 'geography')[2] === 10, 'bcs: ভার = পিএসসির নম্বর');
ok(!bcs.subj.find(s => s[0] === 'law'), 'bcs: নম্বর নেই এমন বিষয় বাদ');
console.log(`পাশ ${pass}, ফেল ${fail}`);
process.exit(fail ? 1 : 0);
