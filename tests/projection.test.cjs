'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([
  import('three'),
  import('../src/geometry.js'),
  import('../src/lens.js'),
  import('../src/illusion.js'),
  import('../src/journey.js'),
]);
const sizes = [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [2160, 920],
];
test('render camera projection is the analytic off-axis window at every breakpoint', async () => {
  const [T, { placed, pieces, makeLeg, projected }, lens] = await libs;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  for (let i = 0; i < 6; i++)
    for (const [w, h] of sizes) {
      const leg = makeLeg(i),
        gs = pieces(leg.cuts);
      for (const view of [...leg.cuts, leg.bonus, { x: 0, y: 0 }, { x: -1, y: 1 }, { x: 1, y: -1 }]) {
        const shot = lens.windowShot(view, gs.length - 1, w / h);
        const height = shot.ratio * 23,
          width = (height * w) / h;
        lens.applyShot(cam, shot, w, h);
        for (const g of gs)
          for (const p of [
            [0, 1, 0],
            [-3, 0, 0.43],
            [4, 0.3, -0.43],
            [2, -1, 0],
          ]) {
            const world = placed(g, p);
            const xy = projected(world, view);
            const ndc = new T.Vector3(...world).project(cam);
            assert.ok(Math.abs(ndc.x - (xy[0] * 2) / width) < 1e-8);
            assert.ok(Math.abs(ndc.y - (xy[1] * 2) / height) < 1e-8);
          }
      }
    }
});
test('the side replay exposes the original void, welds it and never edits the stored route', async () => {
  const [T, { makeLeg, placed, pieces }, lens, { replayGeometry }] = await libs;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  for (let i = 0; i < 6; i++)
    for (const [w, h] of sizes)
      for (let seed = 0; seed < 5; seed++) {
        const leg = makeLeg(i, seed);
        for (const [id, cut] of leg.cuts.entries()) {
          const store = { layout: structuredClone(leg.cuts), id };
          const before = JSON.stringify(store);
          for (const p of [0, 0.5, 1]) {
            const { cuts, shot } = replayGeometry(store, p, w / h);
            lens.applyShot(cam, shot, w, h);
            const gs = pieces(cuts);
            const [a, b] = [id, id + 1].map((k) => new T.Vector3(...placed(gs[k], [cut.at, 0, 0])));
            assert.ok(p !== 1 ? a.distanceTo(b) > 2 : a.distanceTo(b) < 1e-10);
            a.project(cam);
            b.project(cam);
            const delta = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) / 2;
            assert.ok(p === 0.5 ? delta > w * 0.095 : delta < 1e-6);
            for (const pt of [a, b]) {
              assert.ok(Math.abs(pt.x) < 0.99);
              assert.ok(Math.abs(pt.y) < 0.85);
              assert.ok(pt.z < 1 && pt.z > 0);
            }
          }
          assert.equal(JSON.stringify(store), before);
          cut.open = 0;
        }
      }
});
test('every camera path keeps finite focus and a visible train during the crossing', async () => {
  const [T, , lens, , { Journey }] = await libs;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  for (const [w, h] of sizes)
    for (let i = 0; i < 6; i++) {
      const g = new Journey();
      g.open(i);
      while (g.awaiting) {
        g.act('Key', g.targetIndex);
        while (g.phase === 'fold') g.step(0.05, 0);
      }
      while (g.phase === 'cross') {
        const shot = lens.shotFor(g, w / h);
        lens.applyShot(cam, shot, w, h);
        assert.ok(cam.fov > 10 && cam.fov < 137);
        const cab = new T.Vector3(g.trainX, 0.85, 0).project(cam);
        assert.ok(
          Math.abs(cab.x) < 0.999 && Math.abs(cab.y) < 0.92 && Math.abs(cab.z) < 1,
          'stop ' + i + ' ' + w + 'x' + h + ' at ' + g.time + 's ' + cab.toArray()
        );
        g.step(0.06, 0);
      }
      assert.equal(g.phase, 'arrived');
    }
});

test('the brass scale matches the full 3D engine length and both liveries share their buffers', async () => {
  const [T] = await libs;
  const [{ createLocomotive }, { ENGINE_LENGTH }] = await Promise.all([
    import('../src/locomotive.js'),
    import('../src/gauge.js'),
  ]);
  const train = createLocomotive(),
    { group } = train;
  const length = () => {
    const span = new T.Box3().setFromObject(group, true);
    return span.max.x - span.min.x;
  };
  const meshes = [];
  group.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) {
      const { color } = o.geometry.attributes;
      meshes.push({ o, color, sample: color.array.slice() });
    }
  });
  assert.ok(meshes.length > 10);
  assert.ok(Math.abs(length() - ENGINE_LENGTH) < 0.0001);
  train.setGala(true);
  train.setGala(true);
  assert.ok(Math.abs(length() - ENGINE_LENGTH) < 0.0001);
  assert.ok(group.getObjectByName('Night Mail · six stars').visible);
  assert.ok(meshes.some(({ color, sample }) => sample.some((x, i) => color.array[i] !== x)));
  train.setGala(false);
  train.setGala(false);
  assert.ok(!group.getObjectByName('Night Mail · six stars').visible);
  for (const { o, color, sample } of meshes) {
    assert.equal(o.geometry.attributes.color, color);
    assert.deepEqual(color.array, sample);
  }
});

test('each long rule mark lies one unscaled locomotive length from its neighbor in 3D', async () => {
  const [, g] = await libs;
  const { gaugePoints, ENGINE_LENGTH } = await import('../src/gauge.js');
  for (let i = 0; i < 6; i++)
    for (let seed = 0; seed < 9; seed++) {
      const leg = g.makeLeg(i, seed);
      for (const [id, c] of leg.cuts.entries()) {
        const ruler = () => gaugePoints(g.pieces(leg.cuts), c, id, (p) => p);
        for (const degree of [1, 0.75, 0.25, 0]) {
          c.open = degree;
          const { a, b, length, marks } = ruler();
          const d = (p, q) => Math.hypot(...p.map((v, j) => v - q[j]));
          assert.ok(Math.abs(d(a, b) - length * ENGINE_LENGTH) < 1e-7);
          for (const [k, point] of marks.entries()) {
            assert.ok(Math.abs(d(a, point) - ((k + 1) * ENGINE_LENGTH) / 4) < 1e-7);
            assert.ok(Math.abs(d(b, point) + d(a, point) - d(a, b)) < 1e-7);
          }
          if (!degree) {
            assert.ok(length < 1e-8);
            assert.equal(marks.length, 0);
          }
        }
      }
    }
});

test('reduced motion cuts to a genuine side view and back, respecting the current gap', async () => {
  const [, , lens, , { Journey }] = await libs;
  const g = new Journey();
  g.options.reduced = true;
  for (let i = 0; i < 6; i++)
    for (const [w, h] of sizes) {
      g.open(i);
      g.step(0.02, 20);
      const front = lens.shotFor(g, w / h);
      g.toggleInspect();
      g.step(0.02, 40);
      const side = lens.shotFor(g, w / h);
      assert.ok(side.position.distanceTo(front.position) > 1);
      assert.equal(g.playable, false);
      assert.equal(g.inspect, 1);
      g.toggleInspect();
      g.step(0.02, 60);
      assert.equal(g.playable, true);
      assert.equal(g.inspect, 0);
      assert.ok(lens.shotFor(g, w / h).position.distanceTo(front.position) < 0.0001);
    }
});

test('Pip remains inside the viewport at maximum reach in every direction', async () => {
  const [T, , lens, , { Journey }] = await libs;
  const g = new Journey();
  g.meet();
  const cam = new T.PerspectiveCamera(34, 1, 0.065, 160);
  for (const [w, h] of sizes)
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        g.view = { x, y };
        lens.applyShot(cam, lens.shotFor(g, w / h), w, h);
        for (const dx of [-0.212, 0.212])
          for (const dy of [-0.155, 0.255]) {
            const p = new T.Vector3(-1.046 + dx, 1.456 + dy, 0.683).project(cam);
            assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.85, 'Pip stays framed');
          }
      }
});
