'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const rig = Promise.all([
  import('three'),
  import('../src/locomotive.js'),
  import('../src/lens.js'),
  import('../src/journey.js'),
]).then(([T, engine, lens, { Journey }]) => {
  const train = engine.createLocomotive();
  const { group } = train;
  const part = (name) => group.getObjectByName(name);
  const both = (name) => group.getObjectsByProperty('name', name);
  function pose(game, now = game.clock) {
    const guest = game.phase === 'greet' ? { age: game.time - game.lastHello, view: game.view } : null;
    train.update(now, game.travel, game.velocity, game.phase === 'arrived', guest, game);
    group.updateMatrixWorld(true);
  }
  function cab(age, x = 0, y = 0, now = 1.52) {
    train.update(now, 0, 0, false, { age, view: { x, y } }, { motion: true, phase: 'greet' });
    group.updateMatrixWorld(true);
  }
  return { T, train, group, part, both, pose, cab, lens, Journey };
});

test('Pip waits for a real greeting in the cab, blinks back, waves, and settles', async () => {
  const { Journey, part, both, pose } = await rig;
  const g = new Journey();
  g.meet();
  const eyes = both('Blink'),
    lids = both('Happy eyelid');
  assert.equal(eyes.length, 2);
  assert.equal(lids.length, 2);
  const awake = () => eyes.every((eye) => eye.visible) && lids.every((lid) => !lid.visible);
  // An ordinary idle blink here could masquerade as an accepted gesture.
  for (const t of [1.51, 4.89, 5.14]) {
    pose(g, t);
    assert.ok(awake());
    assert.equal(part('Delighted smile').visible, false);
  }
  const anchor = part('The air-mail conductor').children.find((o) => o.isMesh);
  const planted = anchor.matrixWorld.clone();
  const ear = part('Aft ear'),
    hat = part('Mail cap');
  const restEar = ear.rotation.z,
    restHat = hat.rotation.x;
  assert.ok(g.salute('Key'));
  const advance = (ms) => {
    for (let i = 0; i < ms; i += 10) g.step(0.01, i);
    pose(g);
  };
  advance(100);
  assert.ok(awake());
  advance(210);
  assert.ok(eyes.every((eye) => !eye.visible) && lids.every((lid) => lid.visible));
  assert.ok(part('Delighted smile').visible);
  assert.ok(hat.rotation.x > restHat + 0.04);
  advance(90);
  assert.ok(Math.abs(ear.rotation.z - restEar) > 0.08);
  advance(230);
  assert.ok(awake());
  assert.ok(part('All aboard').rotation.z > 0.48);
  assert.ok(part('Polished badge').visible);
  assert.ok(planted.equals(anchor.matrixWorld));
  advance(800);
  assert.ok(awake());
  assert.ok(part('All aboard').rotation.z < 0);
  assert.equal(part('Polished badge').visible, false);
  assert.equal(part('Delighted smile').visible, false);
  assert.ok(planted.equals(anchor.matrixWorld));
});

test('a blink curves the irises into the smiling lids, hides reflections, then restores both eyes', async () => {
  const { both, cab } = await rig;
  cab(Infinity);
  const eyes = both('Blink');
  for (const eye of eyes) {
    const glints = eye.children.find((o) => o.material.name.endsWith('catch'));
    const surface = eye.children.find((o) => o.material.name.endsWith('matte'));
    const { position, normal } = surface.geometry.attributes;
    const p = position.array.slice(),
      n = normal.array.slice();
    cab(0.244);
    assert.ok(eye.visible && !glints.visible);
    assert.ok(position.array.some((v, i) => v !== p[i]));
    assert.ok(normal.array.every(Number.isFinite));
    cab(0.85);
    assert.ok(glints.visible);
    assert.deepEqual(position.array, p);
    assert.deepEqual(normal.array, n);
  }
});

test('Pip follows both axes while both eyes stay framed across the cab camera range', async () => {
  const { T, part, both, cab, lens } = await rig;
  const cam = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const head = part('Panda'),
    eyes = both('Look'),
    point = new T.Vector3(),
    vertex = new T.Vector3();
  const paw = part('Wave').children.find((o) => o.isMesh),
    positions = paw.geometry.attributes.position;
  cab(Infinity, -1, -1);
  const left = head.rotation.y,
    down = head.rotation.x,
    aim = eyes.map((eye) => eye.position.clone());
  cab(Infinity, 1, 1);
  assert.ok(head.rotation.y - left > 0.55);
  assert.ok(down - head.rotation.x > 0.3);
  for (const [i, eye] of eyes.entries()) {
    assert.ok(eye.position.x > aim[i].x);
    assert.ok(eye.position.y > aim[i].y);
  }
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const age of [0.31, 0.55, 0.8, 1.42]) {
        cab(age, x, y);
        for (const [w, h] of [
          [320, 640],
          [768, 1024],
          [1280, 720],
          [2160, 920],
        ]) {
          lens.applyShot(cam, lens.cabShot({ view: { x, y }, motion: true }, w / h), w, h);
          for (const eye of eyes) {
            point.set(0, 0.003, 0.012).applyMatrix4(eye.matrixWorld);
            const radius =
              (0.05 * (h / 2) * cam.projectionMatrix.elements[5]) / point.distanceTo(cam.position);
            point.project(cam);
            assert.ok(Math.abs(point.x) < 0.8 && Math.abs(point.y) < 0.8 && Math.abs(point.z) < 1);
            // The paw can cover an eye in projection without touching the face.
            let nearest = Infinity;
            for (let i = 0; i < positions.count; i++) {
              vertex.fromBufferAttribute(positions, i).applyMatrix4(paw.matrixWorld).project(cam);
              nearest = Math.min(nearest, Math.hypot((point.x - vertex.x) * w, (point.y - vertex.y) * h) / 2);
            }
            assert.ok(nearest > radius, 'paw covered the eye at ' + x + ', ' + y);
          }
        }
      }
});

test('ears and cap clear the curved roof and the raised paw misses the eyes on big leans', async () => {
  const { T, part, cab, both } = await rig;
  const v = new T.Vector3(),
    local = new T.Vector3(),
    inverse = new T.Matrix4();
  const roof = ['Mail cap', 'Forward ear', 'Aft ear'].map(part);
  const head = part('Panda'),
    eyes = both('Look');
  const paw = part('Wave').children.find((o) => o.isMesh);
  const tail = part('Ringed tail');
  let gap = Infinity,
    reach = Infinity,
    rear = Infinity;
  for (const t of [0.73, 2.3, 3.66])
    for (const x of [-1, -0.5, 0, 0.5, 1])
      for (const y of [-1, 0, 1])
        for (const age of [0.26, 0.41, 0.54, 0.58, 0.8, 1.32]) {
          cab(age, x, y, t);
          for (const item of roof)
            item.traverseVisible((mesh) => {
              if (!mesh.isMesh) return;
              const points = mesh.geometry.attributes.position;
              for (let i = 0; i < points.count; i++) {
                v.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
                if (v.z > 0.724) continue;
                const ceiling = v.z <= 0.584 ? 1.894 : 1.998 - 0.102 * (v.z / 0.735) ** 2;
                gap = Math.min(gap, ceiling - v.y);
              }
            });
          inverse.copy(head.matrixWorld).invert();
          const dots = paw.geometry.attributes.position;
          for (let i = 0; i < dots.count; i++) {
            local.fromBufferAttribute(dots, i).applyMatrix4(paw.matrixWorld).applyMatrix4(inverse);
            for (const eye of eyes) reach = Math.min(reach, local.distanceTo(eye.position));
          }
          rear = Math.min(rear, new T.Box3().setFromObject(tail, true).min.x);
        }
  assert.ok(gap > 0.003, 'roof clearance ' + gap);
  assert.ok(reach > 0.06, 'distance to eyes ' + reach);
  assert.ok(rear > -1.85, 'tail must stay inside the buffer length');
});

test('star catch, bridge closure, departure, whale escort and arrival have distinct reactions', async () => {
  const { Journey, part, pose } = await rig;
  const g = new Journey();
  g.open(5);
  const joy = part('Delighted smile'),
    badge = part('Polished badge'),
    head = part('Panda');
  pose(g);
  assert.ok(!joy.visible && !badge.visible);
  assert.ok(g.act('Key', g.leg.cuts.length));
  for (let i = 0; i < 4; i++) g.step(0.1, 0);
  pose(g);
  assert.ok(joy.visible && badge.visible);
  while (g.awaiting) {
    assert.ok(g.act('Key', g.targetIndex));
    while (g.folding.p < 0.81) g.step(0.04, 0);
    pose(g);
    assert.ok(joy.visible && !badge.visible);
    assert.ok(head.rotation.y > 0.5);
    while (g.phase === 'fold') g.step(0.05, 0);
  }
  assert.equal(g.phase, 'cross');
  for (let i = 0; i < 3; i++) g.step(0.05, 0);
  pose(g);
  assert.ok(Math.abs(part('Departures bell').rotation.z) > 0.2);
  assert.ok(part('Clapper').rotation.z * part('Departures bell').rotation.z < 0);
  while (g.time < g.times.cross - 1.55) g.step(0.05, 0);
  pose(g);
  assert.ok(joy.visible && head.rotation.x < -0.22 && head.rotation.y < 0.22);
  while (g.phase === 'cross') g.step(0.05, 0);
  for (let i = 0; i < 5; i++) g.step(0.05, 0);
  pose(g);
  assert.ok(joy.visible && part('All aboard').rotation.z > 0.45);
  for (let i = 0; i < 27; i++) g.step(0.1, 0);
  pose(g);
  assert.equal(part('Departures bell').rotation.z, 0);
  assert.ok(!joy.visible);
});

test('reduced motion holds a quiet title pose, keeps the greeting and suppresses decorative movement', async () => {
  const { Journey, group, pose, part } = await rig;
  const g = new Journey();
  g.options.reduced = true;
  const snapshot = () => {
    const frames = [];
    group.traverse((o) => {
      if (o.isGroup) frames.push([o.visible, ...o.matrixWorld.elements]);
    });
    return frames;
  };
  pose(g, 0);
  const start = snapshot();
  for (const t of [1.5, 3.7, 5.15, 9.1]) {
    pose(g, t);
    assert.deepEqual(snapshot(), start);
  }
  g.meet();
  assert.ok(g.salute());
  for (let i = 0; i < 3; i++) g.step(0.1, 0);
  pose(g);
  assert.ok(part('Happy eyelid').visible && part('Delighted smile').visible);
  assert.equal(part('Polished badge').visible, false);
  assert.equal(part('Departures bell').rotation.z, 0);
  assert.equal(part('Clapper').rotation.z, 0);
});

test('tail and scarf keep closed seams, unit normals and reusable buffers when paused or scrubbed', async () => {
  const { train, part } = await rig;
  for (const [name, rows, segments, count] of [
    ['Ringed tail', 36, 14, 1],
    ['Scarf ends', 20, 10, 2],
  ]) {
    const geometry = part(name).children[0].geometry;
    const { position, normal } = geometry.attributes;
    const data = position.array;
    assert.equal(position.count, 2 * rows * segments * count);
    train.update(2.31, 0.51, 1.36);
    const snapshot = data.slice(),
      version = position.version;
    train.update(2.31, 0.51, 1.36);
    assert.equal(position.version, version);
    train.update(5.68, 1.9, 0.45);
    assert.ok(data.some((x, i) => Math.abs(x - snapshot[i]) > 0.012));
    for (let i = 0; i < normal.array.length; i += 3) {
      const n = normal.array;
      assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-5);
      assert.ok(Number.isFinite(data[i] + data[i + 1] + data[i + 2]));
    }
    const stride = segments * 3;
    for (let strip = 0; strip < count; strip++)
      for (let j = 1; j < rows; j++) {
        const i = (2 * (strip * rows + j) - 1) * stride;
        for (const a of [data, normal.array]) {
          assert.deepEqual(a.subarray(i, i + stride), a.subarray(i + stride, i + 2 * stride));
        }
      }
    train.update(2.31, 0.51, 1.36);
    assert.equal(geometry.attributes.position.array, data);
    assert.deepEqual(data, snapshot);
    // The speed and gesture can change even when the scene clock is fixed.
    train.update(2.31, 0.51, 0, false, { age: 0.32, view: { x: 0, y: 0 } });
    assert.ok(data.some((x, i) => Math.abs(x - snapshot[i]) > 0.002));
  }
});

test('bell and body movement preserve signed wheel travel and the slider-crank linkage', async () => {
  const { T, train, both, part } = await rig;
  const { ENGINE_LENGTH } = await import('../src/gauge.js');
  const drivers = both('Driver axle'),
    rods = both('Main connecting rod'),
    pistons = both('Crosshead');
  for (let i = -48; i <= 48; i++) {
    const d = i * 0.089;
    train.update(5 + d, d, Math.sign(d) * 1.4, true);
    for (const axle of drivers) assert.ok(Math.abs(axle.rotation.z - ((-d / 0.346) % (2 * Math.PI))) < 1e-10);
    assert.ok(Math.abs(part('Pilot axle').rotation.z - ((-d / 0.231) % (2 * Math.PI))) < 1e-10);
    for (const [j, rod] of rods.entries()) {
      const a = rod.position,
        b = pistons[j].position;
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 0.685) < 1e-10);
    }
    assert.ok(Math.abs(part('Clapper').rotation.z) <= 0.57);
    if (i % 8 === 0) {
      const box = new T.Box3().setFromObject(train.group, true);
      assert.ok(Math.abs(box.max.x - box.min.x - ENGINE_LENGTH) < 1e-6);
    }
  }
  const coach = part('Sprung body');
  for (const [time, sign] of [
    [0.1, -1],
    [0.31, 1],
    [2, 0],
  ]) {
    train.update(6 + time, 4, 0, true, null, { phase: 'arrived', time, motion: true });
    assert.ok(Math.sign(coach.position.y) === sign);
  }
});
