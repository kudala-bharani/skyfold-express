'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../src/journey.js');
const steer = import('../src/steering.js');
async function setup(live = false, index = 0) {
  const { Journey } = await mod;
  const events = [];
  const game = new Journey((e) => events.push(e));
  if (live) {
    game.setMode(true);
    game.setStatus('ready');
  }
  game.open(index);
  let ms = 0;
  const tick = (n, p, dt = 1 / 30) => {
    for (let i = 0; i < n; i++) {
      ms += dt * 1000;
      if (p) game.setPose(p.x, p.y, ms);
      game.step(dt, ms);
    }
  };
  return {
    game,
    events,
    tick,
    get ms() {
      return ms;
    },
  };
}
test('a 330ms pose outage at a matched seam cannot finish a dwell', async () => {
  const { game: g, tick } = await setup(true);
  g.options.dwell = true;
  const rail = g.target;
  tick(27, rail);
  assert.ok(g.found && g.hover > 0.75);
  tick(10);
  assert.equal(g.phase, 'align');
  assert.ok(g.stalled && g.unavailable);
  assert.equal(g.hover, 0);
  assert.equal(g.history.frames.length, 0);
  tick(15, rail);
  assert.ok(!g.stalled && g.found);
  assert.equal(g.phase, 'align');
  tick(24, rail);
  assert.equal(g.phase, 'fold');
});
test('a live dwell requires a new on-target reading even just below the watchdog limit', async () => {
  const d = await setup(true),
    g = d.game;
  g.options.dwell = true;
  const rail = g.target;
  d.tick(32, rail);
  while (g.hover < 1.113) d.tick(1, rail, 0.008);
  d.tick(9, null, 0.008);
  assert.equal(g.phase, 'align');
  assert.equal(g.unavailable, false);
  d.tick(1, { x: 0.3, y: 0.8 }, 0.001);
  assert.equal(g.phase, 'align');
  assert.equal(g.hover, 0);
  d.tick(41, rail);
  assert.equal(g.phase, 'fold');
});
test('a late blink cannot bridge a signal outage with no rendered frames in between', async () => {
  const d = await setup(true),
    g = d.game;
  d.tick(24, g.target);
  assert.ok(g.found);
  assert.equal(g.blink({ ageMs: 250, source: 'blink' }, d.ms + 250), false);
  assert.ok(g.stalled);
  g.setPose(-0.63, 0, d.ms + 270);
  g.setPose(-0.63, 0, d.ms + 200);
  assert.equal(g.lastPoseMs, d.ms + 270);
  assert.equal(g.blink({ ageMs: 270, source: 'blink' }, d.ms + 270), false);
  assert.equal(g.phase, 'align');
});
test('a fresh packet after a silent tab stall resets the unfinished gesture', async () => {
  const d = await setup(true),
    g = d.game;
  g.options.dwell = true;
  d.tick(33, g.target);
  g.setPose(-0.63, 0, d.ms + 1100);
  g.step(0.082, d.ms + 1100);
  assert.ok(g.hover < 0.1 && !g.stalled && g.found);
  g.setMode(false);
  assert.equal(g.lastPoseMs, null);
});
test('there is time to see Pip answer a late blink', async () => {
  const d = await setup(true),
    g = d.game;
  g.meet();
  d.tick(165, { x: 0.2, y: 0.2 });
  assert.equal(g.blink({ source: 'eyes', ageMs: 0 }, d.ms), true);
  d.tick(21, { x: 0, y: 0 });
  assert.equal(d.events.includes('board'), false);
  d.tick(15, { x: 0, y: 0 });
  assert.equal(d.events.filter((e) => e === 'board').length, 1);
});
test('first stop reveals the bonus on the first match or a deliberate search for it', async () => {
  const d = await setup(),
    g = d.game;
  assert.equal(g.bonusKnown, false);
  g.move(-0.62, 0);
  d.tick(9);
  assert.ok(g.bonusKnown && g.found);
  g.open(0);
  g.move(0.32, 0);
  d.tick(9);
  assert.ok(g.bonusKnown && !g.found);
  g.open(1);
  assert.equal(g.bonusKnown, true);
});
test('either half drags to its own sight line in every route and never fires on release', async () => {
  const { catchHalf, dragView } = await steer;
  for (const horizontal of [true, false])
    for (const variant of [0, 1])
      for (let level = 0; level < 6; level++) {
        const d = await setup(),
          g = d.game;
        g.resetBook(variant);
        g.options.horizontal = horizontal;
        const count = [1, 1, 2, 1, 2, 3][level];
        for (let i = 0; i <= count; i++)
          for (let from = 0; from < 2; from++) {
            g.open(level);
            g.bonusKnown = true;
            const pairs = Array.from({ length: count + 1 }, (_, j) => [
              [100 + j * 300, 200],
              [241 + j * 300, 236],
            ]);
            const [x, y] = pairs[i][from];
            const [u, v] = pairs[i][1 - from];
            const grip = catchHalf(g, pairs, x, y, 30);
            assert.equal(grip.target, g.leg.cuts[i] ?? g.leg.bonus);
            const drag = { grip, x, y, travel: 0, match: -1 };
            for (let t = 0.125; t <= 1; t += 0.125) {
              dragView(g, drag, x + t * (u - x), y + t * (v - y), 318);
              d.tick(1);
            }
            d.tick(5);
            assert.equal(g.match, i);
            assert.equal(g.phase, 'align');
            assert.equal(g.solved.length, 0);
            assert.equal(g.wonStar, false);
          }
      }
});
test('hidden halves and completed targets have no touch handles', async () => {
  const { catchHalf } = await steer;
  const d = await setup(),
    g = d.game;
  const p = [
    [
      [110, 212],
      [340, 221],
    ],
    [
      [80, 90],
      [170, 109],
    ],
  ];
  assert.equal(catchHalf(g, p, 80, 90, 30), null);
  g.huntStar(true);
  assert.equal(catchHalf(g, p, 110, 212, 30), null);
  assert.equal(catchHalf(g, p, 80, 90, 30).target, g.leg.bonus);
  g.leg.bonus.open = 0;
  assert.equal(catchHalf(g, p, 80, 90, 30), null);
});
test('an oversize sky swipe stops on the first ring, and reversing moves away', async () => {
  const { dragView } = await steer,
    d = await setup(),
    g = d.game;
  const drag = { x: 804, y: 130, travel: 0, match: -1 };
  for (const x of [600, 525, 400, 250, 20]) dragView(g, drag, x, 151, 285);
  d.tick(6);
  assert.equal(g.match, 0);
  dragView(g, drag, 220, 120, 285);
  d.tick(6);
  assert.equal(g.found, false);
});
test('an ordinary sky swipe can begin over a handle and travel away from its mate', async () => {
  const { catchHalf, dragView } = await steer,
    d = await setup(),
    g = d.game;
  const grip = catchHalf(
    g,
    [
      [
        [200, 90],
        [290, 90],
      ],
    ],
    200,
    90,
    30
  );
  const drag = { grip, x: 200, y: 90, travel: 0, match: -1 };
  dragView(g, drag, 198, 92, 300);
  dragView(g, drag, 60, 90, 300);
  d.tick(5);
  assert.equal(drag.grip, null);
  assert.ok(g.aim.x < -0.4);
});

test('ready without a current live pose cannot spend a greeting, start play, or blink', async () => {
  const d = await setup(true),
    g = d.game;
  g.setStatus('lost', true);
  g.meet();
  g.setStatus('ready', true);
  d.tick(240);
  assert.equal(g.time, 0);
  assert.ok(g.unavailable);
  assert.equal(g.lastPoseMs, null);
  assert.equal(g.blink({ source: 'blink', ageMs: 0 }, d.ms), false);
  d.tick(2, { x: 0, y: 0 });
  assert.ok(!g.unavailable && g.time > 0 && g.lastPoseMs > 0);
});
