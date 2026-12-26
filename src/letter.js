import * as T from 'three';
import { Kit, V } from './craft.js';
import { TAU, ease, mix } from './geometry.js';
import { glints } from './streamers.js';

const { sin, cos, PI } = Math;
const blue = '#164361',
  coral = '#e34333',
  gold = '#ffbe39',
  cream = '#fff3d1';
const face = [PI / 2, 0, 0];
const ramp = (t, a, b) => ease((t - a) / (b - a));
const beat = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));

function layer(kit, color, outline, z, depth = 0.004, bevel = 0) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  kit.shape(g, color, 0, 0, z);
}

function envelope() {
  const paper = new Kit();
  paper.box(blue, 0, 0, 0, 1, 0.602, 0.047, null, 'paint', 0.022);
  paper.box(cream, 0, 0, 0.01, 0.971, 0.567, 0.05, null, 'paint', 0.015);
  // Diagonal airmail bars do not cross the folds or the seal.
  for (let i = 0; i < 10; i++)
    for (const s of [-1, 1]) {
      const x = i * 0.09 - 0.443,
        y = s * 0.25;
      layer(
        paper,
        i % 2 ? blue : coral,
        [
          [x, y - 0.017],
          [x + 0.047, y - 0.017],
          [x + 0.07, y + 0.017],
          [x + 0.023, y + 0.017],
        ],
        0.036
      );
    }
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const x = 0.452 * s,
        y = i * 0.087 - 0.208;
      layer(
        paper,
        i % 2 ? coral : blue,
        [
          [x - 0.017, y],
          [x + 0.017, y + 0.021],
          [x + 0.017, y + 0.065],
          [x - 0.017, y + 0.044],
        ],
        0.036
      );
    }
  paper.box('#ffe7b5', 0, 0, 0.038, 0.844, 0.446, 0.008);
  layer(
    paper,
    cream,
    [
      [-0.41, -0.218],
      [0, 0.083],
      [0.41, -0.218],
    ],
    0.044
  );
  for (const side of [-1, 1])
    paper.rod('#ad6541', [side * 0.417, -0.219, 0.047], [0, 0.067, 0.047], 0.009, 6);
  layer(
    paper,
    '#9b593c',
    [
      [-0.43, 0.221],
      [0, -0.124],
      [0.43, 0.221],
    ],
    0.05
  );
  layer(
    paper,
    '#fff9e1',
    [
      [-0.42, 0.22],
      [0, -0.096],
      [0.42, 0.22],
    ],
    0.056,
    0.008,
    0.004
  );
  paper.tube('#8b2a2d', 0, -0.06, 0.078, 0.119, 0.125, 0.03, 24, face);
  paper.tube(coral, 0, -0.06, 0.098, 0.104, 0.117, 0.026, 24, face);
  paper.ring('#ff8143', 0, -0.06, 0.115, 0.086, 0.008, null, 'paint', 20);
  paper.star('#ffe88c', 0, -0.06, 0.116, 0.068);
  // A tiny stamp and three address lines on the reverse.
  paper.box(cream, 0, 0, -0.022, 0.956, 0.558, 0.016);
  paper.box(coral, -0.333, 0.137, -0.036, 0.163, 0.186, 0.012);
  paper.star(cream, -0.333, 0.137, -0.045, 0.063, [0, PI, 0], 'paint');
  for (let i = 0; i < 3; i++)
    paper.box(i === 2 ? coral : blue, 0.047, -0.001 - 0.071 * i, -0.035, 0.5 - 0.09 * i, 0.021, 0.01);
  const body = paper.group(false);
  body.name = 'The northern letter';
  return body;
}

// Each feather fans about the same shoulder. Its curved outer edge and
// turned-up foil lip catch different light as the wing folds back.
function feather(i) {
  const kit = new Kit();
  const len = [0.49, 0.413, 0.309][i],
    rise = [0.329, 0.124, -0.033][i];
  const contour = (trim) => {
    const upper = [],
      lower = [];
    for (let j = 0; j <= 12; j++) {
      const u = 0.008 + (0.984 * j) / 12;
      const r = (0.076 - trim) * Math.sin(PI * u) ** 0.58;
      const x = len * u,
        y = u * rise - 0.069 * sin(PI * u);
      upper.push([x, y + r]);
      lower.push([x, y - r]);
    }
    return upper.concat(lower.reverse());
  };
  layer(kit, '#aa521b', contour(0), -0.013, 0.026, 0.008);
  layer(kit, gold, contour(0.011), 0.019, 0.011, 0.005);
  layer(kit, '#fff0a1', contour(0.049), 0.039);
  const mesh = kit.group(false);
  mesh.name = 'Gilt feather';
  return mesh;
}

function wings(body) {
  const feathers = [0, 1, 2].map(feather);
  return [-1, 1].map((side) => {
    const mount = new T.Group(),
      pivot = new T.Group();
    mount.name = side < 0 ? 'Port wing' : 'Starboard wing';
    mount.position.set(side * 0.453, 0.016, -0.076);
    mount.scale.x = side;
    mount.add(pivot);
    body.add(mount);
    const fan = feathers.map((leaf, i) => {
      const f = side < 0 ? leaf : leaf.clone();
      f.position.set(-0.047, 0.024 - 0.021 * i, -0.016 * i);
      pivot.add(f);
      return f;
    });
    return { side, pivot, fan };
  });
}

// Coordinates relative to the train at rest. The first point is just in
// front of the windmill's rotating sun. Approach the badge from behind the
// cab, keeping Pip's face and cap in view.
const path = [
  [-0.45, 1.85, 2.267, -1.096],
  [-0.2, 1.785, 2.72, -0.535],
  [0.08, 1.5, 3.023, 0.33],
  [0.31, 0.985, 2.932, 1.02],
  [0.52, 0.28, 3.037, 1.52],
  [0.695, -0.445, 3.005, 1.61],
  [0.875, -1.26, 2.653, 1.3],
  [1.045, -1.873, 2.384, 0.97],
  [1.188, -2.014, 2.04, 0.81],
  [1.35, -1.977, 1.445, 1.03],
  [1.498, -1.681, 1.059, 1.096],
  [1.619, -1.246, 0.992, 0.907],
  [1.697, -1.056, 1.02, 0.724],
];
// Cubic Hermite interpolation uses velocities in world units per second so
// banking and the last braking arc stay smooth at the unevenly spaced keys.
const slopes = path.map((row, i) => {
  const lo = path[Math.max(0, i - 1)],
    hi = path[Math.min(path.length - 1, i + 1)];
  return row.map((_, j) => (i === path.length - 1 ? 0 : (hi[j] - lo[j]) / (hi[0] - lo[0])));
});
function follow(time, p) {
  if (time <= path[0][0]) return p.fromArray(path[0], 1);
  if (time >= path.at(-1)[0]) return p.fromArray(path.at(-1), 1);
  let i = 0;
  while (time > path[i + 1][0]) i++;
  const a = path[i],
    b = path[i + 1],
    dt = b[0] - a[0],
    u = (time - a[0]) / dt;
  for (let j = 1; j <= 3; j++) {
    p.setComponent(
      j - 1,
      mix(a[j], b[j], ease(u)) + dt * u * (1 - u) * ((1 - u) * slopes[i][j] - u * slopes[i + 1][j])
    );
  }
  return p;
}

export function letter() {
  const root = new T.Group(),
    body = envelope(),
    pair = wings(body),
    spark = glints(root, 36),
    p = V();
  root.name = 'A letter from the north';
  root.visible = false;
  root.add(body);

  function update(_t, game) {
    const arrival = game.phase === 'arrived';
    const age = arrival ? game.time : game.phase === 'cross' ? game.time - game.times.cross : -10;
    const still = game.motion === false;
    root.visible = game.index === 0 && age > -0.45 && age < 2.4 && (!still || arrival);
    if (!root.visible) return;
    root.position.x = game.endX;
    const t = still ? 1.95 : age;
    const release = ramp(t, -0.45, -0.09);
    const roll = ramp(t, 0.135, 0.935);
    const spin = beat(t, 0.172, 0.299, 0.448, 0.587) + 0.75 * beat(t, 0.597, 0.716, 0.794, 0.887);
    const bank = beat(t, 0.74, 0.992, 1.31, 1.61);
    const land = ramp(t, 1.32, 1.69);
    const fold = ramp(t, 1.28, 1.65);
    const takeoff = 1 - ramp(t, -0.44, -0.14);
    const down = beat(t, 1.6, 1.69, 1.72, 1.84);
    const drop = ramp(t, 2.02, 2.32);
    const size =
      (0.975 +
        0.088 * beat(t, -0.1, 0.085, 0.27, 0.59) -
        0.286 * ramp(t, 0.47, 1.04) -
        0.151 * land -
        0.06 * bank -
        0.133 * spin) *
      release *
      (1 - drop);
    const phase = TAU * (3.1 * (t + 0.42) - 0.141 * t * t);
    body.visible = size > 0.006;
    follow(t, body.position);
    body.position.y +=
      0.043 * sin(phase + 0.53) * release * (1 - land) + 0.018 * beat(t, 1.69, 1.76, 1.78, 1.91);
    body.position.x -= 0.042 * drop;
    body.position.y -= 0.012 * drop;
    body.position.z -= 0.056 * drop;
    body.scale.set(size * (1 + 0.061 * down), size * (1 - 0.094 * down), size);
    body.rotation.set(
      -0.068 + (0.122 * sin(phase * 0.5) + 0.228 * sin(TAU * roll)) * (1 - land),
      0.063 + (1 - land) * (0.297 + 0.144 * cos(4.8 * t) + 0.232 * bank),
      TAU * roll + (0.319 * cos(5.2 * t) + 0.38 * bank) * (1 - land) - 0.035 * land + 0.29 * drop,
      'YXZ'
    );
    for (const { side, pivot, fan } of pair) {
      const u = phase + 0.092 * side;
      pivot.visible = fold < 0.985;
      pivot.rotation.set(
        0.2 * cos(u),
        mix(0.24 + 0.19 * sin(u) + 0.405 * bank + 0.962 * spin, PI * 0.977, fold + takeoff),
        (0.415 * sin(u) - 0.04) * (1 - fold) + 0.17 * side * bank,
        'ZYX'
      );
      for (let i = 0; i < fan.length; i++) {
        fan[i].rotation.z = 0.156 * sin(u - 0.45 * i - 0.87) * (1 - fold) + (i - 1) * 0.24 * fold;
      }
    }
    spark.begin();
    if (!still) {
      for (let i = 1; i <= 11; i++) {
        const h = t - i * 0.038;
        const life = ramp(h, -0.443, -0.236) * (1 - ramp(h, 1.25, 1.61)) * (1 - i / 12);
        if (life <= 0) continue;
        follow(h, p);
        const drift = 31 * h;
        spark.put(
          p.x + 0.048 * sin(drift),
          p.y + 0.065 * sin(drift * 0.61),
          p.z,
          0.043 + 0.061 * life,
          h * 3,
          life,
          i % 4 === 0 ? 0.86 : 0
        );
      }
      const pulse = beat(t, 1.561, 1.693, 1.749, 1.985) + beat(t, 2.055, 2.196, 2.308, 2.4);
      if (pulse) {
        const burst = ramp(t, t < 2 ? 1.56 : 2.05, t < 2 ? 1.985 : 2.4);
        const { x, y, z } = body.position;
        for (let i = 0; i < 9; i++) {
          const a = (TAU * i) / 9;
          spark.put(
            x + 0.069 + cos(a) * (0.143 + 0.241 * burst),
            y + 0.018 + sin(a) * (0.065 + 0.109 * burst),
            z + 0.118,
            i % 3 === 0 ? 0.103 : 0.058,
            t + a,
            pulse * 0.92
          );
        }
        spark.put(x + 0.049, y + 0.004, z + 0.101, 0.147, t * 0.86, pulse * 0.78);
      }
    }
    spark.finish();
  }
  return { root, update };
}
