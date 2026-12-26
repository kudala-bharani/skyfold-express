import * as T from 'three';
import { Kit, V, randomSeed } from './craft.js';
import { clamp, ease, mix, TAU } from './geometry.js';

const PI = Math.PI;
const smooth = (a, b, x) => ease((x - a) / (b - a));

// Each station describes the upper and lower silhouettes and half-beam.
// Shape-preserving Hermite tangents keep the snout round and the waist narrow.
const hull = [
  [-5, 0.08, 0.08, 0],
  [-4.965, 0.193, -0.09, 0.228],
  [-4.79, 0.329, -0.343, 0.501],
  [-4.43, 0.494, -0.579, 0.708],
  [-3.66, 0.708, -0.836, 0.928],
  [-2.88, 0.921, -0.998, 1.043],
  [-2.14, 1.121, -1.095, 1.116],
  [-1.4, 1.156, -1.117, 1.119],
  [-0.54, 1.089, -1.034, 1.03],
  [0.32, 0.951, -0.883, 0.855],
  [1.08, 0.768, -0.685, 0.643],
  [1.79, 0.581, -0.469, 0.424],
  [2.38, 0.397, -0.271, 0.266],
  [2.99, 0.269, -0.14, 0.175],
  [3.35, 0.215, -0.088, 0.158],
  [3.61, 0.158, -0.022, 0.176],
  [3.92, 0.084, 0.084, 0],
];
function section(rows, x) {
  let i = 0;
  while (i + 2 < rows.length && x > rows[i + 1][0]) i++;
  const a = rows[i],
    b = rows[i + 1],
    l = rows[Math.max(0, i - 1)],
    r = rows[Math.min(i + 2, rows.length - 1)];
  const dx = b[0] - a[0],
    t = clamp((x - a[0]) / dx);
  const tangent = (p, q) => (p * q > 0 ? (2 * p * q) / (p + q) : 0);
  return a.slice(1).map((v, k) => {
    const j = k + 1,
      slope = (b[j] - v) / dx;
    const m = a === l ? slope : tangent((v - l[j]) / (a[0] - l[0]), slope);
    const n = b === r ? slope : tangent(slope, (r[j] - b[j]) / (r[0] - b[0]));
    return mix(v, b[j], ease(t)) + dx * t * (1 - t) * ((1 - t) * m - t * n);
  });
}

// One angular coordinate governs both the carved lower lip and the paint mask.
const hinge = -2.892;
function lip(x) {
  const s = clamp((x + 5) / (hinge + 5)),
    t = smooth(0.79, 1, s);
  return 1.58 + 0.352 * Math.sin(PI * s) + 0.146 * s - 0.024 * t;
}
function bib(x) {
  const round = smooth(hinge - 0.19, hinge + 0.1, x);
  const jaw = mix(lip(x), 1.721, round);
  return mix(jaw, 2.038 + 0.164 * smooth(-1, 2.6, x), smooth(hinge - 0.08, hinge + 0.79, x));
}
function pleat(x, a) {
  const w = smooth(-4.94, -4.38, x) * (1 - smooth(-2.1, 0.13, x)) * smooth(bib(x) + 0.018, bib(x) + 0.15, a);
  return w * Math.pow(0.5 + 0.5 * Math.cos(42 * (PI - a) * (1 + 0.06 * (x + 2.5)) + PI), 2);
}
function surface(x, theta, offset = 0, profile = section(hull, x)) {
  const [top, bottom, beam] = profile;
  const depth = offset - 0.011 * pleat(x, Math.abs(theta));
  return V(
    x,
    (top + bottom) / 2 + ((top - bottom) / 2 + depth) * Math.cos(theta),
    (beam + depth) * Math.sin(theta)
  );
}

// A single mirrored plate is painted in body coordinates. Its stars bend with
// the muscles. The two whales share only the immutable pixels, never GPU objects.
const width = 1024,
  height = 384;
let plate, trim;
function brush(rgb, width, height) {
  // Soft radial flecks, stitched gold threads and four-point navigational stars.
  function dab(u, v, rx, ry, color, opacity, diamond = false) {
    for (let y = Math.max(0, Math.floor(v - ry)); y < Math.min(height, v + ry); y++) {
      for (let x = Math.max(0, Math.floor(u - rx)); x < Math.min(width, u + rx); x++) {
        const dx = (x + 0.5 - u) / rx,
          dy = (y + 0.5 - v) / ry;
        const d = diamond ? Math.sqrt(Math.abs(dx)) + Math.sqrt(Math.abs(dy)) : dx * dx + dy * dy;
        const weight = opacity * (1 - smooth(diamond ? 0.84 : 0, 1, d));
        if (!weight) continue;
        const idx = (y * width + x) * 4;
        for (let k = 0; k < 3; k++) rgb[idx + k] = mix(rgb[idx + k], color[k], weight);
      }
    }
  }
  return dab;
}
function texture(pixels, w, h) {
  const map = new T.DataTexture(pixels, w, h);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}
const chart = [
  [
    [-4.12, 0.84, 3.7],
    [-3.68, 1.06, 6.4],
    [-3.33, 0.74, 3.7],
    [-2.91, 0.91, 3.1],
  ],
  [
    [-2.24, 1.16, 3.6],
    [-1.74, 0.81, 5.2],
    [-1.06, 1.12, 9.8],
    [-0.49, 0.91, 4.2],
    [0.04, 1.36, 5.1],
    [0.47, 1.11, 3.8],
    [0.28, 0.72, 3.6],
    [-0.49, 0.91, 4.2],
  ],
  [
    [0.98, 1.4, 4.1],
    [1.55, 0.99, 6.5],
    [2.02, 1.31, 3.6],
    [2.55, 1.1, 3.8],
  ],
];
function paint() {
  const rgb = new Uint8ClampedArray(width * height * 4),
    rnd = randomSeed(716);
  const pixX = (x) => ((x + 5) * width) / 9,
    pixY = (a) => (a * height) / PI;
  const colors = [
    [0, 91, 235, 213],
    [0.32, 40, 183, 188],
    [0.63, 19, 119, 159],
    [1, 20, 67, 121],
    [1.44, 22, 42, 91],
    [1.85, 23, 53, 98],
    [2.35, 18, 89, 127],
  ];
  for (let u = 0; u < width; u++) {
    const x = ((u + 0.5) * 9) / width - 5,
      edge = bib(x);
    const flow = 0.087 * Math.sin(2.15 * x) + 0.055 * Math.cos(4 * x);
    const ribbon = 0.33 + 0.19 * Math.sin(1.3 * x) + 0.08 * Math.sin(3.3 * x);
    for (let v = 0; v < height; v++) {
      const a = ((v + 0.5) * PI) / height,
        idx = (v * width + u) * 4;
      const grain = 5 * (rnd() - 0.5),
        t = a + flow * Math.sin(2 * a) + 0.02 * Math.sin(12 * a + 3 * x);
      let j = 0;
      while (j + 2 < colors.length && t > colors[j + 1][0]) j++;
      const lo = colors[j],
        hi = colors[j + 1],
        f = clamp((t - lo[0]) / (hi[0] - lo[0]));
      const sheen =
        32 / (1 + Math.pow(13 * (a - ribbon), 2)) + 10 / (1 + Math.pow(40 * (a - ribbon - 0.14), 2));
      const shadow = 55 * pleat(x, a) + 21 * (1 - smooth(edge, PI, a));
      const line = 21 * (1 - smooth(0, 0.08, Math.abs(a - edge + 0.08)));
      const cream = smooth(edge - 0.008, edge + 0.021, a);
      const ivory = 27 * (1 - smooth(0.01, 0.13, Math.abs(a - edge))) * (1 - smooth(hinge, hinge + 0.4, x));
      rgb[idx] = mix(mix(lo[1], hi[1], f) + 0.36 * sheen + line, 255 - shadow + ivory, cream) + grain;
      rgb[idx + 1] = mix(mix(lo[2], hi[2], f) + sheen + 1.7 * line, 227 - shadow + ivory, cream) + grain;
      rgb[idx + 2] =
        mix(mix(lo[3], hi[3], f) + 0.72 * sheen + 1.3 * line, 185 - 0.89 * shadow + ivory, cream) + grain;
      rgb[idx + 3] = 255;
    }
  }

  const dab = brush(rgb, width, height);
  const aqua = [129, 255, 240],
    ice = [235, 255, 252],
    sun = [255, 215, 133],
    white = [255, 252, 220];
  // Glazes stretch aft along the spine, breaking up the hard silhouette.
  for (let i = 0; i < 440; i++) {
    const x = -4.94 + 8.7 * rnd(),
      a = 0.13 + 1.5 * rnd();
    dab(pixX(x), pixY(a), 7 + 30 * rnd(), 1 + 3 * rnd(), aqua, 0.02 + 0.085 * rnd());
  }
  for (let i = 0; i < 560; i++) {
    const x = -4.79 + 8.4 * rnd(),
      a = rnd() * (x < -2.18 ? 1.2 : 1.84);
    const r = 0.68 + 2.3 * rnd() ** 3;
    dab(pixX(x), pixY(a), r, r * (1 + smooth(0.5, 3, x)), rnd() < 0.55 ? aqua : ice, 0.36 + 0.63 * rnd());
  }
  // A separate shoal of mother-of-pearl flecks just above the belly.
  for (let i = 0; i < 90; i++) {
    const x = -2.03 + 5.23 * rnd(),
      a = bib(x) - 0.09 - 0.32 * rnd() ** 2;
    dab(pixX(x), pixY(a), 1.5 + 5 * rnd(), 1.5 + 3.4 * rnd(), aqua, 0.25 + 0.62 * rnd());
  }
  function constellation(nodes) {
    let previous;
    for (const [x, a, size] of nodes) {
      const u = pixX(x),
        v = pixY(a);
      if (previous) {
        const [s, t] = previous,
          len = Math.hypot(u - s, v - t);
        for (let i = 0; i <= len; i++) dab(mix(s, u, i / len), mix(t, v, i / len), 1.27, 1.27, sun, 0.6);
      }
      previous = [u, v];
      dab(u, v, 2.2 * size, 2.2 * size, sun, 0.33);
      if (size > 4) {
        dab(u, v, 1.8 * size, 2.57 * size, sun, 1, true);
        dab(u, v, 1.08 * size, 1.7 * size, white, 1, true);
      }
      dab(u, v, size * 0.83, size * 0.83, white, 1);
    }
  }
  for (const nodes of chart) constellation(nodes);
  return new Uint8Array(rgb.buffer);
}

// Sweep closed section rings from pole to pole. Weld the two normals on the
// underside seam but retain UVs there. The pole triangles use one face each.
function loft(rows, steps, sample) {
  const pos = [],
    uv = [],
    colors = [],
    idx = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= steps; j++) {
      const k = pos.length / 3;
      const [p, c, u = 0, v = 0] = sample(i / rows, (j / steps - 0.5) * TAU);
      pos.push(p.x, p.y, p.z);
      if (c) colors.push(c.r, c.g, c.b);
      uv.push(u, v);
      if (i === rows || j === steps) continue;
      const next = k + steps + 1;
      if (i > 0) idx.push(k, k + 1, next);
      if (i + 1 < rows) idx.push(k + 1, next + 1, next);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (colors.length) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const n = geo.attributes.normal,
    avg = V(),
    tmp = V();
  for (let i = 0; i <= rows; i++) {
    const start = i * (steps + 1),
      stride = i === 0 || i === rows ? 1 : steps;
    avg.set(0, 0, 0);
    for (let j = 0; j <= steps; j += stride) avg.add(tmp.fromBufferAttribute(n, start + j));
    avg.normalize();
    for (let j = 0; j <= steps; j += stride) n.setXYZ(start + j, avg.x, avg.y, avg.z);
  }
  return geo;
}

const rings = 68,
  slices = 96;
function body() {
  const map = texture((plate ??= paint()), width, height);
  const mat = new T.MeshStandardMaterial({
    map,
    roughness: 0.64,
    emissiveMap: map,
    emissive: 0xfff2e0,
    emissiveIntensity: 0.41,
  });
  const g = loft(rings, slices, (s, a) => {
    const x = mix(-5, 3.92, (1 - Math.cos(PI * s)) / 2);
    return [surface(x, a), null, (x + 5) / 9, Math.abs(a) / PI];
  });
  return new T.Mesh(g, mat);
}

// Read a point from the deformed skin at a paint coordinate. Four indices and
// their weights are enough to carry each star through every roll of the spine.
function anchor(skin, x, theta, lift) {
  const u = (Math.acos(1 - 2 * clamp((x + 5) / 8.92)) * rings) / PI;
  const v = (theta / TAU + 0.5) * slices;
  const i = Math.min(rings - 1, Math.floor(u)),
    j = Math.min(slices - 1, Math.floor(v));
  const p = i * (slices + 1) + j,
    a = u - i,
    b = v - j;
  const ids = [p, p + 1, p + slices + 1, p + slices + 2];
  const weights = [(1 - a) * (1 - b), (1 - a) * b, a * (1 - b), a * b];
  const { position, normal } = skin.geometry.attributes;
  const point = V(),
    tmp = V();
  return {
    point,
    sample(matrix) {
      point.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        point.addScaledVector(tmp.fromBufferAttribute(position, ids[k]), weights[k]);
        if (lift) point.addScaledVector(tmp.fromBufferAttribute(normal, ids[k]), lift * weights[k]);
      }
      point.applyMatrix4(matrix);
    },
  };
}

const ocean = new T.Color('#143565'),
  laguna = new T.Color('#1198ab'),
  foam = new T.Color('#91efdf');
function dorsal() {
  // Low, swept hook rising out of the hump.
  return loft(13, 16, (s, a) => {
    const scale = Math.pow(1 - s, 0.62) * smooth(0, 0.14, s);
    const x = 1.39 + 0.61 * s - 0.17 * Math.sin(PI * s) + 0.54 * Math.cos(a) * scale;
    const p = V(x, 0.48 + 0.61 * s - 0.26 * (x - 1.39), -0.133 * Math.sin(a) * scale);
    const c = laguna
      .clone()
      .lerp(ocean, s * 0.62)
      .lerp(foam, smooth(0.85, 1, s));
    return [p, c];
  });
}

// Along each foil the blue side fades into foamy edges, with long fine
// brushstrokes and a tapering trail of nacre. The reverse is warm ivory.
const tw = 320,
  th = 192;
function nacre() {
  const rgba = new Uint8ClampedArray(tw * th * 4),
    rnd = randomSeed(187);
  for (let u = 0; u < tw; u++) {
    const s = u / tw;
    for (let v = 0; v < th; v++) {
      const a = (v / th - 0.5) * TAU,
        c = Math.cos(a),
        idx = (v * tw + u) * 4;
      const edge = smooth(0.71, 1, Math.abs(c));
      const tide = 0.55 * smooth(0.12, 0.88, s) + 0.42 * edge;
      const cream = Math.max(smooth(0.82, 0.985, -c), smooth(-0.07, 0.43, -a), smooth(0.9, 1, s));
      const stroke = Math.sin(a * 11 + 2 * s) + Math.sin(a * 20 - 4 * s);
      const luster = 4 * stroke + 32 / (1 + Math.pow((a - 1.69 - 0.31 * s) * 7, 2));
      rgba[idx] = mix(23 + 35 * tide + 0.55 * luster, 252, cream);
      rgba[idx + 1] = mix(55 + 163 * tide + luster, 226, cream);
      rgba[idx + 2] = mix(105 + 123 * tide + 0.95 * luster, 186, cream);
      rgba[idx + 3] = 255;
    }
  }
  const dab = brush(rgba, tw, th),
    mint = [123, 255, 239],
    gold = [255, 245, 187];
  for (let i = 0; i < 76; i++) {
    const s = 0.15 + 0.77 * rnd();
    dab(s * tw, th * (0.58 + 0.28 * rnd()), 4 + 23 * rnd(), 0.45 + 1.3 * rnd(), mint, 0.09 + 0.18 * rnd());
  }
  for (let i = 0; i < 42; i++) {
    const s = 0.21 + 0.64 * rnd(),
      y = 0.78 - 0.084 * s + 0.04 * Math.sin(6 * s) + 0.086 * (rnd() - 0.5);
    dab(s * tw, y * th, 1 + 4 * rnd(), 1 + 3 * rnd(), rnd() < 0.73 ? mint : gold, 0.45 + 0.55 * rnd());
  }
  return new Uint8Array(rgba.buffer);
}

const fan = [
  // Span, leading edge, trailing edge, half thickness.
  [0, 3.32, 4.015, 0.112],
  [0.14, 3.337, 4.227, 0.132],
  [0.45, 3.423, 4.33, 0.125],
  [0.87, 3.645, 4.419, 0.094],
  [1.25, 3.96, 4.562, 0.071],
  [1.58, 4.363, 4.736, 0.045],
  [1.78, 4.73, 4.896, 0.025],
  [1.87, 5, 5, 0],
];
function flukes() {
  return loft(64, 22, (s, a) => {
    const z = -1.87 * Math.cos(PI * s),
      w = Math.abs(z) / 1.87;
    const [front, back, h] = section(fan, Math.abs(z));
    const side = (1 + Math.cos(a)) / 2;
    const scallop = 0.027 * Math.sin(z * 27) * Math.sin(PI * w) * side ** 3;
    const x = mix(front, back, side) + scallop;
    const y =
      0.069 +
      0.16 * w ** 4 +
      (0.075 * Math.sin(PI * side) - 0.048 * side) * (1 - smooth(0.86, 1, w)) +
      Math.sin(a) * h * (1.22 - 0.6 * side);
    return [V(x, y, z), null, w, (a + PI) / TAU];
  });
}

const blade = [
  [0, 0, 0],
  [0.1, 0.221, 0.119],
  [0.26, 0.395, 0.15],
  [0.46, 0.43, 0.122],
  [0.71, 0.332, 0.089],
  [0.88, 0.225, 0.049],
  [0.972, 0.106, 0.022],
  [1, 0, 0],
];
function pectoral() {
  // The flipper has a rounded leading edge with tubercles and a thin trailing
  // edge. The chord twists aft as it narrows, like a hydrofoil.
  return loft(44, 22, (t, a) => {
    const s = (1 - Math.cos(PI * t)) / 2;
    const [breadth, h] = section(blade, s);
    const tubercle = 0.079 * Math.max(0, Math.sin(17 * PI * s)) ** 2 * Math.sin(PI * s);
    const center = V(1.14 * s + 1.73 * s * s, -2.05 * s + 0.63 * s * s, 2.47 * s - 0.65 * s * s);
    const chord = V(0.87, 0.44 + 0.59 * s, -0.19 - 0.2 * s).normalize();
    const normal = V(1.14 + 3.46 * s, -2.05 + 1.26 * s, 2.47 - 1.3 * s)
      .cross(chord)
      .normalize();
    const f = Math.cos(a);
    center.addScaledVector(chord, breadth * f - tubercle * Math.max(0, -f) ** 3);
    center.addScaledVector(normal, h * Math.sin(a) * (1 - 0.29 * f));
    return [center, null, s, (a + PI) / TAU];
  });
}

function face(group) {
  const face = new Kit(),
    eyes = [];
  const stroke = (points, radius, color, steps = 12) => {
    const path = new T.CatmullRomCurve3(points);
    face.shape(new T.TubeGeometry(path, steps, radius, 7), color);
  };
  const jaw = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 30; i++) {
      const x = mix(-5, hinge, (i / 30) ** 2);
      const point = surface(x, sign * lip(x), (0.006 * i) / 30);
      if (sign < 0) jaw.unshift(point);
      else if (i) jaw.push(point);
    }
    face.ball('#0c1c39', ...(sign < 0 ? jaw[0] : jaw.at(-1)).toArray(), 0.032, 0.03, 0.03, 8);
    // Knobs on a humpback's rostrum. The larger row follows the upper lip.
    for (let i = 0; i < 8; i++) {
      const x = -4.865 + 0.23 * i;
      const p = surface(x, sign * (lip(x) - 0.205 - 0.035 * Math.sin(i * 4)), -0.009);
      const r = 0.04 + 0.014 * Math.cos(i * 2.6);
      face.ball(i % 3 ? '#298d9d' : '#62cabd', p.x, p.y, p.z, r * 1.4, r, r, 7);
    }
    for (let i = 0; i < 4; i++) {
      const p = surface(-4.67 + 0.35 * i, sign * 0.41, -0.01);
      face.ball('#67d8c1', p.x, p.y, p.z, 0.068, 0.047, 0.049, 7);
    }
    const vent = surface(-2.36, sign * 0.067);
    face.ball('#164869', vent.x, vent.y, vent.z, 0.106, 0.019, 0.037, 9, 'paint', [0, 0.27 * sign, 0.19]);

    const socket = surface(-2.575, sign * 1.548, 0.006);
    const eye = new Kit();
    eye.ball('#0d1d42', 0, 0, 0, 0.192, 0.174, 0.076, 15);
    eye.ball('#ffc572', -0.012, 0.002, 0.034, 0.151, 0.144, 0.077, 15);
    eye.ball('#080f24', -0.024, 0.009, 0.061, 0.126, 0.126, 0.086, 15);
    eye.ball('#fffde5', -0.068, 0.061, 0.133, 0.048, 0.046, 0.021, 9, 'glow');
    eye.ball('#aef7ff', 0.036, -0.031, 0.134, 0.019, 0.018, 0.012, 7, 'glow');
    const pupil = eye.group(false);
    // As the iris disappears, the relaxed lid becomes a small smiling arc.
    const curve = new T.CatmullRomCurve3([
      V(-0.185, -0.034, 0.022),
      V(-0.097, 0.021, 0.04),
      V(0, 0.041, 0.046),
      V(0.107, 0.026, 0.034),
      V(0.18, -0.018, 0.022),
    ]);
    const lid = new Kit().shape(new T.TubeGeometry(curve, 14, 0.024, 7), '#0c1c39').group(false);
    pupil.name = sign > 0 ? 'Near eye' : 'Far eye';
    lid.name = sign > 0 ? 'Near lid' : 'Far lid';
    for (const part of [pupil, lid]) {
      part.position.copy(socket);
      part.rotation.y = -0.13 * sign;
      part.scale.z = sign;
      group.add(part);
    }
    eyes.push({ pupil, lid });
    const brow = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      brow.push(
        surface(socket.x - 0.148 + 0.276 * t, sign * (1.354 - 0.034 * Math.sin(PI * t) + 0.02 * t), 0.005)
      );
    }
    stroke(brow, 0.013, '#407e9c', 8);
  }
  stroke(jaw, 0.025, '#0c1c39', 68);
  face.merge(group, false);
  return eyes;
}

// Integrate pitch along a backbone of fixed length. Each cross section rides
// the tangent at its own station, including the dorsal and both tail lobes.
// Angles, positions and normals all come from rest space, so seeking is exact.
function swimmer(parts) {
  const start = -1.27,
    count = 76,
    step = (4.24 - start) / count;
  const spine = new Float32Array((count + 1) * 6);
  const skins = parts.map(({ geometry }) => {
    const { position, normal } = geometry.attributes;
    const p = position.array.slice(),
      n = normal.array.slice(),
      joints = new Float32Array(position.count);
    position.setUsage(T.DynamicDrawUsage);
    normal.setUsage(T.DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 2.4;
    for (let k = 0; k < joints.length; k++) joints[k] = clamp((p[k * 3] - start) / step, 0, count);
    return { p, n, joints, position, normal };
  });
  return (phase, stroke) => {
    let x = start,
      y = 0,
      lastC = 1,
      lastS = 0;
    for (let j = 0; j <= count; j++) {
      const s = j / count,
        i = j * 6;
      const pitch = (0.64 * s * s + 0.045 * s) * Math.sin(phase - 3.9 * s) * stroke;
      const roll = (0.475 + 0.121 * Math.cos(phase - 2.6)) * smooth(0.52, 1, s);
      const c = Math.cos(pitch),
        b = Math.sin(pitch);
      if (j) {
        x += (lastC + c) * step * 0.5;
        y += (lastS + b) * step * 0.5;
      }
      spine[i] = x;
      spine[i + 1] = y;
      spine[i + 2] = lastC = c;
      spine[i + 3] = lastS = b;
      spine[i + 4] = Math.cos(roll);
      spine[i + 5] = Math.sin(roll);
    }
    for (const { p, n, joints, position, normal } of skins) {
      const dst = position.array,
        norm = normal.array;
      for (let k = 0; k < joints.length; k++) {
        const j = joints[k];
        if (!j) continue;
        const base = Math.min(count - 1, Math.floor(j)),
          i = base * 6,
          t = j - base,
          d = 3 * k;
        const c = mix(spine[i + 2], spine[i + 8], t),
          b = mix(spine[i + 3], spine[i + 9], t);
        const r = mix(spine[i + 4], spine[i + 10], t),
          f = mix(spine[i + 5], spine[i + 11], t);
        const dx = p[d] - start - j * step,
          dy = p[d + 1] * r - p[d + 2] * f,
          ny = n[d + 1] * r - n[d + 2] * f;
        dst[d] = mix(spine[i], spine[i + 6], t) + c * dx - b * dy;
        dst[d + 1] = mix(spine[i + 1], spine[i + 7], t) + b * dx + c * dy;
        dst[d + 2] = p[d + 1] * f + p[d + 2] * r;
        norm[d] = c * n[d] - b * ny;
        norm[d + 1] = b * n[d] + c * ny;
        norm[d + 2] = f * n[d + 1] + r * n[d + 2];
      }
      position.needsUpdate = normal.needsUpdate = true;
    }
  };
}

// Local -X points forward, +Y up. The public root is owned by the flight path.
export function createWhale() {
  const group = new T.Group(),
    float = new T.Group();
  group.add(float);
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, emissive: 0x07152c });
  const map = texture((trim ??= nacre()), tw, th);
  const enamel = new T.MeshStandardMaterial({
    map,
    roughness: 0.67,
    emissiveMap: map,
    emissive: 0xfff2e0,
    emissiveIntensity: 0.33,
  });
  const parts = [body(), new T.Mesh(dorsal(), paint), new T.Mesh(flukes(), enamel)];
  parts[0].name = 'Skin';
  parts[2].name = 'Flukes';
  float.add(...parts);
  const wave = swimmer(parts);
  const wing = pectoral(),
    fins = [];
  for (const side of [-1, 1]) {
    const fin = new T.Mesh(wing, enamel);
    fin.position.set(-1.855, -0.221, side * 0.855);
    fin.scale.z = side;
    float.add(fin);
    fins.push(fin);
  }
  const eyes = face(float);
  const pins = [],
    tips = [V(), V()];
  const fluke = parts[2].geometry.attributes.position;
  function pin(x, theta, lift = 0) {
    const socket = anchor(parts[0], x, theta, lift);
    pins.push(socket);
    return socket.point;
  }
  const stars = chart
    .flat()
    .filter(([, , r]) => r >= 5)
    .map(([x, a, r]) => ({
      point: pin(x, a, 0.024),
      size: r,
    }));
  function update(t, { blink = 0, light = 0, glide = 0, bank = 0, stroke = 1 } = {}) {
    const phase = 1.19 * t;
    float.position.y = 0.118 * Math.sin(0.79 * phase + 0.15);
    float.rotation.set(
      0.067 * Math.sin(0.61 * phase),
      0.034 * Math.sin(0.83 * phase),
      0.039 * Math.cos(phase + 0.21)
    );
    wave(phase, stroke);
    for (const fin of fins) {
      const side = fin.scale.z,
        beat = phase - 0.34 + 0.43 * side;
      const sweep = glide * (side < 0 ? 1 : 0.43);
      fin.rotation.set(
        side * (0.076 + 0.257 * Math.sin(beat) - 0.62 * sweep) - bank,
        side * 0.096 * Math.cos(beat),
        0.114 * Math.cos(beat - 0.75) + 0.11 * sweep
      );
    }
    const close = Math.max(blink, Math.exp(-((Math.sin(0.374 * t + 1.24) / 0.05) ** 2)));
    const closed = smooth(0.07, 0.805, close);
    for (const { pupil, lid } of eyes) {
      pupil.scale.y = Math.max(0.001, 1 - closed);
      pupil.visible = closed < 0.995;
      lid.scale.y = Math.max(0.001, closed);
      lid.visible = closed > 0.02;
    }
    parts[0].material.emissiveIntensity = 0.41 + 0.26 * light;
    enamel.emissiveIntensity = 0.33 + 0.22 * light;
    float.updateMatrix();
    tips[0].fromBufferAttribute(fluke, 0).applyMatrix4(float.matrix);
    tips[1].fromBufferAttribute(fluke, fluke.count - 1).applyMatrix4(float.matrix);
    for (const socket of pins) socket.sample(float.matrix);
  }
  update(0);
  return { group, update, pin, tips, stars };
}
