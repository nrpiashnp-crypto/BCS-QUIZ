// গ-৪গ: courses/qref.json — জামানতের দিনের পরীক্ষার জন্য সার্ভারের সূচি (শুধু সার্ভার পড়ে)।
// প্রতি টপিকে LC.topicList-এর একই ক্রমে প্রতিটা প্রশ্ন কোন ফাইলের কোন ঘরে, তাই সার্ভার সেদিনের ২-৫টা ফাইলই নামায়।
// গড়ন: {v, t: {টপিক: ["b1 x1 x2" ফাইল, "8 20 20" প্রতিটার দৈর্ঘ্য, "0.0 0.3 1.2 …" ফাইল.ঘর]}}
// দৈর্ঘ্য না মিললে সার্ভার পুরোনো পথে পুরো টপিক পড়ে (ধীর, কিন্তু ঠিক)।
// চালানো: node tools/course/build_qref.mjs   (রিপোর মাথা থেকে; প্রশ্ন তোলার পরে, course_pool.py-এর পরে)
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const LC = require('../../js/course.js'), LQ = require('../../js/search-norm.js');
const rd = p => JSON.parse(readFileSync(p, 'utf8'));
const pool = rd('courses/pool.json'), idx = {}, out = {};
let n = 0;
for (const tid of Object.keys(pool.topics).sort()) {
  const sj = pool.topics[tid][1];
  idx[sj] = idx[sj] || rd('subject/idx/' + sj + '.json');
  const t = (idx[sj].t || []).find(x => x.id === tid);
  const names = (t && t.sets || []).map(x => x[0]).filter(s => /^[bx]\d+$/.test(s))
    .sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
  const raw = names.map(s => rd('subject/data/t/' + tid + '/' + s + '.json'));
  // id-এর জায়গায় "ফাইল.ঘর" বসিয়ে একই topicList চালানো — ক্রম আর বাছাই হুবহু এক
  const files = names.map((s, fi) => [s, raw[fi].map((q, pos) => q && q.id ? {...q, id: fi + '.' + pos} : q)]);
  const L = LC.topicList(files, LQ.norm);
  out[tid] = [names.join(' '), raw.map(r => r.length).join(' '), L.map(q => q.id).join(' ')];
  n += L.length;
}
const s = JSON.stringify({v: pool.v, t: out});
writeFileSync('courses/qref.json', s + '\n');
console.log('টপিক', Object.keys(out).length, 'প্রশ্ন', n, 'আকার', s.length);
