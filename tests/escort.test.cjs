'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([
  import('three'),
  import('../src/journey.js'),
  import('../src/lens.js'),
  import('../src/escort.js'),
  import('../src/craft.js'),
]);

function crossing(Journey, reduced = false) {
  const game = new Journey();
  game.options.reduced = reduced;
  game.open(5);
  while (game.awaiting) {
    game.act('Key', game.targetIndex);
    while (game.phase === 'fold') game.step(0.05, 0);
  }
  assert.equal(game.phase, 'cross');
  return game;
}

function frame({ root, update }, game, t, aspect = 16 / 9) {
  const cut = game.times.cross;
  game.phase = t < cut ? 'cross' : 'arrived';
  game.time = t < cut ? t : t - cut;
  game.trainX = game.endX;
  game.flight = 1;
  update(game, 1000 + t, aspect);
  root.updateMatrixWorld();
}

// Include the animated vertices and particle data, not just root transforms.
function snapshot(root) {
  const values = [];
  root.traverseVisible((o) => {
    values.push(...o.matrixWorld.elements);
    if (!o.isMesh) return;
    const g = o.geometry;
    values.push(o.material.opacity, g.instanceCount ?? 0);
    const used = Number.isFinite(g.drawRange.count)
      ? 1 + Math.max(...g.index.array.subarray(0, g.drawRange.count))
      : g.attributes.position.count;
    for (const a of Object.values(g.attributes)) {
      const count = a.isInstancedBufferAttribute ? g.instanceCount : used;
      for (let i = 0; i < count * a.itemSize; i += 59) values.push(a.array[i]);
    }
  });
  assert.ok(values.every(Number.isFinite));
  return values;
}

test('the beacon calls the whales, they share a blink, and arrival has no animation cut', async () => {
  const [, { Journey }, , { escort }, { dispose }] = await libs;
  const game = crossing(Journey),
    scene = escort();
  const { root, update } = scene;
  frame(scene, game, 3);
  assert.equal(root.visible, false);
  frame(scene, game, 6.22);
  assert.ok(root.getObjectByName('Guiding stars').geometry.instanceCount > 0);
  frame(scene, game, 7.93);
  for (const name of ['Mother', 'Calf']) {
    const character = root.getObjectByName(name);
    assert.equal(character.getObjectByName('Near eye').visible, false);
    assert.equal(character.getObjectByName('Near lid').visible, true);
  }
  const kiss = snapshot(root);
  update(game, 5000);
  root.updateMatrixWorld();
  assert.deepEqual(snapshot(root), kiss);
  game.time = game.times.cross;
  update(game, 1);
  root.updateMatrixWorld();
  const end = snapshot(root);
  frame(scene, game, game.times.cross);
  assert.deepEqual(snapshot(root), end);
  frame(scene, game, 13.82);
  assert.notDeepEqual(snapshot(root), end);
  frame(scene, game, 7.93);
  assert.deepEqual(snapshot(root), kiss);
  game.phase = 'align';
  update(game, 2);
  assert.equal(root.visible, false);
  dispose(root);
});

test('reduced motion dissolves into a fixed pose without changing shared scenery materials', async () => {
  const [T, { Journey }, , { escort }, { dispose, finishes }] = await libs;
  const scene = escort(),
    game = crossing(Journey, true),
    root = scene.root;
  const stage = new T.Group();
  stage.add(root);
  frame(scene, game, 3.4);
  assert.equal(root.visible, false);
  frame(scene, game, 4.02);
  const skin = root.getObjectByName('Skin').material;
  assert.ok(skin.opacity > 0 && skin.opacity < 1);
  for (const material of Object.values(finishes)) {
    assert.equal(material.opacity, 1);
    assert.equal(material.transparent, false);
    assert.equal(material.userData.shared, true);
  }
  frame(scene, game, 5.3);
  assert.equal(skin.opacity, 1);
  assert.equal(skin.transparent, false);
  const still = snapshot(root);
  frame(scene, game, 40);
  assert.deepEqual(snapshot(root), still);
  const owned = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const resource of [o.geometry, o.material, o.material.map]) {
      if (resource && !resource.userData.shared) owned.add(resource);
    }
  });
  for (const resource of owned) resource.addEventListener('dispose', () => owned.delete(resource));
  dispose(root);
  assert.equal(stage.children.length, 0);
  assert.equal(owned.size, 0);
});

test('the moving silhouettes clear the moon, beacon and cab through the actual arrival camera', async () => {
  const [T, { Journey }, lens, { escort }, { dispose }] = await libs;
  const scene = escort(),
    game = crossing(Journey);
  const camera = new T.PerspectiveCamera(34, 1, 0.065, 160);
  const view = new T.Matrix4(),
    transform = new T.Matrix4(),
    p = new T.Vector3();
  for (const [w, h] of [
    [390, 844],
    [1024, 768],
    [1280, 720],
    [2160, 920],
  ]) {
    const aspect = w / h,
      scale = Math.min(1, (aspect * 11.73) / 17.48);
    for (const t of [6.94, 7.28, 7.93, 8.61, 9.82, 10.2, 13.82, 24.41, 43.1, 51.71, 90.38, 154.25]) {
      frame(scene, game, t, aspect);
      lens.applyShot(camera, lens.shotFor(game, aspect), w, h);
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const star = new T.Vector3(game.endX + 1.31, 3.962, -2.46).project(camera);
      const moon = new T.Vector3(-0.517, 0.146, -1).add(camera.position).project(camera);
      const cab = new T.Vector3(game.endX - 1.13, 2.125, -0.12).project(camera);
      const label = w + '×' + h + ' at ' + t;
      let beaconGap = 2,
        moonGap = 2,
        roofGap = 2,
        left = 1,
        right = -1,
        top = -1;
      for (const name of ['Mother', 'Calf']) {
        scene.root.getObjectByName(name).traverseVisible((o) => {
          if (!o.isMesh) return;
          const attr = o.geometry.attributes.position;
          transform.multiplyMatrices(view, o.matrixWorld);
          for (let i = 0; i < attr.count; i += 7) {
            p.fromBufferAttribute(attr, i).applyMatrix4(transform);
            left = Math.min(left, p.x);
            right = Math.max(right, p.x);
            top = Math.max(top, p.y);
            beaconGap = Math.min(beaconGap, Math.hypot((p.x - star.x) * aspect, p.y - star.y));
            moonGap = Math.min(moonGap, Math.hypot((p.x - moon.x) * aspect, p.y - moon.y));
            if (Math.abs(p.x - cab.x) * aspect < 0.15 * scale) roofGap = Math.min(roofGap, p.y - cab.y);
          }
        });
      }
      assert.ok(left > -0.94 && top < 0.956, 'edge clearance at ' + label);
      if (t >= 7.93) assert.ok(right < 0.96, 'both fully in frame at ' + label);
      assert.ok(beaconGap > 0.045 * scale, 'beacon clearance at ' + label);
      assert.ok(moonGap > 0.106 * scale, 'moon clearance at ' + label);
      assert.ok(roofGap > 0.006 * scale, 'cab clearance at ' + label);
    }
  }
  dispose(scene.root);
});
