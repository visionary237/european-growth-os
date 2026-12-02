'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fitPower, normCdf, twoProportionTest, sampleSizePerArm } = require('../engine/stats.cjs');

test('fitPower recovers a and b on exact power-law data', () => {
  const pts = [500, 1000, 2000, 4000, 8000].map((x) => ({ x, y: 3 * Math.pow(x, 0.6) }));
  const f = fitPower(pts);
  assert.equal(f.ok, true);
  assert.equal(f.b, 0.6);
  assert.ok(Math.abs(f.a - 3) < 1e-9);
  assert.equal(f.r2, 1);
});

test('fitPower refuses: too few points, no spend variation, non-positive elasticity', () => {
  assert.equal(fitPower([{ x: 1, y: 1 }, { x: 2, y: 2 }]).code, 'insufficient_points');
  assert.equal(fitPower([1, 2, 3, 4].map(() => ({ x: 1000, y: 10 }))).code, 'no_spend_variation');
  assert.equal(fitPower([1000, 2000, 4000, 8000].map((x) => ({ x, y: 1e6 / x }))).code, 'non_positive_elasticity');
});

test('normCdf matches reference values', () => {
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normCdf(1.96) - 0.9750021) < 1e-6);
  assert.ok(Math.abs(normCdf(-1) - 0.1586553) < 1e-6);
});

test('two-proportion z-test: known example', () => {
  // 200/1000 vs 250/1000 → pooled p = 0.225, SE = √(0.225·0.775·0.002) → z ≈ 2.677, p ≈ 0.0074
  const t = twoProportionTest(200, 1000, 250, 1000);
  assert.equal(t.ok, true);
  assert.ok(Math.abs(t.z - 2.677) < 0.002);
  assert.ok(Math.abs(t.pValue - 0.0074) < 0.0003);
  assert.equal(t.absoluteLift, 0.05);
  assert.equal(t.relativeLift, 0.25);
  assert.ok(t.ci95[0] > 0 && t.ci95[1] > t.ci95[0]);
});

test('two-proportion z-test: missing or invalid counts produce explanations, not numbers', () => {
  assert.equal(twoProportionTest(1, 10, null, null).code, 'missing_counts');
  assert.equal(twoProportionTest(1, 0, 1, 10).code, 'empty_group');
  assert.equal(twoProportionTest(11, 10, 1, 10).code, 'invalid_counts');
});

test('sample size per arm: 10% → 12% at α=0.05, power 0.8 ≈ 3,841', () => {
  const n = sampleSizePerArm(0.10, 0.20);
  assert.ok(n >= 3830 && n <= 3850, String(n));
  assert.equal(sampleSizePerArm(0, 0.1), null);
});
