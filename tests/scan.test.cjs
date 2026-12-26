'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../src/journey.js');
async function stage({ index = 0, live = false, seconds = 2, hz = 30, reduce = false, variant = 0 } = {}) {
  const { Journey } = await mod;
  const game = new Journey();
  let time = 0;
  game.resetBook(variant);
  game.options.dwell = true;
  game.setSideways(true);
  game.setScan(seconds);
  game.setReduced(reduce);
  if (live) {
    game.setMode(true);
    game.setStatus('ready', true);
  }
  game.open(index);
  function step(x = 0, y = 0) {
    time += 1000 / hz;
    if (live) game.setPose(x, y, time);
    game.step(1 / hz, time);
  }
  function run(n, x, y) {
    for (let j = 0; j < Math.round(n * hz); j++) step(x, y);
  }
  function until(check, max = 24) {
    for (let j = 0; j < max * hz && !check(); j++) step();
    assert.ok(check(), 'timed out in ' + game.phase);
  }
  const blink = (ageMs = 0) => game.blink({ source: 'blink', ageMs }, time);
  return { game, step, run, until, blink };
}

test('an untouched switch never acts, even with a saved dwell option', async () => {
  const { game: g, run } = await stage({ live: true, index: 5 });
  run(46, -0.9, 0.85);
  assert.equal(g.wonStar, false);
  assert.equal(g.solved.length, 0);
  assert.equal(g.usingHold, false);
  assert.equal(g.leg.horizontal, undefined);
  g.setScan(0);
  assert.ok(g.leg.horizontal && g.usingHold);
  assert.equal(g.match, -1);
  assert.equal(g.scan, null);
  run(0.15);
  assert.equal(g.hover, 0);
});
test('both speeds visit every choice and leave a gap between selection windows', async () => {
  for (const seconds of [2, 4]) {
    const { game: g, step } = await stage({ seconds, index: 5, hz: 60 });
    const windows = [];
    let prior = -1;
    for (let i = 0; i < 60 * 27; i++) {
      step();
      if (g.match !== prior && g.match >= 0) {
        assert.equal(prior, -1);
        windows.push({ id: g.match, n: 0 });
      }
      if (g.found) {
        windows.at(-1).n++;
        assert.equal(g.match, g.scan.id);
      }
      prior = g.match;
    }
    assert.deepEqual(
      windows.slice(0, 4).map((w) => w.id),
      [3, 0, 1, 2]
    );
    for (const w of windows.slice(0, 4)) assert.ok(Math.abs(w.n - seconds * 60) <= 1);
  }
});
test('a late blink selects what was visible at detection, never an upcoming choice', async () => {
  const { game: g, until, blink, run } = await stage({ live: true, hz: 60 });
  until(() => g.found);
  assert.equal(blink(180), false);
  assert.ok(!g.wonStar);
  until(() => !g.found);
  run(0.066);
  assert.equal(blink(143), true);
  assert.ok(g.wonStar && g.scan === null);
  assert.equal(blink(143), false);
  assert.equal(g.solved.length, 0);
});
test('tracking loss, pause and switching speeds invalidate the last window', async () => {
  const { game: g, until, run, blink } = await stage({ live: true });
  until(() => g.found);
  g.setStatus('lost');
  assert.equal(blink(), false);
  g.setStatus('ready', true);
  run(0.1);
  assert.equal(blink(180), false);
  until(() => g.found);
  g.pause(true);
  g.pause(false);
  assert.equal(blink(), false);
  until(() => g.found);
  g.setScan(4);
  assert.equal(g.found, false);
  assert.equal(blink(160), false);
  assert.equal(g.act(), false);
  assert.equal(g.wonStar, false);
});
test('one key can finish every stop and every star with or without animated travel', async () => {
  for (const hz of [15, 60, 120])
    for (const reduce of [true, false])
      for (const variant of [0, 1, 7]) {
        const { game: g, until, step } = await stage({ reduce, variant, hz });
        for (let stop = 0; stop < 6; stop++) {
          if (stop) g.open(stop);
          const choices = g.awaiting + 1;
          for (let i = 0; i < choices; ++i) {
            until(() => g.playable && g.found);
            assert.equal(g.isStar, i === 0);
            assert.equal(g.act(), true);
            assert.equal(g.act(), false);
            step();
          }
          until(() => g.phase === 'arrived');
          assert.equal(g.solved.length, choices - 1);
        }
        assert.ok(g.perfect);
      }
});
test('enabling one switch halfway through a puzzle preserves joined geometry', async () => {
  const { game: g, until } = await stage({ index: 5 });
  until(() => g.found && !g.isStar);
  assert.ok(g.act());
  until(() => g.playable);
  const done = { ...g.leg.cuts[0] };
  g.setScan(0);
  g.setScan(4);
  until(() => g.found && !g.isStar);
  assert.equal(g.match, 1);
  assert.deepEqual(g.leg.cuts[0], done);
});
test('returning to manual hold on a matched star cannot spend that parked position', async () => {
  const { game: g, run, until } = await stage({ index: 1 });
  until(() => g.isStar);
  g.setScan(0);
  assert.ok(g.usingHold && g.needsMotion);
  run(3);
  assert.equal(g.wonStar, false);
  assert.equal(g.solved.length, 0);
  g.move(-0.61, 0);
  run(1.6);
  assert.equal(g.wonStar, true);
});
