'use strict';

// Synthetic controls only. The sensor, display and blink notification run
// on different clocks, just as they can in a live browser tab.
const test = require('node:test');
const assert = require('node:assert/strict');

async function setup() {
  const { Journey } = await import('../src/journey.js');
  const events = [];
  const game = new Journey((event) => events.push(event));
  game.setMode(true);
  game.setStatus('ready', true);
  game.open(0);
  let frame = 0;
  // 60 Hz display, 30 Hz sensor. Omitting x models missing packets.
  function draw(x) {
    const ms = (frame * 1000) / 60;
    if (frame % 2 === 0 && x !== undefined) game.setPose(x, 0, ms);
    frame++;
    game.step(1 / 60, ms);
    return ms;
  }
  function advance(count, x) {
    let now;
    for (let n = 0; n < count; n++) now = draw(x);
    return now;
  }
  return { game, events, draw, advance };
}

test('an interpolated frame that releases the ring cannot spend a later reported blink', async () => {
  const { game, advance } = await setup();
  advance(20, -0.63);
  assert.equal(game.match, 0);
  const at = advance(2, -0.2);
  assert.equal(game.match, -1);
  assert.ok(at > game.lastPoseMs);
  const received = advance(6, -0.2);
  assert.equal(game.blink({ source: 'eyes', ageMs: received - at }, received), false);
  assert.equal(game.phase, 'align');
  assert.equal(game.blinks, 1);
});

test('a ring first visible between camera packets counts at its displayed time', async () => {
  const { game, advance } = await setup();
  const at = advance(4, -0.69);
  assert.equal(game.match, 0);
  assert.ok(at > game.lastPoseMs);
  const received = advance(6, 0);
  assert.equal(game.match, -1);
  assert.equal(game.blink({ source: 'blink', ageMs: received - at }, received), true);
  assert.equal(game.phase, 'fold');
  assert.equal(game.solved[0].method, 'Blink');
});

for (const [x, event] of [
  [-0.7, 'review'],
  [0.7, 'next'],
]) {
  test('a lost lean cannot trigger ' + event + ' on the arrival ticket', async () => {
    const { game, events, advance } = await setup();
    game.enter('arrived');
    advance(60, 0);
    advance(36, x);
    assert.ok(game.leaveArmed && game.leaveProgress > 0.8);
    advance(20);
    assert.ok(game.unavailable);
    assert.ok(!events.includes(event));
    advance(60, x); // An inherited lean cannot skip the ticket.
    assert.ok(!events.includes(event));
    advance(18, 0);
    advance(48, x);
    assert.equal(events.filter((e) => e === event).length, 1);
  });
}

test('the countdown cannot depart without another camera reading', async () => {
  const { game, events, advance } = await setup();
  game.enter('arrived');
  advance(414, 0);
  assert.ok(game.dtToNext > 0 && game.dtToNext < 0.15);
  advance(30);
  assert.ok(game.unavailable);
  assert.ok(!events.includes('next'));
  advance(30, 0);
  assert.equal(events.filter((e) => e === 'next').length, 1);
});

test('the greeting waits for a fresh reading when the camera goes quiet at boarding', async () => {
  const { game, events, advance } = await setup();
  game.meet();
  advance(330, 0);
  assert.ok(game.boardingIn > 0 && game.boardingIn < 0.15);
  advance(30);
  assert.ok(!events.includes('board'));
  advance(30, 0);
  assert.equal(events.filter((e) => e === 'board').length, 1);
});

async function replayAtEnd(game) {
  const { Illusion } = await import('../src/illusion.js');
  game.enter('arrived');
  game.solved = [{}];
  game.pause();
  // Use the real replay timing, without mounting a DOM or rendering any 3D.
  return Object.assign(Object.create(Illusion.prototype), {
    game,
    pane: { hidden: false },
    id: 0,
    lean: true,
    interruptions: game.interruptions,
    progress: 0.98,
    elapsed: 0,
    exitTime: 0,
    instructions: {},
    inDialog: () => false,
    update() {},
    close() {
      this.pane.hidden = true;
    },
  });
}

test('a silent camera cannot close a hands-free replay while normal play is paused', async () => {
  const { game, draw } = await setup();
  const replay = await replayAtEnd(game);
  function watch(count, x) {
    for (let i = 0; i < count; i++) {
      draw(x);
      replay.tick(1 / 60);
    }
  }
  watch(108, 0.8);
  assert.ok(replay.exitTime > 1.7 && replay.active);
  watch(24);
  assert.ok(game.unavailable && replay.active);
  assert.equal(replay.exitTime, 0);
  watch(30, 0.8);
  assert.ok(replay.active);
  watch(96, 0.8);
  assert.equal(replay.active, false);
});

test('a missed display interval cannot hide a camera interruption during a replay', async () => {
  for (const explicitLoss of [false, true]) {
    const { game, draw } = await setup();
    const replay = await replayAtEnd(game);
    for (let n = 0; n < 118; n++) {
      draw(0.8);
      replay.tick(1 / 60);
    }
    assert.ok(replay.active && replay.exitTime > 1.94);
    // No animation frame saw the temporary loss. In both cases the first
    // resumed display frame already has a new, valid rightward reading.
    const next = game.lastPoseMs + (explicitLoss ? 50 : 320);
    if (explicitLoss) {
      game.setStatus('lost', true);
      game.setStatus('ready', true);
    }
    game.setPose(0.8, 0, next);
    game.step(0.05, next);
    replay.tick(0.05);
    assert.ok(!game.unavailable && replay.active);
    assert.ok(replay.exitTime < 0.1);
  }
});

test('a missing batch resets only the active reach cue, even without a render during the gap', async () => {
  const { game, advance } = await setup();
  game.options.horizontal = true;
  game.meet();
  game.fit();
  advance(176, -0.32);
  advance(60, 0.83);
  assert.equal(game.lesson.step.key, 'right');
  assert.equal(game.lesson.limit.left, 0.32);
  assert.equal(game.lesson.best, 0.83);
  const ms = game.lastPoseMs + 270;
  game.setPose(0, 0, ms);
  game.step(1 / 60, ms);
  assert.equal(game.lesson.best, 0);
  assert.equal(game.lesson.limit.left, 0.32);
  for (let n = 1; n <= 95; n++) {
    const now = ms + (n * 1000) / 30;
    game.setPose(0.44, 0, now);
    game.step(1 / 30, now);
  }
  assert.equal(game.lesson, null);
  assert.ok(game.profile.left > 2.8 && game.profile.right > 2);
});

// A 25 Hz sensor with packet jitter and the occasional dropped reading.
// At low display rates two or more samples can arrive between pictures.
function pacedFrames(game, hz, aim, inspect) {
  let n = 0;
  const observed = () => n * 40 + (n % 3) * 3;
  for (let f = 0; f < hz * 2; f++) {
    const now = ((f + 0.5) * 1000) / hz;
    while (observed() <= now) {
      const ms = observed();
      if (n % 13 !== 12) game.setPose(aim(ms) + Math.sin(n) * 0.01, 0, ms);
      n++;
    }
    game.step(Math.min(1 / hz, 0.082), now);
    if (inspect(now)) return;
  }
  assert.fail('No gesture result at ' + hz + ' Hz');
}

test('a delayed blink finds the displayed ring through jitter at slow and fast refresh rates', async () => {
  for (const hz of [12, 15, 24, 30, 60, 120, 240]) {
    const { game } = await setup();
    let blinkAt;
    pacedFrames(
      game,
      hz,
      (ms) => (ms < 560 ? -0.63 : 0),
      (now) => {
        assert.ok(!game.unavailable);
        if (now >= 450 && blinkAt === undefined) {
          assert.equal(game.match, 0);
          blinkAt = now;
        }
        if (blinkAt === undefined || now - blinkAt < 210) return false;
        assert.equal(game.match, -1);
        const ageMs = Math.round(now - blinkAt);
        assert.ok(ageMs <= 300);
        assert.ok(game.blink({ source: 'eyes', ageMs }, now), hz + ' Hz');
        assert.equal(game.phase, 'fold');
        return true;
      }
    );
  }
});

test('a live hold finishes on a new sample at each display rate, including a slower display than camera', async () => {
  for (const hz of [12, 15, 24, 30, 60, 120, 240]) {
    const { game } = await setup();
    game.options.dwell = true;
    let previous, entered;
    pacedFrames(
      game,
      hz,
      () => -0.63,
      (now) => {
        assert.ok(!game.unavailable);
        if (game.found && entered === undefined) entered = now;
        if (game.phase === 'fold') {
          assert.equal(game.solved[0].method, 'Dwell');
          assert.notEqual(game.lastPoseMs, previous);
          assert.ok(now - entered > 1000 && now - entered < 1400, hz + ' Hz');
          return true;
        }
        previous = game.lastPoseMs;
        return false;
      }
    );
  }
});

test('a second blink during the fold counts without changing the source of the first', async () => {
  for (const [initial, other] of [
    ['blink', 'eyes'],
    ['eyes', 'blink'],
  ]) {
    const { game, advance } = await setup();
    const when = advance(20, -0.63);
    assert.equal(game.blink({ source: initial, ageMs: 0 }, when), true);
    assert.equal(game.phase, 'fold');
    const later = advance(24, 0);
    assert.ok(Math.abs(later - when - 400) < 0.01);
    assert.equal(game.blink({ source: other, ageMs: 0 }, later), false);
    assert.equal(game.blinks, 2);
    assert.equal(game.blinkSource, other);
    assert.equal(game.actionSource, initial);
    assert.equal(game.lastAction, 'Blink joined rail');
    advance(50, 0);
    assert.equal(game.actionSource, '');
  }
});
