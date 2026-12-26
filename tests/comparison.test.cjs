'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const replay = import('../replay/comparison.js');
test('the ticket contains only 156 integer cursor offsets on the public 54px dial', async () => {
  const dots = require('../replay/dots.json');
  assert.equal(dots.length, 156);
  assert.ok(dots.every((p) => p.length === 2 && p.every((v) => Number.isInteger(v) && Math.abs(v) <= 27)));
  assert.deepEqual(
    [0, 1].map((i) => [Math.min(...dots.map((p) => p[i])), Math.max(...dots.map((p) => p[i]))]),
    [
      [-22, 16],
      [-1, 1],
    ]
  );
});
test('the film-derived replay matches the two observed decisions, including after rewinding', async () => {
  const { Comparison, BEGIN, LAST, RATE, readDial } = await replay;
  for (const reduced of [false, true]) {
    const sim = new Comparison(reduced);
    for (const start of [0, 191, 823, 415, 0]) {
      sim.seek(start);
      sim.seek(LAST);
      const [standard, sideways] = sim.games;
      assert.deepEqual(standard.control, sideways.control);
      assert.deepEqual(sim.events[0], []);
      assert.deepEqual(
        sim.events[1].map((entry) => entry.type),
        ['collect', 'join']
      );
      const [caught, joined] = sim.events[1].map((entry) => BEGIN + entry.frame / RATE);
      // First appearance of the corresponding action labels in the MP4.
      assert.ok(Math.abs(caught - 32.835) < 0.1);
      assert.ok(Math.abs(joined - 37.056) < 0.1);
      assert.ok(readDial(sideways).rail && readDial(sideways).star);
      assert.equal(standard.phase, 'align');
      assert.equal(sideways.phase, 'arrived');
    }
  }
});
test('a different player can succeed on either side by changing the supplied input', async () => {
  const { Comparison } = await replay;
  const sim = new Comparison();
  const hold = (x, y) => {
    for (let i = 0; i < 100; i++) sim.tick({ x, y });
  };
  hold(-0.6, 0);
  assert.ok(!sim.games[0].wonStar && sim.games[1].wonStar);
  hold(-0.5, -0.4);
  assert.ok(sim.games[0].wonStar);
  hold(0.6, 0);
  assert.equal(sim.games[0].solved.length, 0);
  assert.equal(sim.games[1].solved.length, 1);
  hold(0.6, 0.5);
  assert.ok(sim.games.every((g) => g.solved.length === 1));
  sim.reset();
  hold(0, 0);
  assert.ok(sim.games.every((g) => !g.wonStar && !g.solved.length));
});
