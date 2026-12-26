'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const libs = Promise.all([
  import('three'),
  import('../src/journey.js'),
  import('../src/lens.js'),
  import('../src/vignettes.js'),
  import('../src/craft.js'),
]);

function build([T, { Journey }, lens, { vignette }, { dispose }], index, reduced = false) {
  const game = new Journey();
  game.options.reduced = reduced;
  game.open(index);
  const { root, update } = vignette(index);
  update(0, game);
  assert.equal(root.visible, false);
  const cam = new T.PerspectiveCamera(34, 1, 0.065, 160);
  function frame(t, aspect = 16 / 9, worldTime = 48 + t) {
    game.phase = t < 0 ? 'cross' : 'arrived';
    game.time = t < 0 ? game.times.cross + t : t;
    game.flight = 1;
    game.trainX = game.endX;
    lens.applyShot(cam, lens.shotFor(game, aspect), 900 * aspect, 900);
    update(worldTime, game, cam, aspect);
    root.updateMatrixWorld();
  }
  return { root, frame, cam, game, dispose: () => dispose(root) };
}

// Ignore unused buffer capacity when comparing a seek against uninterrupted play.
function sample(root) {
  const values = [];
  let draws = 0,
    triangles = 0;
  root.traverseVisible((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const n = Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count);
    const vertices = g.index ? Math.max(...g.index.array.subarray(0, n)) + 1 : n;
    draws++;
    triangles += (n * (g.instanceCount ?? 1)) / 3;
    values.push(...o.matrixWorld.elements, o.material.opacity, n, g.instanceCount ?? 0);
    for (const attr of Object.values(g.attributes)) {
      const count = attr.isInstancedBufferAttribute ? g.instanceCount : vertices;
      assert.ok(count <= attr.count);
      for (let i = 0; i < count * attr.itemSize; i += 13) values.push(attr.array[i]);
    }
  });
  assert.ok(values.every(Number.isFinite));
  assert.ok(draws <= 8 && triangles <= 2500);
  return values;
}

test('middle stops can be paused, replayed and released without leaving particles behind', async () => {
  const modules = await libs;
  for (const index of [2, 3, 4]) {
    const { root, frame, dispose } = build(modules, index);
    frame(-0.82);
    assert.equal(root.visible, false);
    frame(0.25);
    const first = sample(root);
    assert.ok(first.length > 0);
    frame(1.18);
    const hero = sample(root);
    assert.notDeepEqual(hero, first);
    frame(1.18);
    assert.deepEqual(sample(root), hero);
    frame(2.31);
    assert.notDeepEqual(sample(root), hero);
    frame(4);
    assert.equal(root.visible, false);
    frame(0.25);
    assert.deepEqual(sample(root), first);
    frame(1.18);
    assert.deepEqual(sample(root), hero);
    const owned = new Set();
    root.traverse((o) => {
      if (o.isMesh) {
        owned.add(o.material);
        owned.add(o.geometry);
      }
    });
    for (const obj of owned) obj.addEventListener('dispose', () => owned.delete(obj));
    dispose();
    assert.equal(owned.size, 0);
  }
});

test('reduced motion uses a single still image of each reward after the dissolve', async () => {
  const modules = await libs;
  for (const index of [2, 3, 4]) {
    const { root, frame, dispose } = build(modules, index, true);
    frame(0.88);
    const pose = sample(root);
    assert.ok(pose.length > 0);
    frame(30);
    assert.deepEqual(sample(root), pose);
    dispose();
  }
});

test('all three sky tableaux fit above the actual cab in landscape and portrait', async () => {
  const modules = await libs,
    [T] = modules;
  const view = new T.Matrix4(),
    matrix = new T.Matrix4(),
    vertex = new T.Vector3();
  for (const index of [2, 3, 4]) {
    const { root, frame, cam, game, dispose } = build(modules, index);
    for (const aspect of [390 / 844, 4 / 3, 16 / 9, 1360 / 576]) {
      for (const t of [0.97, 1.18, 1.31]) {
        frame(t, aspect);
        view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        const roof = new T.Vector3(game.endX - 1.13, 2.125, -0.12).project(cam);
        let left = 1,
          right = -1,
          top = -1,
          bottom = 1;
        root.traverseVisible((o) => {
          if (!o.isMesh) return;
          const g = o.geometry,
            pos = g.attributes.spot || g.attributes.position;
          const count = g.isInstancedBufferGeometry
            ? g.instanceCount
            : g.index
              ? Math.max(...g.index.array.subarray(0, g.drawRange.count)) + 1
              : g.drawRange.count;
          matrix.multiplyMatrices(view, o.matrixWorld);
          for (let i = 0; i < count; i++) {
            vertex.fromBufferAttribute(pos, i).applyMatrix4(matrix);
            left = Math.min(left, vertex.x);
            right = Math.max(right, vertex.x);
            top = Math.max(top, vertex.y);
            bottom = Math.min(bottom, vertex.y);
          }
        });
        const label = game.leg.name + ' at ' + aspect + ' after ' + t;
        assert.ok(left > -0.95 && right < 0.95 && top < 0.94, 'framed ' + label);
        assert.ok(right - left > 0.34, 'visible ' + label);
        assert.ok(bottom > roof.y, 'roof clearance ' + label);
      }
    }
    dispose();
  }
});
