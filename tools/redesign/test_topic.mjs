// Tests for js/topic.js (no browser). Run: node tools/redesign/test_topic.mjs
import { createRequire } from 'module';
import assert from 'assert/strict';
const require = createRequire(import.meta.url);
const LT = require('../../js/topic.js');

let pass = 0;
const clear = () => Object.keys(LT._mem).forEach(k => delete LT._mem[k]);
const t = (name, fn) => { fn(); pass++; console.log('ok', name); };
const fake = (topic) => (url) => {
  const s = url.split('/').pop().replace('.json', ''), n = topic.sets.find(x => x[0] === s)[1];
  return Promise.resolve(Array.from({ length: n }, (_, i) => ({ id: `${s}-${i}`, q: 'q', o: ['a', 'b', 'c', 'd'], a: 0, t: s[0] })));
};
// 20, 4 and 28 question sets, as in the task
const T = { id: 'bda-test-topic', n: 52, b: 20, x: 32, l: 0, sets: [['b1', 20], ['x1', 4], ['x2', 28]] };
const sizes = (segs) => segs.reduce((a, g) => a + g.j - g.i, 0);

async function playRound(topic, src = 'all', goodFn = () => true) {
  const r = LT.round(topic, src);
  if (!r) return null;
  const segs = LT.roundSegs(topic, r);
  const qs = await LT.load(topic, segs, fake(topic));
  qs.slice(r.res.length).forEach((q, i) => LT.answer(topic, q, goodFn(q, i), Date.UTC(2026, 10, 29, 6)));
  return qs;
}

t('order by source', () => {
  assert.deepEqual(LT.order(T, 'b').map(s => s[0]), ['b1']);
  assert.deepEqual(LT.order(T, 'x').map(s => s[0]), ['x1', 'x2']);
  assert.equal(LT.order(T, 'all').length, 3);
});

t('first plan is 10 from b1', () => {
  const segs = LT.plan(T, 'all');
  assert.deepEqual(segs, [{ s: 'b1', i: 0, j: 10 }]);
});

const rounds = [];
await (async () => {
  for (let k = 0; k < 10; k++) { const qs = await playRound(T); if (!qs) break; rounds.push(qs.map(q => q.id)); }
})();
t('rounds of 10 across 20, 4, 28 sets; last round shorter', () => {
  assert.deepEqual(rounds.map(r => r.length), [10, 10, 10, 10, 10, 2]);
  assert.equal(rounds[2][0], 'x1-0');          // third round starts at x1
  assert.equal(rounds[2][3], 'x1-3');
  assert.equal(rounds[2][4], 'x2-0');          // and crosses into x2
  assert.equal(rounds[5][1], 'x2-27');
  const all = rounds.flat(); assert.equal(new Set(all).size, 52);
});
t('progress after all rounds', () => {
  const p = LT.progress(T);
  assert.equal(p.done, 52); assert.equal(p.bubbles, 10); assert.equal(p.ok, 52);
  assert.equal(LT.round(T, 'all'), null);
});

await (async () => {
  Object.keys(LT._mem).forEach(k => delete LT._mem[k]);
  const r = LT.round(T, 'all');
  const qs = await LT.load(T, LT.roundSegs(T, r), fake(T));
  LT.answer(T, qs[0], true); LT.answer(T, qs[1], false); LT.answer(T, qs[2], true);
  // "reload": same round comes back, 3 answered, next question is the 4th
  const r2 = LT.round(T, 'all');
  assert.equal(r2.res.length, 3); assert.deepEqual(r2.at, ['b1', 0]);
  const again = await LT.load(T, LT.roundSegs(T, r2), fake(T));
  assert.equal(again[r2.res.length].id, 'b1-3');
  assert.equal(LT.progress(T).done, 3);
  const w = LT.wrongs(T.id); assert.equal(w.length, 1); assert.equal(w[0].id, 'b1-1'); assert.equal(w[0].lv, 0);
  assert.match(w[0].wd, /^\d{4}-\d\d-\d\d$/); assert.equal(w[0]._s, undefined);
  console.log('ok resume checks');
})();

await (async () => {
  Object.keys(LT._mem).forEach(k => delete LT._mem[k]);
  const a = await playRound(T, 'b'), b = await playRound(T, 'b'), c = await playRound(T, 'b');
  assert.equal(a.length, 10); assert.equal(b.length, 10); assert.equal(c, null);
  // the "all" path now skips the finished b1 set
  assert.deepEqual(LT.plan(T, 'all'), [{ s: 'x1', i: 0, j: 4 }, { s: 'x2', i: 0, j: 6 }]);
  console.log('ok b-only checks');
})();

t('v1 → v2 migration (topic keys and -all keys)', () => {
  clear();
  LT._mem['subj:v1'] = JSON.stringify({ t: {
    'bda-test-topic': { s: { b1: [15, 20, 1] } },
    'bda-all': { s: { x2: [3, 4, 1] } } } });
  const P = LT.state();
  assert.deepEqual(P.t['bda-test-topic'].ds, ['b1']);
  assert.equal(P.t['bda-test-topic'].ok, 15); assert.equal(P.t['bda-test-topic'].no, 5);
  assert.ok(P.pend['bda-all|x2']);
  // the subject page later resolves '-all' ids with the sets file: x group, 2nd entry → topic test-topic, set x1
  const n = LT.migrateAll('bda', { g: [{ kind: 'b', s: [['other', 'b1']] }, { kind: 'x', s: [['other', 'x1'], ['test-topic', 'x1']] }] });
  assert.equal(n, 1);
  const Q = LT.state();
  assert.deepEqual(Q.t['bda-test-topic'].ds, ['b1', 'x1']); assert.equal(Q.pend, undefined);
  assert.equal(LT.progress(T).done, 24);
  assert.deepEqual(LT.plan(T, 'all'), [{ s: 'x2', i: 0, j: 10 }]);
  assert.ok(LT._mem['subj:v1'], 'v1 is kept');
});

t('resolveAll handles year groups', () => {
  const f = { g: [{ kind: '2026', s: [['intl-countries', 'y2026-2'], ['misc', 'y2026-1']] }] };
  assert.deepEqual(LT.resolveAll('ca', f, 'y2026-2'), ['ca-misc', 'y2026-1']);
});

t('wrong book keeps at most 400', () => {
  clear();
  for (let i = 0; i < 450; i++) LT.markWrong({ id: 'q' + i, q: 'x', o: [], a: 0 }, 'bda-test-topic');
  const B = JSON.parse(LT._mem['subj:w']), ks = Object.keys(B);
  assert.equal(ks.length, 400); assert.equal(ks[0], 'q50'); assert.equal(ks[399], 'q449');
});

console.log(`\n${pass} groups passed`);
