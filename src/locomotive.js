import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { animatePip, ride } from './pip.js';
import { postmarks, starChart } from './livery.js';

// No. 01, the first air-mail engine. Local +X is forward, +Z is the conductor's
// side. The axle centres lie directly above the rails at z = +/- .43.
const PI = Math.PI,
  TAU = 2 * PI,
  HALF = PI / 2;
const Y = new THREE.Vector3(0, 1, 0);
const AX = [0, 0, -HALF],
  AZ = [HALF, 0, 0],
  FRONT = [0, HALF, 0];
const vec = (a) => new THREE.Vector3(...a);
const ZERO = [0, 0, 0],
  UNIT = [1, 1, 1];
const DRIVER = 0.346,
  PILOT = 0.231,
  THROW = 0.185;
const axles = [-1.29, -0.52, 0.25];
const sides = [1, -1];
const paint = (color, finish = 'lacquer') => ({ color: new THREE.Color(color), finish });

const scarlet = paint(0xd73828),
  vermilion = paint(0xee4930),
  wine = paint(0x831e27);
const claret = paint(0x5a1927),
  darkRed = paint(0xa52625);
const sea = paint(0x11455a),
  deepSea = paint(0x113545),
  navy = paint(0x10263a);
const ink = paint(0x0e1b25, 'iron'),
  iron = paint(0x283744, 'iron'),
  graphite = paint(0x455261, 'iron');
const brass = paint(0xf0b24a, 'metal'),
  gold = paint(0xffda73, 'metal'),
  bronze = paint(0xad5d2e, 'metal');
const copper = paint(0xd77a3e, 'metal'),
  silver = paint(0xc0c7c6, 'metal'),
  pewter = paint(0x82929b, 'metal');
const bone = paint(0xffe4a7);
const grain = paint(0x74311f, 'matte'),
  cedar = paint(0xad542e, 'matte'),
  honey = paint(0xe39243, 'matte');
const pane = paint(0x24546a, 'glass'),
  glint = paint(0x79b8c6, 'glass');
const light = paint(0xffe699, 'bulb'),
  halo = paint(0xffad2e, 'amber');
const engineBlack = paint(0x13171d, 'matte');
const apricot = paint(0xf36d29, 'matte'),
  ginger = paint(0xe55522, 'matte');
const caramel = paint(0xa4351b, 'matte'),
  toast = paint(0x77271d, 'matte');
const custard = paint(0xffedc3, 'matte'),
  whiteFur = paint(0xfff3d7, 'matte');
const pawFur = paint(0x54272a, 'matte'),
  cinnamon = paint(0x713632, 'matte');
const dot = paint(0x241729, 'glass'),
  coffee = paint(0x351c24, 'matte');
const blush = paint(0xfc8461, 'matte'),
  pads = paint(0xf38e75, 'matte');
const uniform = paint(0x174780, 'matte'),
  capBlue = paint(0x2258a4, 'matte');
const scarf = paint(0xea2830, 'matte'),
  scarfEdge = paint(0xffac4d, 'matte');
const sparkle = paint(0xffffff, 'catch');

// The Night Mail uses the same castings, with an alternate enamel for
// selected parts. Fur, wood, running gear and lamp lenses retain their colour.
const galaPigments = new Map(
  [
    [scarlet, 0x652b77],
    [vermilion, 0xfac05c],
    [darkRed, 0x421951],
    [wine, 0x371b4d],
    [claret, 0x21152f],
    [sea, 0x273571],
    [deepSea, 0x191e4e],
    [navy, 0x1c163d],
    [pane, 0x345687],
    [brass, 0xffc352],
    [gold, 0xffe69c],
    [bronze, 0xc4752d],
    [copper, 0xe89544],
    [capBlue, 0x4f368d],
    [uniform, 0x31285d],
  ].map(([p, rgb]) => [p, new THREE.Color(rgb)])
);

// Store just the changed RGB ranges. Exchanging their float values leaves
// every mesh and GPU buffer in place, and restores the originals bit for bit.
function swapLivery(patches) {
  for (const { color, spans, spare } of patches) {
    const rgb = color.array;
    let k = 0;
    for (const [start, end] of spans)
      for (let i = start; i < end; ++i) {
        const prev = rgb[i];
        rgb[i] = spare[k];
        spare[k++] = prev;
      }
    color.needsUpdate = true;
  }
}

function sub(parent, name, xyz = ZERO) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(...xyz);
  parent.add(g);
  return g;
}

// Geometry is baked in the moving part's own space. Hundreds of individual
// fasteners, painted pinstripes, and trim pieces share a few draw calls.
function foundry() {
  const bins = new Map(),
    geometries = new Map();
  const v = new THREE.Vector3(),
    n = new THREE.Vector3();
  const m = new THREE.Matrix4(),
    nm = new THREE.Matrix3(),
    q = new THREE.Quaternion();
  const get = (key, make) => {
    if (!geometries.has(key)) geometries.set(key, make());
    return geometries.get(key);
  };
  function put(parent, p, g, at = ZERO, rot = ZERO, scale = UNIT, tint = null) {
    if (!bins.has(parent)) bins.set(parent, new Map());
    const types = bins.get(parent);
    if (!types.has(p.finish)) types.set(p.finish, { xyz: [], norm: [], rgb: [], uv: [], idx: [] });
    const out = types.get(p.finish);
    const { position, normal, uv } = g.attributes;
    const start = out.xyz.length / 3;
    const other = !tint && galaPigments.get(p);
    if (other) {
      const { spans } = (out.gala ??= { spans: [], rgb: [] });
      const end = (start + position.count) * 3;
      if (spans.at(-1)?.[1] === start * 3) spans.at(-1)[1] = end;
      else spans.push([start * 3, end]);
    }
    if (rot.isQuaternion) q.copy(rot);
    else q.setFromEuler(new THREE.Euler(...rot));
    m.compose(vec(at), q, vec(scale));
    nm.getNormalMatrix(m);
    for (let i = 0; i < position.count; ++i) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      n.fromBufferAttribute(normal, i).applyNormalMatrix(nm);
      const c = tint ? tint(i, v, n) : p.color;
      // A little baked sky bounce on convex edges and a warmer underside.
      const t = p.finish === 'bulb' || p.finish === 'catch' ? 1 : 0.946 + 0.084 * n.y;
      out.xyz.push(v.x, v.y, v.z);
      out.norm.push(n.x, n.y, n.z);
      out.rgb.push(c.r * t, c.g * t, c.b * t * (0.99 + 0.018 * n.y));
      if (other) out.gala.rgb.push(other.r * t, other.g * t, other.b * t * (0.99 + 0.018 * n.y));
      if (uv) out.uv.push(uv.getX(i), uv.getY(i));
      else out.uv.push(v.x + v.z, v.y);
    }
    const index = g.index;
    if (index) for (const i of index.array) out.idx.push(start + i);
    else for (let i = 0; i < position.count; ++i) out.idx.push(start + i);
  }
  function box(b, p, pos, dims, r = 0, rot = ZERO) {
    if (r > 0) {
      const geom = get(
        'b' + dims + '/' + r,
        () => new RoundedBoxGeometry(...dims, 1, Math.min(r, 0.495 * Math.min(...dims)))
      );
      put(b, p, geom, pos, rot);
    } else
      put(
        b,
        p,
        get('cube', () => new THREE.BoxGeometry()),
        pos,
        rot,
        dims
      );
  }
  function oval(b, p, pos, radii, seg = 12, rot = ZERO) {
    const geom = get('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.64))));
    put(b, p, geom, pos, rot, radii);
  }
  function cyl(b, p, pos, r, len, rot = ZERO, seg = 20, rTop = r) {
    const ratio = rTop / r;
    const body = get('c' + seg + '/' + ratio, () => new THREE.CylinderGeometry(ratio, 1, 1, seg));
    put(b, p, body, pos, rot, [r, len, r]);
  }
  function rim(b, p, pos, r, tube, rot = ZERO, seg = 26, cross = 6) {
    const g = get('r' + [r, tube, seg, cross], () => new THREE.TorusGeometry(r, tube, cross, seg));
    put(b, p, g, pos, rot);
  }
  function turn(b, p, pos, profile, rot = ZERO, seg = 26, scale = UNIT) {
    const g = get(
      't' + seg + '/' + profile,
      () =>
        new THREE.LatheGeometry(
          profile.map(([r, y]) => new THREE.Vector2(r, y)),
          seg
        )
    );
    put(b, p, g, pos, rot, scale);
  }
  function line(b, p, a, end, r = 0.01, seg = 8, tip = r) {
    const diff = vec(end).sub(vec(a));
    cyl(
      b,
      p,
      vec(a).lerp(vec(end), 0.5).toArray(),
      r,
      diff.length(),
      new THREE.Quaternion().setFromUnitVectors(Y, diff.normalize()),
      seg,
      tip
    );
  }
  function pipe(b, p, points, r = 0.01, segments = 12, seg = 6) {
    const curve = new THREE.CatmullRomCurve3(points.map(vec));
    put(b, p, new THREE.TubeGeometry(curve, segments, r, seg, false));
  }
  function plaque(b, p, pos, shape, thick = 0, bevel = 0, rot = ZERO, scale = UNIT) {
    const s =
      shape.isShape || shape instanceof THREE.Shape
        ? shape
        : new THREE.Shape(shape.map((a) => new THREE.Vector2(...a)));
    const g = thick
      ? new THREE.ExtrudeGeometry(s, {
          depth: thick,
          steps: 1,
          curveSegments: 4,
          bevelEnabled: bevel > 0,
          bevelSize: bevel,
          bevelThickness: bevel,
          bevelSegments: 1,
        })
      : new THREE.ShapeGeometry(s, 5);
    put(b, p, g, pos, rot, scale);
  }
  function finish() {
    // A tiny deterministic roughness texture breaks up the enamel reflections.
    const texels = new Uint8Array(64 * 64 * 4);
    let seed = 7931;
    for (let i = 0; i < texels.length; i += 4) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      texels[i] = texels[i + 1] = texels[i + 2] = 205 + (seed >>> 27);
      texels[i + 3] = 255;
    }
    const grainTex = new THREE.DataTexture(texels, 64, 64);
    grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
    grainTex.repeat.set(3, 3);
    grainTex.generateMipmaps = true;
    grainTex.minFilter = THREE.LinearMipmapLinearFilter;
    grainTex.magFilter = THREE.LinearFilter;
    grainTex.needsUpdate = true;
    const stock = {},
      patches = [];
    function material(name) {
      if (stock[name]) return stock[name];
      const opts = {
        lacquer: { metalness: 0.23, roughness: 0.38, roughnessMap: grainTex },
        matte: { metalness: 0.01, roughness: 0.79 },
        iron: { metalness: 0.41, roughness: 0.45 },
        metal: { metalness: 0.58, roughness: 0.305 },
        glass: { metalness: 0.04, roughness: 0.18 },
        bulb: { emissive: 0xffe5a4, emissiveIntensity: 3.8, roughness: 0.3 },
        amber: { emissive: 0xff7e16, emissiveIntensity: 1.35, roughness: 0.4 },
        catch: { emissive: 0xfff8ec, emissiveIntensity: 1.08, roughness: 0.3 },
      }[name];
      stock[name] = new THREE.MeshStandardMaterial({
        name: 'Express · ' + name,
        vertexColors: true,
        ...opts,
      });
      return stock[name];
    }
    for (const [parent, types] of bins)
      for (const [kind, b] of types) {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(b.xyz, 3));
        geom.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
        geom.setAttribute('color', new THREE.Float32BufferAttribute(b.rgb, 3));
        if (b.gala)
          patches.push({
            color: geom.attributes.color,
            spans: b.gala.spans,
            spare: new Float32Array(b.gala.rgb),
          });
        geom.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        geom.setIndex(b.idx);
        geom.computeBoundingSphere();
        const mesh = new THREE.Mesh(geom, material(kind));
        mesh.name = parent.name + ' · ' + kind;
        mesh.receiveShadow = !['bulb', 'catch', 'amber'].includes(kind);
        mesh.castShadow = mesh.receiveShadow;
        parent.add(mesh);
      }
    bins.clear();
    geometries.clear();
    return patches;
  }
  return { put, box, oval, cyl, rim, turn, line, pipe, plaque, finish };
}

// Closed rounded rectangle in the XY plane, used both as an embossing and a cutout.
function cartouche(w, h, top, bottom = top, yy = 0, hole = false) {
  const s = hole ? new THREE.Path() : new THREE.Shape();
  const l = -w / 2,
    r = w / 2,
    d = yy - h / 2,
    u = yy + h / 2;
  s.moveTo(l + bottom, d);
  s.lineTo(r - bottom, d);
  s.quadraticCurveTo(r, d, r, d + bottom);
  s.lineTo(r, u - top);
  s.quadraticCurveTo(r, u, r - top, u);
  s.lineTo(l + top, u);
  s.quadraticCurveTo(l, u, l, u - top);
  s.lineTo(l, d + bottom);
  s.quadraticCurveTo(l, d, l + bottom, d);
  s.closePath();
  return s;
}

function star(r, n = 5) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (i * PI) / n,
      d = r * (i % 2 ? 0.46 : 1);
    return [-Math.sin(a) * d, Math.cos(a) * d];
  });
}

function wheelset(f, parent, x, r, pilot = false) {
  const { box, turn, cyl, plaque, line } = f;
  const wheel = sub(parent, pilot ? 'Pilot axle' : 'Driver axle', [x, r, 0]);
  const seg = pilot ? 26 : 36,
    spokes = pilot ? 8 : 10;
  cyl(wheel, iron, ZERO, 0.049, 0.92, AZ, 12);
  for (const s of sides) {
    const axis = [s * HALF, 0, 0];
    const at = [0, 0, s * 0.43];
    const plane = s > 0 ? ZERO : [0, PI, 0];
    // A stepped steel rim around an open cast-iron centre. Outside radius
    // equals the height of the axle, so the tread rolls tangent to y = 0.
    turn(
      wheel,
      ink,
      at,
      [
        [r - 0.029, -0.052],
        [r - 0.005, -0.052],
        [r, -0.045],
        [r, 0.037],
        [r - 0.009, 0.05],
        [r - 0.035, 0.05],
        [r - 0.035, -0.052],
      ],
      axis,
      seg
    );
    turn(
      wheel,
      pewter,
      at,
      [
        [r - 0.006, 0.044],
        [r - 0.012, 0.051],
        [r - 0.022, 0.051],
      ],
      axis,
      seg
    );
    turn(
      wheel,
      darkRed,
      at,
      [
        [r - 0.061, -0.038],
        [r - 0.026, -0.038],
        [r - 0.026, 0.042],
        [r - 0.032, 0.047],
        [r - 0.059, 0.047],
        [r - 0.067, 0.038],
        [r - 0.067, -0.038],
      ],
      axis,
      seg
    );
    turn(
      wheel,
      gold,
      at,
      [
        [r - 0.036, 0.048],
        [r - 0.045, 0.048],
      ],
      axis,
      seg
    );
    const phase = s > 0 ? 0 : HALF;
    const length = r - 0.089;
    for (let i = 0; i < spokes; ++i) {
      const a = (i * TAU) / spokes + phase,
        c = Math.cos(a),
        v = Math.sin(a);
      box(
        wheel,
        scarlet,
        [c * (length / 2 + 0.044), v * (length / 2 + 0.044), s * 0.441],
        [length, pilot ? 0.026 : 0.036, 0.048],
        0,
        [0, 0, a]
      );
      box(
        wheel,
        vermilion,
        [c * (length / 2 + 0.044), v * (length / 2 + 0.044), s * 0.466],
        [length, 0.013, 0.006],
        0,
        [0, 0, a]
      );
      if (!pilot) cyl(wheel, bronze, [c * (r - 0.052), v * (r - 0.052), s * 0.48], 0.009, 0.009, axis, 6);
    }
    cyl(wheel, wine, [0, 0, 0.45 * s], pilot ? 0.062 : 0.082, 0.083, axis, 16);
    cyl(wheel, brass, [0, 0, 0.497 * s], pilot ? 0.046 : 0.064, 0.022, axis, 16);
    cyl(wheel, iron, [0, 0, 0.513 * s], pilot ? 0.032 : 0.043, 0.019, axis, 8);
    cyl(wheel, silver, [0, 0, 0.525 * s], 0.018, 0.009, axis, 6);
    if (pilot) continue;
    const cx = Math.cos(phase),
      cy = Math.sin(phase);
    // Counterweight opposite the crank throw.
    const counter = [];
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.174;
      counter.push([-0.293 * Math.cos(a), 0.293 * Math.sin(a)]);
    }
    counter.push([-0.183, 0.101], [-0.183, -0.101]);
    const face = [0, plane[1], phase + (s < 0 ? PI : 0), 'ZXY'];
    plaque(wheel, darkRed, [0, 0, s * 0.47], counter, 0.014, 0, face);
    for (const k of [-1, 1])
      cyl(
        wheel,
        bronze,
        [-0.219 * cx - k * 0.065 * cy, -0.219 * cy + k * 0.065 * cx, s * 0.49],
        0.012,
        0.018,
        axis,
        6
      );
    line(wheel, scarlet, [0, 0, 0.446 * s], [THROW * cx, THROW * cy, 0.446 * s], 0.053, 8, 0.04);
    cyl(wheel, bronze, [THROW * cx, THROW * cy, 0.496 * s], 0.049, 0.095, axis, 10);
  }
  return wheel;
}

function chassis(f, frame) {
  const { box, cyl, turn, line, pipe, oval } = f;
  // Inner girders and dark recesses between the spokes.
  box(frame, engineBlack, [-0.245, 0.521, 0], [2.822, 0.242, 0.655], 0.054);
  box(frame, iron, [-0.037, 0.64, 0], [3.246, 0.095, 0.771], 0.022);
  box(frame, navy, [-1.12, 0.466, 0], [0.89, 0.254, 0.686], 0.029);
  for (const s of sides) {
    box(frame, claret, [-0.4, 0.393, s * 0.342], [2.54, 0.094, 0.032]);
    // Spring packs occupy the gaps between the wheels. They remain fixed
    // to the chassis as the crank pins pass in front of them.
    for (const x of [-0.905, -0.135, 0.643]) {
      for (let k = 0; k < 3; k++) {
        const h = 0.548 + k * 0.025,
          half = 0.088 + k * 0.021;
        pipe(
          frame,
          k === 2 ? bronze : graphite,
          [
            [x - half, h + 0.036, s * 0.41],
            [x, h, s * 0.41],
            [x + half, h + 0.036, s * 0.41],
          ],
          0.012,
          6,
          5
        );
      }
      box(frame, iron, [x, 0.585, s * 0.418], [0.056, 0.109, 0.056], 0.007);
      cyl(frame, brass, [x, 0.582, s * 0.453], 0.015, 0.017, AZ, 6);
    }
    for (const x of axles) {
      box(frame, ink, [x, 0.382, s * 0.339], [0.229, 0.306, 0.044], 0.016);
      for (const k of [-1, 1]) {
        box(frame, iron, [x + k * 0.113, 0.365, s * 0.348], [0.031, 0.259, 0.034]);
      }
    }
    // Steam chest, sliding crosshead guides and compression cylinder.
    const z = s * 0.602;
    box(frame, graphite, [0.931, 0.472, s * 0.531], [0.566, 0.051, 0.072], 0.011);
    box(frame, graphite, [0.931, 0.286, s * 0.531], [0.566, 0.039, 0.072], 0.008);
    box(frame, wine, [1.35, 0.565, s * 0.538], [0.351, 0.194, 0.265], 0.036);
    turn(
      frame,
      deepSea,
      [1.34, 0.381, z],
      [
        [0, -0.181],
        [0.097, -0.181],
        [0.117, -0.165],
        [0.117, 0.162],
        [0.103, 0.182],
        [0, 0.182],
      ],
      AX,
      18
    );
    for (const a of [-0.139, 0.115]) {
      cyl(frame, brass, [1.34 + a, 0.381, z], 0.121, 0.028, AX, 18);
      cyl(frame, bronze, [1.347 + a, 0.381, z], 0.122, 0.007, AX, 18);
    }
    cyl(frame, iron, [1.145, 0.381, z], 0.058, 0.06, AX, 14);
    cyl(frame, brass, [1.534, 0.381, z], 0.077, 0.026, AX, 18);
    cyl(frame, iron, [1.555, 0.381, z], 0.046, 0.023, AX, 10);
    cyl(frame, brass, [1.574, 0.381, z], 0.019, 0.017, AX, 6);
    line(frame, copper, [1.318, 0.581, z], [1.318, 0.621, z], 0.033, 10);
    pipe(
      frame,
      bronze,
      [
        [1.475, 0.412, z],
        [1.496, 0.326, 0.679 * s],
        [1.422, 0.21, s * 0.591],
        [1.22, 0.195, s * 0.552],
      ],
      0.013,
      8
    );
    for (const x of [1.246, 1.352, 1.458]) oval(frame, gold, [x, 0.563, s * 0.674], [0.013, 0.013, 0.01], 6);
    // The rear step stays inside the buffer beam.
    box(frame, iron, [-1.701, 0.476, s * 0.527], [0.131, 0.04, 0.243], 0.011);
    line(frame, iron, [-1.69, 0.484, s * 0.443], [-1.648, 0.691, s * 0.443], 0.023);
  }
  const wheels = axles.map((x) => wheelset(f, frame, x, DRIVER));
  const pilot = wheelset(f, frame, 1.018, PILOT, true);
  const gear = sides.map((s) => {
    const axis = [HALF * s, 0, 0];
    const tie = sub(frame, 'Coupling rod', [0, 0, s * 0.55]);
    for (const x of axles) {
      cyl(tie, silver, [x, 0, 0], 0.065, 0.037, axis, 14);
      cyl(tie, brass, [x, 0, s * 0.024], 0.047, 0.024, axis, 14);
      cyl(tie, iron, [x, 0, s * 0.043], 0.028, 0.019, axis, 6);
      cyl(tie, gold, [x, 0, s * 0.055], 0.013, 0.011, axis, 8);
      if (x < 0) {
        box(tie, silver, [x + 0.385, 0, 0], [0.68, 0.068, 0.034], 0.012);
        box(tie, darkRed, [x + 0.385, 0, s * 0.018], [0.625, 0.025, 0.004]);
      }
    }
    const drive = sub(frame, 'Main connecting rod', [0, 0, s * 0.609]);
    const cross = sub(frame, 'Crosshead', [0, 0.381, s * 0.602]);
    const len = 0.685;
    box(drive, pewter, [len / 2, 0, 0], [len - 0.04, 0.074, 0.047], 0.014);
    box(drive, silver, [len / 2, 0, s * 0.022], [len - 0.11, 0.042, 0.012], 0.005);
    for (const x of [0, len]) {
      cyl(drive, brass, [x, 0, 0], 0.064, 0.06, axis, 14);
      cyl(drive, iron, [x, 0, s * 0.032], 0.043, 0.018, axis, 12);
      cyl(drive, silver, [x, 0, s * 0.05], 0.025, 0.018, axis, 6);
    }
    box(cross, iron, [0, 0, -s * 0.05], [0.146, 0.163, 0.069], 0.018);
    cyl(cross, silver, [0.211, 0, -0.016 * s], 0.026, 0.421, AX, 10);
    return { tie, drive, cross, len, phase: s > 0 ? 0 : HALF };
  });
  return (distance) => {
    const angle = (-distance / DRIVER) % TAU;
    for (const w of wheels) w.rotation.z = angle;
    pilot.rotation.z = (-distance / PILOT) % TAU;
    // One quarter-turn of phase between the two sides. The piston follows
    // the slider-crank constraint instead of oscillating independently.
    for (const { tie, drive, cross, len, phase } of gear) {
      const a = angle + phase;
      tie.position.x = THROW * Math.cos(a);
      tie.position.y = DRIVER + THROW * Math.sin(a);
      drive.position.x = tie.position.x + axles[2];
      drive.position.y = tie.position.y;
      const dy = cross.position.y - drive.position.y;
      const dx = Math.sqrt(len * len - dy * dy);
      drive.rotation.z = Math.atan2(dy, dx);
      cross.position.x = drive.position.x + dx;
    }
  };
}

function runningBoards(f, b) {
  const { box, line, cyl, oval } = f;
  box(b, ink, [-0.045, 0.718, 0], [3.385, 0.066, 1.28], 0.021);
  box(b, darkRed, [-0.05, 0.761, 0], [3.341, 0.039, 1.257], 0.013);
  for (const s of sides) {
    const z = s * 0.64;
    box(b, brass, [-0.039, 0.748, z], [3.353, 0.015, 0.008]);
    box(b, ink, [0.453, 0.785, s * 0.535], [2.075, 0.021, 0.15]);
    for (let j = 0; j < 17; j++) {
      const x = -0.503 + j * 0.123;
      box(b, graphite, [x, 0.799, s * 0.54], [0.011, 0.006, 0.141]);
      if (j % 2 === 0) oval(b, bronze, [x, 0.72, z], [0.012, 0.014, 0.009], 6);
    }
    // Slender ladder up to the rear running board.
    line(b, iron, [-1.721, 0.483, s * 0.576], [-1.721, 0.849, s * 0.576], 0.019);
    box(b, brass, [-1.723, 0.489, s * 0.561], [0.087, 0.019, 0.164], 0.005);
    oval(b, brass, [-1.724, 0.861, s * 0.576], [0.033, 0.033, 0.033], 8);
  }
  box(b, wine, [-1.707, 0.65, 0], [0.102, 0.192, 1.28], 0.024);
  for (const s of sides) {
    box(b, gold, [-1.759, 0.65 + s * 0.063, 0], [0.009, 0.011, 1.212]);
    for (const z of [0.167, 0.255, 0.518, 0.58]) cyl(b, brass, [-1.766, 0.65, z * s], 0.016, 0.021, AX, 6);
    cyl(b, iron, [-1.777, 0.654, s * 0.399], 0.058, 0.069, AX, 12);
    cyl(b, brass, [-1.81, 0.654, s * 0.399], 0.078, 0.022, AX, 14);
    cyl(b, graphite, [-1.831, 0.654, s * 0.399], 0.084, 0.029, AX, 16);
  }
  cyl(b, graphite, [-1.778, 0.633, 0], 0.079, 0.102, AX, 10);
  box(b, ink, [-1.818, 0.635, 0], [0.064, 0.089, 0.159], 0.019);
  // V-shaped swept pilot and buffers. Individual spars line up with the
  // sloping lower rail, leaving a view all the way through the grille.
  box(b, scarlet, [1.547, 0.681, 0], [0.163, 0.226, 1.383], 0.031);
  box(b, wine, [1.634, 0.678, 0], [0.024, 0.141, 1.323], 0.009);
  for (const h of [0.608, 0.761]) box(b, gold, [1.644, h, 0], [0.014, 0.012, 1.294]);
  for (const s of sides) {
    for (let i = 1; i <= 5; ++i) {
      const t = i / 5;
      const zz = s * 0.643 * t;
      cyl(b, gold, [1.847 - t * 0.193, 0.122 + t * 0.027, zz], 0.014, 0.018, AX, 6);
      line(
        b,
        scarlet,
        [1.804 - t * 0.195, 0.117 + t * 0.033, zz],
        [1.587, 0.583, s * 0.582 * t],
        i === 5 ? 0.035 : 0.026,
        7
      );
    }
    line(b, darkRed, [1.795, 0.122, 0], [1.589, 0.151, 0.684 * s], 0.054, 8);
    line(b, vermilion, [1.818, 0.093, 0], [1.61, 0.123, 0.684 * s], 0.015);
    line(b, bronze, [1.423, 0.602, s * 0.43], [1.647, 0.167, s * 0.382], 0.017);
    line(b, brass, [1.817, 0.163, 0], [1.617, 0.19, 0.666 * s], 0.013);
    line(b, bronze, [1.71, 0.356, 0], [1.587, 0.363, 0.602 * s], 0.018);
    for (const z of [0.185, 0.265, 0.53, 0.603]) cyl(b, gold, [1.653, 0.675, s * z], 0.016, 0.017, AX, 6);
    cyl(b, ink, [1.699, 0.676, s * 0.405], 0.07, 0.119, AX, 12);
    cyl(b, bronze, [1.742, 0.676, s * 0.405], 0.083, 0.03, AX, 14);
    cyl(b, graphite, [1.774, 0.676, s * 0.405], 0.103, 0.05, AX, 18);
    cyl(b, iron, [1.801, 0.676, s * 0.405], 0.078, 0.009, AX, 18);
    cyl(b, bronze, [1.475, 0.824, s * 0.551], 0.054, 0.073, ZERO, 12);
    cyl(b, halo, [1.475, 0.898, s * 0.551], 0.042, 0.084, ZERO, 12);
    cyl(b, brass, [1.475, 0.949, s * 0.551], 0.056, 0.023, ZERO, 12);
    cyl(b, navy, [1.475, 0.98, s * 0.551], 0.04, 0.046, ZERO, 10, 0.021);
  }
  line(b, vermilion, [1.796, 0.12, 0], [1.594, 0.58, 0], 0.046);
  box(b, darkRed, [1.801, 0.126, 0], [0.071, 0.102, 0.104], 0.012);
  cyl(b, brass, [1.838, 0.128, 0], 0.024, 0.018, AX, 8);
  cyl(b, ink, [1.68, 0.676, 0], 0.083, 0.092, AX, 8);
  cyl(b, brass, [1.726, 0.676, 0], 0.067, 0.034, AX, 10);
  box(b, iron, [1.757, 0.674, 0], [0.074, 0.062, 0.105], 0.011);
}

function frontDoor(f, b, y) {
  const { box, turn, cyl, line, oval, plaque, rim } = f;
  // Smokebox door: concentric rolled lips, spun dome, real relief digits.
  turn(
    b,
    deepSea,
    [1.339, y, 0],
    [
      [0.015, -0.041],
      [0.421, -0.041],
      [0.435, -0.028],
      [0.436, 0.006],
      [0.411, 0.028],
      [0.355, 0.032],
      [0.342, 0.025],
      [0, 0.025],
    ],
    AX,
    44
  );
  rim(b, brass, [1.367, y, 0], 0.401, 0.018, FRONT, 44);
  rim(b, bronze, [1.373, y, 0], 0.359, 0.012, FRONT, 44);
  turn(
    b,
    ink,
    [1.349, y, 0],
    [
      [0.34, 0.011],
      [0.339, 0.024],
      [0.33, 0.044],
      [0.304, 0.058],
      [0.253, 0.071],
      [0.192, 0.079],
      [0.07, 0.087],
      [0, 0.087],
    ],
    AX,
    36
  );
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) * TAU) / 16;
    const cy = Math.cos(a),
      sz = Math.sin(a);
    cyl(b, brass, [1.386, y + 0.378 * cy, 0.378 * sz], 0.013, 0.023, AX, 6);
    if (i % 2 === 0) oval(b, graphite, [1.41, y + 0.31 * cy, 0.31 * sz], [0.015, 0.019, 0.019], 6);
  }
  for (const s of sides) {
    line(b, graphite, [1.404, y + s * 0.165, -0.302], [1.445, y + s * 0.089, -0.115], 0.024);
    cyl(b, brass, [1.402, y + s * 0.164, -0.306], 0.029, 0.088, ZERO, 10);
    cyl(b, iron, [1.412, y + s * 0.086, 0.29], 0.021, 0.088, AX, 8);
  }
  cyl(b, brass, [1.458, y, 0.29], 0.017, 0.206, ZERO, 10);
  cyl(b, bronze, [1.431, y, 0], 0.208, 0.049, AX, 36);
  cyl(b, scarlet, [1.451, y, 0], 0.189, 0.021, AX, 36);
  rim(b, gold, [1.465, y, 0], 0.189, 0.012, FRONT, 36);
  rim(b, wine, [1.464, y, 0], 0.163, 0.006, FRONT, 32, 4);
  const zero = cartouche(0.115, 0.184, 0.055);
  zero.holes.push(cartouche(0.049, 0.132, 0.024, 0.024, 0, true));
  plaque(b, gold, [1.464, y, 0.065], zero, 0.01, 0.002, FRONT);
  plaque(
    b,
    gold,
    [1.464, y, -0.071],
    [
      [-0.039, -0.091],
      [0.047, -0.091],
      [0.047, -0.069],
      [0.021, -0.065],
      [0.021, 0.091],
      [-0.005, 0.091],
      [-0.044, 0.066],
      [-0.044, 0.043],
      [-0.014, 0.052],
      [-0.014, -0.065],
      [-0.039, -0.069],
    ],
    0.01,
    0.002,
    FRONT
  );
  for (const s of sides) cyl(b, gold, [1.467, y + s * 0.132, 0], 0.012, 0.014, AX, 8);
  // A hooded warm lamp. Only the lens is emissive, preserving a dark bezel
  // and an identifiable circular silhouette when the scene adds bloom.
  const ly = y + 0.437;
  box(b, bronze, [1.312, ly - 0.096, 0], [0.277, 0.11, 0.231], 0.024);
  box(b, wine, [1.344, ly, 0], [0.232, 0.255, 0.262], 0.036);
  cyl(b, graphite, [1.34, ly + 0.155, 0], 0.078, 0.079, ZERO, 12, 0.052);
  cyl(b, gold, [1.34, ly + 0.198, 0], 0.071, 0.012, ZERO, 12);
  turn(
    b,
    brass,
    [1.432, ly, 0],
    [
      [0, -0.025],
      [0.13, -0.025],
      [0.157, 0.014],
      [0.158, 0.037],
      [0.141, 0.058],
      [0.12, 0.058],
      [0.12, 0.037],
      [0, 0.037],
    ],
    AX,
    28
  );
  cyl(b, navy, [1.492, ly, 0], 0.131, 0.012, AX, 26);
  cyl(b, halo, [1.502, ly, 0], 0.116, 0.024, AX, 26);
  oval(b, light, [1.509, ly, 0], [0.036, 0.106, 0.106], 20);
  rim(b, gold, [1.509, ly, 0], 0.122, 0.009, FRONT, 28);
  for (const s of sides) {
    cyl(b, brass, [1.337, ly, s * 0.132], 0.072, 0.025, AZ, 18);
    cyl(b, halo, [1.337, ly, s * 0.146], 0.051, 0.008, AZ, 18);
  }
  return sub(b, 'Headlamp lens', [1.546, ly, 0]);
}

function boiler(f, b) {
  const { box, turn, cyl, line, pipe, oval, rim } = f;
  const y = 1.173;
  turn(
    b,
    sea,
    [0.123, y, 0],
    [
      [0, -0.788],
      [0.398, -0.788],
      [0.44, -0.722],
      [0.444, -0.627],
      [0.444, 0.701],
      [0.433, 0.757],
      [0.408, 0.785],
      [0, 0.785],
    ],
    AX,
    48
  );
  cyl(b, deepSea, [1.08, y, 0], 0.43, 0.523, AX, 44);
  // Gold jacketing straps with separately rolled edges.
  for (const x of [-0.476, -0.051, 0.386, 0.808]) {
    cyl(b, navy, [x, y, 0], 0.452, 0.053, AX, 44);
    cyl(b, brass, [x, y, 0], 0.458, 0.032, AX, 44);
    cyl(b, gold, [x + 0.012, y, 0], 0.46, 0.0065, AX, 44);
    for (const s of sides)
      for (const k of [-0.64, -0.25, 0.3, 0.73, 1.12]) {
        oval(b, bronze, [x, y + Math.sin(k) * 0.458, s * Math.cos(k) * 0.458], [0.01, 0.01, 0.01], 6);
      }
  }
  cyl(b, ink, [1.288, y, 0], 0.438, 0.033, AX, 44);
  for (const s of sides) {
    for (const x of [-0.435, 0.058, 0.516, 0.978, 1.221]) {
      line(b, bronze, [x, 1.29, s * 0.394], [x, 1.29, s * 0.514], 0.022);
      cyl(b, brass, [x, 1.29, s * 0.483], 0.03, 0.027, AZ, 10);
      oval(b, gold, [x, 1.29, s * 0.515], [0.026, 0.026, 0.026], 7);
    }
    line(b, brass, [-0.53, 1.29, s * 0.515], [1.256, 1.29, s * 0.515], 0.016, 10);
    line(b, bone, [-0.514, 1.051, s * 0.435], [0.806, 1.051, s * 0.435], 0.006, 6);
    // The injector feed traces a single path from the valve to the smokebox.
    pipe(
      b,
      copper,
      [
        [-0.56, 1.194, s * 0.476],
        [-0.442, 1.18, s * 0.495],
        [-0.383, 0.992, s * 0.516],
        [-0.213, 0.949, s * 0.529],
        [0.679, 0.949, s * 0.529],
        [0.889, 0.966, s * 0.496],
        [0.954, 1.099, s * 0.467],
        [1.021, 1.108, s * 0.416],
      ],
      0.024,
      22,
      8
    );
    pipe(
      b,
      brass,
      [
        [-0.603, 1.01, s * 0.495],
        [-0.396, 0.87, s * 0.512],
        [-0.194, 0.865, s * 0.522],
        [0.845, 0.865, s * 0.519],
        [1.098, 0.87, s * 0.494],
        [1.148, 0.854, s * 0.492],
        [1.167, 0.766, s * 0.494],
      ],
      0.015,
      19
    );
    cyl(b, bronze, [1.167, 0.799, s * 0.494], 0.036, 0.036, ZERO, 8);
    cyl(b, gold, [1.167, 0.818, s * 0.494], 0.027, 0.016, ZERO, 10);
    cyl(b, brass, [1.007, 1.106, s * 0.43], 0.041, 0.031, AZ, 8);
    for (const x of [-0.19, 0.132, 0.718]) {
      cyl(b, brass, [x, 0.949, s * 0.529], 0.035, 0.054, AX, 10);
      cyl(b, bronze, [x, 0.865, s * 0.52], 0.021, 0.039, AX, 8);
    }
    cyl(b, bronze, [0.448, 0.968, s * 0.504], 0.057, 0.16, AZ, 10);
    cyl(b, gold, [0.448, 0.968, s * 0.569], 0.036, 0.029, AZ, 8);
    rim(b, scarlet, [0.448, 0.968, s * 0.609], 0.095, 0.013, ZERO, 18);
    for (let i = 0; i < 3; i++) {
      const a = (i * PI) / 3;
      const dx = 0.094 * Math.cos(a),
        dy = 0.094 * Math.sin(a);
      line(b, scarlet, [0.448 + dx, 0.968 + dy, s * 0.609], [0.448 - dx, 0.968 - dy, s * 0.609], 0.009, 6);
    }
    cyl(b, brass, [0.448, 0.968, s * 0.608], 0.026, 0.043, AZ, 8);
    box(b, iron, [1.132, 0.858, s * 0.287], [0.307, 0.16, 0.158], 0.035);
    // The saddle straps support the barrel clear of the wheels.
    box(b, wine, [0.014, 0.829, s * 0.256], [1.153, 0.098, 0.182], 0.018);
  }
  return frontDoor(f, b, y);
}

function steamWorks(f, b) {
  const { turn, cyl, pipe, rim, oval, line } = f;
  const x = 0.973,
    y = 1.54;
  // Flared smokestack. The mouth is genuinely hollow up to the dark throat.
  turn(
    b,
    navy,
    [x, y, 0],
    [
      [0.13, -0.056],
      [0.212, -0.021],
      [0.209, 0.056],
      [0.153, 0.093],
      [0.127, 0.155],
      [0.142, 0.293],
      [0.166, 0.347],
      [0.222, 0.439],
      [0.223, 0.479],
      [0.205, 0.505],
      [0.166, 0.505],
      [0.166, 0.451],
      [0.106, 0.337],
      [0.094, 0.202],
    ],
    ZERO,
    32
  );
  turn(
    b,
    brass,
    [x, y, 0],
    [
      [0.213, 0.021],
      [0.217, 0.04],
      [0.211, 0.068],
      [0.177, 0.092],
      [0.151, 0.095],
      [0.146, 0.086],
    ],
    ZERO,
    32
  );
  turn(
    b,
    scarlet,
    [x, y, 0],
    [
      [0.153, 0.307],
      [0.173, 0.34],
      [0.225, 0.427],
      [0.225, 0.475],
      [0.218, 0.487],
    ],
    ZERO,
    32
  );
  turn(
    b,
    brass,
    [x, y, 0],
    [
      [0.222, 0.452],
      [0.24, 0.465],
      [0.242, 0.513],
      [0.229, 0.53],
      [0.177, 0.53],
      [0.168, 0.518],
      [0.168, 0.483],
    ],
    ZERO,
    34
  );
  rim(b, gold, [x, y + 0.523, 0], 0.23, 0.01, AZ, 32);
  rim(b, brass, [x, y + 0.317, 0], 0.163, 0.017, AZ, 30);
  cyl(b, engineBlack, [x, y + 0.426, 0], 0.175, 0.013, ZERO, 30);
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    oval(b, bronze, [x + 0.242 * Math.cos(a), y + 0.49, 0.242 * Math.sin(a)], [0.012, 0.012, 0.012], 6);
  }
  const stack = sub(b, 'Chimney mouth', [x, y + 0.532, 0]);

  // Safety dome, whistle pipes, and a bell on a swinging yoke.
  turn(
    b,
    darkRed,
    [-0.225, 1.561, 0],
    [
      [0.13, -0.015],
      [0.224, 0.001],
      [0.224, 0.058],
      [0.182, 0.101],
      [0.176, 0.212],
      [0.168, 0.244],
      [0.142, 0.27],
      [0.085, 0.283],
      [0, 0.285],
    ],
    ZERO,
    24
  );
  cyl(b, bronze, [-0.225, 1.627, 0], 0.224, 0.022, ZERO, 24);
  rim(b, brass, [-0.225, 1.667, 0], 0.18, 0.015, AZ, 26);
  rim(b, brass, [-0.225, 1.771, 0], 0.176, 0.012, AZ, 26);
  turn(
    b,
    brass,
    [-0.225, 1.79, 0],
    [
      [0.18, -0.009],
      [0.18, 0.023],
      [0.145, 0.059],
      [0.096, 0.079],
      [0.022, 0.085],
      [0, 0.085],
    ],
    ZERO,
    26
  );
  cyl(b, bronze, [-0.225, 1.882, 0], 0.051, 0.036, ZERO, 12);
  oval(b, gold, [-0.225, 1.909, 0], [0.042, 0.024, 0.042], 10);
  for (const [s, h] of [
    [1, 0.235],
    [-1, 0.331],
  ]) {
    const z = s * 0.266;
    cyl(b, bronze, [-0.422, 1.58, z], 0.06, 0.201, ZERO, 12);
    cyl(b, brass, [-0.422, 1.64 + h / 2, z], 0.039, h, ZERO, 12);
    cyl(b, gold, [-0.422, 1.64 + h, z], 0.048, 0.033, ZERO, 12);
    cyl(b, ink, [-0.422, 1.693, z], 0.042, 0.024, ZERO, 12);
    pipe(
      b,
      copper,
      [
        [-0.422, 1.616, z],
        [-0.342, 1.58, s * 0.279],
        [-0.231, 1.517, s * 0.286],
        [-0.207, 1.455, s * 0.279],
      ],
      0.017,
      7
    );
  }
  cyl(b, navy, [0.339, 1.61, 0], 0.157, 0.082, ZERO, 18);
  cyl(b, bronze, [0.339, 1.657, 0], 0.158, 0.021, ZERO, 18);
  for (const s of sides) {
    line(b, iron, [0.339, 1.642, s * 0.132], [0.339, 1.875, s * 0.15], 0.024);
    oval(b, brass, [0.339, 1.875, s * 0.15], [0.036, 0.036, 0.034], 9);
  }
  const bell = sub(b, 'Departures bell', [0.339, 1.874, 0]);
  cyl(bell, bronze, ZERO, 0.016, 0.335, AZ, 10);
  turn(
    bell,
    gold,
    ZERO,
    [
      [0.098, -0.143],
      [0.124, -0.155],
      [0.126, -0.132],
      [0.099, -0.116],
      [0.078, -0.086],
      [0.071, -0.04],
      [0.053, -0.016],
      [0, -0.011],
    ],
    ZERO,
    18
  );
  rim(bell, bronze, [0, -0.135, 0], 0.119, 0.008, AZ, 18, 5);
  const clapper = sub(bell, 'Clapper', [0, -0.026, 0]);
  cyl(clapper, ink, [0, -0.063, 0], 0.009, 0.124, ZERO, 7);
  oval(clapper, ink, [0, -0.128, 0], [0.034, 0.031, 0.034], 10);
  return { stack, bell, clapper };
}

function mailEmblem(f, cab, x, y, z, s) {
  const { plaque, cyl, rim } = f;
  const rot = s > 0 ? ZERO : [0, PI, 0];
  const at = (h, extra = 0) => [x, y + h, s * (z + extra)];
  // A cast, five-point mail star and chased feather relief on both doors.
  for (const d of sides) {
    for (let i = 0; i < 3; i++) {
      const a = 0.337 - i * 0.061,
        h = 0.1 - i * 0.055;
      const wing = [
        [0.057, h - 0.047],
        [a, h + 0.006],
        [a - 0.025, h - 0.023],
        [a - 0.055, h - 0.036],
        [0.079, h - 0.075],
      ].map(([px, py]) => [d * px, py]);
      plaque(cab, i === 0 ? gold : brass, at(0), wing, 0.008, 0.0025, rot);
    }
  }
  cyl(cab, bronze, at(0, 0.013), 0.119, 0.024, AZ, 24);
  cyl(cab, sea, at(0, 0.027), 0.098, 0.011, AZ, 22);
  rim(cab, gold, at(0, 0.032), 0.099, 0.007, ZERO, 22, 5);
  plaque(cab, gold, at(0, 0.036), star(0.083), 0.009, 0.0025, rot);
}

function cabin(f, b) {
  const { box, pipe, oval, cyl, plaque, line } = f;
  const cx = -1.113;
  box(b, grain, [cx, 0.911, 0], [1.018, 0.277, 1.068], 0.015);
  // Open-sided cab. The window cutouts, mouldings, and interior are visible
  // in passing, particularly if the player looks down into the cab.
  for (const s of sides) {
    const side = s > 0 ? ZERO : [0, PI, 0];
    const panel = cartouche(1.066, 1.125, 0.048, 0.021);
    panel.holes.push(cartouche(0.84, 0.68, 0.121, 0.042, 0.219, true));
    plaque(b, scarlet, [cx, 1.355, s * 0.524], panel, 0.065, 0.006, side);
    const trim = cartouche(0.92, 0.748, 0.153, 0.06);
    trim.holes.push(cartouche(0.832, 0.666, 0.12, 0.034, -0.001, true));
    plaque(b, brass, [cx, 1.578, s * 0.594], trim, 0.015, 0.004, side);
    const inset = cartouche(0.879, 0.707, 0.141, 0.046);
    inset.holes.push(cartouche(0.816, 0.648, 0.118, 0.027, -0.003, true));
    plaque(b, grain, [cx, 1.578, s * 0.61], inset, 0.007, 0.002, side);
    const border = cartouche(0.962, 0.364, 0.057, 0.051);
    border.holes.push(cartouche(0.932, 0.336, 0.045, 0.039, 0, true));
    plaque(b, bone, [cx, 1.001, s * 0.598], border, 0.005, 0, side);
    plaque(b, darkRed, [cx, 1.001, s * 0.597], cartouche(0.9, 0.318, 0.043, 0.041), 0.007, 0.003, side);
    mailEmblem(f, b, cx, 0.999, 0.607, s);
    for (const d of sides) {
      const x = cx + d * 0.5;
      box(b, wine, [x, 1.355, s * 0.601], [0.047, 1.124, 0.027], 0.009);
      box(b, brass, [x, 1.361, s * 0.62], [0.012, 1.107, 0.009]);
      for (const k of [0.87, 1.12, 1.32, 1.733, 1.859])
        oval(b, gold, [x, k, s * 0.627], [0.016, 0.016, 0.011], 6);
      cyl(b, gold, [cx + d * 0.408, 0.998, s * 0.61], 0.02, 0.026, AZ, 8);
    }
    box(b, grain, [cx, 1.206, s * 0.584], [1.019, 0.058, 0.185], 0.015);
    box(b, honey, [cx, 1.231, s * 0.588], [1.016, 0.019, 0.172], 0.009);
    box(b, brass, [cx, 1.212, s * 0.678], [1.003, 0.015, 0.005]);
    box(b, wine, [cx, 0.799, s * 0.585], [1.088, 0.071, 0.086], 0.014);
    box(b, gold, [cx, 0.797, s * 0.631], [1.039, 0.012, 0.011]);
  }
  // Forward and rear cab lights. Warm window sashes over smoky blue panes.
  for (const d of sides) {
    const x = cx + d * 0.517;
    const axis = [0, d * HALF, 0];
    box(b, wine, [x, 1.365, 0], [0.077, 1.143, 1.14], 0.019);
    for (const s of sides) {
      const z = s * 0.286;
      plaque(b, scarlet, [x + d * 0.039, 1.535, z], cartouche(0.484, 0.751, 0.139), 0.015, 0.008, axis);
      plaque(b, brass, [x + d * 0.062, 1.564, z], cartouche(0.412, 0.629, 0.119, 0.044), 0.009, 0.005, axis);
      plaque(b, pane, [x + d * 0.078, 1.564, z], cartouche(0.356, 0.573, 0.09, 0.028), 0.009, 0, axis);
      plaque(
        b,
        glint,
        [x + d * 0.088, 1.564, z],
        [
          [-0.177, 0.058],
          [0.012, 0.286],
          [0.084, 0.286],
          [-0.177, -0.039],
        ],
        0.002,
        0,
        axis
      );
      box(b, grain, [x + d * 0.097, 1.666, z], [0.021, 0.032, 0.375]);
      box(b, brass, [x + d * 0.108, 1.672, z], [0.006, 0.011, 0.375]);
      cyl(b, bronze, [x + d * 0.118, 1.661, z], 0.026, 0.019, AX, 10);
      line(b, gold, [x + d * 0.134, 1.662, z], [x + d * 0.134, 1.627, z + s * 0.037], 0.013);
      // Split the reflected skylight into a wide sweep and a bright glint.
      plaque(
        b,
        glint,
        [x + d * 0.088, 1.564, z],
        [
          [-0.177, -0.079],
          [0.105, 0.263],
          [0.121, 0.254],
          [-0.177, -0.106],
        ],
        0.002,
        0,
        axis
      );
    }
    for (const z of [-0.512, 0.512]) box(b, brass, [x + d * 0.04, 1.388, z], [0.016, 1.026, 0.013]);
    box(b, brass, [x + d * 0.04, 1.199, 0], [0.057, 0.029, 1.131]);
    box(b, claret, [x - d * 0.06, 1.52, 0], [0.055, 0.829, 1.053]);
  }
  // A mail drop on the rear wall. Each crease on the little letter and the
  // wax seal has real relief, visible as the train curves past the camera.
  box(b, bronze, [-1.699, 1.019, 0], [0.096, 0.321, 0.506], 0.029);
  box(b, sea, [-1.743, 1.02, 0], [0.035, 0.281, 0.462], 0.017);
  const back = [0, -HALF, 0];
  box(b, engineBlack, [-1.765, 1.121, 0], [0.019, 0.033, 0.344], 0.008);
  box(b, brass, [-1.777, 1.145, 0], [0.039, 0.015, 0.379], 0.006);
  box(b, bone, [-1.769, 0.994, 0], [0.018, 0.156, 0.262], 0.007);
  const crease = (h, z, h2, z2) => line(b, honey, [-1.781, h, z], [-1.781, h2, z2], 0.0045, 7);
  for (const s of sides) {
    crease(0.919, s * 0.128, 0.999, s * 0.035);
    crease(1.069, s * 0.128, 0.976, 0);
    for (const h of [0.922, 1.103]) cyl(b, gold, [-1.768, h, 0.192 * s], 0.011, 0.025, AX, 6);
  }
  cyl(b, wine, [-1.786, 0.981, 0], 0.031, 0.014, AX, 12);
  cyl(b, scarlet, [-1.795, 0.981, 0], 0.026, 0.011, AX, 12);
  plaque(b, gold, [-1.803, 0.981, 0], star(0.019), 0.002, 0, back);
  for (const s of sides) {
    const z = s * 0.415;
    cyl(b, bronze, [-1.692, 1.091, z], 0.067, 0.096, AX, 12);
    cyl(b, scarlet, [-1.751, 1.091, z], 0.049, 0.036, AX, 12);
    line(b, iron, [-1.709, 0.716, z], [-1.709, 1.042, z], 0.014);
    cyl(b, brass, [-1.709, 0.782, z], 0.026, 0.042, ZERO, 9);
    cyl(b, brass, [-1.709, 0.997, z], 0.025, 0.047, ZERO, 9);
    oval(b, vermilion, [-1.77, 1.091, z], [0.017, 0.036, 0.036], 11);
    box(b, brass, [-1.684, 0.814, z], [0.037, 0.019, 0.195], 0.008);
  }
  // Interior handles and seat.
  box(b, cedar, [-1.362, 1.215, -0.054], [0.293, 0.086, 0.851], 0.021);
  box(b, wine, [-1.458, 1.319, -0.066], [0.118, 0.205, 0.777], 0.039);
  for (const s of sides) {
    const z = s * 0.321;
    line(b, brass, [-0.665, 1.072, z], [-0.814, 1.388, z], 0.015);
    oval(b, darkRed, [-0.814, 1.388, z], [0.033, 0.044, 0.033], 9);
    pipe(
      b,
      gold,
      [
        [-0.712, 1.883, z],
        [-0.711, 1.791, z],
        [-0.764, 1.791, z],
        [-0.765, 1.883, z],
      ],
      0.011,
      8
    );
  }

  // A barrel roof, formed as an actual arch. Each moulding follows the same
  // curvature so the roof reads correctly from the overhead puzzle view.
  const top = (z) => 2.065 - 0.102 * (z / 0.735) ** 2;
  const sheet = (p, lo, hi, z0, h, thick, n = 20) => {
    const section = [];
    for (let i = 0; i <= n; ++i) {
      const z = z0 * ((i * 2) / n - 1);
      section.push([-z, top(z) + h]);
    }
    for (let i = n; i >= 0; --i) {
      const z = z0 * ((i * 2) / n - 1);
      section.push([-z, top(z) + h - thick]);
    }
    plaque(b, p, [lo, 0, 0], section, hi - lo, 0, FRONT);
  };
  sheet(ink, -1.808, -0.437, 0.724, -0.023, 0.044);
  box(b, claret, [cx, 1.927, 0], [1.105, 0.066, 1.168], 0.011);
  sheet(wine, -1.817, -0.43, 0.735, 0.012, 0.041);
  sheet(scarlet, -1.795, -0.45, 0.713, 0.032, 0.022);
  for (const x of [-1.818, -0.463]) sheet(brass, x, x + 0.034, 0.735, 0.026, 0.071);
  for (const x of [-1.672, -1.497, -0.714, -0.567]) sheet(darkRed, x, x + 0.013, 0.713, 0.043, 0.013, 16);
  for (const s of sides) {
    line(b, brass, [-1.802, 1.963, 0.721 * s], [-0.432, 1.963, 0.721 * s], 0.019, 8);
    box(b, wine, [cx, 1.937, 0.689 * s], [1.361, 0.061, 0.068], 0.016);
    box(b, bone, [cx, 1.932, 0.722 * s], [1.341, 0.014, 0.007]);
    for (const z of [0.239, 0.463]) {
      line(b, darkRed, [-1.795, top(z) + 0.032, s * z], [-0.446, top(z) + 0.032, s * z], 0.011);
    }
  }
  box(b, claret, [cx, 2.092, 0], [0.569, 0.078, 0.423], 0.023);
  box(b, brass, [cx, 2.126, 0], [0.542, 0.024, 0.407], 0.011);
  box(b, navy, [cx, 2.139, 0], [0.51, 0.015, 0.372], 0.006);
  for (let i = -3; i <= 3; i++)
    box(b, iron, [cx + i * 0.067, 2.151, 0], [0.048, 0.025, 0.336], 0.008, [0, 0, 0.105]);
}

// The freckles, mask and cheek markings follow a single sculpted skull.
// A radial patch projects every vertex onto the cheek instead of using
// flat decals that hover or vanish at a steep viewing angle.
const HEAD_H = 0.221,
  HEAD_D = 0.209;
const faceWidth = (h) => 0.276 * (1 - 0.092 * h + 0.046 * Math.exp(-((h + 0.24) ** 2) / 0.128));
function facePatch(f, g, color, x, y, w, h, angle, relief, taper = 0) {
  const px = [],
    index = [];
  const steps = 3,
    n = 22,
    ca = Math.cos(angle),
    sa = Math.sin(angle);
  function point(r, t) {
    const u = Math.cos(t) * r * w * (1 + taper * Math.sin(t) * r);
    const v = Math.sin(t) * r * h;
    const a = x + u * ca - v * sa,
      b = y + u * sa + v * ca;
    const width = faceWidth(b / HEAD_H);
    const depth = HEAD_D * Math.sqrt(Math.max(0.008, 1 - (a / width) ** 2 - (b / HEAD_H) ** 2));
    px.push(a, b, depth + relief + 0.004 * (1 - r * r));
  }
  point(0, 0);
  for (let k = 1; k <= steps; k++) {
    const start = (k - 1) * n + 1;
    for (let j = 0; j < n; j++) {
      point(k / steps, (j * TAU) / n);
      const curr = start + j,
        next = start + ((j + 1) % n);
      if (k === 1) index.push(0, curr, next);
      else index.push(curr - n, curr, next, curr - n, next, next - n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(px, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  f.put(g, color, geo);
}

function engineerHead(f, head) {
  const { put, turn, cyl, oval, pipe, plaque, rim } = f;
  const skull = new THREE.SphereGeometry(1, 44, 28);
  const p = skull.attributes.position;
  const shades = [];
  for (let i = 0; i < p.count; ++i) {
    const h = p.getY(i);
    p.setXYZ(i, p.getX(i) * faceWidth(h), h * HEAD_H, p.getZ(i) * HEAD_D);
    shades.push(ginger.color.clone().lerp(apricot.color, 0.55 + 0.41 * h));
  }
  skull.computeVertexNormals();
  put(head, ginger, skull, ZERO, ZERO, UNIT, (i) => shades[i]);
  const features = [];
  // One uninterrupted surface runs from the back of each ear over the
  // white rim, into a shallow fold and up to the soft inner pad. The tiny
  // gaps between colour stops keep the outlines smooth in tight shots.
  const fur = [
    [0, -0.53, custard],
    [0.285, -0.505, custard],
    [0.55, -0.434, custard],
    [0.775, -0.33, custard],
    [0.916, -0.211, custard],
    [0.982, -0.108, custard],
    [1, 0, custard],
    [0.985, 0.13, custard],
    [0.951, 0.235, custard],
    [0.913, 0.31, custard],
    [0.904, 0.324, caramel],
    [0.859, 0.397, caramel],
    [0.796, 0.462, caramel],
    [0.749, 0.505, caramel],
    [0.74, 0.512, pawFur],
    [0.68, 0.535, pawFur],
    [0.602, 0.523, pawFur],
    [0.519, 0.485, pawFur],
    [0.47, 0.48, pawFur],
    [0.455, 0.486, blush],
    [0.36, 0.529, blush],
    [0.215, 0.562, blush],
    [0, 0.574, blush],
  ];
  const ear = new THREE.LatheGeometry(
    fur.map(([r, z]) => new THREE.Vector2(r, z)),
    32
  );
  const { position, normal } = ear.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = -position.getZ(i),
      taper = 1 - 0.34 * y;
    const nx = normal.getX(i) / taper;
    position.setXYZ(i, x * taper, y, position.getY(i));
    normal.setXYZ(i, nx, 0.34 * x * nx - normal.getZ(i), normal.getY(i));
  }
  for (const s of sides) {
    // Place each pivot down at the root so the inner ear, fur and tip
    // move together and stay buried in the skull when the ear perks up.
    const swivel = sub(head, s > 0 ? 'Forward ear' : 'Aft ear', [s * 0.168, 0.086, -0.029]);
    const rot = [-0.095, s * 0.062, s * -0.49];
    put(
      swivel,
      custard,
      ear,
      [s * 0.03, 0.069, 0],
      rot,
      [0.11, 0.142, 0.11],
      (i) => fur[i % fur.length][2].color
    );

    // Cream cheek tufts and the red panda's characteristic dark tear stripe.
    oval(head, custard, [s * 0.227, -0.068, 0.047], [0.078, 0.073, 0.076], 16, [0, 0, s * 0.37]);
    oval(head, custard, [s * 0.216, -0.11, 0.041], [0.071, 0.045, 0.066], 12, [0, 0, s * 0.14]);
    facePatch(f, head, custard, s * 0.184, -0.072, 0.083, 0.073, s * 0.28, 0.008, 0.17);
    facePatch(f, head, toast, s * 0.119, -0.04, 0.069, 0.105, s * 0.39, 0.013, 0.14);
    const brow = sub(head, 'Eyebrow');
    facePatch(f, brow, whiteFur, s * 0.13, 0.072, 0.059, 0.026, s * -0.34, 0.01);
    facePatch(f, head, blush, s * 0.187, -0.062, 0.034, 0.018, s * 0.11, 0.023);
    // Little tufts float toward the cheeks at the rear edge of the mask.
    oval(head, ginger, [s * 0.246, 0.003, 0.026], [0.058, 0.042, 0.067], 12, [0, 0, s * 0.41]);
    const gaze = sub(head, 'Look', [s * 0.106, -0.017, 0.205]);
    const eye = sub(gaze, 'Blink');
    oval(eye, coffee, ZERO, [0.046, 0.053, 0.024], 20);
    oval(eye, dot, [0, 0.005, 0.007], [0.044, 0.046, 0.022], 20);
    oval(eye, sparkle, [-0.011, 0.022, 0.027], [0.012, 0.013, 0.006], 12);
    oval(eye, sparkle, [0.014, -0.009, 0.028], [0.005, 0.005, 0.003], 8);
    // The curved lash can be read even once the dark iris has disappeared.
    // Its ends follow the curvature of the fur instead of clipping into it.
    const lid = sub(gaze, 'Happy eyelid');
    pipe(
      lid,
      coffee,
      [
        [-0.042, -0.005, 0.006 + 0.004 * s],
        [-0.024, 0.008, 0.007 + 0.002 * s],
        [0, 0.014, 0.009],
        [0.024, 0.008, 0.007 - 0.002 * s],
        [0.042, -0.005, 0.006 - 0.004 * s],
      ],
      0.0062,
      12,
      7
    );
    for (const end of sides)
      oval(lid, coffee, [0.042 * end, -0.005, 0.006 - 0.004 * s * end], [0.006, 0.006, 0.006], 7);
    features.push({ side: s, ear: swivel, brow, gaze, eye, lid });
  }

  oval(head, custard, [0, -0.105, 0.181], [0.134, 0.081, 0.072], 22);
  for (const s of sides) oval(head, whiteFur, [s * 0.045, -0.089, 0.216], [0.066, 0.047, 0.041], 16);
  // A tiny embroidered smile immediately below the nose.
  oval(head, dot, [0, -0.068, 0.257], [0.036, 0.022, 0.023], 16);
  oval(head, dot, [0, -0.079, 0.257], [0.019, 0.018, 0.018], 11);
  oval(head, sparkle, [-0.011, -0.059, 0.277], [0.009, 0.004, 0.003], 8);
  for (const s of sides) {
    pipe(
      head,
      coffee,
      [
        [0, -0.09, 0.261],
        [0, -0.109, 0.26],
        [s * 0.023, -0.122, 0.255],
        [s * 0.045, -0.117, 0.253],
        [s * 0.052, -0.107, 0.253],
      ],
      0.0045,
      10,
      6
    );
    for (let j = 0; j < 3; j++)
      oval(
        head,
        caramel,
        [s * (0.062 + j * 0.01), -0.08 - (j % 2) * 0.012, 0.257 - j * 0.0032],
        [0.003, 0.003, 0.003],
        6
      );
  }

  // The open smile sits on the curved lower half of the muzzle. Keep the
  // upper lip attached to the existing embroidered smile as it opens.
  const mouth = sub(head, 'Delighted smile', [0, -0.115, 0.2568]);
  const lip = new THREE.Shape();
  lip.moveTo(-0.042, 0);
  lip.bezierCurveTo(-0.033, -0.052, 0.033, -0.052, 0.042, 0);
  lip.quadraticCurveTo(0.021, -0.012, 0, 0.008);
  lip.quadraticCurveTo(-0.021, -0.012, -0.042, 0);
  const tongue = new THREE.Shape();
  tongue.moveTo(-0.022, -0.028);
  tongue.bezierCurveTo(-0.018, -0.018, 0.017, -0.017, 0.022, -0.028);
  tongue.bezierCurveTo(0.013, -0.039, -0.013, -0.039, -0.022, -0.028);
  for (const [shape, pigment, depth] of [
    [lip, coffee, 0],
    [tongue, pads, 0.0018],
  ]) {
    const surface = new THREE.ShapeGeometry(shape, 10);
    const coords = surface.attributes.position;
    for (let i = 0; i < coords.count; i++) {
      const x = coords.getX(i),
        y = coords.getY(i);
      coords.setZ(i, depth + 0.296 * y - 2.28 * x * x - 1.57 * y * y);
    }
    surface.computeVertexNormals();
    put(mouth, pigment, surface);
  }

  // Peaked mail cap with a padded crown, polished visor, button and badge.
  const top = sub(head, 'Mail cap', [-0.014, 0.131, 0.009]);
  top.rotation.set(-0.074, -0.1, 0.069);
  turn(
    top,
    uniform,
    ZERO,
    [
      [0, 0.008],
      [0.169, 0.008],
      [0.186, 0.019],
      [0.194, 0.068],
      [0.171, 0.098],
      [0, 0.102],
    ],
    ZERO,
    26,
    [1, 1, 0.891]
  );
  turn(
    top,
    capBlue,
    ZERO,
    [
      [0.157, 0.058],
      [0.203, 0.08],
      [0.214, 0.104],
      [0.201, 0.13],
      [0.153, 0.151],
      [0.081, 0.161],
      [0.018, 0.164],
      [0, 0.164],
    ],
    ZERO,
    28,
    [1, 1, 0.934]
  );
  turn(
    top,
    gold,
    ZERO,
    [
      [0.188, 0.032],
      [0.192, 0.038],
      [0.193, 0.043],
      [0.19, 0.049],
    ],
    ZERO,
    26,
    [1, 1, 0.891]
  );
  oval(top, brass, [0, 0.164, 0], [0.029, 0.013, 0.029], 12);
  oval(top, gold, [0, 0.013, 0.154], [0.194, 0.016, 0.104], 22);
  oval(top, navy, [0, 0.018, 0.157], [0.192, 0.019, 0.103], 22);
  for (const s of sides) oval(top, brass, [0.179 * s, 0.035, 0.047], [0.014, 0.014, 0.014], 8);
  cyl(top, brass, [0, 0.091, 0.19], 0.049, 0.029, AZ, 20);
  cyl(top, navy, [0, 0.091, 0.205], 0.04, 0.013, AZ, 20);
  rim(top, gold, [0, 0.091, 0.207], 0.044, 0.0045, ZERO, 18, 5);
  plaque(top, gold, [0, 0.091, 0.212], star(0.035), 0.003, 0.001);
  const glint = sub(top, 'Polished badge', [0, 0.091, 0.222]);
  plaque(glint, sparkle, ZERO, [
    [0, 0.032],
    [-0.004, 0.005],
    [-0.026, 0],
    [-0.004, -0.005],
    [0, -0.032],
    [0.004, -0.005],
    [0.026, 0],
    [0.004, 0.005],
  ]);
  oval(glint, sparkle, [0.016, 0.014, 0], [0.0035, 0.0035, 0.0035], 7);
  return { features, cap: top, mouth, glint };
}

// A swept, ringed tail. Duplicating colour boundaries keeps the markings
// sharp even when a very small number of samples is used around each ring.
function tailFur(f, tail) {
  const curve = new THREE.CatmullRomCurve3(
    [
      [0, 0, 0],
      [-0.104, -0.03, 0.093],
      [-0.164, -0.153, 0.129],
      [-0.239, -0.207, 0.127],
      [-0.352, -0.19, 0.093],
      [-0.417, -0.089, 0.054],
      [-0.386, 0.012, 0.052],
      [-0.326, 0.078, 0.065],
    ].map(vec)
  );
  const rings = 36,
    seg = 14;
  const profile = curve.computeFrenetFrames(rings, false);
  const centres = Array.from({ length: rings + 1 }, (_, i) => curve.getPointAt(i / rings));
  const pos = [],
    norms = [],
    ix = [],
    tint = [];
  const paints = [toast, apricot, caramel, apricot, caramel, apricot, toast, custard];
  const width = (t) => 0.012 + 0.046 * (1 - t) + 0.071 * Math.pow(Math.sin(t * PI), 0.65);
  for (let j = 0; j < rings; ++j) {
    const start = pos.length / 3;
    const c = paints[Math.floor((j * paints.length) / rings)];
    for (let k = j; k <= j + 1; ++k) {
      const t = k / rings,
        center = centres[k];
      const radial = k === rings ? 0.001 : width(t);
      for (let i = 0; i < seg; ++i) {
        const a = (TAU * i) / seg;
        const v = profile.normals[k]
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(profile.binormals[k], Math.sin(a));
        pos.push(...center.clone().addScaledVector(v, radial).toArray());
        norms.push(...v.toArray());
        tint.push(c.color);
        if (k > j) {
          const a = start + i,
            b = start + ((i + 1) % seg);
          ix.push(a, b, b + seg, a, b + seg, a + seg);
        }
      }
    }
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  skin.setIndex(ix);
  f.put(tail, ginger, skin, ZERO, ZERO, UNIT, (i) => tint[i]);
  return { centres, seg };
}

// Two cloth streamers with a folded centre, gold woven bands and tapered
// rolled edges. Keep their section centres for the wind deformation.
function scarfEnds(f, ribbon) {
  const ends = [];
  for (const upper of [true, false]) {
    const rings = 20,
      seg = 10;
    const len = upper ? 0.25 : 0.208;
    const centres = [],
      positions = [],
      ix = [],
      pigment = [];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      centres.push(
        vec([
          -len * t,
          upper ? 0.064 * t - 0.014 * Math.sin(TAU * t) : -0.012 - 0.041 * t - 0.009 * Math.sin(PI * t),
          // The loose ends drape in front of the tail.
          (upper ? 0.132 : 0.158) * t * (2 - t) + (upper ? 0.028 : 0.046) * Math.sin(PI * t),
        ])
      );
    }
    for (let j = 0; j < rings; j++) {
      const start = positions.length / 3;
      const paint = j === 15 || j === 17 ? scarfEdge : scarf;
      for (let k = j; k <= j + 1; k++) {
        const t = k / rings,
          r = (0.031 + 0.011 * t) * (upper ? 1 : 0.74);
        const { x, y, z } = centres[k];
        for (let i = 0; i < seg; i++) {
          const a = (TAU * i) / seg,
            side = Math.cos(a);
          positions.push(
            x + 0.018 * Math.pow(t, 7) * (1 - Math.abs(side)),
            y + r * side,
            z + 0.009 * Math.cos(PI * side) + 0.016 * Math.sin(a) * (k === rings ? 0.018 : 1)
          );
          pigment.push(paint.color);
          if (k > j) {
            const curr = start + i,
              next = start + ((i + 1) % seg);
            ix.push(curr, curr + seg, next, next, curr + seg, next + seg);
          }
        }
      }
    }
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    cloth.setIndex(ix);
    cloth.computeVertexNormals();
    // Smooth the weave across the duplicated rows, preserving the sharp
    // edges of the coloured bands without partitioning their highlights.
    const n = cloth.attributes.normal;
    for (let j = 1; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const first = (2 * j - 1) * seg + i,
          next = first + seg;
        const mean = new THREE.Vector3()
          .fromBufferAttribute(n, first)
          .add(new THREE.Vector3().fromBufferAttribute(n, next))
          .normalize();
        n.setXYZ(first, mean.x, mean.y, mean.z);
        n.setXYZ(next, mean.x, mean.y, mean.z);
      }
    f.put(ribbon, scarf, cloth, ZERO, ZERO, UNIT, (i) => pigment[i]);
    ends.push({ centres, seg });
  }
  return ends;
}

function conductor(f, b) {
  const { oval, line, cyl } = f;
  const bear = sub(b, 'The air-mail conductor', [-1.128, 1.218, 0.546]);
  const tail = sub(bear, 'Ringed tail', [-0.191, 0.109, 0.067]);
  const plume = tailFur(f, tail);
  // Pip can lean, brace and spring back around his planted left paw.
  const coat = sub(bear, 'Coat and shoulders');
  const tunic = new THREE.SphereGeometry(1, 20, 15);
  const body = tunic.attributes.position;
  for (let i = 0; i < body.count; i++) {
    const h = body.getY(i);
    body.setXYZ(i, body.getX(i) * 0.222, h * 0.242 + 0.016, body.getZ(i) * 0.152 + h * 0.139 - 0.14);
  }
  tunic.computeVertexNormals();
  f.put(coat, uniform, tunic);
  oval(coat, custard, [0, 0.107, 0.055], [0.102, 0.073, 0.064], 13);
  for (const s of sides) {
    oval(coat, capBlue, [0.112 * s, 0.115, 0.058], [0.082, 0.079, 0.081], 14, [0, 0, s * -0.38]);
    oval(coat, gold, [0.072 * s, 0.075, 0.133], [0.015, 0.015, 0.011], 8);
  }
  const band = sub(coat, 'Knot', [0, 0.166, 0.046]);
  oval(band, scarf, ZERO, [0.197, 0.062, 0.156], 17);
  oval(band, scarfEdge, [0, -0.026, 0.008], [0.186, 0.055, 0.144], 14);
  oval(band, scarf, [-0.11, -0.037, 0.097], [0.065, 0.061, 0.057], 11);
  const ribbon = sub(band, 'Scarf ends', [-0.147, -0.02, 0.121]);
  const streamers = scarfEnds(f, ribbon);

  // Left paw rests over the window frame. The other lifts from the shoulder.
  oval(bear, uniform, [-0.151, 0.084, 0.05], [0.091, 0.084, 0.121], 12);
  cyl(bear, gold, [-0.155, 0.071, 0.137], 0.068, 0.019, AZ, 14);
  oval(bear, pawFur, [-0.158, 0.052, 0.188], [0.068, 0.054, 0.068], 14);
  for (let j = -1; j <= 1; j++)
    oval(bear, cinnamon, [-0.159 + j * 0.032, 0.039, 0.231], [0.022, 0.029, 0.029], 9);
  const arm = sub(coat, 'All aboard', [0.213, 0.105, 0.076]);
  oval(coat, uniform, [0.181, 0.111, 0.057], [0.075, 0.069, 0.072], 12);
  line(arm, uniform, [-0.024, 0, -0.015], [0.128, 0.004, 0.071], 0.069, 12, 0.056);
  line(arm, brass, [0.092, 0, 0.054], [0.112, 0, 0.066], 0.059, 12);
  const paw = sub(arm, 'Wave', [0.179, 0, 0.108]);
  oval(paw, pawFur, ZERO, [0.072, 0.067, 0.056], 14);
  oval(paw, pads, [-0.006, 0, 0.05], [0.032, 0.031, 0.009], 10);
  for (let j = -1; j <= 1; j++) {
    const u = 0.059 - Math.abs(j) * 0.016,
      v = j * 0.042;
    oval(paw, pawFur, [u, v, 0], [0.034, 0.03, 0.038], 10);
    oval(paw, pads, [u, v, 0.034], [0.014, 0.013, 0.007], 7);
  }
  const head = sub(coat, 'Panda', [0, 0.334, 0.136]);
  return animatePip({ head, coat, band, tail, plume, ribbon, streamers, arm, paw, ...engineerHead(f, head) });
}

// Six stars, one for each stop. The inlay follows the curvature of the
// boiler, disappearing under each brass hoop and emerging on the next bay.
function nightMail(f, group, coach) {
  const { put, plaque, pipe, cyl, oval, line } = f;
  const bright = paint(0xffe28a, 'metal'),
    gilt = paint(0xfcb544, 'metal');
  const warm = paint(0xe78d34, 'metal'),
    pearl = paint(0xffd576, 'amber');
  const facets = starChart.map(() => []);
  for (const s of sides) {
    const surface = (x, a, r) => [x, 1.173 + Math.sin(a) * r, s * Math.cos(a) * r];
    const points = [[-0.454, 0.676], ...starChart, [0.805, 0.637]];
    pipe(
      group,
      gilt,
      points.map(([x, a]) => surface(x, a, 0.448)),
      0.0056,
      44,
      5
    );
    for (const [j, [x, a, size]] of starChart.entries()) {
      const tip = (i) => {
        const u = (PI * i) / 4,
          d = i % 2 ? size * 0.294 : size;
        return surface(x - s * d * Math.sin(u), a + (d * Math.cos(u)) / 0.444, 0.445);
      };
      for (let i = 0; i < 8; i++) {
        facets[j].push(...surface(x, a, 0.472), ...tip(i), ...tip(i + 1));
      }
      const r = size * 0.159;
      oval(group, pearl, surface(x, a, 0.47), [r, r, r], 6);
    }
    // Gilded faired wings sweep back from the star on the headlamp.
    const wing = [0, HALF - s * 0.346, 0];
    for (let i = 0; i < 3; i++) {
      const span = 0.304 - i * 0.056,
        h = 0.103 - i * 0.056;
      const feather = [
        [0.024, 0.031 - i * 0.032],
        [span, h],
        [span - 0.017, h - 0.028],
        [span - 0.049, h - 0.047],
        [0.033, -0.005 - i * 0.032],
      ];
      plaque(
        group,
        i === 0 ? bright : gilt,
        [1.356, 1.923, 0],
        feather.map(([d, y]) => [-s * d, y]),
        0.018,
        0.003,
        wing
      );
    }
    // A crescent and fine pinstripes on each side of the barrel roof.
    const z = 0.453 * s,
      top = (u) => 2.097 - 0.102 * (u / 0.735) ** 2;
    const axis = [-HALF + s * 0.171, 0, 0];
    const moon = [
      [0.058, 0.119],
      [-0.006, 0.128],
      [-0.071, 0.108],
      [-0.115, 0.059],
      [-0.127, -0.009],
      [-0.103, -0.075],
      [-0.045, -0.12],
      [0.022, -0.125],
      [0.084, -0.095],
      [0.123, -0.037],
      [0.071, -0.055],
      [0.014, -0.049],
      [-0.024, -0.01],
      [-0.03, 0.046],
      [0.003, 0.093],
    ];
    plaque(group, gilt, [-1.112, top(z) + 0.008, z], moon, 0.012, 0.002, axis);
    plaque(group, bright, [-1.044, top(z) + 0.011, z], star(0.049, 4), 0.01, 0.002, axis);
    for (const d of [0.636, 0.683]) {
      line(
        group,
        d < 0.66 ? bright : gilt,
        [-1.79, top(d) + 0.002, s * d],
        [-0.454, top(d) + 0.002, s * d],
        d < 0.66 ? 0.006 : 0.004,
        6
      );
    }
  }
  // Both liveries use the very same facets. Keep each pair together at
  // the end of the sprung body's existing metal batch for selective drawing.
  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.Float32BufferAttribute(facets.flat(), 3));
  stars.computeVertexNormals();
  put(coach, bright, stars, ZERO, ZERO, UNIT, (i) => (i % 6 < 3 ? bright : gilt).color);

  // The eight rays rise out of the cast iron, behind the train number.
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      len = i % 4 === 0 ? 0.319 : i % 2 === 0 ? 0.25 : 0.285;
    const w = i % 2 === 0 ? 0.044 : 0.031;
    const ray = [
      [0, 0.163],
      [w, 0.207],
      [0, len],
      [-w, 0.207],
    ];
    plaque(group, i % 2 === 0 ? bright : warm, [1.413, 1.173, 0], ray, 0.021, 0.002, [0, HALF, a, 'YXZ']);
  }
  cyl(group, gilt, [1.34, 1.861, 0], 0.04, 0.116, ZERO, 12, 0.027);
  oval(group, warm, [1.346, 1.921, 0], [0.042, 0.066, 0.068], 10);
  plaque(group, bright, [1.364, 1.927, 0], star(0.123), 0.036, 0.005, FRONT);
  cyl(group, warm, [1.403, 1.927, 0], 0.041, 0.014, AX, 16);
  oval(group, pearl, [1.412, 1.927, 0], [0.016, 0.032, 0.032], 10);
}

/** A complete locomotive. Move and rotate group to follow the railway.
 *  stack and headlight are local Object3D anchors for the host's particles.
 *  setGala(on) switches between the standard and six-star Night Mail trim.
 *  All motion is evaluated from the supplied clock and signed rail distance.
 */
export function createLocomotive() {
  const group = new THREE.Group();
  group.name = 'Skyfold Express · 01';
  const f = foundry();
  const turnWheels = chassis(f, group);
  const coach = sub(group, 'Sprung body');
  runningBoards(f, coach);
  const headlight = boiler(f, coach);
  const { stack, bell, clapper } = steamWorks(f, coach);
  cabin(f, coach);
  const pose = conductor(f, coach);
  const regalia = sub(coach, 'Night Mail · six stars');
  regalia.visible = false;
  nightMail(f, regalia, coach);
  const patches = f.finish();
  const marks = postmarks(coach.children.find((m) => m.material?.name === 'Express · metal').geometry);
  function setGala(on) {
    const active = Boolean(on);
    if (active === regalia.visible) return;
    swapLivery(patches);
    regalia.visible = active;
    marks.display(active);
  }

  function update(
    timeSeconds = 0,
    distanceTraveled = 0,
    speed = 0,
    celebrate = false,
    guest = null,
    game = null
  ) {
    const moving = game?.motion === false ? 0 : Math.min(Math.abs(speed) / 1.35, 1);
    const phase = distanceTraveled / DRIVER;
    turnWheels(distanceTraveled);
    marks.update(game, regalia.visible);
    ride(coach, bell, clapper, timeSeconds, phase, moving, celebrate, game);
    pose(timeSeconds, moving, celebrate, guest, game);
  }
  update();
  return { group, update, stack, headlight, setGala };
}
