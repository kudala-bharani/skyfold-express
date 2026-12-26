'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([
  import('three'),
  import('../src/journey.js'),
  import('../src/letter.js'),
  import('../src/lens.js'),
]);

async function mill() {
  const [T, { Journey }, { letter }, lens] = await libs;
  const g = new Journey();
  g.open(0);
  assert.ok(g.act('Key', 0));
  while (g.phase === 'fold') g.step(0.05, 0);
  assert.equal(g.phase, 'cross');
  const { root, update } = letter();
  const paper = root.getObjectByName('The northern letter');
  const stars = root.getObjectByName('Royal mail • glints');
  function pose(age, clock = age + 5) {
    g.phase = age < 0 ? 'cross' : 'arrived';
    g.time = age < 0 ? age + g.times.cross : age;
    g.flight = age < 0 ? Math.min(1, g.time / (g.times.cross * 0.95)) : 1;
    g.trainX = g.endX;
    update(clock, g);
    root.updateMatrixWorld(true);
  }
  return { T, g, root, paper, stars, pose, lens, update };
}

test('the mill releases one letter on approach and the seal reaches the cab before the last glint', async () => {
  const { T, g, root, pose, paper, stars, update } = await mill();
  assert.equal(root.visible, false);
  pose(-0.46);
  assert.equal(root.visible, false);
  pose(-0.43);
  assert.ok(root.visible && paper.visible);
  assert.ok(paper.position.distanceTo(new T.Vector3(1.85, 2.267, -1.096)) < 0.08);
  pose(-0.0001);
  const before = paper.matrixWorld.clone();
  pose(0);
  assert.ok(paper.matrixWorld.elements.every((p, i) => Math.abs(p - before.elements[i]) < 0.002));
  assert.equal(root.position.x, g.endX);
  pose(0.54);
  assert.ok(stars.visible);
  assert.ok(paper.rotation.z > Math.PI * 0.8);
  pose(1.03);
  assert.ok(paper.rotation.z > Math.PI * 1.98);
  assert.ok(paper.position.x < -1.65);
  pose(1.91);
  assert.ok(paper.visible);
  assert.ok(paper.position.distanceTo(new T.Vector3(-1.113, 0.999, 0.654)) < 0.1);
  assert.ok(!root.getObjectByName('Port wing').children[0].visible);
  assert.ok(!root.getObjectByName('Starboard wing').children[0].visible);
  pose(2.35);
  assert.ok(!paper.visible && stars.visible);
  pose(2.4);
  assert.ok(!root.visible);
  g.open(0);
  update(2, g);
  assert.ok(!root.visible);
  g.open(1);
  pose(0.2);
  assert.ok(!root.visible);
});

test('the letter clears Pip, his cap and the arrival ticket in portrait, landscape and wide views', async () => {
  const { T, g, paper, pose, lens } = await mill();
  const { createLocomotive } = await import('../src/locomotive.js');
  const train = createLocomotive();
  train.group.position.x = g.endX;
  const head = train.group.getObjectByName('Panda');
  const camera = new T.PerspectiveCamera(36, 1, 0.065, 160);
  const view = new T.Matrix4(),
    mvp = new T.Matrix4(),
    v = new T.Vector3();
  function bounds(node) {
    const box = new T.Box3();
    node.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      mvp.multiplyMatrices(view, mesh.matrixWorld);
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++)
        box.expandByPoint(v.fromBufferAttribute(vertices, i).applyMatrix4(mvp));
    });
    return box;
  }
  const sizes = [
    [320, 640],
    [667, 375],
    [768, 768],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [2160, 920],
  ];
  for (let i = -12; i <= 68; i++) {
    const t = i / 30;
    pose(t);
    train.update(5 + t, g.travel, 0, t >= 0, null, g);
    train.group.updateMatrixWorld(true);
    for (const [w, h] of sizes) {
      lens.applyShot(camera, lens.shotFor(g, w / h), w, h);
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const flight = bounds(paper),
        face = bounds(head);
      const where = w + 'x' + h + ' at ' + t + 's';
      assert.ok(flight.min.x > -0.99 && flight.max.x < 0.99, where);
      assert.ok(flight.min.y > -0.2 && flight.max.y < 0.78, where);
      assert.ok(flight.min.z > 0 && flight.max.z < 1, where);
      const gap =
        Math.max(
          (flight.min.x - face.max.x) * w,
          (face.min.x - flight.max.x) * w,
          (flight.min.y - face.max.y) * h,
          (face.min.y - flight.max.y) * h
        ) / 2;
      assert.ok(gap > 1, where + ' clearance ' + gap);
    }
  }
});

test('the airborne paper, folded feathers and star trail can be paused and scrubbed without accumulating changes', async () => {
  const { root, stars, pose } = await mill();
  function snapshot() {
    const frames = [];
    root.traverse((o) => {
      if (o.isGroup) frames.push([o.visible, ...o.matrixWorld.elements]);
    });
    for (const key of ['position', 'bloom']) {
      const a = stars.geometry.attributes[key];
      frames.push(a.array.slice(0, (a.itemSize * 4 * stars.geometry.drawRange.count) / 6));
    }
    return frames;
  }
  pose(0.72);
  const initial = snapshot(),
    buffers = [];
  root.traverse((o) => {
    if (o.isMesh) buffers.push(o.geometry);
  });
  pose(1.88);
  pose(0.72, 81);
  assert.deepEqual(snapshot(), initial);
  const fan = root.getObjectsByProperty('name', 'Gilt feather');
  assert.equal(fan.length, 6);
  assert.notEqual(fan[0].rotation.z, fan[1].rotation.z);
  for (let i = 0; i < 100; i++) {
    pose(-0.39 + i * 0.028);
    root.traverseVisible((o) => {
      if (o.isMesh) assert.ok(buffers.includes(o.geometry));
      assert.ok(o.matrixWorld.elements.every(Number.isFinite));
    });
    assert.ok(stars.geometry.drawRange.count <= stars.geometry.index.count);
  }
});

test('reduced motion places the letter on the badge with no flight, flapping or glints', async () => {
  const { g, root, paper, stars, pose } = await mill();
  g.options.reduced = true;
  pose(-0.04);
  assert.ok(!root.visible);
  pose(0);
  assert.ok(root.visible && paper.visible);
  const still = paper.matrixWorld.clone();
  for (const age of [0.14, 0.68, 1.4, 2.25]) {
    pose(age);
    assert.ok(!stars.visible);
    assert.ok(paper.matrixWorld.equals(still));
    assert.ok(!root.getObjectByName('Port wing').children[0].visible);
  }
  pose(2.41);
  assert.ok(!root.visible);
});
