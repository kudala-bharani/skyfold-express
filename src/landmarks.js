import * as T from 'three';
import { Kit, V, finishes, halo } from './craft.js';
import { TAU, ease, mix } from './geometry.js';

const { sin, cos, PI } = Math;
const gold = '#f7b844',
  lemon = '#ffe18b',
  bronze = '#995031',
  brass = '#d38632';
const ivory = '#fff0c9',
  cream = '#ffdb99',
  snow = '#eff9ff',
  ice = '#abcde0';
const red = '#e6422e',
  ruby = '#ac2530',
  wine = '#661e29',
  blue = '#163d55';
const teal = '#137b80',
  mint = '#51cfb9',
  navy = '#192640',
  ink = '#172438';
const plum = '#4c283b',
  oak = '#a94b2e',
  honey = '#d87937',
  amber = '#ffbb53';
const front = [PI / 2, 0, 0],
  metal = 'metal',
  light = 'glow';

// Assemble repeated ornaments in their own tangent planes, then bake them
// into their parent's buffers. Only the pieces that move keep a pivot.
function stamp(base, part, x = 0, y = 0, z = 0, yaw = 0, spin = 0, pitch = 0, scale = 1) {
  const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, spin, 'YXZ'));
  const v = V();
  for (const [kind, b] of Object.entries(part.buffers)) {
    const a = (base.buffers[kind] ??= { positions: [], normals: [], colors: [], indices: [] });
    const start = a.positions.length / 3;
    for (let i = 0; i < b.positions.length; i += 3) {
      v.fromArray(b.positions, i).multiplyScalar(scale).applyQuaternion(rotation);
      a.positions.push(v.x + x, v.y + y, v.z + z);
      v.fromArray(b.normals, i).applyQuaternion(rotation);
      a.normals.push(v.x, v.y, v.z);
      a.colors.push(b.colors[i], b.colors[i + 1], b.colors[i + 2]);
    }
    for (const k of b.indices) a.indices.push(k + start);
  }
}
function orbit(base, part, a, r, h = 0, tilt = 0, scale = 1) {
  stamp(base, part, r * sin(a), h, r * cos(a), a, 0, tilt, scale);
}
function pivot(parent, kit, x = 0, y = 0, z = 0) {
  const obj = kit?.isGroup ? kit.clone() : kit ? kit.group() : new T.Group();
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
// Turned mouldings. Profiles are [height, radius] from the foot upwards.
function turn(k, c, profile, finish = 'paint', n = 32, angle = 0, arc = TAU) {
  const g = new T.LatheGeometry(
    profile.map(([h, r]) => new T.Vector2(r, h)),
    n,
    angle,
    arc
  );
  k.shape(g, c, 0, 0, 0, 1, 1, 1, null, finish, 0.16);
}
function band(k, c, y, r, h, finish = 'paint', n = 32) {
  k.tube(c, 0, y, 0, r, r, h, n, null, finish);
}
function disk(k, c, x, y, z, r, h, finish = 'paint', n = 24) {
  k.tube(c, x, y, z, r, r, h, n, front, finish);
}
function plate(k, c, points, z, d, finish = 'paint', bevel = 0) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bevel > 0,
    bevelSegments: 1,
    bevelThickness: bevel,
    bevelSize: bevel,
  });
  k.shape(g, c, 0, 0, z, 1, 1, 1, null, finish);
}
function arch(k, c, r, h, z, d, finish = 'paint') {
  const points = [
    [-r, 0],
    [r, 0],
  ];
  for (let i = 0; i <= 10; i++) points.push([r * cos((PI * i) / 10), h - r + r * sin((PI * i) / 10)]);
  plate(k, c, points, z, d, finish);
}
function entry(c = teal) {
  const k = new Kit();
  arch(k, blue, 0.295, 0.86, -0.08, 0.13);
  arch(k, gold, 0.264, 0.828, 0.042, 0.03, metal);
  arch(k, c, 0.238, 0.802, 0.07, 0.024);
  for (let i = -2; i <= 2; i++) k.box(blue, i * 0.077, 0.24, 0.095, 0.009, 0.45, 0.012);
  k.box(blue, 0, 0.46, 0.097, 0.47, 0.048, 0.029);
  disk(k, amber, 0, 0.6, 0.107, 0.123, 0.025, light);
  k.ring(gold, 0, 0.6, 0.124, 0.134, 0.024, null, metal, 16);
  k.box(blue, 0, 0.6, 0.129, 0.022, 0.24, 0.023);
  k.box(blue, 0, 0.6, 0.13, 0.24, 0.022, 0.023);
  k.ball(gold, 0.14, 0.335, 0.128, 0.04, 0.04, 0.04, 8, metal);
  return k;
}
function dormer(c = wine) {
  const k = new Kit();
  arch(k, c, 0.157, 0.46, -0.07, 0.09);
  arch(k, amber, 0.112, 0.41, 0.018, 0.025, light);
  k.box(c, 0, 0.202, 0.05, 0.024, 0.398, 0.026);
  k.box(c, 0, 0.238, 0.053, 0.23, 0.027, 0.027);
  k.box(gold, 0, 0.01, 0.024, 0.34, 0.05, 0.138, null, metal);
  return k;
}
function railing(k, r, y, height, n, post = blue, rail = gold) {
  k.ring(rail, 0, y + height, 0, r, 0.026, front, metal, n);
  k.ring(post, 0, y + height * 0.42, 0, r, 0.015, front, 'paint', n);
  for (let j = 0; j < n; j++) {
    const a = (TAU * j) / n;
    k.tube(post, r * sin(a), y + height * 0.51, r * cos(a), 0.022, 0.028, height * 1.15, 6);
  }
}
function pennant(k, x, y, z, s, c = red) {
  const part = new Kit();
  part.tube(gold, 0, 0.29, 0, 0.022, 0.035, 0.58, 9, null, metal);
  part.ball(lemon, 0, 0.59, 0, 0.066, 0.069, 0.066, 9, metal);
  plate(
    part,
    c,
    [
      [0, 0.53],
      [0.57, 0.412],
      [0.362, 0.344],
      [0.428, 0.235],
      [0, 0.29],
    ],
    -0.02,
    0.038
  );
  part.star(ivory, 0.152, 0.392, 0.022, 0.078, null, 'paint');
  stamp(k, part, x, y, z, 0, 0, 0, s);
}

// BRAMBLE MILL — painted sails and the flower boxes on the miller's balcony.
function windmill(group) {
  const k = new Kit();
  band(k, wine, 0.085, 0.86, 0.17);
  band(k, red, 0.171, 0.836, 0.085);
  band(k, gold, 0.212, 0.819, 0.042, metal);
  k.tube(ivory, 0, 1.445, 0, 0.499, 0.794, 2.49, 24);
  band(k, ruby, 1.015, 0.749, 0.18);
  band(k, gold, 0.933, 0.755, 0.034, metal);
  const window = dormer(blue);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    if (i !== 0) orbit(k, window, a, 0.777, 0.381, -0.116);
    if (i % 2 === 1) orbit(k, window, a, 0.649, 1.48, -0.116, 0.95);
    const u = a + PI / 8;
    k.rod(oak, [0.684 * sin(u), 1.15, 0.684 * cos(u)], [0.504 * sin(u), 2.65, 0.504 * cos(u)], 0.026, 6);
    k.beam(
      blue,
      [0.727 * sin(u), 0.72, 0.727 * cos(u)],
      [0.934 * sin(u), 1.094, 0.934 * cos(u)],
      0.055,
      0.07
    );
  }
  orbit(k, entry(), 0, 0.789, 0.09, -0.116);
  k.box(oak, 0, 0.051, 0.881, 0.711, 0.102, 0.384, null, 'paint', 0.029);
  k.box(honey, 0, 0.127, 0.856, 0.601, 0.054, 0.298, null, 'paint', 0.019);
  band(k, blue, 1.064, 1.004, 0.137);
  band(k, oak, 1.14, 0.991, 0.062);
  band(k, gold, 1.023, 1.011, 0.031, metal);
  railing(k, 0.935, 1.145, 0.283, 20, blue, honey);
  // Each little planter has curled leaves and three cup-shaped tulips.
  for (let j = 0; j < 8; j++) {
    const basket = new Kit();
    basket.box(ruby, 0, 0.055, 0.021, 0.543, 0.12, 0.172);
    basket.box(red, 0, 0.105, 0.023, 0.565, 0.045, 0.194);
    basket.box(lemon, 0, 0.032, 0.104, 0.505, 0.018, 0.018);
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.163,
        h = 0.22 + 0.041 * cos(j * 5 + i * 2);
      const color = [red, '#ff689f', '#ffb329'][i + 1];
      basket.rod('#337649', [x, 0.1, 0.006], [x, h, 0.03], 0.013, 5);
      basket.ball('#73ac44', x - 0.048, h - 0.041, 0.051, 0.038, 0.098, 0.038, 6, 'paint', [0, 0, 0.73]);
      basket.ball('#417952', x + 0.052, h - 0.051, 0.059, 0.036, 0.095, 0.035, 6, 'paint', [0, 0, -0.64]);
      basket.ball(color, x, h + 0.036, 0.037, 0.079, 0.083, 0.073, 7);
      for (let side = -1; side <= 1; side += 2)
        basket.ball(color, x + side * 0.032, h + 0.07, 0.033, 0.046, 0.066, 0.057, 6, 'paint', [
          0,
          0,
          -side * 0.37,
        ]);
    }
    orbit(k, basket, (j * TAU) / 8, 0.961, 1.174);
  }
  band(k, blue, 2.509, 0.56, 0.247);
  band(k, brass, 2.399, 0.576, 0.048, metal);
  band(k, wine, 2.687, 0.742, 0.136);
  band(k, gold, 2.637, 0.74, 0.034, metal);
  const roof = [
    [2.715, 0.689],
    [2.748, 0.769],
    [2.82, 0.728],
    [2.877, 0.641],
    [2.973, 0.532],
    [3.136, 0.464],
    [3.254, 0.334],
    [3.334, 0.171],
    [3.357, 0.026],
  ];
  turn(k, red, roof);
  const ridge = new Kit();
  for (let i = 2; i < roof.length - 1; i++) {
    const [y, z] = roof[i - 1],
      [h, r] = roof[i];
    ridge.rod(ruby, [0, y, z], [0, h, r], 0.014, 6);
  }
  ridge.ball(gold, 0, 2.721, 0.751, 0.039, 0.044, 0.039, 7, metal);
  for (let j = 0; j < 12; j++) orbit(k, ridge, (j * TAU) / 12, 0);
  k.ring('#ff7442', 0, 2.76, 0, 0.752, 0.023, front, 'paint', 36);
  band(k, gold, 3.335, 0.171, 0.049, metal);
  k.ball(blue, 0, 3.416, 0, 0.119, 0.128, 0.119, 12);
  pennant(k, 0, 3.44, 0, 0.819);
  disk(k, blue, 0, 2.472, 0.811, 0.134, 0.767, metal);
  disk(k, brass, 0, 2.472, 0.653, 0.181, 0.075, metal);

  const sail = new Kit();
  plate(
    sail,
    ivory,
    [
      [-0.056, 0.414],
      [0.15, 0.414],
      [0.356, 1.477],
      [-0.056, 1.477],
    ],
    -0.023,
    0.046,
    'paint',
    0.008
  );
  plate(
    sail,
    red,
    [
      [0.092, 0.42],
      [0.147, 0.42],
      [0.358, 1.473],
      [0.273, 1.473],
    ],
    0.029,
    0.013
  );
  plate(
    sail,
    red,
    [
      [-0.044, 1.304],
      [0.26, 1.304],
      [0.279, 1.394],
      [-0.044, 1.394],
    ],
    0.028,
    0.012
  );
  sail.box(blue, -0.062, 0.819, 0, 0.079, 1.463, 0.088, null, 'paint', 0.014);
  sail.beam(oak, [0.157, 0.401, 0.028], [0.368, 1.485, 0.028], 0.032, 0.038);
  sail.beam(oak, [0.043, 0.414, 0.03], [0.144, 1.475, 0.03], 0.017, 0.021);
  for (let i = 0; i <= 6; i++) {
    const w = 0.269 + 0.035 * i;
    sail.box(
      i === 6 ? blue : honey,
      w / 2 - 0.104,
      0.402 + 0.18 * i,
      0.038,
      w,
      i === 6 ? 0.052 : 0.026,
      0.036
    );
  }
  sail.box(gold, -0.062, 0.355, 0.002, 0.094, 0.102, 0.108, null, metal);
  for (const x of [-0.06, 0.348]) disk(sail, gold, x, 1.481, 0.071, 0.021, 0.014, metal, 8);
  const rotor = new Kit();
  for (let i = 0; i < 4; i++) stamp(rotor, sail, 0, 0, 0, 0, (i * PI) / 2);
  disk(rotor, wine, 0, 0, 0.002, 0.214, 0.137);
  disk(rotor, red, 0, 0, 0.09, 0.194, 0.077);
  rotor.ring(gold, 0, 0, 0.128, 0.183, 0.025);
  rotor.star(lemon, 0, 0, 0.132, 0.154, null, metal, 8, 0.514);
  rotor.ball(gold, 0, 0, 0.151, 0.058, 0.058, 0.047, 9, metal);
  k.merge(group);
  const hub = pivot(group, rotor, 0, 2.472, 1.174);
  return (t, a) => {
    hub.rotation.z = 0.59 + 0.53 * t + 0.66 * a;
  };
}

// BELLFLOWER PIER — an airborne merry-go-round, with a balloon for a crown.
function pony(coat, mane, saddle) {
  const k = new Kit(),
    dark = blue;
  k.ball(coat, 0, 0, 0, 0.326, 0.166, 0.139, 11);
  k.ball(coat, 0.223, 0.158, 0, 0.116, 0.229, 0.117, 9, 'paint', [0, 0, -0.44]);
  k.ball(coat, 0.317, 0.316, 0, 0.16, 0.141, 0.125, 10, 'paint', [0, 0, -0.42]);
  k.ball('#fba885', 0.442, 0.258, 0, 0.109, 0.087, 0.093, 9, 'paint', [0, 0, -0.32]);
  for (const sign of [-1, 1]) {
    const z = sign * 0.093;
    k.tube(coat, 0.27, 0.458, z * 0.82, 0.008, 0.056, 0.146, 7, [sign * 0.26, 0, 0.18]);
    k.ball(ink, 0.363, 0.333, z * 1.213, 0.025, 0.032, 0.018, 7);
    k.ball(snow, 0.372, 0.344, z * 1.36, 0.008, 0.009, 0.006, 5);
    k.ball(oak, 0.496, 0.271, z * 0.8, 0.011, 0.015, 0.008, 6);
    k.rod(saddle, [0.243, 0.406, z * 0.86], [0.415, 0.173, z * 0.9], 0.016, 6);
    k.rod(brass, [0.382, 0.212, z], [0.092, 0.148, z * 1.38], 0.013, 6, metal);
    k.ball(gold, 0.346, 0.256, z * 1.294, 0.032, 0.032, 0.021, 7, metal);
    // The pairs of knees and fetlocks splay in opposite directions.
    for (const end of [-1, 1]) {
      const x = 0.188 * end,
        knee = x + end * 0.081 - sign * 0.062,
        toe = knee + 0.109 * end * sign;
      const h = -0.358 + (sign * end === 1 ? 0.045 : 0);
      k.rod(coat, [x, -0.047, z], [knee, -0.215, z], 0.059, 7);
      k.ball(coat, knee, -0.214, z, 0.056, 0.057, 0.056, 6);
      k.rod(coat, [knee, -0.215, z], [toe, h, z], 0.047, 7);
      k.tube(dark, toe, h - 0.016, z, 0.051, 0.065, 0.072, 7);
      k.tube(gold, toe, h + 0.023, z, 0.055, 0.058, 0.027, 7, null, metal);
    }
    k.ball(saddle, -0.03, 0.048, z, 0.147, 0.131, 0.067, 8);
    k.star(lemon, -0.03, 0.041, z * 1.72, 0.066, sign === 1 ? null : [0, PI, 0]);
  }
  k.ball(bronze, -0.028, 0.155, 0, 0.149, 0.051, 0.128, 8);
  k.ball(mane, 0.233, 0.374, 0, 0.142, 0.109, 0.119, 9);
  k.ball(mane, 0.128, 0.262, 0, 0.112, 0.162, 0.096, 9, 'paint', [0, 0, -0.56]);
  k.ball(mane, 0.084, 0.166, 0, 0.081, 0.115, 0.087, 8, 'paint', [0, 0, -0.69]);
  k.ball(mane, -0.366, 0.018, 0, 0.166, 0.077, 0.087, 9, 'paint', [0, 0, 0.34]);
  k.ball(mane, -0.472, -0.054, 0, 0.152, 0.084, 0.065, 9, 'paint', [0, 0, 0.79]);
  k.ball(mane, -0.532, -0.115, 0, 0.111, 0.052, 0.058, 8, 'paint', [0, 0, 0.26]);
  return k;
}
function balloon(k) {
  // Puff out each canvas gore on a common lathed form.
  const profile = [
    [2.8, 0.09],
    [2.87, 0.154],
    [2.979, 0.244],
    [3.104, 0.331],
    [3.257, 0.382],
    [3.389, 0.382],
    [3.515, 0.321],
    [3.611, 0.221],
    [3.664, 0.118],
    [3.681, 0.018],
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    const g = new T.LatheGeometry(
      profile.map(([y, r]) => new T.Vector2(r, y)),
      4,
      a,
      TAU / 12
    );
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const bulge = 1 + 0.052 * sin((PI * Math.floor(j / profile.length)) / 4);
      p.setXYZ(j, p.getX(j) * bulge, p.getY(j), p.getZ(j) * bulge);
    }
    g.computeVertexNormals();
    k.shape(g, i % 2 ? red : ivory);
    if (i % 3 === 0)
      k.rod(
        brass,
        [0.112 * sin(a), 2.693, 0.112 * cos(a)],
        [0.103 * sin(a), 2.841, 0.103 * cos(a)],
        0.012,
        6,
        metal
      );
  }
  band(k, bronze, 2.612, 0.129, 0.157, 'paint', 10);
  band(k, gold, 2.687, 0.142, 0.043, metal, 10);
  band(k, gold, 2.814, 0.108, 0.054, metal, 16);
  band(k, teal, 3.677, 0.103, 0.045);
  k.ball(gold, 0, 3.736, 0, 0.068, 0.082, 0.068, 9, metal);
  k.ring(gold, 0, 3.239, 0, 0.397, 0.014, front, metal, 28);
}
function carousel(group) {
  const foot = new Kit();
  band(foot, blue, 0.084, 1.26, 0.168);
  band(foot, gold, 0.138, 1.294, 0.057, metal);
  band(foot, teal, 0.221, 1.211, 0.133);
  band(foot, navy, 0.282, 1.269, 0.061);
  const stage = pivot(group),
    k = new Kit(),
    n = 16;
  band(k, ruby, 0.329, 1.321, 0.109);
  band(k, ivory, 0.387, 1.307, 0.041);
  band(k, honey, 0.404, 1.259, 0.032);
  band(k, blue, 0.422, 1.192, 0.024);
  band(k, teal, 0.44, 1.12, 0.014);
  k.ring(amber, 0, 0.451, 0, 0.854, 0.017, front, metal);
  k.ring(gold, 0, 0.322, 0, 1.317, 0.021, front, metal, 36);
  k.tube(blue, 0, 1.228, 0, 0.343, 0.343, 1.583, 8, [0, PI / 8, 0]);
  turn(
    k,
    gold,
    [
      [0.44, 0.474],
      [0.521, 0.44],
      [0.542, 0.352],
      [0.682, 0.339],
    ],
    metal,
    16
  );
  band(k, ruby, 0.587, 0.37, 0.089);
  band(k, gold, 1.773, 0.397, 0.111, metal);
  const pane = new Kit();
  arch(pane, brass, 0.107, 0.918, 0, 0.034, metal);
  arch(pane, mint, 0.082, 0.878, 0.031, 0.024);
  pane.star(lemon, 0, 0.506, 0.058, 0.069, null, metal, 4);
  for (let j = 0; j < 8; j++) orbit(k, pane, (j * PI) / 4, 0.302, 0.724);
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32;
    foot.ball(lemon, 1.208 * sin(a), 0.22, 1.208 * cos(a), 0.033, 0.033, 0.033, 6, metal);
  }
  foot.merge(group);
  const canopy = new Kit();
  // Fluted valance, pinstripes and a scalloped hem below the crown.
  band(canopy, blue, 1.906, 1.309, 0.183);
  band(canopy, gold, 1.858, 1.356, 0.043, metal);
  band(canopy, mint, 2.001, 1.396, 0.121);
  band(canopy, blue, 2.026, 1.41, 0.082);
  const scallop = new Kit();
  plate(
    scallop,
    gold,
    [
      [-0.27, 0],
      [-0.25, -0.087],
      [-0.153, -0.173],
      [0, -0.203],
      [0.153, -0.173],
      [0.25, -0.087],
      [0.27, 0],
    ],
    -0.06,
    0.078,
    metal
  );
  plate(
    scallop,
    teal,
    [
      [-0.251, 0],
      [-0.209, -0.082],
      [-0.126, -0.136],
      [0, -0.166],
      [0.126, -0.136],
      [0.209, -0.082],
      [0.251, 0],
    ],
    0.016,
    0.027
  );
  scallop.star(lemon, 0, -0.061, 0.047, 0.067, null, metal);
  for (const dx of [-0.127, 0.127]) scallop.ball(ivory, dx, 0.073, 0.042, 0.032, 0.032, 0.024, 6, light);
  const fabric = [
    [2.042, 1.395],
    [2.083, 1.387],
    [2.143, 1.184],
    [2.244, 0.934],
    [2.355, 0.646],
    [2.465, 0.421],
    [2.591, 0.211],
    [2.668, 0.12],
  ];
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    turn(canopy, i % 2 ? ivory : '#119b9d', fabric, 'paint', 3, a, TAU / n);
    orbit(canopy, scallop, a + PI / n, 1.382, 1.954);
    canopy.ball(amber, 1.407 * sin(a), 1.926, 1.407 * cos(a), 0.048, 0.064, 0.048, 7, light);
  }
  canopy.ring(gold, 0, 2.064, 0, 1.405, 0.023, front, metal, 48);
  canopy.ring(gold, 0, 2.537, 0, 0.302, 0.022, front, metal, 24);
  const crown = new Kit();
  balloon(crown);
  stamp(canopy, crown, 0, 0.137, 0);
  band(canopy, gold, 2.697, 0.07, 0.171, metal, 12);
  stamp(k, canopy, 0, 0.105, 0);
  const team = [
    [ivory, red, teal],
    ['#ffbe65', wine, red],
    [snow, '#489ec7', ruby],
    ['#fb7d60', lemon, blue],
    [ivory, '#894171', red],
  ];
  const riders = team.map((colors, i) => {
    const a = (i * TAU) / team.length,
      x = 0.936 * sin(a),
      z = 0.936 * cos(a);
    k.tube(gold, x, 1.244, z, 0.021, 0.023, 1.623, 9, null, metal);
    for (const y of [0.49, 1.879]) k.tube(brass, x, y, z, 0.051, 0.067, 0.094, 9, null, metal);
    const horse = pivot(stage, pony(...colors), x, 1.051, z);
    horse.rotation.y = a;
    return horse;
  });
  k.merge(stage);
  return (t, a) => {
    stage.rotation.y = 0.32 * t + 0.49 * a;
    riders.forEach((horse, i) => {
      const phase = t * 2.64 + (i * TAU * 2) / team.length;
      horse.position.y = 1.079 + 0.171 * sin(phase);
      horse.rotation.z = 0.048 * cos(phase);
    });
  };
}

// Sweep a square roof from its eaves to its peak. The third coordinate
// gives an optional upturn at the corners. Ridges follow the same curve.
function roof(k, c, levels, rib, steps = 12) {
  const v = [],
    indices = [];
  const at = ([y, w, lift = 0], u) => [u * w, y + lift * u * u * u * u, w];
  for (let j = 0; j < levels.length; j++) {
    for (let i = 0; i <= steps; i++) {
      v.push(...at(levels[j], (2 * i) / steps - 1));
      if (i === 0 || j === 0) continue;
      const q = j * (steps + 1) + i;
      indices.push(q - steps - 2, q - steps - 1, q, q - steps - 2, q, q - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const face = new Kit();
  face.shape(g, c);
  for (let i = 0; i < steps; i++) {
    face.rod(
      gold,
      at(levels[1], (2 * i) / steps - 1),
      at(levels[1], (2 * (i + 1)) / steps - 1),
      0.023,
      7,
      metal
    );
  }
  for (let j = 1; j < levels.length - 1; j++) {
    for (let i = 0; i < 4; i++) {
      const u = i / 2 - 1;
      face.rod(rib, at(levels[j], u), at(levels[j + 1], u), i === 0 ? 0.029 : 0.013, 7, metal);
    }
  }
  for (let i = 0; i < 4; i++) orbit(k, face, (PI * i) / 2, 0);
}

// COPPER JUNCTION — railway clock with linked hands and visible escapement.
function dial() {
  const k = new Kit();
  disk(k, bronze, 0, 0, 0.042, 0.734, 0.12, metal, 40);
  disk(k, navy, 0, 0, 0.107, 0.681, 0.082, 'paint', 40);
  disk(k, ivory, 0, 0, 0.149, 0.618, 0.025, light, 48);
  k.ring(gold, 0, 0, 0.143, 0.681, 0.045, null, metal, 40);
  k.ring(brass, 0, 0, 0.164, 0.609, 0.014, null, metal, 40);
  k.ring(brass, 0, 0, 0.163, 0.417, 0.008, null, metal, 36);
  k.star('#ffc054', 0, 0, 0.164, 0.349, null, metal, 8, 0.31);
  for (let i = 0; i < 60; i++) {
    const a = (i * TAU) / 60;
    if (i % 15 === 0) continue;
    const big = i % 5 === 0,
      r = big ? 0.527 : 0.569;
    k.box(big ? ink : bronze, r * sin(a), r * cos(a), 0.17, big ? 0.043 : 0.014, big ? 0.121 : 0.037, 0.018, [
      0,
      0,
      -a,
    ]);
    if (big) k.ball(ruby, 0.693 * sin(a), 0.693 * cos(a), 0.187, 0.02, 0.02, 0.017, 6);
  }
  // Raised Roman quarter labels, upright even on the lower half.
  function pen(x, y, angle = 0) {
    k.box(navy, x, y, 0.175, 0.022, 0.117, 0.022, [0, 0, angle]);
  }
  pen(-0.046, 0.514, -0.46);
  pen(-0.046, 0.514, 0.46);
  pen(0.018, 0.514);
  pen(0.061, 0.514);
  pen(0.462, 0);
  pen(0.503, 0);
  pen(0.545, 0);
  pen(-0.058, -0.514, 0.335);
  pen(-0.016, -0.514, -0.335);
  pen(0.044, -0.514);
  pen(-0.552, 0);
  pen(-0.481, 0, 0.46);
  pen(-0.481, 0, -0.46);
  return k;
}
function hand(short) {
  const k = new Kit(),
    len = short ? 0.353 : 0.476,
    w = short ? 0.069 : 0.047;
  plate(
    k,
    navy,
    [
      [-0.031, -0.09],
      [0.031, -0.09],
      [0.027, len * 0.61],
      [w, len * 0.69],
      [0, len],
      [-w, len * 0.69],
      [-0.027, len * 0.61],
    ],
    0,
    0.021,
    'paint',
    0.005
  );
  return k;
}
function gear(r, n) {
  const k = new Kit();
  k.ring(gold, 0, 0, 0, r, 0.022, null, metal, n * 2);
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    k.box(brass, (r + 0.026) * sin(a), (r + 0.026) * cos(a), 0, 0.043, 0.058, 0.046, [0, 0, -a], metal);
    if (i % 2 === 0) k.rod(gold, [0, 0, 0], [r * sin(a), r * cos(a), 0], 0.013, 6, metal);
  }
  disk(k, gold, 0, 0, 0, 0.06, 0.071, metal, 12);
  disk(k, bronze, 0, 0, 0.041, 0.028, 0.029, metal, 8);
  return k;
}
function clockTower(group) {
  const k = new Kit(),
    oxide = '#35918c',
    copper = '#c25c2e';
  k.box(plum, 0, 0.099, 0, 1.713, 0.198, 1.713, null, 'paint', 0.046);
  k.box(copper, 0, 0.233, 0, 1.63, 0.121, 1.63, null, metal, 0.027);
  k.box(gold, 0, 0.299, 0, 1.59, 0.037, 1.59, null, metal, 0.016);
  k.box(wine, 0, 0.895, 0, 1.262, 1.193, 1.262);
  const col = new Kit();
  band(col, blue, 0.373, 0.153, 0.15, 'paint', 8);
  band(col, brass, 0.454, 0.139, 0.086, metal, 12);
  col.tube(cream, 0, 0.873, 0, 0.077, 0.105, 0.837, 12);
  band(col, gold, 1.25, 0.114, 0.067, metal, 12);
  band(col, blue, 1.329, 0.145, 0.101, 'paint', 8);
  for (const x of [-0.62, 0.62]) for (const z of [-0.62, 0.62]) stamp(k, col, x, 0, z);
  const window = dormer(blue);
  for (let i = 1; i < 4; i++) {
    const panel = new Kit();
    for (const x of [-0.235, 0.235]) {
      stamp(panel, window, x, 0.504, 0.035, 0, 0, 0, 1.36);
      panel.box(gold, x, 1.172, 0.085, 0.052, 0.078, 0.041, null, metal);
    }
    orbit(k, panel, (i * PI) / 2, 0.625);
  }
  const bay = new Kit();
  arch(bay, brass, 0.453, 1.14, 0, 0.069, metal);
  arch(bay, navy, 0.408, 1.088, 0.064, 0.039);
  stamp(k, bay, 0, 0.312, 0.63);
  k.box(blue, 0, 1.442, 0, 1.675, 0.152, 1.675, null, 'paint', 0.036);
  k.box(gold, 0, 1.398, 0, 1.668, 0.04, 1.668, null, metal);
  k.box(copper, 0, 2.19, 0, 1.433, 1.423, 1.433, null, 'paint', 0.036);
  const face = dial(),
    hour = hand(true).group(),
    minute = hand(false).group(),
    hands = [];
  const h = 2.19;
  for (const side of [-1, 0, 1, 2]) {
    const q = (side * PI) / 2;
    orbit(k, face, q, 0.714, h);
    const g = pivot(group, null, 0.714 * sin(q), h, 0.714 * cos(q));
    g.rotation.y = q;
    const hr = pivot(g, hour, 0, 0, 0.195),
      min = pivot(g, minute, 0, 0, 0.239);
    hands.push([hr, min]);
    const center = new Kit();
    disk(center, bronze, 0, 0, 0.221, 0.032, 0.145, metal, 10);
    disk(center, red, 0, 0, 0.294, 0.069, 0.055, 'paint', 12);
    disk(center, gold, 0, 0, 0.329, 0.033, 0.032, metal, 10);
    orbit(k, center, q, 0.714, h);
    for (const x of [-0.589, 0.589])
      for (const y of [1.623, 2.753]) {
        const corner = new Kit();
        corner.star(lemon, x, y, 0.027, 0.084, null, metal, 4);
        orbit(k, corner, q, 0.715);
      }
  }
  const second = new Kit();
  second.box(ruby, 0, 0.196, 0, 0.018, 0.611, 0.017);
  second.ring(ruby, 0, -0.132, 0, 0.041, 0.014, null, 'paint', 12);
  const sweep = pivot(group, second, 0, h, 0.99);
  const bob = new Kit();
  bob.box(gold, 0, -0.38, 0, 0.042, 0.758, 0.033, null, metal);
  disk(bob, brass, 0, -0.733, 0, 0.143, 0.063, metal);
  disk(bob, gold, 0, -0.733, 0.041, 0.119, 0.051, metal);
  bob.star(ivory, 0, -0.733, 0.071, 0.083, null, 'paint');
  const arm = pivot(group, bob, 0, 1.31, 0.768);
  disk(k, brass, 0, 1.31, 0.761, 0.053, 0.113, metal, 12);
  for (const x of [-0.193, 0.193]) disk(k, bronze, x, 1.115, 0.795, 0.039, 0.145, metal, 10);
  const cogs = gear(0.153, 12).group();
  const left = pivot(group, cogs, -0.193, 1.115, 0.86),
    right = pivot(group, cogs, 0.193, 1.115, 0.86);
  k.box(gold, 0, 2.893, 0, 1.63, 0.121, 1.63, null, metal, 0.025);
  k.box(blue, 0, 2.966, 0, 1.736, 0.101, 1.736, null, 'paint', 0.027);
  roof(
    k,
    oxide,
    [
      [2.976, 0.813],
      [3.031, 0.931],
      [3.128, 0.741],
      [3.238, 0.585],
      [3.406, 0.424],
      [3.515, 0.371],
      [3.581, 0.363],
    ],
    blue
  );
  k.box(copper, 0, 3.617, 0, 0.793, 0.108, 0.793, null, metal, 0.03);
  k.box(gold, 0, 3.671, 0, 0.702, 0.048, 0.702, null, metal, 0.014);
  roof(
    k,
    oxide,
    [
      [3.68, 0.317],
      [3.718, 0.412],
      [3.831, 0.207],
      [3.928, 0.072],
    ],
    blue,
    8
  );
  k.ball(gold, 0, 3.936, 0, 0.104, 0.106, 0.104, 10, metal);
  k.star(gold, 0, 4.094, 0, 0.157, null, metal, 4);
  for (const x of [-0.819, 0.819])
    for (const z of [-0.819, 0.819]) {
      k.tube(brass, x, 3.135, z, 0.006, 0.059, 0.281, 8, null, metal);
      k.ball(gold, x, 3.093, z, 0.076, 0.077, 0.076, 9, metal);
    }
  k.merge(group);
  return (t, a) => {
    // The arriving train winds the escapement through the final minutes
    // of twilight. At the station the hands agree with the printed note.
    const minuteAngle = (0.816 + 0.059 * Math.sin(0.055 * t)) * (1 - a) * TAU + a * TAU;
    for (const [hr, min] of hands) {
      hr.rotation.z = (-5 * TAU) / 12 - minuteAngle / 12;
      min.rotation.z = -minuteAngle;
    }
    sweep.rotation.z = -60 * minuteAngle;
    arm.rotation.z = 0.292 * sin(t * 3.11);
    left.rotation.z = 0.716 * t;
    right.rotation.z = PI / 12 - left.rotation.z;
  };
}

// FIREFLY FALLS — overshot wheel, upturned tile ridges and silk lanterns.
function waterwheel() {
  const k = new Kit();
  for (const z of [-0.161, 0.161]) {
    k.ring(wine, 0, 0, z, 0.791, 0.074, null, 'paint', 32);
    k.ring(honey, 0, 0, z + 0.042, 0.808, 0.046, null, 'paint', 32);
    k.ring(brass, 0, 0, z + 0.062, 0.748, 0.017, null, metal, 32);
  }
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16,
      part = new Kit();
    if (i % 2 === 0) {
      for (const z of [-0.153, 0.153]) {
        part.box(oak, 0, 0.436, z, 0.101, 0.701, 0.094);
        part.box(honey, -0.031, 0.436, z + 0.047, 0.018, 0.695, 0.012);
      }
    }
    part.box(i % 2 ? honey : oak, 0, 0.845, 0, 0.092, 0.179, 0.471, [0, 0, 0.25], 'paint', 0.013);
    part.box(blue, -0.023, 0.931, 0, 0.104, 0.037, 0.479, [0, 0, 0.25]);
    part.box(brass, 0.003, 0.785, 0, 0.105, 0.098, 0.492, null, metal);
    disk(part, gold, 0, 0.793, 0.258, 0.039, 0.024, metal, 8);
    stamp(k, part, 0, 0, 0, 0, a);
  }
  disk(k, bronze, 0, 0, 0, 0.223, 0.492, metal);
  disk(k, red, 0, 0, 0.271, 0.207, 0.094);
  k.ring(gold, 0, 0, 0.313, 0.182, 0.023, null, metal, 24);
  k.star(lemon, 0, 0, 0.316, 0.162, null, metal, 8, 0.47);
  disk(k, brass, 0, 0, 0.343, 0.059, 0.052, metal, 8);
  return k;
}
function paperLamp(c) {
  const k = new Kit();
  k.tube(wine, 0, -0.074, 0, 0.014, 0.014, 0.148, 7, null, metal);
  turn(
    k,
    c,
    [
      [-0.513, 0.064],
      [-0.47, 0.121],
      [-0.415, 0.149],
      [-0.36, 0.164],
      [-0.284, 0.164],
      [-0.222, 0.151],
      [-0.164, 0.126],
      [-0.129, 0.064],
    ],
    light,
    16
  );
  // Dye the silk at the folds, preserving the warm core of the lamp.
  const { normals, colors } = k.buffers.glow;
  for (let i = 0; i < colors.length; i += 3) {
    const f = 0.36 + 0.7 * normals[i + 2] ** 2;
    colors[i] *= 0.79 + 0.23 * f;
    colors[i + 1] *= f;
    colors[i + 2] *= f * f;
  }
  for (const h of [-0.482, -0.161]) {
    band(k, wine, h, 0.103, 0.069, metal, 12);
    band(k, gold, h - 0.013, 0.11, 0.021, metal, 12);
  }
  for (const h of [-0.422, -0.222]) band(k, red, h, 0.155, 0.013, metal, 16);
  k.star(lemon, 0, -0.324, 0.168, 0.069, null, metal, 4, 0.54);
  k.tube(gold, 0, -0.562, 0, 0.013, 0.011, 0.147, 5, null, metal);
  k.tube(red, 0, -0.641, 0, 0.026, 0.049, 0.16, 8, null, metal);
  k.ball(gold, 0, -0.545, 0, 0.034, 0.039, 0.034, 7, metal);
  return k;
}
function screenWindow(width, height) {
  const k = new Kit();
  k.box(wine, 0, height * 0.5, 0, width + 0.058, height + 0.062, 0.075);
  k.box('#ffd677', 0, height * 0.5, 0.035, width, height, 0.041, null, light);
  for (const sign of [-1, 1]) {
    k.box(blue, width * 0.325 * sign, height * 0.5, 0.068, 0.031, height, 0.033);
    k.box(blue, 0, height * (0.5 + 0.281 * sign), 0.067, width, 0.027, 0.033);
  }
  k.box(wine, 0, height * 0.5, 0.069, 0.041, height, 0.051);
  for (const y of [-0.027, height + 0.027]) k.box(red, 0, y, 0.046, width + 0.11, 0.042, 0.079);
  return k;
}
function falls(group) {
  const k = new Kit(),
    house = new Kit(),
    offset = 0.437,
    depth = -0.274;
  house.box(plum, 0, 0.098, 0, 1.484, 0.196, 1.484, null, 'paint', 0.053);
  house.box(ruby, 0, 0.246, 0, 1.439, 0.137, 1.439);
  house.box(honey, 0, 0.323, 0, 1.423, 0.06, 1.423);
  house.box(cream, 0, 0.836, 0, 1.235, 1.071, 1.235);
  house.box(wine, 0, 1.338, 0, 1.461, 0.124, 1.461);
  house.box(red, 0, 1.412, 0, 1.566, 0.065, 1.566);
  house.box(cream, 0, 2.206, 0, 1.059, 1.019, 1.059);
  house.box(oak, 0, 1.839, 0, 1.231, 0.149, 1.231);
  house.box(wine, 0, 2.599, 0, 1.282, 0.114, 1.282);
  house.box(red, 0, 2.66, 0, 1.391, 0.046, 1.391);
  const upper = screenWindow(0.684, 0.467),
    lower = screenWindow(0.815, 0.618);
  for (let i = 0; i < 4; i++) {
    const a = (PI / 2) * i;
    orbit(house, upper, a, 0.535, 1.974);
    if (i !== 0) orbit(house, lower, a, 0.609, 0.492);
    const detail = new Kit();
    detail.box(wine, 0.59, 0.825, 0.594, 0.146, 1.006, 0.147);
    detail.box(red, 0.59, 0.828, 0.673, 0.081, 0.961, 0.042);
    detail.box(wine, 0.506, 2.22, 0.497, 0.119, 0.754, 0.126);
    detail.box(red, 0.506, 2.22, 0.562, 0.062, 0.726, 0.031);
    detail.box(gold, 0.59, 1.208, 0.599, 0.151, 0.068, 0.18, null, metal);
    detail.box(gold, 0.505, 1.96, 0.509, 0.153, 0.069, 0.15, null, metal);
    for (const sign of [-1, 1]) {
      detail.beam(red, [sign * 0.546, 1.055, 0.61], [sign * 0.726, 1.42, 0.788], 0.077, 0.084);
      detail.beam(red, [sign * 0.475, 2.355, 0.505], [sign * 0.693, 2.687, 0.761], 0.076, 0.086);
    }
    orbit(house, detail, a, 0);
  }
  stamp(house, entry(ruby), 0.139, 0.351, 0.647, 0, 0, 0, 1.063);
  for (let i = 0; i < 3; i++)
    house.box(
      i === 2 ? honey : oak,
      0.158,
      0.065 + 0.111 * i,
      0.927 - 0.107 * i,
      0.746,
      0.13,
      0.263,
      null,
      'paint',
      0.021
    );
  roof(
    house,
    teal,
    [
      [1.378, 0.642],
      [1.465, 1.004, 0.217],
      [1.536, 0.965, 0.196],
      [1.589, 0.842, 0.143],
      [1.683, 0.689, 0.069],
      [1.814, 0.54],
    ],
    blue
  );
  roof(
    house,
    blue,
    [
      [2.62, 0.579],
      [2.693, 0.951, 0.229],
      [2.757, 0.914, 0.216],
      [2.795, 0.745, 0.144],
      [2.885, 0.538, 0.062],
      [3.064, 0.307, 0.021],
      [3.216, 0.152],
      [3.277, 0.042],
    ],
    teal
  );
  band(house, brass, 3.267, 0.134, 0.093, metal, 16);
  house.ball(gold, 0, 3.379, 0, 0.114, 0.118, 0.114, 12, metal);
  house.tube(gold, 0, 3.551, 0, 0.017, 0.06, 0.253, 9, null, metal);
  house.ball(red, 0, 3.687, 0, 0.057, 0.068, 0.057, 9);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      house.ball(gold, 0.949 * x, 2.918, 0.949 * z, 0.074, 0.094, 0.074, 9, metal);
      house.ball(gold, 1.006 * x, 1.68, 1.006 * z, 0.067, 0.091, 0.067, 9, metal);
    }
  disk(house, brass, 0, 1.537, 0.997, 0.151, 0.066, metal);
  disk(house, red, 0, 1.537, 1.041, 0.13, 0.044);
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    house.ball(lemon, 0.064 * sin(a), 1.537 + 0.064 * cos(a), 1.067, 0.028, 0.055, 0.018, 7, metal, [
      0,
      0,
      -a,
    ]);
  }
  house.ball(gold, 0, 1.537, 1.078, 0.032, 0.032, 0.027, 7, metal);
  stamp(k, house, offset, 0, depth);
  // Stout trestle carries the axle clear of the mill wall.
  const x = -0.691,
    y = 1.003;
  for (const sign of [-1, 1]) {
    k.beam(oak, [x, y, 0.45], [x + sign * 0.366, 0.04, 0.45], 0.138, 0.188);
    k.box(plum, x + sign * 0.359, 0.066, 0.45, 0.267, 0.132, 0.31);
  }
  k.box(honey, x + 0.342, y, 0.367, 1.302, 0.169, 0.212);
  disk(k, bronze, x, y, 0.583, 0.134, 0.706, metal);
  disk(k, amber, x, y, 1.342, 0.033, 0.024, light, 12);
  k.merge(group);
  const wheel = pivot(group, waterwheel(), x, y, 0.969);
  const rubyLamp = paperLamp('#ff9637').group(),
    honeyLamp = paperLamp('#ffd269').group();
  const lamps = [];
  function hang(prefab, x, y, z, s) {
    const l = pivot(group, prefab, offset + x, y, depth + z);
    l.scale.setScalar(s);
    const bloom = z > 0 ? halo(l, 0, -0.323, 0.128, 1.01, 0xff8738) : null;
    lamps.push({ l, bloom });
  }
  for (const sign of [-1, 1]) {
    hang(rubyLamp, 0.902 * sign, 2.924, 0.926, 1.183);
    hang(honeyLamp, 0.893 * sign, 2.913, -0.913, 1.042);
  }
  hang(honeyLamp, 0.922, 1.596, 0.931, 0.933);
  return (t, a) => {
    wheel.rotation.z = 0.639 * t + 0.354 * a;
    lamps.forEach(({ l, bloom }, i) => {
      l.rotation.z = 0.099 * sin(t * 1.708 + i * 1.33) + 0.027 * cos(t * 2.873 + i);
      if (bloom) bloom.material.opacity = 0.22 + 0.33 * a + 0.044 * sin(t * 3.37 + i);
    });
  };
}

// FROSTGLASS PEAK — the two shells leave a real slot for the elevation
// bearing. Longitude runs up from the front lip, over the roof, to the rear.
function dome(k) {
  const slot = 0.273,
    limit = Math.acos(slot),
    steps = 28;
  for (const side of [-1, 1]) {
    const p = [],
      normals = [],
      indices = [];
    for (let j = 0; j <= 10; j++) {
      const a = limit * (side === 1 ? 1 - j / 10 : j / 10);
      for (let i = 0; i <= steps; i++) {
        const u = (PI * i) / steps;
        const x = side * cos(a),
          y = sin(a) * sin(u),
          z = sin(a) * cos(u);
        p.push(x, y, z);
        normals.push(x, y, z);
        if (i === 0 || j === 0) continue;
        const v = j * (steps + 1) + i;
        indices.push(v - steps - 2, v - 1, v, v - steps - 2, v, v - steps - 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    g.setIndex(indices);
    k.shape(g, '#36619b', 0, 0, 0, 1, 1, 1, null, metal, 0.15);
    for (const x of [slot, 0.76]) {
      const r = Math.sqrt(1 - x * x);
      for (let j = 0; j < steps; j++) {
        const a = (PI * j) / steps,
          b = (PI * (j + 1)) / steps;
        k.rod(
          x === slot ? gold : brass,
          [side * x, r * sin(a), r * cos(a)],
          [side * x, r * sin(b), r * cos(b)],
          x === slot ? 0.043 : 0.024,
          7,
          metal
        );
      }
    }
    // Snow pillows stop just short of the slot so the glass can slew.
    for (let j = -2; j <= 2; j++) {
      const x = 0.467 + 0.028 * cos(j * 3),
        z = 0.183 * j;
      const y = Math.sqrt(1 - x * x - z * z);
      k.ball(snow, side * x, y, z, 0.244, 0.082, 0.206, 10, 'paint', [Math.atan2(z, y), 0, -side * 0.52]);
    }
    for (const a of [0.35, 1.21, 2.09, 2.86]) {
      const rot = new T.Quaternion().setFromUnitVectors(
        V(0, 0, 1),
        V(0.563 * side, 0.827 * sin(a), 0.827 * cos(a))
      );
      k.star(lemon, 0.562 * side, 0.829 * sin(a), 0.829 * cos(a), 0.079, rot, metal, 4, 0.357);
    }
    const moon = new Kit();
    plate(
      moon,
      gold,
      [
        [0.05, 0.178],
        [-0.048, 0.177],
        [-0.146, 0.113],
        [-0.188, 0.017],
        [-0.161, -0.094],
        [-0.079, -0.164],
        [0.026, -0.177],
        [0.127, -0.132],
        [0.177, -0.051],
        [0.105, -0.078],
        [0.01, -0.061],
        [-0.052, 0.001],
        [-0.049, 0.095],
        [-0.009, 0.151],
      ],
      -0.036,
      0.042,
      metal,
      0.005
    );
    moon.star(lemon, 0.108, 0.079, 0.013, 0.073, null, metal, 4, 0.331);
    stamp(k, moon, 0.942 * side, 0.337, 0, (side * PI) / 2, 0, -0.343);
  }
  k.ball(ink, 0, 0, 0, 0.942, 0.942, 0.942, 22);
  band(k, blue, 0, 1.014, 0.107, metal);
  k.ring(gold, 0, 0.035, 0, 1.006, 0.029, front, metal, 40);
}
function telescope() {
  const k = new Kit(),
    lapis = '#216dac';
  disk(k, blue, 0, 0, 0.238, 0.158, 1.599, metal);
  disk(k, brass, 0, 0, 0.977, 0.185, 0.395, metal);
  disk(k, gold, 0, 0, 1.035, 0.199, 0.361, metal);
  disk(k, navy, 0, 0, 1.312, 0.211, 0.319, metal);
  for (const z of [0.853, 1.143, 1.192, 1.431]) disk(k, lemon, 0, 0, z, 0.221, 0.042, metal);
  k.tube(gold, 0, 0, 1.538, 0.289, 0.212, 0.19, 28, front, metal);
  disk(k, brass, 0, 0, 1.685, 0.286, 0.153, metal, 28);
  disk(k, blue, 0, 0, 1.729, 0.296, 0.098, metal, 28);
  disk(k, gold, 0, 0, 1.779, 0.323, 0.068, metal, 32);
  disk(k, navy, 0, 0, 1.818, 0.284, 0.033, metal, 32);
  k.ring(lemon, 0, 0, 1.824, 0.291, 0.018, null, metal, 32);
  k.ball(lapis, 0, 0, 1.823, 0.249, 0.249, 0.071, 18, metal);
  k.star('#8de4ff', -0.047, 0.046, 1.895, 0.106, null, light, 4, 0.253);
  k.ball(snow, 0.114, 0.109, 1.879, 0.033, 0.029, 0.007, 8, light);
  k.star(gold, -0.215, 0, 1.316, 0.086, [0, -PI / 2, 0], metal, 4, 0.42);
  for (const z of [0.945, 1.298]) k.tube(brass, 0, 0.231, z, 0.024, 0.033, 0.201, 8, null, metal);
  disk(k, brass, 0, 0.343, 1.149, 0.072, 0.66, metal, 14);
  for (const z of [0.849, 1.456]) disk(k, gold, 0, 0.343, z, 0.093, 0.071, metal, 14);
  disk(k, lapis, 0, 0.343, 1.503, 0.072, 0.021, metal, 14);
  return k;
}
function observatory(group) {
  const k = new Kit();
  band(k, blue, 0.131, 1.065, 0.262);
  band(k, brass, 0.21, 1.086, 0.048, metal);
  k.tube('#22416a', 0, 0.876, 0, 0.876, 0.941, 1.328, 16, [0, PI / 16, 0]);
  band(k, blue, 1.253, 0.983, 0.111);
  band(k, brass, 1.316, 1.078, 0.066, metal);
  band(k, navy, 1.384, 1.138, 0.092);
  band(k, ice, 1.473, 1.181, 0.106);
  band(k, snow, 1.526, 1.169, 0.066);
  band(k, blue, 1.723, 0.929, 0.398);
  band(k, gold, 1.887, 0.966, 0.069, metal);
  const window = dormer(gold);
  const gate = entry(ruby);
  stamp(k, gate, 0, 0.136, 0.946, 0, 0, -0.05, 1.2);
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    if (i) orbit(k, window, a, 0.898, 0.48, -0.05, 1.405);
    const u = a + PI / 8;
    k.tube(brass, 0.915 * sin(u), 0.808, 0.915 * cos(u), 0.031, 0.05, 1.157, 9, null, metal);
    k.star(lemon, 0.942 * sin(u), 1.721, 0.942 * cos(u), 0.077, [0, u, 0], metal, 4);
    const trim = new Kit();
    trim.beam(blue, [0, 1.027, 0.898], [0, 1.346, 1.125], 0.094, 0.106);
    orbit(k, trim, u, 0);
  }
  for (let j = 0; j < 24; j++) {
    const a = (j * TAU) / 24,
      r = 1.134;
    k.ball(snow, r * sin(a), 1.49, r * cos(a), 0.206, 0.066 + 0.046 * sin(j * 4) ** 2, 0.09, 7, 'paint', [
      0,
      a,
      0,
    ]);
    if (j % 4 === 1) k.tube(ice, 1.169 * sin(a), 1.351, 1.169 * cos(a), 0.051, 0.005, 0.215, 7);
    const h = 0.083 + 0.078 * sin(j * 3.59) ** 2;
    if (j > 1 && j < 23)
      k.ball(snow, 1.035 * sin(a), h, 1.035 * cos(a), 0.227, h, 0.176, 7, 'paint', [0, a, 0]);
  }
  railing(k, 1.115, 1.558, 0.284, 24, blue, gold);
  k.box(blue, 0, 0.088, 1.085, 0.841, 0.176, 0.404, null, 'paint', 0.051);
  k.box(snow, 0, 0.171, 1.105, 0.862, 0.049, 0.387, null, 'paint', 0.021);
  k.merge(group);
  const cap = new Kit();
  dome(cap);
  const turret = pivot(group, cap, 0, 1.982, 0);
  const glass = pivot(turret, telescope());
  const glint = halo(glass, 0, 0, 1.895, 0.879, 0x69dcff, 0.27);
  return (t, a) => {
    turret.rotation.y = 1.158 + 0.229 * sin(0.428 * t);
    glass.rotation.x = -0.599 - 0.099 * sin(t * 0.706) - 0.217 * a;
    glint.material.opacity = 0.14 + 0.36 * a + 0.077 * sin(3.14 * t);
  };
}

// NORTHLIGHT BEACON — spiral-painted masonry and a double Fresnel lantern.
function spiral(k) {
  const bottom = 0.241,
    top = 2.471,
    pitch = 0.976,
    segments = 48;
  const layers = [
    [0, 0.46, ivory],
    [0.46, 0.498, ruby],
    [0.498, 0.963, red],
    [0.963, 1, '#ff7154'],
  ];
  for (const [low, high, c] of layers) {
    const p = [],
      normals = [],
      indices = [];
    for (let row = -1; row < 3; row++) {
      for (let i = 0; i <= segments; i++) {
        const a = (TAU * i) / segments;
        const start = p.length / 3;
        for (const edge of [low, high]) {
          const y = T.MathUtils.clamp(bottom + (row + edge + i / segments) * pitch, bottom, top);
          const r = 0.756 - (y - bottom) * 0.148;
          p.push(r * sin(a), y, r * cos(a));
          normals.push(sin(a), 0.148, cos(a));
        }
        if (i) indices.push(start - 2, start, start - 1, start - 1, start, start + 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    g.setIndex(indices);
    k.shape(g, c);
  }
}
function lifeRing() {
  const k = new Kit();
  k.ring(honey, 0, 0, 0.013, 0.229, 0.013, null, 'paint', 24);
  k.ring(red, 0, 0, 0.053, 0.174, 0.056, null, 'paint', 28);
  const wrap = new T.TorusGeometry(0.174, 0.06, 9, 5, 0.527);
  for (let i = 0; i < 4; i++) k.shape(wrap, ivory, 0, 0, 0.053, 1, 1, 1, [0, 0, (PI * i) / 2 - 0.263]);
  k.box(brass, 0, 0.237, 0.01, 0.083, 0.075, 0.087, null, metal);
  return k;
}
function porthole() {
  const k = new Kit();
  disk(k, blue, 0, 0, 0, 0.144, 0.091);
  disk(k, amber, 0, 0, 0.05, 0.116, 0.033, light);
  k.ring(gold, 0, 0, 0.061, 0.128, 0.024, null, metal, 20);
  k.box(blue, 0, 0, 0.073, 0.223, 0.019, 0.017);
  k.box(blue, 0, 0, 0.074, 0.019, 0.223, 0.017);
  return k;
}
// Six nested shells, dimmed towards their far ends, give the beam a soft
// cross-section. No scene lights, render targets or fullscreen effects.
function rays() {
  const p = [],
    rgba = [],
    indices = [],
    n = 18;
  for (const sign of [-1, 1])
    for (let shell = 1; shell <= 6; shell++) {
      for (let i = 0; i <= 9; i++) {
        const u = i / 9,
          d = 0.237 + 2.529 * u,
          radius = ((0.194 + 0.432 * u) * shell) / 6;
        const alpha = (0.068 - 0.0063 * shell) * (1 - u) ** 1.57;
        for (let j = 0; j <= n; j++) {
          const a = (j * TAU) / n;
          p.push(radius * sin(a), radius * cos(a), sign * d);
          rgba.push(1, 0.633, 0.178, alpha);
          if (!i || !j) continue;
          const v = p.length / 3 - 1;
          indices.push(v - n - 2, v - n - 1, v, v - n - 2, v, v - 1);
        }
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  g.setIndex(indices);
  const m = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexColors: true,
  });
  m.forceSinglePass = true;
  return new T.Mesh(g, m);
}
function beacon(group) {
  const k = new Kit();
  band(k, navy, 0.113, 0.923, 0.226);
  band(k, blue, 0.213, 0.891, 0.112);
  band(k, brass, 0.258, 0.844, 0.057, metal);
  band(k, snow, 0.296, 0.812, 0.036);
  spiral(k);
  const gate = entry(blue),
    port = porthole();
  orbit(k, gate, 0, 0.763, 0.176, -0.147, 1.016);
  orbit(k, lifeRing(), 1.041, 0.712, 0.604, -0.147);
  orbit(k, lifeRing(), -1.747, 0.712, 0.604, -0.147);
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2;
    orbit(k, port, a + 0.697, 0.594, 1.371, -0.147);
    orbit(k, port, a - 0.304, 0.53, 1.792, -0.147, 0.887);
  }
  k.box(blue, 0, 0.115, 0.907, 0.808, 0.23, 0.416, null, 'paint', 0.066);
  k.box(snow, 0, 0.222, 0.901, 0.808, 0.066, 0.397, null, 'paint', 0.023);
  for (let j = 0; j < 18; j++) {
    const a = (j * TAU) / 18;
    if (j > 1 && j < 17) {
      const h = 0.122 + 0.101 * cos(j * 1.187) ** 2;
      k.ball(snow, 0.867 * sin(a), h, 0.867 * cos(a), 0.236, h, 0.216, 8, 'paint', [0, a, 0]);
    }
    if (j % 2 === 0) {
      const support = new Kit();
      support.beam(blue, [0, 2.033, 0.481], [0, 2.47, 0.794], 0.061, 0.082);
      support.box(brass, 0, 2.106, 0.521, 0.078, 0.09, 0.073, [0.639, 0, 0], metal);
      orbit(k, support, a, 0);
    }
  }
  band(k, blue, 2.104, 0.53, 0.089);
  band(k, gold, 2.064, 0.54, 0.049, metal);
  turn(k, blue, [
    [2.313, 0.452],
    [2.373, 0.551],
    [2.426, 0.684],
    [2.475, 0.801],
  ]);
  band(k, brass, 2.476, 0.829, 0.087, metal);
  band(k, navy, 2.535, 0.855, 0.096);
  band(k, snow, 2.59, 0.872, 0.055);
  railing(k, 0.807, 2.596, 0.276, 20, blue, gold);
  band(k, blue, 2.718, 0.514, 0.24);
  band(k, brass, 2.834, 0.497, 0.082, metal);
  band(k, navy, 2.877, 0.466, 0.043);
  for (let j = 0; j < 8; j++) {
    const a = ((j + 0.5) * PI) / 4;
    k.tube(blue, 0.445 * sin(a), 3.184, 0.445 * cos(a), 0.029, 0.035, 0.646, 9, null, metal);
    for (const y of [2.94, 3.421])
      k.tube(gold, 0.445 * sin(a), y, 0.445 * cos(a), 0.041, 0.047, 0.075, 8, null, metal);
  }
  band(k, gold, 3.483, 0.521, 0.077, metal);
  band(k, blue, 3.538, 0.583, 0.087);
  k.ring(brass, 0, 3.586, 0, 0.61, 0.031, front, metal, 36);
  turn(k, ruby, [
    [3.551, 0.517],
    [3.589, 0.631],
    [3.639, 0.607],
    [3.721, 0.452],
    [3.828, 0.313],
    [3.91, 0.148],
  ]);
  turn(k, snow, [
    [3.713, 0.484],
    [3.766, 0.467],
    [3.849, 0.338],
    [3.931, 0.153],
    [3.934, 0.084],
  ]);
  for (let j = 0; j < 14; j++) {
    const a = (j * TAU) / 14;
    k.ball(
      snow,
      0.429 * sin(a),
      3.744,
      0.429 * cos(a),
      0.124,
      0.045 + 0.043 * cos(j * 1.262) ** 2,
      0.076,
      7,
      'paint',
      [0, a, 0]
    );
  }
  band(k, gold, 3.941, 0.149, 0.054, metal);
  band(k, navy, 4.014, 0.044, 0.147, metal);
  k.star(gold, 0, 4.167, 0, 0.185);
  k.star(lemon, 0, 4.167, 0.036, 0.119, null, light);
  k.merge(group);

  const frame = new Kit();
  frame.tube(brass, 0, 0, 0, 0.111, 0.111, 0.583, 12, null, metal);
  for (const sign of [-1, 1]) {
    band(frame, gold, 0.217 * sign, 0.207, 0.049, metal, 20);
    frame.ring(brass, 0, 0, 0.198 * sign, 0.173, 0.021, null, metal, 24);
    frame.ring(gold, 0, 0, 0.204 * sign, 0.139, 0.013, null, metal, 24);
  }
  const rotor = pivot(group, frame, 0, 3.186, 0);
  const lens = new Kit();
  lens.ball(snow, 0, 0, 0, 0.213, 0.226, 0.212, 16, light);
  for (const sign of [-1, 1]) lens.ball(ivory, 0, 0, 0.187 * sign, 0.158, 0.158, 0.058, 14, light);
  const bulb = pivot(rotor, lens).children[0];
  bulb.material = finishes.glow.clone();
  bulb.material.userData.shared = false;
  const off = new T.Color('#4a6483'),
    on = new T.Color('#fff8ce').multiplyScalar(1.76);
  const beam = rays();
  rotor.add(beam);
  const glow = halo(group, 0, 3.186, 0.418, 1.96, 0xffbb54);
  const flash = halo(group, 0, 3.186, 0.481, 1.002, 0xffecae);
  return (t, a) => {
    const intensity = Math.sqrt(a);
    rotor.rotation.y = t * 0.829 + 0.677;
    bulb.material.color.copy(off).lerp(on, intensity);
    glow.visible = flash.visible = beam.visible = intensity > 0;
    beam.material.opacity = intensity;
    glow.material.opacity = 0.59 * intensity;
    flash.material.opacity = intensity * (0.59 + 0.37 * cos(rotor.rotation.y) ** 8);
  };
}

// Each station owns its window tint. A preview and a running game can
// therefore display the same destination at different stages of arrival.
const builders = [windmill, carousel, clockTower, falls, observatory, beacon];
export function landmark(index) {
  const group = new T.Group();
  const animate = builders[index](group);
  const ambient = index === 2 || index === 3 ? 0.69 : 0.38;
  const lamps = finishes.glow.clone();
  lamps.userData.shared = false;
  group.traverse((o) => {
    if (o.material === finishes.glow) o.material = lamps;
  });
  function update(t, arrival = 0) {
    const a = ease(arrival);
    lamps.color.setScalar(mix(ambient, 1.46, a));
    animate(t, a);
  }
  update(0, 0);
  return { group, update };
}
