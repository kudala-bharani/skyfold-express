const { test } = require('node:test');
const assert = require('node:assert/strict');
const setup = import('../src/geometry.js');

test('perspective is exact for the center, both rails, and a point above the cut in all solve orders', async () => {
  const { pieces, placed, projected, makeLeg, driftTargets, stations } = await setup;
  for (let i = 0; i < stations.length; i++)
    for (let seed = 0; seed < 12; seed++) {
      const leg = makeLeg(i, seed);
      for (let mask = 0; mask < 1 << leg.cuts.length; mask++) {
        leg.cuts.forEach((c, j) => {
          c.open = (mask >> j) & 1;
        });
        driftTargets(leg, seed * 0.8);
        const groups = pieces(leg.cuts);
        for (const g of groups) assert.ok(g.scale >= 0.6 && g.scale < 2.1);
        leg.cuts.forEach((cut, j) => {
          for (const [y, z] of [
            [0, 0],
            [0, 0.43],
            [0.02, -0.43],
            [0.94, 0.1],
          ]) {
            const point = [cut.at, y, z];
            const a = placed(groups[j], point),
              b = placed(groups[j + 1], point);
            const p = projected(a, cut),
              q = projected(b, cut);
            assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-8);
            const distance = Math.hypot(...a.map((v, k) => v - b[k]));
            assert.ok(cut.open ? distance > 2 : distance < 1e-7);
            if (cut.open)
              assert.ok(Math.abs(projected(a, { x: 0, y: 0 })[0] - projected(b, { x: 0, y: 0 })[0]) > 0.3);
          }
        });
      }
    }
});

test('each rail can be selected independently, including on moving and shuffled routes', async () => {
  const { makeLeg, stations, detect, driftTargets, markPositions, projected } = await setup;
  for (let i = 0; i < stations.length; i++)
    for (let seed = 0; seed < 35; seed++) {
      const leg = makeLeg(i, seed);
      for (let t = 0; t < 16; t += 0.27) {
        driftTargets(leg, t);
        [...leg.cuts, leg.bonus].forEach((c, j) => {
          assert.ok(Math.abs(c.x) < 0.99 && Math.abs(c.y) < 0.99);
          const best = detect(leg, c);
          assert.equal(best?.i, j);
          assert.ok(best?.reachable);
        });
      }
      const [p, q] = markPositions(leg).map((a) => projected(a, leg.bonus));
      assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7);
    }
});

test('small movements do not flicker a valid match, large movements release it', async () => {
  const { makeLeg, detect } = await setup;
  const leg = makeLeg(0),
    c = leg.cuts[0];
  const near = { x: c.x + leg.radius * 1.1, y: 0 };
  assert.equal(detect(leg, near).reachable, false);
  assert.equal(detect(leg, near, { locked: 0 }).reachable, true);
  assert.equal(detect(leg, near, { wide: true }).reachable, true);
  assert.equal(detect(leg, { x: 0, y: 0 }, { locked: 0 }).reachable, false);
  c.open = 0;
  assert.equal(detect(leg, c, { stars: false }), null);
});
test('timestamp lookup rejects late or missing samples and is cleared on tracking loss', async () => {
  const { SightHistory } = await setup;
  const h = new SightHistory();
  for (let t = 0; t < 1000; t += 16) h.push(t, t < 840 ? 0 : -1, { x: 0.1, y: 0.2 });
  assert.equal(h.at(1000, 0).index, -1);
  assert.equal(h.at(1000, 215).index, 0);
  assert.equal(h.at(2000, 300), null);
  assert.ok(h.frames.length < 40);
  h.clear();
  assert.equal(h.at(1000, 215), null);
});

test('a still player cannot solve a drifting route by waiting at the center', async () => {
  const { makeLeg, detect, driftTargets } = await setup;
  for (const i of [3, 4, 5])
    for (let variant = 0; variant < 85; variant++) {
      const leg = makeLeg(i, variant);
      for (let t = 0; t < 48; t += 0.19) {
        driftTargets(leg, t);
        assert.equal(
          detect(leg, { x: 0, y: 0 }).reachable,
          false,
          'stop ' + i + ' variant ' + variant + ' at ' + t
        );
      }
    }
});
