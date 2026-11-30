// node tools/search/test_index.mjs — ছোট সূচির পরীক্ষা: নমুনা খোঁজায় প্রথম ৩-এ ঠিক টপিক (লক্ষ্য ≥৯০%)
// নমুনা: [প্রার্থী যা লেখে, যে টপিক আসা উচিত]। বাংলা, বাংলিশ, ভুল বানান, বিভক্তি, ইংরেজি নাম মিশিয়ে।
const SAMPLE = [
  ['সমাস', 'bn-gram-samas'], ['shomas', 'bn-gram-samas'], ['সমাসের', 'bn-gram-samas'],
  ['বিপরীত শব্দ', 'bn-gram-antonyms'], ['প্রবাদ প্রবচন', 'bn-gram-proverbs'], ['নত্ব সত্ব', 'bn-gram-natva-satva'],
  ['ভাষা আন্দোলন', 'bda-pakistan-language-movement'], ['vasha andolon', 'bda-pakistan-language-movement'],
  ['ছয় দফা', 'bda-pakistan-six-points'], ['choy dofa', 'bda-pakistan-six-points'],
  ['অপারেশন সার্চলাইট', 'bda-liberation-genocide'], ['সেক্টর', 'bda-liberation-sectors'],
  ['স্বাধীন বাংলা বেতার', 'bda-liberation-betar'], ['মৌলিক অধিকার', 'bda-constitution-rights'],
  ['moulik odhikar', 'bda-constitution-rights'], ['ছিটমহল', 'bda-territory-enclaves'], ['chitmohol', 'bda-territory-enclaves'],
  ['জনশুমারি', 'bda-people-census'], ['মেগা প্রকল্প', 'bda-infrastructure-mega-projects'],
  ['পদ্মা সেতু', 'bda-infrastructure-mega-projects'], ['শেয়ারবাজার', 'econ-capital-market'],
  ['হিসাববিজ্ঞান', 'econ-accounting'], ['প্রিপোজিশন', 'eng-grammar-prepositions'], ['preposition', 'eng-grammar-prepositions'],
  ['উক্তি', 'eng-grammar-narration'], ['ভিক্টোরীয় যুগ', 'eng-lit-victorian'], ['ভূমিকম্প', 'geo-physical-landforms'],
  ['দূষণ', 'geo-environment-pollution'], ['দুষন', 'geo-environment-pollution'], ['লজিক গেট', 'ict-number-logic'],
  ['OSI মডেল', 'ict-network-protocols'], ['ডেটাবেজ', 'ict-data-dbms'], ['সাইবার অপরাধ', 'ict-security-cyber'],
  ['জাতিসংঘ', 'intl-orgs-un'], ['jatisongho', 'intl-orgs-un'], ['UNESCO', 'intl-orgs-un'],
  ['দণ্ডবিধি', 'law-penal'], ['ল.সা.গু', 'math-arith-lcm-hcf'], ['শতকরা', 'math-arith-percent'], ['shotokora', 'math-arith-percent'],
  ['লগারিদম', 'math-algebra-indices-log'], ['চুম্বক', 'sci-magnet'], ['chumbok', 'sci-magnet'], ['তাপ', 'sci-heat'],
  ['বংশগতি', 'sci-genetics'], ['পলিমার', 'sci-polymer'],
];
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const LQ = require('../../js/search-norm.js');
const idx = JSON.parse(readFileSync(new URL('../../search/idx.json', import.meta.url)));
const t0 = Date.now(); const P = LQ.prep(idx); const tp = Date.now() - t0;
const ids = new Set(idx.t.map(r => r[0]));
let ok = 0, bad = 0, slow = 0;
for (const [q, want] of SAMPLE) {
  if (!ids.has(want)) { console.log('নেই টপিক', want); bad++; continue; }
  const a = Date.now(); const r = LQ.find(P, q, 10); const ms = Date.now() - a; slow = Math.max(slow, ms);
  const top3 = r.filter(x => x.k === 't').slice(0, 3).map(x => idx.t[x.i][0]);
  if (top3.includes(want)) ok++; else { bad++; console.log('MISS', q, '→', top3.map(id => id + ':' + idx.t.find(t => t[0] === id)[1]).join(' , '), '| চাই', want); }
}
const ex = LQ.find(P, '৪৫তম বিসিএস', 3).filter(x => x.k === 'x').map(x => idx.x[x.i][1]);
console.log('পরীক্ষা "৪৫তম বিসিএস" →', ex.join(' '));
const pct = Math.round(100 * ok / SAMPLE.length);
console.log(`ঠিক ${ok}/${SAMPLE.length} (${pct}%) · prep ${tp}ms · সবচেয়ে ধীর খোঁজা ${slow}ms`);
process.exit(pct >= 90 && ex[0] === '/bcs/45/' ? 0 : 1);
