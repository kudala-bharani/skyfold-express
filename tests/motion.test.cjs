'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const libraries = Promise.all([
  import('three'),
  import('../src/geometry.js'),
  import('../src/journey.js'),
  import('../src/lens.js'),
  import('../src/firelight.js'),
  import('../src/coach.js'),
  import('../src/steering.js'),
]);

test('every seam attaches both moving threads to the actual steel, including nested folds', async () => {
  const [T, { pieces, placed, makeLeg }, , , { seamPoint, stitchFrame }] = await libraries;
  for (const v of [0, 1, 2, 3])
    for (let index = 0; index < 6; index++) {
      const { cuts } = makeLeg(index, v);
      for (let n = 0; n < cuts.length; n++)
        for (const side of [-1, 1])
          for (const open of [1, 0.86, 0.43, 0.01, 0]) {
            const c = cuts[n];
            c.open = open;
            const tr = pieces(cuts);
            const geom = stitchFrame(tr, c, n, side);
            const p = new T.Vector3();
            for (let i = 0; i <= 24; i++) {
              seamPoint(geom, i / 24, open * 4.5, p);
              assert.ok(p.toArray().every(Number.isFinite));
              if (i === 0 || i === 24)
                assert.ok(
                  p.distanceTo(new T.Vector3(...placed(tr[n + (i ? 1 : 0)], [c.at, 0.032, 0.43 * side]))) <
                    1e-7
                );
              if (open === 0) assert.ok(p.distanceTo(geom.a) < 1e-6);
            }
            c.open = 1;
          }
    }
});
test('the star is swept from its actual location to the raised mail badge', async () => {
  const [T, , , , { deliveryPoint }] = await libraries;
  const a = new T.Vector3(0.67, 3.8, -1.81),
    b = new T.Vector3(-3.84, 0.999, 0.67),
    p = new T.Vector3();
  assert.ok(deliveryPoint(a, b, 0, p).equals(a));
  assert.ok(deliveryPoint(a, b, 0.28, p).y > a.y);
  assert.ok(deliveryPoint(a, b, 1, p).distanceTo(b) < 1e-6);
});
test('magic is local to the correct event, silent in a replay and off under reduced motion', async () => {
  const [T, { pieces }, { Journey }, , { firelight }] = await libraries;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera();
  const f = firelight(scene),
    g = new Journey();
  g.open(4);
  const refresh = (replay = false) => f.update(g, pieces(g.leg.cuts), cam, replay);
  refresh();
  assert.ok(!f.root.visible);
  g.act('Key', g.leg.cuts.length);
  g.step(0.09, 0);
  refresh();
  assert.ok(f.root.visible && f.root.children.some((o) => o.visible));
  refresh(true);
  assert.equal(f.root.visible, false);
  g.options.reduced = true;
  refresh();
  assert.equal(f.root.visible, false);
  g.options.reduced = false;
  g.act('Key', 0);
  for (let i = 0; i < 27; i++) g.step(0.05, 0);
  refresh();
  assert.equal(f.root.children.filter((o) => o.name === 'Enamel thread' && o.visible).length, 2);
  f.root.traverse((o) => {
    if (o.visible && o.geometry)
      for (const a of Object.values(o.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
  });
  for (let i = 0; i < 28; i++) g.step(0.05, 0);
  refresh();
  assert.equal(f.root.visible, false);
});
test('on-screen drags agree with the written direction, including opposite-facing stars', async () => {
  const [, { pieces, placed, projected, markPositions }, { Journey }, , , { coachPlan }] = await libraries;
  for (let variant = 0; variant < 5; variant++)
    for (let level = 0; level < 6; level++)
      for (const live of [false, true])
        for (const horizontal of [false, true])
          for (const bonus of [false, true]) {
            const g = new Journey();
            g.resetBook(variant);
            g.options.horizontal = horizontal;
            if (live) {
              g.setMode(true);
              g.setStatus('ready');
            }
            g.open(level);
            g.guided = true;
            g.huntStar(bonus);
            const tr = pieces(g.leg.cuts),
              i = g.targetIndex,
              goal = bonus ? g.leg.bonus : g.target;
            const point = [goal.at, 0.428, 0.02];
            const vertices = bonus ? markPositions(g.leg) : [placed(tr[i], point), placed(tr[i + 1], point)];
            const pair = vertices.map((v) => {
              const [x, y] = projected(v, g.view);
              return [890 + 164 * x, 425 - 164 * y];
            });
            const plan = coachPlan(g, pair, false, 1780, 900);
            if (!plan) continue;
            assert.ok(Math.cos(plan.angle) * goal.x - (g.sideways ? 0 : Math.sin(plan.angle) * goal.y) > 0);
          }
});
test('the small map is a genuine touch control at full and reduced scale', async () => {
  const [, , { Journey }, , , , { aimOnMap }] = await libraries;
  for (const scale of [0.76, 1, 1.64])
    for (let index = 0; index < 6; index++)
      for (const horizontal of [true, false]) {
        const g = new Journey();
        g.options.horizontal = horizontal;
        g.open(index);
        g.huntStar(true);
        const r = { left: 12, top: 485, width: 78 * scale, height: 78 * scale };
        const goals = [g.leg.bonus, ...g.leg.cuts];
        for (const goal of goals) {
          assert.ok(aimOnMap(g, r, r.left + (39 + 29 * goal.x) * scale, r.top + (39 - 29 * goal.y) * scale));
          for (let i = 0; i < 15; i++) g.step(0.016, i * 16);
          assert.ok(g.found);
          if (goal === g.leg.bonus) assert.ok(g.isStar);
          assert.equal(g.phase, 'align');
          assert.ok(g.act());
          while (g.phase === 'fold') g.step(0.1, 0);
        }
      }
});
test('travel follows a head or a drag and keeps the engine within view on the ascent', async () => {
  const [T, , { Journey }, { shotFor, applyShot }] = await libraries;
  const camera = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const prev = new T.Quaternion(),
    point = new T.Vector3();
  for (const aspect of [0.41, 0.84, 1.44, 1.78, 2.4])
    for (const v of [0, 1])
      for (let level = 0; level < 6; level++)
        for (const last of [0, 1, 2]) {
          const g = new Journey();
          g.resetBook(v);
          g.open(level);
          if (last >= g.leg.cuts.length) continue;
          const order = g.leg.cuts
            .map((_, i) => i)
            .filter((i) => i !== last)
            .concat(last);
          for (const i of order) {
            g.act('Key', i);
            while (g.phase === 'fold') g.step(0.08, 0);
          }
          assert.equal(g.phase, 'cross');
          const live = !!v;
          if (live) {
            g.setMode(true);
            g.setStatus('ready');
          }
          const s = (level + last) % 2 ? 1 : -1;
          if (live) g.setPose(s, -s);
          else g.lookAround(s, -s);
          let idx = 0;
          while (g.phase === 'cross') {
            const shot = shotFor(g, aspect);
            applyShot(camera, shot, aspect * 880, 880);
            if (idx > 0)
              assert.ok(
                prev.angleTo(camera.quaternion) * 30 < 1.45,
                'abrupt camera movement at stop ' + level
              );
            prev.copy(camera.quaternion);
            for (const [x, y, z] of [
              [-1.113, 1.53, 0.61],
              [1.78, 0.16, 0.36],
            ]) {
              point.set(g.trainX + x, y, z).project(camera);
              assert.ok(
                Math.abs(point.x) < 1 && Math.abs(point.y) < 0.95 && Math.abs(point.z) < 1,
                'stop ' +
                  level +
                  ' last ' +
                  last +
                  ' at ' +
                  g.time +
                  ' screen ' +
                  aspect +
                  ' point ' +
                  point.toArray()
              );
            }
            g.step(1 / 30, (1000 * idx++) / 30);
            if (idx === 35) assert.ok(g.ride.x * s > 0.65);
          }
        }
});
test('no hidden tilt on a still ride or reversed vertical travel in horizontal mode', async () => {
  const [, , { Journey }] = await libraries;
  for (const horizontal of [true, false]) {
    const g = new Journey();
    g.open(0);
    g.setMode(true);
    g.setStatus('ready');
    g.options.horizontal = horizontal;
    g.options.reduced = !horizontal;
    g.act('Key', 0);
    while (g.phase === 'fold') g.step(0.1, 0);
    g.setPose(0.91, 0.98);
    g.step(0.1, 0);
    assert.equal(g.ride.y, 0);
    if (horizontal) assert.ok(g.ride.x > 0);
    else assert.equal(g.ride.x, 0);
  }
});

test('a released crest follows its star before the feathers fold at the same elapsed time across frame rates', async () => {
  const [T, { pieces }, { Journey }, , { firelight }] = await libraries;
  const { starWings } = await import('../src/badge.js');
  function atRate(hz, reduced = false) {
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(),
      f = firelight(scene),
      w = starWings(scene);
    const g = new Journey();
    g.open(2);
    g.huntStar(true);
    g.options.reduced = reduced;
    const step = () => {
      f.update(g, pieces(g.leg.cuts), cam, false);
      w.update(g, 1280, 720, 1 / hz, false, f.starPosition);
      return w.root.visible ? w.root.children[0].scale.x : 0;
    };
    for (let i = 0; i < hz; i++) step();
    const before = step(),
      p = w.root.children[0].position.clone();
    assert.ok(before > 1);
    assert.ok(g.act('Key', g.leg.cuts.length));
    g.clock = g.starAt + 1 / 30;
    const first = step();
    if (reduced) {
      assert.equal(first, 0);
      assert.equal(f.starPosition, null);
      return;
    }
    assert.ok(first > before * 0.92);
    assert.ok(w.root.children[0].position.equals(f.starPosition));
    assert.ok(!p.equals(f.starPosition));
    for (let i = 1; i < hz / 8; i++) {
      g.clock = g.starAt + i / hz;
      step();
    }
    g.clock = g.starAt + 0.125;
    const half = step();
    assert.ok(half < before * 0.8 && half > before * 0.44);
    g.clock = g.starAt + 0.28;
    assert.equal(step(), 0);
    assert.ok(f.starPosition);
    return half;
  }
  const reference = atRate(60);
  for (const hz of [12, 24, 30, 45, 90, 144]) assert.ok(Math.abs(atRate(hz) - reference) < 1e-5);
  atRate(30, true);
});
