import * as T from 'three';
import { Kit, halo, V, randomSeed, glowMap } from './craft.js';
import { clamp, TAU } from './geometry.js';

const brass = '#eeab45',
  dark = '#15333a',
  wood = ['#b46b38', '#a95b2b', '#965031', '#c0773f'];
export function tracks(a, b, theme = 0, fine = false, repeat = false) {
  const kit = new Kit(),
    mid = (a + b) / 2,
    len = b - a,
    rng = randomSeed(13);
  const steel = theme === 0 ? '#205052' : theme === 1 ? '#783643' : '#234570';
  // Rail heads at Y=0, gauge .86. Sleeper checks and gussets are visible
  // during the fly-by; the truss repeats under each section of track.
  const count = Math.max(2, Math.round(len / 0.34)),
    spacing = len / count;
  kit.box(dark, mid, -0.28, 0, len, 0.16, 1.34);
  for (let i = 0; i < count; i++) {
    const x = a + spacing * (i + 0.5);
    kit.box(
      wood[repeat ? i % 4 : Math.floor(rng() * 4)],
      x,
      -0.174,
      0,
      spacing * 0.85,
      0.12,
      1.55 + (repeat ? 0.036 : rng() * 0.055)
    );
    if (fine)
      for (const s of [-1, 1]) {
        kit.box(dark, x, -0.119, 0.43 * s, 0.187, 0.027, 0.3);
        kit.tube('#d28a42', x, -0.1, 0.53 * s, 0.032, 0.038, 0.031, 6, null, 'metal');
        kit.tube('#e1a047', x, -0.105, 0.681 * s, 0.035, 0.035, 0.033, 6, null, 'metal');
      }
  }
  const bays = Math.max(1, Math.round(len / (repeat ? 1.36 : 1.43))),
    step = len / bays;
  for (const s of [-1, 1]) {
    const z = 0.43 * s;
    kit.box('#333b49', mid, -0.065, z, len, 0.097, 0.066, null, 'metal');
    kit.box('#cfd7cf', mid, -0.025, z, len, 0.05, 0.098, null, 'metal');
    kit.box('#74513c', mid, -0.108, z, len, 0.028, 0.15, null, 'metal');
    kit.box(steel, mid, -0.375, s * 0.67, len, 0.18, 0.12);
    kit.box('#f6be5f', mid, -0.336, s * 0.731, len, 0.046, 0.025, null, 'metal');
    kit.box(steel, mid, -0.985, s * 0.586, len, 0.12, 0.16);
    kit.box('#182f38', mid, -1.063, s * 0.586, len, 0.06, 0.185);
    for (let i = 0; i < bays; i++) {
      const x = a + i * step;
      const j = i === 0 && !repeat ? 0.07 : 0;
      kit.box(steel, x + j, -0.671, s * 0.622, 0.126, 0.61, 0.132);
      for (const side of [0, 1])
        kit.beam(steel, [x + side * step, -0.4, s * 0.65], [x + step / 2, -0.986, s * 0.59], 0.092, 0.094);
      kit.box('#bc6d35', x + step / 2, -0.98, s * 0.674, 0.226, 0.175, 0.065, null, 'metal');
      kit.tube(brass, x + step / 2, -0.98, s * 0.718, 0.043, 0.043, 0.04, 6, [Math.PI / 2, 0, 0], 'metal');
      if (fine || s === 1) {
        kit.box('#163b44', x + j, -0.416, s * 0.746, 0.21, 0.224, 0.05);
        for (const e of [-1, 1])
          kit.ball(brass, x + j + e * 0.055, -0.415, s * 0.779, 0.023, 0.026, 0.019, 6, 'metal');
      }
    }
    kit.box(steel, b - 0.07, -0.672, s * 0.628, 0.133, 0.64, 0.136);
    for (const v of [a + 0.057, b - 0.057]) {
      kit.box(brass, v, -0.61, s * 0.685, 0.095, 0.69, 0.09, null, 'metal');
      kit.box(dark, v, -0.94, 0, 0.115, 0.126, 1.375);
    }
  }
  return kit.group();
}

export function signal(kit, root, x, z = 1, lit = true) {
  kit.tube(dark, x, 0.05, z, 0.11, 0.15, 0.36, 10);
  kit.tube(brass, x, 0.71, z, 0.04, 0.062, 1.29, 10);
  kit.box(dark, x, 1.4, z, 0.39, 0.67, 0.22, null, 'paint', 0.08);
  for (let i = 0; i < 2; i++) {
    const yy = 1.4 - i * 0.264 + 0.13;
    kit.ring(brass, x, yy, z + 0.12, 0.118, 0.02, null, 'metal', 16);
    kit.ball(
      i === 0 && !lit ? '#ff6942' : i === 1 && lit ? '#9effae' : '#4f3126',
      x,
      yy,
      z + 0.125,
      0.098,
      0.098,
      0.052,
      10,
      (i === 1) === lit ? 'glow' : 'paint'
    );
  }
  kit.tube('#945431', x, 1.766, z, 0.116, 0.31, 0.14, 8);
  if (lit) halo(root, x, 1.26, z + 0.2, 0.75, '#97ffd9', 0.59);
}

// Bake a cool, shaded underside and sunlit rims into a small volume of
// overlapping droplets. Sampling this once keeps every puff to two triangles.
function steamMap() {
  const n = 112,
    pixels = new Uint8Array(n * n * 4),
    lobes = [
      [0, 0.07, 0.61],
      [-0.32, -0.12, 0.43],
      [0.24, -0.27, 0.43],
      [0.45, 0.08, 0.35],
      [-0.14, -0.44, 0.29],
      [-0.48, 0.16, 0.34],
      [0.12, 0.44, 0.39],
      [-0.27, 0.35, 0.31],
      [0.48, 0.34, 0.22],
      [-0.61, -0.16, 0.21],
    ];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) * 2) / n - 1,
        v = ((y + 0.5) * 2) / n - 1;
      let density = 0,
        lit = 0;
      for (const [cx, cy, r] of lobes) {
        const a = (u - cx) / r,
          b = (v - cy) / r;
        const weight = clamp(1.18 - a * a - b * b);
        density += weight;
        lit += weight * clamp(0.65 + 0.41 * b + 0.16 * a + 0.19 * v);
      }
      const shine = lit / (density + 0.035),
        idx = (y * n + x) * 4;
      pixels[idx] = Math.min(255, 188 + shine * 79);
      pixels[idx + 1] = Math.min(255, 207 + shine * 56);
      pixels[idx + 2] = Math.min(255, 237 + shine * 16);
      pixels[idx + 3] = Math.round(251 * (1 - Math.exp(-1.64 * density)));
    }
  const map = new T.DataTexture(pixels, n, n);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export function steamFX(train) {
  const count = 22;
  const group = new T.Group();
  train.group.add(group);
  const cloud = new T.SpriteMaterial({
    map: steamMap(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const puffs = Array.from({ length: count }, (_, idx) => {
    const sprite = new T.Sprite(cloud.clone());
    group.add(sprite);
    sprite.visible = false;
    return { life: 0, sprite, idx };
  });
  cloud.dispose();
  halo(train.headlight, 0.105, 0, 0.015, 0.86, '#ffe0a4', 0.33);
  const bright = halo(train.headlight, 0.029, 0, 0, 0.36, '#fff7cf', 0.8);
  const v = V();
  let last = 0,
    i = 0;
  function update(t, dt, speed, enabled = true, season = 0) {
    const rate = 0.235 - 0.133 * clamp(Math.abs(speed) / 1.48);
    last += dt;
    if (enabled && last >= rate) {
      last %= rate;
      train.group.worldToLocal(train.stack.getWorldPosition(v));
      const p = puffs[i++ % count];
      p.sprite.visible = true;
      p.life = 1;
      p.sprite.position.copy(v);
      p.sprite.position.y += 0.015;
      p.sprite.material.color.set(season === 2 ? '#b8ddff' : season === 1 ? '#ffe5db' : '#fff9f2');
    }
    bright.material.opacity = 0.77 + 0.13 * Math.sin(8 * t);
    for (const p of puffs) {
      if (!p.sprite.visible) continue;
      p.life -= dt * (0.517 + 0.089 * Math.cos(9 * p.idx));
      if (p.life <= 0 || !enabled) {
        p.sprite.visible = false;
        continue;
      }
      const age = 1 - p.life,
        pos = p.sprite.position;
      pos.x -= (0.31 + Math.min(Math.abs(speed), 4.5) * 0.954 + age * 0.46) * dt;
      pos.y += dt * (0.94 + 0.128 * Math.cos(p.idx) + age * 0.34);
      pos.z += 0.201 * Math.sin(3 * t + p.idx) * dt;
      const size = (0.188 + Math.sqrt(age) * 0.79 + age * 0.82) * (0.98 + 0.09 * Math.sin(p.idx));
      p.sprite.scale.set(size, size * 0.951, 1);
      p.sprite.material.rotation = 0.45 * Math.sin(p.idx * 4.8 + 1.44 * age);
      p.sprite.material.opacity = (speed > 0.05 ? 0.72 : 0.43) * p.life ** 1.69 * Math.min(1, age * 19);
    }
  }
  function reset() {
    last = 0;
    puffs.forEach((p) => {
      p.life = 0;
      p.sprite.visible = false;
    });
  }
  return { update, reset };
}

// A livery band under the rails of suspended cars, with a fan turning below.
export function cradle(root, center, theme) {
  const kit = new Kit(),
    paint = theme === 2 ? '#5b77ac' : '#ca4732';
  kit.box(dark, center, -1.14, 0, 1.3, 0.25, 1.15, null, 'paint', 0.1);
  kit.tube(paint, center, -1.4, 0, 0.63, 0.34, 0.46, 18);
  for (const y of [-1.17, -1.36, -1.52])
    kit.tube(brass, center, y, 0, 0.69 + (y + 1.17) * 0.6, 0.69 + (y + 1.17) * 0.6, 0.055, 18, null, 'metal');
  kit.tube(dark, center, -1.65, 0, 0.16, 0.16, 0.29, 10);
  kit.ball(brass, center, -1.83, 0, 0.2, 0.16, 0.2, 10, 'metal');
  kit.merge(root);
  const blades = new Kit();
  for (let j = 0; j < 3; j++) {
    const ang = (j * TAU) / 3;
    blades.ball('#914223', Math.cos(ang) * 0.56, 0, Math.sin(ang) * 0.56, 0.61, 0.064, 0.16, 12, 'paint', [
      0.27,
      -ang,
      0,
      'YXZ',
    ]);
    blades.ball('#fec567', Math.cos(ang) * 1.035, 0, Math.sin(ang) * 1.035, 0.109, 0.054, 0.11, 10);
  }
  const fan = blades.group(false);
  fan.position.set(center, -1.74, 0);
  root.add(fan);
  return (t) => {
    fan.rotation.y = t * 2;
  };
}

export function sparkleBurst(parent) {
  const total = 136;
  const pos = new Float32Array(total * 3),
    vel = new Float32Array(total * 3),
    colors = new Float32Array(total * 3);
  const rng = randomSeed(63),
    g = new T.BufferGeometry();
  for (let i = 0; i < total; i++) {
    const c = new T.Color(['#ffdb72', '#ffffe8', '#a8ffed', '#faaf47'][i % 4]);
    c.toArray(colors, 3 * i);
    vel.set([(rng() - 0.5) * 6.45, rng() * 5.1 + 0.15, (rng() - 0.5) * 4.4], 3 * i);
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  const sparks = new T.Points(
    g,
    new T.PointsMaterial({
      map: glowMap(),
      vertexColors: true,
      size: 0.166,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  sparks.visible = false;
  sparks.frustumCulled = false;
  parent.add(sparks);
  let age = 0;
  return {
    fire(x, y = 0, z = 0) {
      age = 0;
      sparks.visible = true;
      sparks.position.set(x, y, z);
    },
    update(dt) {
      if (!sparks.visible) return;
      age += dt;
      if (age > 1.65) {
        sparks.visible = false;
        return;
      }
      for (let i = 0; i < total; i++) {
        const k = i * 3,
          m = age * (1 - 0.18 * age);
        pos[k] = m * vel[k];
        pos[k + 1] = m * vel[k + 1] - 1.3 * age ** 2;
        pos[k + 2] = m * vel[k + 2];
      }
      sparks.material.size = 0.138 * (1 - age / 1.8);
      sparks.material.opacity = Math.min(1, 1.71 - age);
      g.attributes.position.needsUpdate = true;
    },
  };
}
