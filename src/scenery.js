import * as T from 'three';
import { Kit, tint, halo, randomSeed, contact, glowMap } from './craft.js';
import { seasons, balloon } from './weather.js';
import { TAU, ease, mix } from './geometry.js';
import { signal } from './rail.js';
import { landmark } from './landmarks.js';

const brass = '#f6b94f',
  wax = '#c53324',
  pine = '#124951',
  pole = '#804223',
  ice = '#fffff6',
  blade = '#569435';
const turn = [Math.PI / 2, 0, 0],
  bronze = '#a26231',
  wood = '#783930',
  windowLight = '#ffdd87';

// The islands are carved into successive rings. Offsetting every corner at
// every depth keeps the cliff faces irregular without any cracks in the turf.
function terrace(k, p, rng) {
  const n = 23,
    radii = Array.from({ length: n }, () => 0.93 + 0.09 * rng());
  const rings = [
    [0.87, -0.286],
    [0.956, -0.3],
    [1, -0.51],
    [0.976, -0.69],
    [0.885, -0.765],
    [0.911, -1.1],
    [0.81, -1.95],
    [0.63, -2.36],
    [0.32, -3.46],
    [0.066, -4.08],
  ];
  const color = [p.grass, p.grass, p.bush, p.fir, p.rock, p.rock, p.shade, p.shade, p.shade];
  const pts = rings.map(([r, y], level) =>
    radii.map((rr, i) => {
      const a = (TAU * i) / n + (level >= 5 ? rng() * 0.072 : 0);
      const b = r * rr + (level >= 5 ? (0.5 - rng()) * 0.145 : 0);
      return [Math.cos(a) * 3.84 * b, y - (level > 3 ? rng() * 0.35 : 0), Math.sin(a) * 3.62 * b - 1.07];
    })
  );
  const layer = (col, verts) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts.flat(), 3));
    g.computeVertexNormals();
    k.shape(g, col, 0, 0, 0, 1, 1, 1, null, 'soft', 0.085);
  };
  const cap = [],
    base = [];
  for (let i = 0; i < n; i++) {
    const a = (i + 1) % n;
    cap.push([0, -0.286, -1.07], pts[0][a], pts[0][i]);
    base.push([0, -4.55, -1.07], pts.at(-1)[i], pts.at(-1)[a]);
    for (let j = 0; j < rings.length - 1; j++) {
      const u = pts[j],
        v = pts[j + 1];
      layer(tint(color[j], 0.72 + rng() * 0.38), [u[i], u[a], v[i], u[a], v[a], v[i]]);
    }
    if (i % 3 === 0) {
      const [x, y, z] = pts[5][i],
        s = 0.21 + 0.44 * rng();
      k.rock(tint(p.rock, 0.62 + 0.51 * rng()), x, y - 0.42, z, s, s + 0.49 * rng(), s, [0.27, rng(), 0.27]);
      k.rock(p.bush, x * 0.987, -0.5, z * 0.99, s, 0.32, s, [0.1, rng(), 0.3]);
    }
    if (i % 2 && i < 11) {
      const [x, y, z] = pts[2][i];
      for (let j = 0; j < 3; j++) {
        const h = rng() * 0.48 + 0.27;
        k.ball(j % 2 ? p.fir : p.bush, x + (j - 1) * 0.15, y - 0.55 * h, z - 0.064, 0.116, h, 0.16, 6);
      }
    }
  }
  layer(p.grass, cap);
  layer(p.shade, base);
  // Chunks of lodestone orbit the keel.
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1,
      r = 0.06 + 0.39 * rng();
    const x = (1.4 + 2.9 * rng()) * side,
      y = -2.6 - 1.88 * rng(),
      z = -2.25 + 3.8 * rng();
    k.rock(i % 5 ? p.rock : p.bush, x, y, z, r * 0.83, r * 1.1, r, [0.61, rng(), i * 0.4]);
  }
}

function tree(k, p, x, z, h, type = 0) {
  const y = -0.29;
  const snow = p === seasons[2];
  k.tube(wood, x, y + h * 0.31, z, 0.065 * h, 0.09 * h, h * 0.62, 7);
  if (type === 0 || snow) {
    for (let i = 0; i < 3; i++) {
      const r = h * (0.31 - i * 0.046),
        top = y + h * (0.42 + i * 0.191);
      k.tube(i === 0 ? p.fir : tint(p.fir, 1 + i * 0.16), x, top, z, 0.034, r, h * 0.49, 9, [0, i, 0]);
      if (snow) k.tube('#f0f7ff', x, top + h * 0.057, z, 0.016, r * 0.881, h * 0.44, 9, [0, i, 0]);
    }
    if (snow) k.ball(ice, x, y + h * 1.028, z, h * 0.045, h * 0.054, h * 0.048, 7);
  } else {
    const col = type === 1 ? p.bush : type === 2 ? p.accent : p.fir;
    k.rock(col, x, y + h * 0.692, z, h * 0.342, h * 0.46, h * 0.324, [0, h, 0.08], 1);
    k.rock(tint(col, 1.14), x - 0.22 * h, y + h * 0.611, z + 0.06 * h, h * 0.223, h * 0.25, h * 0.25, [
      0,
      h,
      0.23,
    ]);
    k.rock(tint(col, 0.89), x + 0.187 * h, y + h * 0.52, z - 0.01 * h, h * 0.224, h * 0.3, h * 0.237, [
      0,
      h,
      0.13,
    ]);
    for (let i = -2; i <= 2; i++)
      k.ball(
        i % 2 ? brass : ice,
        x + i * h * 0.102,
        y + h * (0.67 + 0.1 * Math.sin(i * 4.2)),
        z + (0.34 - 0.012 * i * i) * h,
        h * 0.037,
        h * 0.044,
        h * 0.037,
        7
      );
  }
}

function flower(k, c, x, y, z, h) {
  k.rod(blade, [x, y, z], [x + 0.039, y + h, z], 0.018, 5);
  k.ball('#49a142', x - 0.041, y + h * 0.5, z, 0.08, 0.03, 0.051, 6, null, [0, 0, -0.44]);
  k.ball(c, x + 0.039, y + h, z, 0.095, 0.084, 0.069, 7);
  k.ball('#ffc140', x + 0.039, y + h + 0.007, z + 0.058, 0.042, 0.042, 0.034, 6);
}
function cottage(k, p, x, y, z, sz = 1) {
  const W = 1.58 * sz,
    H = 1.11 * sz,
    D = 1.47 * sz,
    face = z + D / 2;
  k.box(p.plaster, x, y + H * 0.477, z, W, H, D, null, 'paint', 0.056);
  k.box(pole, x, y + 0.14 * sz, z, W + 0.073, 0.19 * sz, D + 0.06);
  for (const side of [-1, 1]) {
    k.box(wood, x + 0.461 * W * side, y + 0.55 * H, face, 0.1, H, 0.095);
    k.box(
      p.roof,
      x + side * 0.277 * W,
      y + H + 0.223 * sz,
      z,
      0.719 * W,
      0.156 * sz,
      D + 0.3,
      [0, 0, -side * 0.644],
      'paint',
      0.042
    );
    k.box(
      brass,
      x + side * 0.28 * W,
      y + H + 0.224 * sz,
      z + D * 0.5 + 0.167,
      0.708 * W,
      0.054 * sz,
      0.063,
      [0, 0, -side * 0.644],
      'metal'
    );
    if (p === seasons[2])
      k.box(
        ice,
        x + side * 0.307 * W,
        y + H + 0.32 * sz,
        z,
        0.71 * W,
        0.119 * sz,
        D + 0.32,
        [0, 0, -side * 0.644],
        'paint',
        0.05
      );
  }
  const gable = new T.Shape();
  gable.moveTo(-W * 0.5, -0.05);
  gable.lineTo(W * 0.5, -0.05);
  gable.lineTo(0, 0.538 * sz);
  gable.closePath();
  k.shape(
    new T.ExtrudeGeometry(gable, { depth: D - 0.031, bevelEnabled: false }),
    p.plaster,
    x,
    y + H,
    z - (D - 0.031) * 0.5
  );
  k.box(pole, x, y + H * 0.44, face + 0.04, 0.41 * sz, 0.89 * sz, 0.09, null, 'paint', 0.044);
  k.box(p.metal, x, y + H * 0.41, face + 0.09, 0.329 * sz, 0.81 * sz, 0.062);
  k.ball(brass, x + 0.108 * sz, y + 0.398 * sz, face + 0.13, 0.038, 0.038, 0.024, 8);
  for (const s of [-1, 1]) {
    const fx = x + s * 0.455 * sz,
      fy = y + 0.663 * sz;
    k.box(pole, fx, fy, face, 0.36 * sz, 0.47 * sz, 0.147);
    k.box(windowLight, fx, fy, face + 0.077, 0.26 * sz, 0.366 * sz, 0.036, null, 'glow');
    k.box(pole, fx, fy, face + 0.091, 0.342 * sz, 0.042, 0.055);
    k.box(pole, fx, fy, face + 0.094, 0.042, 0.378 * sz, 0.048);
    k.box(wax, fx, fy - 0.27 * sz, face + 0.116, 0.482 * sz, 0.11, 0.177);
    for (let i = 0; i < 3; i++)
      k.ball(
        i % 2 ? ice : p.accent,
        fx + (i - 1) * 0.11,
        fy - 0.17 * sz,
        face + 0.144,
        0.069,
        0.065,
        0.071,
        6
      );
  }
  k.box(wood, x, y + H - 0.026, face + 0.027, W, 0.108, 0.09);
  k.ring(brass, x, y + H + 0.155 * sz, face + 0.02, 0.144 * sz, 0.029, null, 'metal', 14);
  k.tube(windowLight, x, y + H + 0.155 * sz, face + 0.012, 0.132 * sz, 0.132 * sz, 0.046, 13, turn, 'glow');
  k.box(wood, x + 0.445 * sz, y + H + 0.46 * sz, z - 0.25 * sz, 0.264 * sz, 0.77 * sz, 0.26 * sz);
  k.box(p.metal, x + 0.445 * sz, y + H + 0.882 * sz, z - 0.25 * sz, 0.342 * sz, 0.117, 0.318 * sz);
}

function lamp(k, root, x, y, z) {
  k.tube(pine, x, y + 0.22, z, 0.063, 0.132, 0.45, 10);
  k.tube(wood, x, y + 0.75, z, 0.046, 0.056, 1.16, 8);
  for (const l of [0.39, 0.64, 1.24]) k.tube(brass, x, y + l, z, 0.078, 0.078, 0.07, 10, null, 'metal');
  k.tube(pine, x, y + 1.29, z, 0.16, 0.096, 0.089, 8);
  k.tube('#fff2bd', x, y + 1.509, z, 0.162, 0.11, 0.37, 8, null, 'glow');
  k.tube(pine, x, y + 1.755, z, 0.061, 0.241, 0.172, 8);
  k.ball(brass, x, y + 1.88, z, 0.06, 0.086, 0.06, 8, 'metal');
  halo(root, x, y + 1.5, z + 0.12, 1.21, '#ffad4c', 0.53);
}

function flags(k, x, z, x2, z2, h, p) {
  const from = [x, -0.3, z],
    to = [x2, -0.3, z2];
  for (const [a, b, c] of [from, to]) {
    k.rod(pole, [a, b, c], [a, h, c], 0.045);
    k.ball(brass, a, h + 0.038, c, 0.094);
  }
  const point = (t) => [mix(x, x2, t), h - 0.435 * Math.sin(t * Math.PI), mix(z, z2, t)];
  const n = 10,
    colors = ['#e74b2b', '#ffe495', '#1b9b98', p.accent, p.metal];
  for (let i = 0; i < n; i++) {
    const a = point(i / n),
      b = point((i + 1) / n);
    k.rod(bronze, a, b, 0.017, 5);
    const pos = point((i + 0.5) / n);
    k.tube(colors[i % colors.length], pos[0], pos[1] - 0.138, pos[2], 0.139, 0.008, 0.277, 4, [
      0,
      0.73,
      0.13 * Math.sin(i * 0.9),
    ]);
  }
}

// A small stream spills between the platform and a run of timber braces.
// The bright filaments are advected along a continuous parabolic fall.
function cascade(root, k, x) {
  k.box('#46c1ca', x, -0.24, 0.4, 1.01, 0.11, 4.47);
  k.box('#55d2dc', x, -0.207, 1.49, 1.14, 0.084, 2.33);
  const geometry = new T.BufferGeometry(),
    cols = 19,
    rows = 30,
    positions = [],
    colors = [],
    ind = [];
  const rng = randomSeed(119),
    points = [];
  const stream = (p, t) => [x + p * (1.05 + t * 0.34), -0.195 - 5.13 * t * t, 2.55 + 0.96 * t];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let j = 0; j <= cols; j++) {
      const p = j / cols - 0.5,
        i = r * (cols + 1) + j;
      const xyz = stream(p, t);
      positions.push(xyz[0], xyz[1] + 0.044 * Math.sin(j), xyz[2] + 0.041 * Math.sin(j));
      const c = new T.Color('#1d92ae').lerp(new T.Color('#aefff9'), 0.71 - 0.36 * Math.sin(j * 1.6));
      colors.push(c.r, c.g, c.b, (1 - t ** 3) * 0.91);
      if (r && j) ind.push(i - cols - 2, i - 1, i, i - cols - 2, i, i - cols - 1);
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  geometry.setIndex(ind);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const sheet = new T.Mesh(geometry, mat);
  root.add(sheet);
  const bubbles = new Float32Array(100 * 3),
    mist = new T.BufferGeometry();
  for (let i = 0; i < 100; i++) points.push({ p: rng() - 0.5, t: rng(), d: rng() });
  mist.setAttribute('position', new T.BufferAttribute(bubbles, 3));
  const drops = new T.Points(
    mist,
    new T.PointsMaterial({
      map: glowMap(),
      size: 0.175,
      transparent: true,
      depthWrite: false,
      color: '#e9fff9',
      opacity: 0.82,
    })
  );
  drops.frustumCulled = false;
  root.add(drops);
  return (time) => {
    for (let i = 0; i < 100; i++) {
      const { p, t, d } = points[i],
        q = (time * (0.931 + d * 0.19) + t) % 1;
      const pos = stream(p * (1 + q ** 5 * 0.42), q);
      pos[1] += 0.066 * d;
      pos[2] += 0.038 + 0.092 * d + q ** 4 * d * 0.5;
      bubbles.set(pos, i * 3);
    }
    mist.attributes.position.needsUpdate = true;
  };
}

function smallDetails(root, k, leg, right, fx) {
  const p = seasons[leg.season],
    rng = randomSeed(156 + leg.index + (right ? 0 : 50)),
    snow = leg.season === 2;
  const falls = leg.index === 3 && right;
  const ground = -0.269;
  if (falls) fx.push(cascade(root, k, -1.953));
  if (right) {
    const art = landmark(leg.index);
    art.group.position.set(0.07, -0.205, -2.46);
    art.group.rotation.y = -0.205;
    root.add(art.group);
    fx.push(art.update);
    k.tube(p.metal, 0.07, -0.249, -2.46, 1.354, 1.48, 0.133, 20);
    contact(root, 0.07, -0.17, -2.46, 3.63, 2.94, 0.56);
    tree(k, p, 2.4, -2.23, 1.82 + (leg.index % 2) * 0.67, snow ? 0 : leg.index % 3);
    tree(k, p, 1.69, -3.12, 1.39, 2);
    tree(k, p, 2.68, -1.54, 1.14, 1);
    tree(k, p, -2.44, -2.03, 1.51, 0);
    if (!falls) tree(k, p, -1.82, -3.06, 1.67, 1);
    flags(k, 1.27, -1.16, 3.21, -1.38, 1.52, p);
    lamp(k, root, -2.99, -0.24, -1.122);
    lamp(k, root, 2.17, -0.15, 1.27);
    if (leg.index === 1) {
      const o = balloon('#e24e31', '#ffe698', true);
      root.add(o);
      o.scale.setScalar(0.99);
      o.position.set(-2.57, 3.78, -2.69);
      fx.push((t) => {
        o.position.y = 3.78 + 0.16 * Math.sin(t);
        o.rotation.z = 0.046 * Math.sin(t * 0.76);
      });
      k.rod(wood, [-2.66, -0.288, -2.66], [-2.56, 1.92, -2.69], 0.02);
    }
  } else {
    cottage(k, p, -0.43, -0.216, -2.24, 1.27);
    cottage(k, p, -2.11, -0.247, -1.9, 0.77);
    tree(k, p, 1.13, -2.83, 1.89, 3);
    tree(k, p, 1.83, -1.94, 1.45, 1);
    tree(k, p, -1.89, -3.06, 1.94, 2);
    tree(k, p, -2.68, -2.03, 1.92);
    tree(k, p, -0.78, -3.75, 2.27, 1);
    tree(k, p, 2.52, -2.39, 1.24, 0);
    flags(k, -0.21, -1.04, 2.8, -1.17, 1.57, p);
    lamp(k, root, 1.49, -0.14, -1.04);
    lamp(k, root, -2.27, -0.14, 1.26);
  }
  // A fenced platform and a bright enameled signal.
  const edge = right ? 1 : -1;
  const x0 = right ? 0.25 : -0.25;
  const planks = right && falls ? 12 : 18;
  for (let i = 0; i < planks; i++) {
    const x = (i - (planks - 1) * 0.5) * 0.291 + x0 + (falls ? 0.57 : 0);
    k.box(i % 2 ? '#a75f32' : '#bb7338', x, -0.217, 1.093, 0.277, 0.139, 0.583);
  }
  k.box(p.metal, x0 + (falls ? 0.57 : 0), -0.284, 1.345, planks * 0.291, 0.13, 0.102);
  k.box(brass, x0 + (falls ? 0.57 : 0), -0.178, 1.371, planks * 0.291, 0.039, 0.079, null, 'metal');
  for (const z of [-1.057, 1.03]) k.box(p.metal, -edge * 1.14, -0.361, z, 3, 0.137, 0.15);
  signal(k, root, edge * 2.874, -0.993, true);
  // parcels with ribbon, label & brass corners
  for (let i = 0; i < 3; i++) {
    const x = edge * (1.29 + i * 0.335),
      y = -0.147,
      z = 1.152,
      sz = 0.24 + (i === 1 ? 0.147 : 0);
    k.box(
      i === 1 ? wax : i === 2 ? p.metal : '#cc863f',
      x,
      y + sz * 0.52,
      z,
      0.296,
      sz,
      0.298,
      null,
      'paint',
      0.031
    );
    k.box('#ffcf6b', x, y + sz * 0.52, z, 0.065, sz + 0.014, 0.311);
    k.box('#fff9de', x + 0.08, y + 0.156, z + 0.153, 0.073, 0.049, 0.017);
  }
  // A few low planks support the arrival platform.
  for (const s of [-1, 1]) {
    k.beam(p.metal, [s * 1.55, -0.44, 2.03], [s * 1.33, -1.62, 1.24], 0.17, 0.21);
    k.box('#a4653a', s * 1.61, -0.393, 1.986, 0.216, 0.155, 0.451);
    if (!falls || s === 1)
      for (let j = 0; j < 6; j++) {
        const x = s * (0.92 + j * 0.298),
          z = -2.11 + 0.11 * Math.sin(j * 1.16);
        if (j % 2 === 0) k.tube(pole, x, -0.056, z, 0.059, 0.068, 0.456, 6);
      }
  }
  for (let n = 0; n < 14; n++) {
    const x = (rng() - 0.5) * 5.548,
      z = -1.245 - 0.326 * rng();
    if (Math.abs(x) < 1.03 || (falls && Math.abs(x + 1.95) < 0.6)) continue;
    k.rock(n % 3 ? p.bush : p.fir, x, -0.18, z, 0.39, 0.216 + rng() * 0.235, 0.331, [0, rng(), 0]);
  }
  for (let j = 0; j < 6; j++) {
    const x = -1.71 + j * 0.695;
    if (falls && j < 2) continue;
    k.rock(j % 2 ? p.bush : p.fir, x, -0.276, 1.67, 0.48, 0.196, 0.283, [0, j * 0.17, 0.01]);
    if (snow) k.rock(ice, x, -0.163, 1.651, 0.388, 0.18, 0.26, [0, j, 0.02]);
    else
      for (let i = 0; i < 4; i++)
        flower(
          k,
          [p.accent, '#fffcda', '#ffe15b', '#e95230'][(j + i) % 4],
          x + 0.157 * (i - 1.52),
          ground,
          1.763,
          0.232 + rng() * 0.149
        );
  }
}

export function platform(leg, right) {
  const k = new Kit(),
    root = new T.Group(),
    fx = [];
  const p = seasons[leg.season];
  terrace(k, p, randomSeed(31 + leg.index + (right ? 0 : 7)));
  smallDetails(root, k, leg, right, fx);
  k.merge(root);
  return {
    root,
    update(t, a) {
      for (const f of fx) f(t, a);
    },
  };
}

export function lanterns() {
  const root = new T.Group(),
    rng = randomSeed(43),
    list = [];
  for (let i = 0; i < 26; i++) {
    const k = new Kit(),
      c = i % 3 === 0 ? '#ffd875' : '#ff9553';
    k.tube(c, 0, 0, 0, 0.119, 0.094, 0.33, 8, null, 'glow');
    for (const s of [-1, 1]) k.tube('#b44820', 0, 0.156 * s, 0, 0.104, 0.112, 0.04, 8);
    const g = k.group(false);
    halo(g, 0, 0, 0.1, 1.42, c, 0.51);
    root.add(g);
    list.push({ g, x: (rng() - 0.5) * 32, t: rng(), z: -6 - rng() * 19, d: rng() });
  }
  return {
    root,
    update(t) {
      for (const { g, x, t: offset, z, d } of list) {
        const f = (offset + t * (0.022 + d * 0.011)) % 1;
        g.position.set(x + Math.sin(t * 0.29 + d * 8) * 0.811, -11 + 25 * f, z);
        g.rotation.z = 0.131 * Math.sin(t * 0.69 + offset * 10);
        g.rotation.y = t * 0.26;
        g.scale.setScalar((1 + 0.38 * d) * ease(f * 7) * ease((1 - f) * 7));
      }
    },
  };
}
