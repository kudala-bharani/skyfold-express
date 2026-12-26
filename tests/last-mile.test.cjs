'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// Only the recorder completion notification and the review modal are mocked.
// Journey is the same timed, hands-free departure used by the running game.
async function trip(t) {
  const { Desk } = await import('../src/desk.js');
  const { Journey } = await import('../src/journey.js');
  const events = [];
  const game = new Journey((kind) => events.push(kind));
  game.setMode(true);
  game.setStatus('ready', true);
  game.open(3);
  game.enter('arrived');
  let now = 0;
  function ride(seconds) {
    for (let i = 0; i < seconds * 30; i++) {
      now += 1000 / 30;
      game.setPose(0, 0, now);
      game.step(1 / 30, now);
    }
  }

  const saved = { hidden: true };
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { hidden: false, getElementById: (id) => (id === 'savedClip' ? saved : null) },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'document', prior);
    else delete globalThis.document;
  });

  const desk = Object.assign(Object.create(Desk.prototype), {
    game,
    sheet: { open: false },
    ui: {
      record: (active) => events.push(active ? 'recording' : 'finished'),
      alert: (text) => events.push(text),
    },
    review() {
      events.push('review');
      game.pause(true);
    },
  });
  return { events, desk, saved, game, ride };
}

test('the 90-second clip cutoff leaves a hands-free journey running with the take available', async (t) => {
  const { events, desk, saved, game, ride } = await trip(t);
  ride(4);
  const clip = { seconds: 90 };
  desk.finish(clip);
  assert.equal(desk.clip, clip);
  assert.equal(saved.hidden, false);
  assert.ok(events.includes('finished'));
  assert.ok(!events.includes('review'));
  assert.ok(game.live && !game.paused);
  ride(3.1);
  assert.equal(events.filter((event) => event === 'next').length, 1);
});

test('a deliberate stop still opens the recorded crossing for review', async (t) => {
  const { events, desk, saved, game } = await trip(t);
  const clip = { seconds: 32.7 };
  desk.finish(clip);
  assert.equal(desk.clip, clip);
  assert.equal(saved.hidden, false);
  assert.ok(events.includes('review'));
  assert.ok(game.paused);
});

test('an ended camera session can review a full-length clip without waiting', async (t) => {
  const { events, desk, game } = await trip(t);
  game.setMode(false);
  desk.finish({ seconds: 90 });
  assert.ok(events.includes('review'));
  assert.ok(game.paused);
});

test('starting the camera during a manual fold keeps the fold without crediting it to the new clip', async () => {
  const { Journey } = await import('../src/journey.js');
  const game = new Journey();
  game.options.dwell = true;
  game.open(0);
  game.move(game.target.x, game.target.y);
  let now = 0;
  for (let i = 0; i < 120 && game.phase === 'align'; i++) {
    now += 1000 / 60;
    game.step(1 / 60, now);
  }
  assert.equal(game.phase, 'fold');
  assert.equal(game.lastAction, 'Dwell joined rail');
  assert.ok(game.latched > 0);
  game.pause();
  game.pause(false);
  game.setMode(true);
  game.step(0.08, now + 3000);
  game.setStatus('ready');
  game.setPose(0, 0, now + 3100);
  game.step(1 / 60, now + 3100);
  assert.equal(game.phase, 'fold');
  assert.equal(game.folding.method, 'Dwell');
  assert.equal(game.solved[0].method, 'Dwell');
  assert.equal(game.latched, 0, 'no old join should be visible to the new recording');
});

test('a title-screen recording can retake the first bridge without losing stars or route progress', async () => {
  const { Journey } = await import('../src/journey.js');
  const g = new Journey();
  assert.equal(g.canRetake, false);
  g.stamps[0] = g.stamps[1] = g.stars[0] = true;
  const initial = g.stamps.slice();
  assert.equal(g.resumeIndex, 2);
  assert.equal(g.canRetake, true);
  g.startGreeting();
  assert.equal(g.index, 2);
  g.home();
  g.startGreeting(true);
  assert.equal(g.index, 0);
  assert.equal(g.phase, 'greet');
  g.open(g.index);
  assert.ok(g.leg.cuts[0].x < 0);
  assert.equal(g.canRetake, false);
  assert.equal(g.stars[0], true);
  assert.deepEqual(g.stamps, initial);
  assert.equal(g.resumeIndex, 2);
});
test('camera changes during play and shuffled runs preserve the selected route', async () => {
  const { Journey } = await import('../src/journey.js');
  const g = new Journey();
  g.stamps[0] = true;
  g.open(1);
  const track = g.leg;
  g.startGreeting(true);
  assert.equal(g.phase, 'align');
  assert.equal(g.leg, track);
  g.home();
  g.variant = 1;
  assert.equal(g.canRetake, false);
  g.startGreeting(true);
  assert.equal(g.index, 1);
  assert.equal(g.variant, 1);
  g.home();
  g.stamps.fill(true);
  assert.equal(g.resumeIndex, 0);
  assert.equal(g.canRetake, false);
});
