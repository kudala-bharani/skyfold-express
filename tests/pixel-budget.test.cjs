'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const resolution = import('../src/resolution.js');

function feed(budget, frames, ...intervals) {
  let changes = 0;
  for (let i = 0; i < frames; i++) {
    if (budget.sample(intervals[i % intervals.length])) changes++;
  }
  return changes;
}

test('the drawing buffer respects density and pixel caps at every display size', async () => {
  const { PixelBudget } = await resolution;
  for (const [quality, limit] of [
    [1, 1740000],
    [2, 3240000],
  ]) {
    const budget = new PixelBudget(quality);
    for (const [width, height, dpr] of [
      [390, 844, 3],
      [1280, 720, 1],
      [1440, 900, 2],
      [1920, 1080, 1.25],
      [3840, 2160, 1],
      [5120, 2880, 2],
      [2880, 5120, 0.5],
    ]) {
      const ratio = budget.ratio(width, height, dpr);
      assert.equal(ratio, Math.min(dpr, 1.8, Math.sqrt(limit / (width * height))));
      assert.ok(Math.floor(width * ratio) * Math.floor(height * ratio) <= limit);
    }
  }
});

test('30 FPS, including uneven pacing and isolated stalls, keeps full detail', async () => {
  const { PixelBudget } = await resolution;
  const budget = new PixelBudget(2);
  const initial = budget.ratio(1920, 1080, 2);
  assert.equal(feed(budget, 600, 1 / 30), 0);
  assert.equal(feed(budget, 600, 1 / 60, 3 / 60), 0);
  for (let i = 0; i < 10; i++) {
    assert.equal(feed(budget, 5, NaN, 0, -1, Infinity, 6), 0);
    assert.equal(feed(budget, 60, 1 / 30), 0);
  }
  assert.equal(budget.ratio(1920, 1080, 2), initial);
});

test('sustained slow frames lower 4K and 5K cost in bounded steps', async () => {
  const { PixelBudget } = await resolution;
  for (const quality of [1, 2]) {
    for (const [width, height] of [
      [3840, 2160],
      [5120, 2880],
    ]) {
      for (const fps of [25, 20, 8]) {
        const budget = new PixelBudget(quality);
        const ratio = () => budget.ratio(width, height, 1);
        const initial = ratio();
        assert.equal(feed(budget, fps, 1 / fps), 0);
        assert.equal(feed(budget, 2 * fps, 1 / fps), 1);
        assert.ok(ratio() < initial);
        assert.equal(feed(budget, 10 * fps, 1 / fps), 2);
        assert.ok(ratio() >= initial * 0.5 && ratio() <= initial * 0.6);
        assert.equal(feed(budget, 600, 1 / fps), 0);
        assert.equal(budget.ratio(1280, 720, 1), 0.67);
      }
    }
  }
});
