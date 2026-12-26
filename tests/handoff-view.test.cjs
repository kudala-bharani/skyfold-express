'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([
  import('three'),
  import('../src/journey.js'),
  import('../src/lens.js'),
  import('../src/sunlight.js'),
  import('../src/locomotive.js'),
  import('../src/craft.js'),
  import('../src/escort.js'),
]);

// Width, height and the lower edge of the live camera strip, in CSS pixels.
const views = [
  [320, 568, 154],
  [390, 844, 154],
  [375, 440, 106],
  [320, 460, 106],
  [541, 511, 110],
  [650, 652, 111],
  [768, 1024, 111],
  [950, 671, 54],
  [1280, 720, 75],
  [2160, 920, 94],
  [568, 320, 43],
];

function crossing(Journey, reduced, variant) {
  const game = new Journey();
  game.resetBook(variant);
  game.options.reduced = reduced;
  game.open(5);
  while (game.awaiting) {
    game.act('Key', game.targetIndex);
    while (game.phase === 'fold') game.step(0.05, 0);
  }
  assert.equal(game.phase, 'cross');
  return game;
}

test('the entire jar clears the camera strip while the train and bridge stay in frame', async () => {
  const [T, { Journey }, lens, { sunlight }, { createLocomotive }, { dispose }] = await libs;
  const game = crossing(Journey, false, 0);
  const camera = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const sun = sunlight(),
    handle = sun.root.children[1];
  const train = createLocomotive();
  const engine = new T.Box3().setFromObject(train.group, true);
  const jar = new T.Box3(),
    bounds = new T.Box3(),
    view = new T.Matrix4(),
    p = new T.Vector3();
  let samples = 0;
  while (game.phase === 'cross' && game.time < 5.3) {
    game.step(1 / 60, 0);
    if (game.time < 3.25) continue;
    sun.update(game.clock, game);
    sun.root.updateMatrixWorld();
    if (!sun.root.visible || !handle.visible) continue;
    // The physical bottle includes its brass handle. Ignore light spilling beyond it.
    jar.setFromObject(handle, true);
    for (const [w, h, bottom] of views) {
      const label = w + '×' + h + ' at ' + game.time.toFixed(2);
      lens.applyShot(camera, lens.shotFor(game, w / h), w, h);
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      bounds.copy(jar).applyMatrix4(view);
      assert.ok(((1 - bounds.max.y) * h) / 2 > bottom + 4, 'camera strip at ' + label);
      assert.ok(bounds.min.x > -1 && bounds.max.x < 1 && bounds.min.y > -1, 'jar at ' + label);
      bounds
        .copy(engine)
        .translate(p.set(game.trainX, 0, 0))
        .applyMatrix4(view);
      for (const axis of ['x', 'y']) {
        assert.ok(bounds.min[axis] > -0.95 && bounds.max[axis] < 0.95, 'train at ' + label);
      }
      // Near lower truss directly beneath the two buffers.
      for (const end of [engine.min.x, engine.max.x]) {
        p.set(game.trainX + end, -1.093, 0.69).applyMatrix4(view);
        assert.ok(p.y > -1, 'truss at ' + label);
      }
    }
    samples++;
  }
  assert.ok(samples > 115);
  dispose(train.group);
  dispose(sun.root);
});

test('Northlight framing eases in and out at full lean and stays level on a reduced-motion ride', async () => {
  const [T, { Journey }, lens] = await libs;
  const camera = new T.PerspectiveCamera(36, 1, 0.065, 160);
  for (const live of [false, true])
    for (const reduced of [false, true])
      for (const x of [-1, 1])
        for (const y of [-1, 1]) {
          const game = crossing(Journey, reduced, live ? 1 : 0);
          if (live) {
            game.setMode(true);
            game.setStatus('ready');
            game.setPose(x, y);
          } else game.lookAround(x, y);
          const previous = new Map();
          while (game.phase === 'cross') {
            game.step(1 / 60, 0);
            if (game.phase === 'cross' && game.time < 1.85) continue;
            if (live && game.phase === 'arrived') game.setMode(false);
            for (const size of views) {
              const [w, h] = size;
              const shot = lens.shotFor(game, w / h);
              lens.applyShot(camera, shot, w, h);
              const prev = previous.get(size);
              if (prev) {
                assert.ok(Math.abs(camera.fov - prev.fov) < 0.3, 'abrupt field of view change');
                assert.ok(Math.abs(shot.oy - prev.oy) < 0.0035, 'abrupt vertical shift');
              }
              if (reduced && game.flight === 1) {
                assert.deepEqual(shot, lens.arrivalShot(game, w / h));
              }
              previous.set(size, { fov: camera.fov, oy: shot.oy });
            }
          }
        }
});

test('the live camera strip clears the whales’ shared blink and swim home', async () => {
  const [T, { Journey }, lens, , , { dispose }, { escort }] = await libs;
  const camera = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const pair = escort(),
    eye = new T.Box3(),
    view = new T.Matrix4();
  for (const reduced of [false, true]) {
    const game = crossing(Journey, reduced, 0);
    game.setMode(true);
    game.setStatus('ready');
    while (game.phase === 'cross') {
      game.step(1 / 30, 0);
      if (game.phase !== 'cross' || game.time < (reduced ? 4.15 : 6.9)) continue;
      for (const [w, h, bottom] of [
        ...views,
        [800, 800, 113],
        [515, 505, 110],
        [1280, 720, 75],
        [1024, 576, 69],
        [844, 390, 49],
      ]) {
        pair.update(game, game.clock, w / h);
        pair.root.updateMatrixWorld();
        lens.applyShot(camera, lens.shotFor(game, w / h), w, h);
        view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        for (const name of ['Mother', 'Calf']) {
          const whale = pair.root.getObjectByName(name);
          const pupil = whale.getObjectByName('Near eye');
          eye
            .setFromObject(pupil.visible ? pupil : whale.getObjectByName('Near lid'), true)
            .applyMatrix4(view);
          assert.ok(
            ((1 - eye.max.y) * h) / 2 > bottom + 5,
            name + ' behind controls at ' + game.time + ' on ' + w + '×' + h
          );
        }
      }
    }
  }
  dispose(pair.root);
});

test('turning the camera off preserves the current shot while input clears immediately', async () => {
  const [, { Journey }, lens] = await libs;
  for (const at of [2.7, 7.2]) {
    const game = crossing(Journey, false, 0);
    game.setMode(true);
    game.setStatus('ready');
    game.setPose(0.89, -0.74);
    while (game.time < at) game.step(1 / 60, 0);
    const shot = () => lens.shotFor(game, 16 / 9);
    const before = shot();
    game.setMode(false);
    assert.deepEqual(game.pose, { x: 0, y: 0 });
    assert.equal(game.live, false);
    assert.deepEqual(shot(), before);
    let previous = before.oy;
    for (let frame = 0; frame < 60; frame++) {
      game.step(1 / 60, 0);
      const next = shot().oy;
      assert.ok(Math.abs(next - previous) < 0.0036, 'framing snaps after camera stop');
      previous = next;
    }
    assert.equal(game.liveFraming, 0);
    assert.ok(Math.abs(game.ride.x) < 0.005);
  }
});
