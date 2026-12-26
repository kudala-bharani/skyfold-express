'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const libs = Promise.all([import('../src/locomotive.js'), import('../src/journey.js'), import('three')]);

// Independent landmarks on the cast Night Mail boiler.
const stations = [
  [-0.361, 0.587, 0.048],
  [-0.182, 0.837, 0.071],
  [0.066, 0.593, 0.046],
  [0.233, 0.781, 0.092],
  [0.517, 0.542, 0.055],
  [0.692, 0.784, 0.073],
];
const pair = 2 * 8 * 3;

async function bench() {
  const [{ createLocomotive }, { Journey }, T] = await libs;
  const train = createLocomotive();
  const game = new Journey();
  const coach = train.group.getObjectByName('Sprung body');
  const shell = coach.getObjectByName('Sprung body · metal').geometry;
  const night = train.group.getObjectByName('Night Mail · six stars');
  const { position, normal } = shell.attributes;
  const { index } = shell;
  const base = shell.drawRange.count;
  const start = index.array[base];
  const draw = (state = game) => train.update(5, 0, 0, false, null, state);
  const slots = () => {
    const result = [];
    for (let i = base; i < shell.drawRange.count; i += pair) {
      const first = index.array[i];
      for (let j = 0; j < pair; j++) assert.equal(index.array[i + j], first + j);
      result.push((first - start) / pair);
    }
    return result;
  };
  const versions = () => [position.version, normal.version, index.version];
  return { train, game, T, coach, shell, night, position, normal, index, base, start, draw, slots, versions };
}

test('all 64 collections share the same metal batch, including out-of-order stars and resets', async () => {
  const { game, coach, shell, position, normal, index, base, draw, slots, versions } = await bench();
  const meshes = coach.children.filter((c) => c.isMesh);
  const metal = index.array.slice(0, base);
  assert.deepEqual(slots(), []);
  assert.equal(index.count - base, pair * 6);
  const ids = [0, 1, 2, 3, 4, 5];
  for (let mask = 63; mask >= 0; --mask) {
    for (const i of ids) game.stars[i] = !!(mask & (1 << i));
    draw();
    assert.deepEqual(
      slots(),
      ids.filter((i) => game.stars[i])
    );
    const frozen = versions();
    draw();
    assert.deepEqual(versions(), frozen);
    assert.equal(shell.index, index);
    assert.equal(shell.attributes.position, position);
    assert.equal(shell.attributes.normal, normal);
  }
  assert.equal(position.version, 0);
  assert.equal(normal.version, 0);
  assert.deepEqual(index.array.subarray(0, base), metal);
  assert.deepEqual(
    coach.children.filter((c) => c.isMesh),
    meshes
  );
});

test('both sides use the original eight Night Mail facets, with no second inlay in gala', async () => {
  const { T, game, train, night, position, start, draw, slots } = await bench();
  game.stars[0] = game.stars[3] = true;
  draw();
  train.setGala(true);
  assert.deepEqual(slots(), [0, 1, 2, 3, 4, 5]);
  assert.ok(night.visible);
  const point = new T.Vector3();
  for (const [id, [x, a, size]] of stations.entries())
    for (const side of [1, -1]) {
      const offset = start + id * pair + (side < 0 ? pair / 2 : 0);
      const surface = (x, a, r) => new T.Vector3(x, 1.173 + Math.sin(a) * r, side * Math.cos(a) * r);
      const apex = surface(x, a, 0.472);
      for (let face = 0; face < 8; face++) {
        assert.ok(point.fromBufferAttribute(position, offset + face * 3).distanceTo(apex) < 1e-6);
        const u = (face * Math.PI) / 4,
          d = face % 2 ? size * 0.294 : size;
        const tip = surface(x - side * d * Math.sin(u), a + (d * Math.cos(u)) / 0.444, 0.445);
        assert.ok(point.fromBufferAttribute(position, offset + face * 3 + 1).distanceTo(tip) < 1e-6);
      }
      night.traverseVisible((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) assert.ok(point.fromBufferAttribute(a, i).distanceTo(apex) > 1e-6);
      });
    }
  train.setGala(false);
  assert.deepEqual(slots(), [0, 3]);
  draw({ stars: game.stars });
  assert.deepEqual(slots(), [0, 3]);
});

test('a new stud waits for the flying medal, turns, seats and stops uploading', async () => {
  const { game, position, normal, index, base, start, draw, slots, versions } = await bench();
  game.open(3);
  game.stars[0] = game.stars[5] = true;
  draw();
  const cast = position.array.slice(),
    normals = normal.array.slice();
  assert.ok(game.act('Key', game.leg.cuts.length));
  for (let i = 1; i <= 98; i++) game.step(0.01, 0);
  draw();
  assert.deepEqual(slots(), [0, 5]);
  const slot = start + 3 * pair;
  for (let i = 0; i < 19; i++) game.step(0.01, 0);
  draw();
  assert.deepEqual(slots(), [0, 3, 5]);
  assert.ok(Math.hypot(position.getY(slot) - 1.173, position.getZ(slot)) > 0.495);
  for (const [a, original] of [
    [position, cast],
    [normal, normals],
  ]) {
    const lo = slot * 3,
      hi = (slot + pair) * 3;
    assert.deepEqual(a.array.subarray(0, lo), original.subarray(0, lo));
    assert.deepEqual(a.array.subarray(hi), original.subarray(hi));
    assert.notDeepEqual(a.array.subarray(lo, hi), original.subarray(lo, hi));
    assert.ok(a.updateRanges.every((r) => r.start >= start * 3));
  }
  assert.ok(index.updateRanges.every((r) => r.start >= base));
  for (let i = slot; i < slot + pair; i++) {
    const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
    assert.ok(Math.abs(length - 1) < 1e-5);
  }
  const paused = versions();
  draw();
  assert.deepEqual(versions(), paused);
  for (let i = 0; i < 5; i++) game.step(0.1, 0);
  draw();
  assert.deepEqual(position.array, cast);
  assert.deepEqual(normal.array, normals);
  const settled = versions();
  game.step(0.1, 0);
  draw();
  assert.deepEqual(versions(), settled);
});

test('a livery swap midway through a turn restores both the pose and the original cast', async () => {
  const { train, game, position, normal, draw, slots } = await bench();
  const original = position.array.slice(),
    normals = normal.array.slice();
  game.open(1);
  assert.ok(game.act('Key', game.leg.cuts.length));
  for (let i = 0; i < 11; i++) game.step(0.1, 0);
  draw();
  const midway = position.array.slice();
  assert.notDeepEqual(midway, original);
  train.setGala(true);
  assert.deepEqual(position.array, original);
  assert.deepEqual(normal.array, normals);
  train.setGala(false);
  assert.deepEqual(position.array, midway);
  game.resetBook();
  draw();
  assert.deepEqual(slots(), []);
  assert.deepEqual(position.array, original);
  assert.deepEqual(normal.array, normals);
});

test('reduced motion and a repeated pickup leave the earned star completely still', async () => {
  const { game, draw, slots, versions } = await bench();
  game.open(4);
  game.options.reduced = true;
  assert.ok(game.act('Key', game.leg.cuts.length));
  draw();
  assert.deepEqual(slots(), [4]);
  const still = versions();
  for (const reduced of [true, false]) {
    game.options.reduced = reduced;
    game.open(4);
    draw();
    assert.ok(game.act('Key', game.leg.cuts.length));
    for (let i = 0; i < 20; i++) {
      game.step(0.1, 0);
      draw();
      assert.deepEqual(slots(), [4]);
      assert.deepEqual(versions(), still);
    }
  }
  draw(null);
  assert.deepEqual(slots(), []);
});

test('a new album can land any stamp without penetrating the boiler skin', async () => {
  const { game, position, draw, slots, start } = await bench();
  for (let id = 0; id < 6; id++) {
    game.stars.fill(true);
    game.wonStar = false;
    draw();
    game.open(id);
    game.stars.fill(false);
    assert.ok(game.act('Key', game.leg.cuts.length));
    draw();
    assert.deepEqual(slots(), []);
    for (let n = 0; n < 61; n++) {
      game.clock = game.starAt + 1.001 + n * 0.01;
      draw();
      assert.deepEqual(slots(), [id]);
      for (let j = 0; j < pair; j++) {
        const i = start + id * pair + j;
        const r = Math.hypot(position.getY(i) - 1.173, position.getZ(i));
        assert.ok(r > 0.444 && r < 0.501);
      }
    }
  }
});
