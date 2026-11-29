// Tests for js/rev.js. Run: node tools/redesign/test_rev.mjs
import { createRequire } from 'module';
import assert from 'assert/strict';
const require = createRequire(import.meta.url);
const LR = require('../../js/rev.js');
const LT = require('../../js/topic.js');

const day = (d) => new Date(2026, 10, d, 10).getTime();   // 2026-11-<d>, 10am local
const book = () => JSON.parse(LR._mem['subj:w'] || '{}');
const setBook = (b) => { LR._mem['subj:w'] = JSON.stringify(b); };
let n = 0; const ok = (m) => { n++; console.log('ok', m); };

// 0: wrong on the 1st -> due on the 2nd
setBook({ q1: { id: 'q1', q: 'x', o: [], a: 0, tp: 'bda-a', wd: '2026-11-01', lv: 0 } });
assert.equal(LR.due(book().q1), '2026-11-02');
assert.equal(LR.todays({}, day(1)).length, 0);
assert.equal(LR.todays({}, day(2)).length, 1);
ok('wrong → next day');

// 1: right on the 2nd -> due 5th (3 days)
let x = LR.review(book().q1, true, day(2));
assert.equal(x.lv, 1); assert.equal(x.nd, '2026-11-05');
assert.equal(LR.todays({}, day(4)).length, 0); assert.equal(LR.todays({}, day(5)).length, 1);
ok('right → 3 days');

// 3: right on the 5th -> due 12th (7 days)
x = LR.review(book().q1, true, day(5));
assert.equal(x.lv, 2); assert.equal(x.nd, '2026-11-12');
assert.equal(LR.todays({}, day(11)).length, 0); assert.equal(LR.todays({}, day(12)).length, 1);
ok('right again → 7 days');

// 7: right on the 12th -> leaves the book, counted as learned
x = LR.review(book().q1, true, day(12));
assert.equal(x, null); assert.equal(book().q1, undefined);
assert.deepEqual(LR.counts(day(12)), { all: 0, today: 0, learned: 1 });
ok('right a third time → removed');

// wrong in between resets to 1 day
setBook({ q2: { id: 'q2', tp: 'bda-a', wd: '2026-11-01', lv: 0 } });
LR.review(book().q2, true, day(2));                 // lv1, due 5th
x = LR.review(book().q2, false, day(5));            // wrong -> lv0, due 6th
assert.equal(x.lv, 0); assert.equal(x.nd, '2026-11-06');
x = LR.review(book().q2, true, day(6));             // lv1, due 9th
assert.equal(x.nd, '2026-11-09');
ok('wrong in between → back to 1 day');

// old entries without a date are due today
setBook({ old: { id: 'old', tp: 'sci-light' }, new: { id: 'new', tp: 'bda-b', wd: '2026-11-20', lv: 0 } });
assert.deepEqual(LR.todays({}, day(20)).map(q => q.id), ['old']);
assert.deepEqual(LR.todays({ pre: 'sci' }, day(20)).map(q => q.id), ['old']);
assert.deepEqual(LR.todays({ tid: 'bda-b' }, day(21)).map(q => q.id), ['new']);
ok('undated old wrongs → today; filters by topic and subject');

// month boundary
assert.equal(LR.addDays('2026-11-28', 7), '2026-12-05');
assert.equal(LR.addDays('2026-12-31', 1), '2027-01-01');
ok('dates cross month and year');

// works with what js/topic.js writes
LT._mem['subj:w'] = undefined;
const w = LT.markWrong({ id: 'q9', q: 'x', o: [], a: 0, _s: 'b1', _i: 3 }, 'bda-a', day(3));
assert.equal(LR.due(w), '2026-11-04');
ok('topic.js wrong entry → due next day');

console.log(`\n${n} checks passed`);
