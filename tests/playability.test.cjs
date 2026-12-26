'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const modules = Promise.all([
  import('../src/journey.js'),
  import('../src/coach.js'),
  import('../src/steering.js'),
  import('../src/panels.js'),
]);

function advance(g, seconds) {
  const count = Math.ceil(seconds * 60);
  for (let i = 0; i < count; i++) g.step(seconds / count, g.clock * 1000);
}

test('a drag to the middle from either handle is enough, through a mouse or a thumb', async () => {
  const [{ Journey }, , { dragView, catchHalf }] = await modules;
  for (const horizontal of [true, false])
    for (let index = 0; index < 6; index++)
      for (let side = 0; side <= 1; side++) {
        const g = new Journey();
        g.setSideways(horizontal);
        g.open(index);
        g.bonusKnown = true;
        const pairs = g.leg.cuts.concat(g.leg.bonus).map((_, i) => [
          [110 + i * 150, 212],
          [195 + i * 150, 249],
        ]);
        for (let i = 0; i < pairs.length; i++) {
          g.open(index);
          g.bonusKnown = true;
          const [[a, b], [u, v]] = pairs[i];
          const [x, y] = pairs[i][side];
          const grip = catchHalf(g, pairs, x, y, 32);
          const drag = { x, y, grip, travel: 0, match: -1 };
          dragView(g, drag, (a + u) / 2, (b + v) / 2, 285);
          advance(g, 0.22);
          assert.equal(g.match, i);
          assert.equal(g.phase, 'align');
          assert.equal(g.wonStar, false);
          assert.equal(g.solved.length, 0);
        }
      }
});
test('a fixed head and gentle tremor do not make a hint ricochet between drifting islands', async () => {
  const [{ Journey }] = await modules;
  for (const index of [2, 4, 5])
    for (const side of [true, false]) {
      const g = new Journey();
      g.setSideways(side);
      g.setMode(true);
      g.open(index);
      g.setStatus('ready');
      const guidance = g.target;
      for (let i = 0; i < 720; i++) {
        const t = (i * 1000) / 30;
        g.setPose(Math.sin(3.49 * i) * 0.02, Math.cos(1.72 * i) * 0.019, t);
        g.step(1 / 30, t);
        assert.equal(g.target, guidance);
      }
      const other = g.leg.cuts.find((t) => t !== guidance);
      for (let i = 720; i < 754; i++) {
        const t = (i * 1000) / 30;
        g.setPose(other.x, other.y, t);
        g.step(1 / 30, t);
      }
      assert.equal(g.target, other);
      assert.ok(g.found);
    }
});
test('a live direction spoken on a sector edge stays consistent until the angle changes deliberately', async () => {
  const [, , , { direction }] = await modules;
  let way = 'right';
  for (let i = 0; i < 40; i++) {
    const t = Math.PI / 8 + Math.sin(i) * 0.04;
    way = direction(Math.cos(t), Math.sin(t), way);
    assert.equal(way, 'right');
  }
  assert.equal(direction(1, 1, way), 'up and right');
  assert.equal(direction(-1, 0, 'right'), 'left');
  assert.equal(direction(-1, -0.02, 'left'), 'left');
});
test('the lesson hand waits while a player steers and never follows into side view', async () => {
  const [{ Journey }, { coachPlan }] = await modules;
  const g = new Journey();
  g.open(0);
  const plan = () =>
    coachPlan(
      g,
      [
        [100, 300],
        [280, 300],
      ],
      false,
      780,
      520
    );
  advance(g, 5);
  assert.ok(plan());
  for (let i = 0; i < 32; i++) {
    g.move(-0.008, 0);
    advance(g, 1 / 60);
    assert.equal(plan(), null);
  }
  advance(g, 1);
  assert.ok(plan());
  g.toggleInspect();
  assert.equal(plan(), null);
  g.toggleInspect();
  advance(g, 0.9);
  assert.ok(plan());
  g.options.dwell = true;
  g.move(g.target.x - g.aim.x, 0);
  advance(g, 0.18);
  assert.ok(plan().hold > 0);
});
test('the last stop clears the remaining-gap counter even after an out-of-order solution', async () => {
  const [{ Journey }, , , { stopText }] = await modules;
  const g = new Journey();
  g.open(5);
  g.options.relaxed = true;
  for (const [index, i] of [2, 0, 1].entries()) {
    assert.match(stopText(g), new RegExp(3 - index + ' GAP'));
    const t = g.leg.cuts[i];
    g.move(t.x - g.aim.x, t.y - g.aim.y);
    advance(g, 0.31);
    assert.ok(g.act());
    advance(g, g.times.fold + 0.07);
  }
  assert.equal(g.phase, 'cross');
  advance(g, g.times.cross + 0.1);
  assert.equal(g.phase, 'arrived');
  assert.equal(g.awaiting, 0);
  assert.match(stopText(g), /STOP 06\s+\/\s+06/);
  assert.doesNotMatch(stopText(g), /GAP/);
});
test('switching motion preferences preserves the joint, carriage position and wheel travel', async () => {
  const [{ Journey }] = await modules;
  for (const it of [0, 4, 5])
    for (const reduced of [true, false]) {
      const g = new Journey();
      g.setReduced(reduced);
      g.open(it);
      for (let i = 0; i < g.leg.cuts.length; i++) {
        g.act('Key', i);
        const total = g.times.fold;
        for (const t of [0.63, 0.86]) {
          advance(g, total * t - g.time);
          const before = g.folding.c.open;
          g.pause();
          g.setReduced(!reduced);
          g.pause(false);
          g.step(0, 0);
          assert.ok(Math.abs(g.folding.c.open - before) < 1e-8);
          assert.ok(Math.abs(g.folding.p - t) < 1e-8);
          g.setReduced(reduced);
        }
        advance(g, total * 0.15);
      }
      assert.equal(g.phase, 'cross');
      advance(g, g.times.cross * 0.41);
      const { travel, trainX } = g;
      g.pause();
      g.setReduced(!reduced);
      g.pause(false);
      g.step(0, 0);
      assert.ok(Math.abs(g.travel - travel) < 1e-8);
      assert.ok(Math.abs(g.trainX - trainX) < 1e-8);
      g.step(1 / 60, 0);
      assert.ok(g.trainX >= trainX && Math.abs(g.velocity) < 12);
    }
});
test('missing memory for an optional arrival print cannot derail play or lose the previous picture', async () => {
  const { Desk } = await import('../src/desk.js');
  const previous = { name: 'saved' };
  for (const printPhoto of [
    () => null,
    () => {
      throw new Error('2D context unavailable');
    },
    () => ({ width: 0, height: 0 }),
  ]) {
    const desk = { game: { index: 1 }, world: { printPhoto }, pictures: [null, previous], frozen: previous };
    assert.equal(Desk.prototype.remember.call(desk), false);
    assert.equal(desk.pictures[1], previous);
    assert.equal(desk.frozen, previous);
  }
});

test('a banked star is an optional encore and never appears as a seventh missing star', async () => {
  const [{ Journey }, , , { Panels }] = await modules;
  const game = new Journey();
  const nodes = {
    'star-box': { classList: { toggle() {} } },
    'star-pick': { hidden: false },
    'star-total': {},
  };
  const label = () => {
    Panels.prototype.updateStar.call({ game, nodes });
    return nodes['star-pick'].textContent;
  };
  game.open(1);
  assert.equal(label(), 'Find star');
  game.stamps.fill(true);
  game.stars.fill(true);
  game.variant++;
  game.open(1);
  assert.equal(label(), 'Catch again');
  assert.equal(nodes['star-total'].textContent, '6 / 6');
  assert.match(nodes['star-box'].title, /Already collected/);
  game.huntStar(true);
  assert.equal(label(), 'Find rail');
  game.act('Key', game.leg.cuts.length);
  label();
  assert.equal(nodes['star-pick'].hidden, true);
  assert.equal(game.collected, 6);
});
