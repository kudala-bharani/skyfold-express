'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const imported = import('../src/journey.js');
async function driver(index = 0, options = {}) {
  const { Journey } = await imported;
  const events = [];
  const game = new Journey((kind, payload) => events.push({ kind, payload }));
  Object.assign(game.options, options);
  if (options.live) {
    game.setMode(true);
    game.setStatus('ready');
  }
  game.resetBook(options.variant || 0);
  game.open(index);
  let time = 0;
  return {
    game,
    events,
    get now() {
      return time;
    },
    advance(ms = 400, period = 16) {
      const end = time + ms;
      while (time < end) {
        const dt = Math.min(end - time, period);
        time += dt;
        game.step(dt / 1000, time);
      }
    },
    aim(p) {
      if (game.live) game.setPose(p.x, p.y);
      else game.move(p.x - game.aim.x, p.y - game.aim.y);
    },
    blink(ageMs = 0, source = 'blink') {
      return game.blink({ source, ageMs }, time);
    },
  };
}
test('a click or blink can never dispatch an off-target train', async () => {
  const m = await driver(),
    s = await driver(0, { live: true });
  for (const d of [m, s]) {
    d.advance();
    assert.equal(d.game.found, false);
    assert.equal(d.game.act(), false);
    assert.equal(d.blink(), false);
    assert.equal(d.game.phase, 'align');
    assert.equal(d.game.awaiting, 1);
  }
  assert.equal(m.game.blinks, 0);
  assert.equal(s.game.blinks, 1);
});
test('a late blink belongs to the moment of alignment even after drifting away', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  d.aim(g.target);
  d.advance(500);
  assert.equal(g.match, 0);
  d.aim({ x: 0, y: 0 });
  d.advance(112);
  assert.equal(g.match, -1);
  assert.ok(d.blink(112, 'eyes'));
  assert.equal(g.phase, 'fold');
  assert.equal(g.lastAction, 'Blink joined rail');
  assert.equal(g.history.frames.length, 0);
  assert.equal(d.blink(), false);
});
test('moving onto a rail cannot count an earlier off-target blink', async () => {
  const d = await driver(0, { live: true });
  d.advance(500);
  d.aim(d.game.target);
  d.advance(190);
  assert.equal(d.game.match, 0);
  assert.equal(d.blink(190), false);
  assert.equal(d.game.phase, 'align');
  assert.ok(d.blink(2));
});
test('loss, pause, recenter, inspection and mode change each invalidate blink history', async () => {
  for (const action of ['lost', 'pause', 'calibrating', 'inspect', 'switch']) {
    const d = await driver(0, { live: true }),
      g = d.game;
    d.aim(g.target);
    d.advance(500);
    assert.equal(g.match, 0);
    if (action === 'pause') g.pause(true);
    if (action === 'lost' || action === 'calibrating') g.setStatus(action);
    if (action === 'switch') g.setMode(false);
    if (action === 'inspect') g.toggleInspect();
    assert.equal(g.history.frames.length, 0);
    d.advance(32);
    assert.equal(d.blink(45), false);
    if (action === 'pause') g.pause(false);
    if (action === 'inspect') g.toggleInspect();
    g.setStatus('ready');
    d.advance(48);
    assert.equal(d.blink(94), false, action);
    assert.equal(g.phase, 'align');
  }
});
test('sensor dropout freezes a crossing without spending its motion or dwell time', async () => {
  const d = await driver(0, { live: true, dwell: true }),
    g = d.game;
  d.aim(g.target);
  d.advance(1020);
  assert.equal(g.match, 0);
  assert.ok(!d.blink());
  g.setStatus('lost');
  d.advance(4500);
  assert.equal(g.phase, 'align');
  assert.equal(g.hover, 0);
  g.setStatus('ready');
  d.aim(g.target);
  d.advance(450);
  assert.equal(g.phase, 'align');
  d.advance(930);
  assert.equal(g.phase, 'fold');
  d.advance(2540);
  assert.equal(g.phase, 'cross');
  const before = g.trainX;
  g.setStatus('lost');
  d.advance(4500);
  assert.equal(g.trainX, before);
  g.setStatus('ready');
  d.advance(5600);
  assert.equal(g.completed, 1);
  assert.equal(g.lastAction, 'Dwell joined rail');
});
test('mirroring and sensitivity affect control, vertical movement is optional in stop one', async () => {
  const d = await driver(0, { live: true, mirror: true, sensitivity: 2 }),
    g = d.game;
  d.aim({ x: 0.31, y: 0.9 });
  d.advance();
  assert.deepEqual(g.control, { x: -0.62, y: 1 });
  assert.equal(g.view.y, 0);
  assert.equal(g.match, 0);
  g.open(1);
  d.aim({ x: -0.3, y: 0.25 });
  d.advance();
  assert.equal(g.match, 0);
  g.setPose(NaN, Infinity);
  assert.deepEqual(g.control, { x: 0.6, y: 0.5 });
});
test('bonus angle awards one star without closing any gaps, repeated visits keep one star', async () => {
  const d = await driver(1, { live: true }),
    g = d.game;
  for (let i = 0; i < 2; i++) {
    g.open(1);
    d.aim(g.leg.bonus);
    d.advance(250);
    assert.ok(g.isStar);
    assert.ok(d.blink(72, 'eyes'));
    assert.equal(g.collected, 1);
    assert.equal(g.wonStar, true);
    assert.equal(g.phase, 'align');
    d.advance(200);
    assert.equal(g.found, false);
    assert.ok(!d.blink(284));
    assert.equal(g.awaiting, 1);
  }
});
test('moving target uses the position where it was locked even if signal arrives late', async () => {
  const d = await driver(3, { live: true }),
    g = d.game;
  d.advance(100);
  d.aim(g.target);
  d.advance(380);
  const c = g.target;
  assert.equal(g.match, 0);
  const before = [c.x, c.y];
  d.advance(260);
  assert.deepEqual([c.x, c.y], before);
  d.aim({ x: 0, y: 0 });
  d.advance(210);
  assert.equal(g.match, -1);
  assert.notDeepEqual([c.x, c.y], before);
  assert.ok(d.blink(210));
  assert.deepEqual([g.folding.c.x, g.folding.c.y], before);
});
test('all stops, all stars and every route variant can be completed by head and blink alone', async () => {
  for (let seed = 0; seed < 9; seed++) {
    for (const period of [16, 33, 62]) {
      const d = await driver(0, { live: true, variant: seed }),
        g = d.game;
      for (let i = 0; i < 6; i++) {
        g.open(i);
        d.aim(g.leg.bonus);
        d.advance(480, period);
        assert.ok(d.blink(65, 'eyes'));
        assert.equal(g.collected, i + 1);
        const order = g.leg.cuts.slice();
        if (seed % 2) order.reverse();
        for (const c of order) {
          assert.equal(g.phase, 'align');
          for (let n = 0; n < 8; n++) {
            d.aim(c);
            d.advance(83, period);
          }
          assert.equal(g.leg.cuts[g.match], c);
          assert.ok(d.blink(82));
          assert.equal(g.phase, 'fold');
          assert.ok(g.folding.gap > 2);
          d.advance((g.times.fold + 0.09) * 1000, period);
          assert.equal(c.open, 0);
        }
        assert.equal(g.phase, 'cross');
        d.advance(1000 * g.times.cross + 500, period);
        assert.equal(g.phase, 'arrived');
        assert.ok(Math.abs(g.trainX - g.endX) < 0.00001);
        assert.equal(g.completed, i + 1);
        assert.equal(g.solved.length, order.length);
        assert.equal(g.history.frames.length, 0);
        d.advance(8500, period);
        assert.equal(d.events.filter((e) => e.kind === 'next').length, Math.min(5, i + 1));
      }
      assert.equal(d.events.filter((e) => e.kind === 'spark').length, 10);
      assert.equal(d.events.filter((e) => e.kind === 'arrival').length, 6);
    }
  }
});
test('all multi-gap solve orders remain playable with just physical keys or dwell', async () => {
  for (const order of [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]) {
    for (const dwell of [true, false]) {
      const d = await driver(5, { dwell, reduced: true }),
        g = d.game;
      for (const i of order) {
        const c = g.leg.cuts[i];
        d.aim(c);
        d.advance(380);
        assert.equal(g.match, i);
        if (!dwell) assert.equal(g.act(), true);
        else d.advance(940);
        assert.equal(g.phase, 'fold');
        d.advance(1200);
      }
      assert.equal(g.phase, 'cross');
      d.advance(6900);
      assert.equal(g.phase, 'arrived');
      assert.equal(g.autoNext, false);
      assert.equal(g.collected, 0);
      assert.ok(g.stamps[5]);
      assert.equal(g.solved.length, 3);
      assert.equal(g.lastAction, (dwell ? 'Dwell' : 'Key') + ' joined rail');
    }
  }
});
test('Find star locks onto the optional goal, even when a closer rail is crossed', async () => {
  const d = await driver(1, { live: true, dwell: true }),
    g = d.game;
  g.huntStar(true);
  d.aim(g.target);
  d.advance(2500);
  assert.equal(g.match, -1);
  assert.equal(g.phase, 'align');
  d.aim(g.leg.bonus);
  d.advance(1590);
  assert.equal(g.hunt, false);
  assert.equal(g.collected, 1);
  d.aim(g.target);
  d.advance(1570);
  assert.equal(g.phase, 'fold');
});

test('a fresh centered lean can choose replay or early departure, with no inherited hold', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  g.enter('arrived');
  d.aim({ x: 0.76, y: 0 });
  d.advance(1500);
  assert.equal(g.leaveArmed, false);
  d.aim({ x: 0, y: 0 });
  d.advance(300);
  assert.equal(g.leaveArmed, true);
  d.aim({ x: -0.76, y: 0 });
  d.advance(500);
  assert.ok(g.leaveProgress > 0.6);
  d.aim({ x: 0.7, y: 0 });
  d.advance(380);
  assert.equal(
    d.events.some((e) => e.kind === 'next'),
    false
  );
  d.aim({ x: -0.55, y: 0 });
  d.advance(880);
  assert.equal(d.events.filter((e) => e.kind === 'review').length, 1);
  g.pause();
  d.advance(9000);
  g.pause(false);
  assert.equal(g.leaveArmed, false);
  d.aim({ x: 0, y: 0 });
  d.advance(1150);
  d.aim({ x: 0.51, y: 0 });
  d.advance(420);
  g.setStatus('lost');
  d.advance(9000);
  g.setStatus('ready');
  assert.equal(g.leaveProgress, 0);
  d.aim({ x: 0.55, y: 0 });
  d.advance(850);
  assert.equal(
    d.events.some((e) => e.kind === 'next'),
    false
  );
  d.aim({ x: 0.1, y: 0 });
  d.advance(260);
  d.aim({ x: 0.8, y: 0 });
  d.advance(934);
  assert.equal(d.events.filter((e) => e.kind === 'next').length, 1);
  assert.ok(g.delay < 6);
  assert.equal(g.held, true);
});
test('tracking loss then manual play never completes an old dwell by itself', async () => {
  const d = await driver(0, { live: true, dwell: true }),
    g = d.game;
  d.aim(g.target);
  d.advance(600);
  g.setStatus('lost');
  g.setMode(false);
  d.advance(3200);
  assert.equal(g.match, 0);
  assert.equal(g.phase, 'align');
  assert.equal(g.hover, 0);
  assert.ok(g.needsMotion);
  g.move(0.014, 0);
  d.advance(1220);
  assert.equal(g.phase, 'fold');
});
test('a 285 ms blink is preserved at 240 Hz and a 440 ms history has a hard cap', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  d.aim(g.target);
  d.advance(600, 1000 / 240);
  d.aim({ x: 0, y: 0 });
  d.advance(200, 1000 / 240);
  assert.equal(g.match, -1);
  assert.ok(d.blink(285));
  assert.equal(g.phase, 'fold');
  g.open(1);
  d.advance(900, 1);
  assert.ok(g.history.frames.length <= 256);
});
test('each star and every rail is reachable with zero vertical input, including shuffled routes', async () => {
  for (const live of [true, false])
    for (const seed of [0, 1, 2, 3, 76, 89]) {
      const d = await driver(0, { live, variant: seed, horizontal: true, reduced: true }),
        g = d.game;
      for (let i = 0; i < 6; i++) {
        g.open(i);
        const list = [g.leg.bonus, ...g.leg.cuts];
        for (const t of list) {
          d.aim({ x: t.x, y: 0 });
          d.advance(480);
          assert.ok(g.found);
          assert.ok(Math.abs(g.eye.y - t.y) < 0.001);
          assert.ok(live ? d.blink(85) : g.act());
          if (t === g.leg.bonus) {
            assert.equal(g.wonStar, true);
            continue;
          }
          d.advance(1150);
        }
        d.advance(g.times.cross * 1000 + 300);
        assert.equal(g.phase, 'arrived');
        assert.equal(g.unlocked, i === 5);
        assert.equal(g.gala, i === 5);
        assert.equal(g.receivedGala, i === 5);
      }
      assert.equal(g.perfect, true);
      g.gala = false;
      g.open(0);
      g.stamps[0] = false;
      d.aim(g.target);
      d.advance(450);
      g.act();
      d.advance(4890);
      assert.equal(g.phase, 'arrived');
      assert.equal(g.unlocked, false);
      assert.equal(g.gala, false);
    }
});
test('sideways mode can be changed between two joins without opening a rail', async () => {
  const d = await driver(5),
    g = d.game;
  d.aim(g.target);
  d.advance(400);
  assert.ok(g.act());
  const first = g.folding.c;
  d.advance(2400);
  g.setSideways(true);
  d.advance(560);
  assert.equal(first.open, 0);
  assert.equal(g.awaiting, 2);
  const target = g.target;
  d.aim({ x: target.x, y: 0 });
  d.advance(500);
  assert.equal(g.leg.cuts[g.match], target);
  g.setSideways(false);
  assert.equal(g.leg.horizontal, false);
  assert.equal(first.open, 0);
  assert.equal(g.hover, 0);
});

test('a welcoming blink can only wave, and the practice clock waits on tracking', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  g.meet(1);
  g.setStatus('calibrating');
  d.advance(12000);
  assert.equal(g.time, 0);
  assert.equal(g.phase, 'greet');
  assert.equal(d.blink(), false);
  g.setStatus('ready');
  d.aim({ x: -0.63, y: 0.66 });
  d.advance(450);
  assert.ok(g.view.x < -0.58 && g.view.y > 0.61);
  assert.ok(d.blink());
  assert.equal(g.waving, true);
  assert.equal(g.blinks, 1);
  assert.ok(!g.act());
  assert.equal(g.stamps.some(Boolean), false);
  assert.ok(!g.history.frames.length);
  g.setStatus('lost');
  d.advance(6000);
  g.setStatus('ready');
  assert.equal(g.phase, 'greet');
  assert.ok(g.waving);
  d.advance(7000);
  assert.equal(d.events.filter((e) => e.kind === 'board').length, 1);
  g.open(g.index);
  assert.equal(g.index, 1);
  assert.ok(!g.blink({ source: 'blink', ageMs: 119 }, d.now));
  assert.equal(g.phase, 'align');
  assert.equal(g.awaiting, 1);
});
test('the manual conductor can respond indefinitely without sensor status', async () => {
  const d = await driver(),
    g = d.game;
  g.meet();
  g.glance(0.8, 0.9);
  d.advance(550);
  assert.ok(g.view.x > 0.79);
  g.salute();
  assert.equal(g.waving, true);
  d.advance(9000);
  assert.ok(!g.waving);
  assert.equal(
    d.events.some((e) => e.kind === 'board'),
    false
  );
  assert.equal(g.blinks, 0);
  assert.equal(g.mode, 'manual');
});

test('while the player inspects a fold the signal strip can count blinks but cannot change the puzzle', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  d.aim(g.target);
  d.advance(440);
  g.pause();
  assert.equal(g.blink({ source: 'blink', ageMs: 0 }, d.now, true), false);
  assert.equal(g.blinks, 1);
  assert.equal(g.awaiting, 1);
  assert.equal(d.blink(), false);
  assert.equal(g.blinks, 1);
  g.setStatus('lost');
  g.blink({ source: 'blink', ageMs: 0 }, d.now, true);
  assert.equal(g.blinks, 1);
});

test('fitting reads asymmetrical directions only from distinct sensor samples', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  g.meet();
  g.fit();
  const lesson = g.lesson;
  d.advance(601);
  d.aim({ x: -1, y: 0 });
  d.advance(740, 4);
  assert.equal(lesson.best, 0, 'frames cannot replace camera samples');
  for (const x of [-0.21, -0.21, -0.24]) {
    d.aim({ x, y: 0 });
    d.advance(33);
  }
  assert.equal(lesson.best, 0.21);
  g.setStatus('lost');
  d.advance(6000);
  assert.equal(lesson.best, 0);
  assert.equal(lesson.clock, 0);
  g.setStatus('ready');
  const reaches = [
    [-0.2, 0],
    [0.55, 0],
    [0, 0.23],
    [0, -0.38],
  ];
  for (const [i, [x, y]] of reaches.entries()) {
    assert.equal(g.lesson.i, i);
    for (let n = 0; n < 86; n++) {
      d.aim({ x, y });
      d.advance(1000 / 30);
    }
    assert.equal(g.phase, 'greet');
  }
  assert.equal(g.lesson, null);
  assert.ok(g.profile.left > g.profile.right);
  assert.ok(g.profile.up > g.profile.down);
  assert.ok(!g.profile.sideways && !g.profile.weakX);
  for (const [x, y] of reaches) {
    d.aim({ x, y });
    assert.ok(Math.abs(Math.hypot(g.control.x, g.control.y) - 0.91) < 0.0001);
  }
  assert.equal(d.events.filter((e) => e.kind === 'fit').length, 1);
  assert.equal(d.events.filter((e) => e.kind === 'board').length, 0);
  d.advance(6000);
  assert.equal(d.events.filter((e) => e.kind === 'board').length, 1);
  g.setMode(false);
  assert.equal(g.profile, null);
  assert.equal(g.lesson, null);
});

test('an optional reach check never forces vertical movement and respects the mirror setting', async () => {
  for (const horizontal of [true, false]) {
    const d = await driver(0, { live: true, mirror: true, horizontal }),
      g = d.game;
    g.meet();
    g.fit();
    assert.equal(g.lesson.count, horizontal ? 2 : 4);
    const input = [0.26, -0.39, 0, 0];
    for (let step = 0; step < (horizontal ? 2 : 4); step++) {
      for (let n = 0; n < 58; n++) {
        d.aim({ x: input[step], y: 0 });
        d.advance(50);
        if (n === 20) assert.equal(d.blink(), false);
      }
    }
    assert.equal(g.lesson, null);
    assert.equal(g.options.horizontal, true);
    assert.ok(g.profile.left > g.profile.right);
    assert.ok(!g.profile.weakX);
    assert.equal(g.profile.up, 1);
    g.open(5);
    assert.equal(g.leg.horizontal, true);
    assert.ok(!g.blink({ source: 'eyes', ageMs: 45 }, d.now));
    d.aim({ x: 0.26, y: 0 });
    d.advance(230);
    assert.ok(g.control.x < -0.89);
  }
});

test('players can skip the fitting and still get a full practice run', async () => {
  const d = await driver(0, { live: true }),
    g = d.game;
  g.meet();
  g.fit();
  d.advance(3200);
  assert.equal(g.lesson.i, 1);
  g.skipFit();
  assert.equal(g.lesson, null);
  assert.equal(g.profile, null);
  d.advance(4500);
  assert.equal(
    d.events.some((e) => e.kind === 'board'),
    false
  );
  d.advance(1700);
  assert.equal(
    d.events.some((e) => e.kind === 'board'),
    true
  );
  g.meet();
  g.fit();
  g.setMode(false);
  assert.equal(g.lesson, null);
});

test('a quiet or noisy fit cannot massively amplify jitter', async () => {
  const { ReachLesson, fittedControl } = await import('../src/reach.js');
  const lesson = new ReachLesson();
  let result;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 29; j++) {
      lesson.sample(j === 13 ? -0.92 : 0.056, j === 15 ? 0.89 : -0.03);
      result = lesson.advance(0.1);
    }
  assert.deepEqual(result, { left: 1, right: 1, up: 1, down: 1, weakX: true, sideways: true });
  const { x, y } = fittedControl({ x: 0.8, y: -0.7 }, { mirror: true, sensitivity: 2.3 }, result);
  assert.equal(x, -1);
  assert.equal(y, -1);
});
