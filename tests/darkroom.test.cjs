'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([
  import('three'),
  import('../src/journey.js'),
  import('../src/darkroom.js'),
  import('../src/lens.js'),
]);

const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

function deliver(Journey, index, { reduced = false, variant = 0, right = false, record = () => {} } = {}) {
  const game = new Journey();
  game.options.reduced = reduced;
  game.resetBook(variant);
  game.travel = 17.5;
  game.open(index);
  // Win the last stamp and star at the beacon, including its change of livery.
  if (game.last) for (let i = 0; i < index; i++) game.stamps[i] = game.stars[i] = true;
  assert.ok(game.act('Key', game.leg.cuts.length));
  while (game.awaiting) {
    const cuts = game.leg.cuts;
    assert.ok(game.act('Key', right ? cuts.findIndex((c) => c.open) : cuts.findLastIndex((c) => c.open)));
    while (game.phase === 'fold') game.step(0.05, 0);
  }
  while (game.phase === 'cross') {
    record(game);
    game.step(0.02, 0);
  }
  assert.equal(game.phase, 'arrived');
  return game;
}

test('time scrubbing reproduces wheel phase, route, speed and neutral camera of the ride', async () => {
  const [, { Journey }, { composePhoto, photoRange }, { shotFor }] = await libs;
  for (const reduced of [false, true])
    for (let index = 0; index < 6; index++) {
      const snapshots = [];
      const game = deliver(Journey, index, {
        reduced,
        right: true,
        record: (g) => {
          snapshots.push({
            moment: g.time - g.times.cross,
            x: g.trainX,
            flight: g.flight,
            travel: g.travel,
            velocity: g.velocity,
            shot: shotFor(g, 4 / 3),
          });
        },
      });
      const { min, max, hero } = photoRange(game);
      assert.equal(min, -game.times.cross);
      assert.ok(hero > 0 && max >= 3 && max <= 5 && hero < max);
      for (const sample of snapshots.reverse()) {
        const { frame, shot } = composePhoto(game, 4 / 3, { moment: sample.moment });
        assert.equal(frame.phase, 'cross');
        assert.equal(frame.motion, !reduced);
        near(frame.flight, sample.flight);
        near(frame.trainX, sample.x);
        near(frame.travel, sample.travel);
        near(frame.velocity, sample.velocity, 0.07); // instantaneous vs. the last 20 ms
        near(shot.position.distanceTo(sample.shot.position), 0);
        near(shot.target.distanceTo(sample.shot.target), 0);
        near(shot.ratio, sample.shot.ratio);
        near(shot.ox, sample.shot.ox);
        near(shot.oy, sample.shot.oy);
      }
      const { frame, shot } = composePhoto(game, 4 / 3);
      assert.equal(frame.time, hero);
      assert.equal(frame.phase, 'arrived');
      assert.equal(frame.velocity, 0);
      assert.deepEqual(shot, shotFor(frame, 4 / 3));
      assert.equal(frame.gala, game.last);
      assert.equal(composePhoto(game, 4 / 3, { moment: -0.01 }).frame.gala, false);
      game.unlocked = false;
      assert.equal(composePhoto(game, 4 / 3, { moment: -0.01 }).frame.gala, game.last);
    }
});

test('the shutter reads no pose, credentials or input history and never mutates the journey', async () => {
  const [, { Journey }, { composePhoto }] = await libs;
  const game = deliver(Journey, 4);
  game.step(0.1, 0);
  const leg = structuredClone(game.leg);
  for (const k of [
    'pose',
    'mode',
    'ride',
    'view',
    'aim',
    'eye',
    'history',
    'profile',
    'status',
    'lastPoseMs',
    'control',
  ]) {
    Object.defineProperty(game, k, {
      get() {
        throw Error('Read live state ' + k);
      },
    });
  }
  const controls = Object.freeze({ moment: -1.32, x: -0.33, y: 0.71, zoom: 0.67 });
  const { frame, shot } = composePhoto(game, 1, controls);
  assert.equal(frame.leg, game.leg);
  assert.deepEqual(game.leg, leg);
  assert.equal(game.phase, 'arrived');
  assert.equal(game.time, 0.1);
  near(frame.clock, game.clock - 0.1 + controls.moment);
  assert.ok(frame.paused && !frame.unavailable);
  for (const key of ['pose', 'mode', 'aim', 'profile', 'history', 'options', 'status', 'control'])
    assert.ok(!(key in frame));
  assert.notEqual(frame.folding, game.folding);
  assert.ok(!('method' in frame.folding));
  for (const o of [frame, frame.folding, frame.folding.c, frame.eye, frame.ride, frame.view, frame.times])
    assert.ok(Object.isFrozen(o));
  const again = composePhoto(game, 1, controls);
  assert.deepEqual({ frame, shot }, again);
  shot.position.set(0, 0, 0);
  assert.deepEqual(composePhoto(game, 1, controls), again);
  assert.deepEqual(composePhoto(game, 1, { moment: controls.moment }).frame, frame);
});

test('leaning creates measurable depth parallax even on a reduced motion still', async () => {
  const [T, { Journey }, { composePhoto }, { applyShot }] = await libs;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  for (const reduced of [false, true]) {
    const game = deliver(Journey, 0, { reduced });
    const base = composePhoto(game, 1);
    applyShot(cam, base.shot, 720, 720);
    const p = new T.Vector3(0, 0, 0.977).unproject(cam);
    const q = new T.Vector3(0, 0, 0.995).unproject(cam);
    for (const axis of ['x', 'y'])
      for (const side of [-1, 1]) {
        const { frame, shot } = composePhoto(game, 1, { [axis]: side });
        assert.deepEqual(frame, base.frame);
        assert.ok((shot.position[axis] - base.shot.position[axis]) * side > 1);
        applyShot(cam, shot, 720, 720);
        assert.ok((q.clone().project(cam)[axis] - p.clone().project(cam)[axis]) * side > 0.2);
      }
  }
});

test('all faces stay framed at extreme angles, including a last joint across the bridge', async () => {
  const [T, { Journey }, { composePhoto, photoRange }, { applyShot }] = await libs;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const p = new T.Vector3();
  for (let index = 0; index < 6; index++)
    for (const reduced of [false, true])
      for (const variant of [0, 1]) {
        const game = deliver(Journey, index, { reduced, variant, right: true });
        const { min, hero, max } = photoRange(game);
        for (const aspect of [0.5, 4 / 3, 16 / 9, 2.35])
          for (const moment of [min, min + 0.46, min + 1.3, min + 2.4, -0.64, hero, max])
            for (const x of [-1, 1])
              for (const y of [-1, 1])
                for (const zoom of [0, 0.28, 0.6, 0.85, 1]) {
                  const { frame, shot } = composePhoto(game, aspect, { moment, x, y, zoom });
                  applyShot(cam, shot, aspect * 720, 720);
                  assert.ok(cam.position.y > 0.39 && cam.position.z > 2 && cam.fov > 20 && cam.fov < 105);
                  for (const dx of [-1.44, -0.82])
                    for (const py of [1.3, 1.87])
                      for (const pz of [0.52, 0.98]) {
                        p.set(frame.trainX + dx, py, pz).project(cam);
                        assert.ok(Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97 && p.z < 1 && p.z > 0);
                      }
                  if (zoom === 1) {
                    const span = shot.ratio * shot.position.distanceTo(shot.target);
                    assert.ok(span * Math.min(1, aspect) < 1.4, 'a close-up fills the short edge');
                  }
                }
      }
});

test('half zoom leaves every story tableau inside the print', async () => {
  const { postcardRatio } = await import('../src/postcard.js');
  const [T, { Journey }, { composePhoto }, { applyShot }] = await libs;
  const [{ letter }, { sunlight }, { vignette }, { escort }] = await Promise.all([
    import('../src/letter.js'),
    import('../src/sunlight.js'),
    import('../src/vignettes.js'),
    import('../src/escort.js'),
  ]);
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const mvp = new T.Matrix4(),
    v = new T.Vector3();
  function check(root, index, aspect) {
    const mat = postcardRatio(index, aspect);
    const width = Math.min(1, mat / aspect),
      height = Math.min(1, aspect / mat);
    let count = 0;
    root.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.material.opacity === 0) return;
      const g = o.geometry;
      // Skip soft glows and decorative threads. Fireflies use per-instance
      // centres, while the whale silhouettes are projected physical meshes.
      if (o.material.isShaderMaterial && !g.attributes.spot && !g.attributes.normal) return;
      mvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(o.matrixWorld);
      const a = g.attributes.spot ?? g.attributes.position;
      const active = g.isInstancedBufferGeometry ? g.instanceCount : a.count;
      for (let i = 0; i < active; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(mvp);
        assert.ok(Math.abs(v.x) < width && Math.abs(v.y) < height, 'clipped ' + root.name);
      }
      count += active;
    });
    assert.ok(count > 0, root.name + ' missing');
  }
  for (const [index, actor] of [
    [0, letter()],
    [1, sunlight()],
    [2, vignette(2)],
    [3, vignette(3)],
    [4, vignette(4)],
    [5, escort()],
  ]) {
    const game = deliver(Journey, index);
    for (const aspect of [0.5, 1, 1.21, 1.22, 4 / 3, 16 / 9, 2.35]) {
      const { frame, shot } = composePhoto(game, aspect, { zoom: 0.5 });
      applyShot(cam, shot, aspect * 720, 720);
      if (frame.last) actor.update(frame, frame.clock, aspect);
      else actor.update(frame.clock, frame, cam, aspect);
      actor.root.updateMatrixWorld(true);
      if (frame.last) for (const k of ['Mother', 'Calf']) check(actor.root.getObjectByName(k), index, aspect);
      else check(actor.root, index, aspect);
    }
  }
});

test('out-of-range slider input cannot escape the current print', async () => {
  const [, { Journey }, { composePhoto, photoRange }] = await libs;
  const game = deliver(Journey, 0);
  const { min, max } = photoRange(game);
  assert.deepEqual(
    composePhoto(game, 0, { moment: NaN, x: NaN, y: Infinity, zoom: NaN }),
    composePhoto(game, 16 / 9)
  );
  assert.deepEqual(
    composePhoto(game, 1, { moment: 999, x: 2, y: -2, zoom: 5 }),
    composePhoto(game, 1, { moment: max, x: 1, y: -1, zoom: 1 })
  );
  assert.deepEqual(composePhoto(game, 1, { moment: -999, zoom: -1 }), composePhoto(game, 1, { moment: min }));
});
