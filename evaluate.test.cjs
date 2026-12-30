'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluate, pool } = require('./evaluate.cjs');

const hit = (score, d = 30) => ({ score, d });
function grid(size) {
  const ref = new Uint8Array(size);
  ref.valid = new Uint8Array(size).fill(1);
  return [Array(size).fill(null), Array(size).fill(null), ref];
}

test('coverage tie selects June, never overwrites a low score and excludes invalid targets', () => {
  const [a, b, ref] = grid(7);
  a.splice(0, 5, hit(127), hit(128), hit(200), hit(0), hit(230, 30.01));
  b.splice(0, 7, hit(255, 0), hit(130), null, null, hit(128), hit(0), hit(255));
  ref.set([255, 128, 127, 20, 128, 200, 255]);
  ref.valid[6] = 0;
  const r = evaluate(1, 7, 1, a, b, ref);
  assert.deepEqual([r.valid, r.june, r.july, r.primary], [6, 4, 4, 'june']);
  assert.deepEqual([r.overlap, r.disagree, r.disagreeAgreed, r.bothHigh, r.bothAgreed], [2, 1, 1, 1, 1]);
  assert.deepEqual([r.baseline, r.extra, r.covered, r.gain], [4, 2, 6, 0.5]);
  assert.deepEqual([r.extraRefHigh, r.extraHigh, r.extraAgreed], [2, 1, 1]);
  assert.deepEqual([r.baselineHigh, r.baselineAgreed, r.mergedHigh, r.mergedAgreed], [2, 1, 3, 2]);
  assert.equal(evaluate(1, 7, 1, a, b, ref, 15, 255).primary, 'july');
});

test('controls share eligible cells, reject row wrapping and skip a masked offset', () => {
  const [a, b, ref] = grid(80);
  for (const i of [0, 1, 2, 3]) a[i] = hit(100);
  for (const i of [16, 39, 40, 58]) b[i] = hit(255);
  ref.valid[50] = 0;
  for (const i of [0, 16, 24, 39, 40, 58]) ref[i] = 128;
  const r = evaluate(2, 40, 2, a, b, ref);
  assert.equal(r.extraHigh, 4);
  assert.deepEqual(r.control, {
    n: 1, offsets: [-16, -8, 0, 8, 16], matches: [1, 0, 1, 1, 0], rates: [1, 0, 1, 1, 0]
  });
});

test('pool keeps each winner and weights rates by the actual denominator', () => {
  const [a, b, ref] = grid(40);
  a.fill(hit(200), 0, 4);
  b[16] = hit(200);
  ref[16] = 200;
  const one = evaluate(1, 40, 1, a, b, ref);
  b[17] = hit(200);
  ref.fill(0);
  const two = evaluate(2, 40, 1, b, a, ref);
  assert.equal(two.primary, 'july');
  const r = pool([one, two]);
  assert.deepEqual([r.baseline, r.extra, r.mergedHigh, r.extraAgreement], [8, 3, 11, 1 / 3]);
  assert.deepEqual([r.control.n, r.control.matches[2], r.control.rates[2]], [3, 1, 1 / 3]);
  assert.throws(() => pool([one, one]), /distinct turns/);
  assert.throws(() => pool([one, { ...two, threshold: 160 }]), /settings/);
});

test('undefined rates are null and a missing target mask is rejected', () => {
  const [a, b, ref] = grid(1);
  const r = evaluate(3, 1, 1, a, b, ref);
  assert.deepEqual([r.gain, r.extraAgreement, r.extraPrevalence, ...r.control.rates], Array(8).fill(null));
  assert.throws(() => evaluate(3, 1, 1, a, b, new Uint8Array(1)), RangeError);
});
