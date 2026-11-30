// node tools/search/test_norm.mjs   (js/search-norm.js-এর পরীক্ষা; একই জোড়া পাইথনেও)
// node tools/search/test_norm.mjs --dump  → প্রতিটা লেখার ফল JSON-এ (পাইথনের পরীক্ষা মেলায়)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const LQ = require('../../js/search-norm.js');
const { cases } = JSON.parse(readFileSync(new URL('./norm_cases.json', import.meta.url)));

if (process.argv.includes('--dump')) {
  const out = {};
  for (const c of cases) for (const s of [c.a, c.b]) out[s] = [LQ.norm(s), LQ.lat(s), LQ.skel(s), LQ.toBn(s)];
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}
let pass = 0, fail = 0;
for (const c of cases) {
  let ok, got;
  if (c.k === 'lat') { got = [LQ.lat(c.a), LQ.lat(c.b)]; ok = got[0] === got[1] && got[0] !== ''; }
  else if (c.k === 'norm') { got = [LQ.norm(c.a), LQ.norm(c.b)]; ok = got[0] === got[1]; }
  else if (c.k === 'ne') { got = [LQ.lat(c.a), LQ.lat(c.b)]; ok = got[0] !== got[1]; }
  else if (c.k === 'bn') { got = [LQ.norm(LQ.toBn(c.a)), LQ.norm(c.b)]; ok = got[0] === got[1]; }
  if (ok) pass++; else { fail++; console.log('FAIL', c.k, c.a, '|', c.b, '→', got.join(' | ')); }
}
if (LQ.dist('kitten', 'sitting') !== 3 || LQ.dist('', 'abc') !== 3) { fail++; console.log('FAIL dist'); } else pass++;
console.log(`pass ${pass} · fail ${fail}`);
process.exit(fail ? 1 : 0);
