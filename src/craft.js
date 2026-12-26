import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU } from './geometry.js';

// A small kit of miniature, painted wood and enamel parts. Every static kit
// bakes into one draw per finish, including the colour and occlusion of details.
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function randomSeed(seed = 3) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const cache = new Map();
function geo(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}
export const finishes = {
  paint: new T.MeshStandardMaterial({ roughness: 0.83, metalness: 0.015, vertexColors: true }),
  metal: new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0.56, vertexColors: true }),
  soft: new T.MeshStandardMaterial({ roughness: 1, vertexColors: true, flatShading: true }),
  glow: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: T.DoubleSide }),
  rim: new T.MeshStandardMaterial({
    roughness: 0.62,
    metalness: 0.14,
    vertexColors: true,
    side: T.DoubleSide,
  }),
};
for (const m of Object.values(finishes)) m.userData.shared = true;
const black = new T.Color('#000000');
export function tint(c, f) {
  return new T.Color(c).multiplyScalar(f);
}
const a = V(),
  b = V(),
  unit = V(0, 1, 0),
  vec = V(),
  normal = V(),
  q = new T.Quaternion(),
  mat = new T.Matrix4(),
  norm = new T.Matrix3();
const euler = new T.Euler(),
  rgb = new T.Color();
const cube = geo('cube', () => new T.BoxGeometry());
export class Kit {
  constructor() {
    this.buffers = {};
  }
  shape(g, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rot = null, finish = 'paint', shade = 0.06) {
    const out = (this.buffers[finish] ??= { positions: [], normals: [], colors: [], indices: [] });
    const start = out.positions.length / 3;
    const p = g.attributes.position,
      n = g.attributes.normal;
    if (rot?.isQuaternion) q.copy(rot);
    else if (rot) q.setFromEuler(euler.set(...rot));
    else q.identity();
    mat.compose(a.set(x, y, z), q, b.set(sx, sy, sz));
    norm.getNormalMatrix(mat);
    rgb.set(c ?? black);
    for (let i = 0; i < p.count; i++) {
      vec.fromBufferAttribute(p, i).applyMatrix4(mat);
      normal.fromBufferAttribute(n, i).applyMatrix3(norm).normalize();
      const occlusion = finish === 'glow' ? 1 : 1 - shade * (1 - normal.y);
      out.positions.push(vec.x, vec.y, vec.z);
      out.normals.push(normal.x, normal.y, normal.z);
      out.colors.push(rgb.r * occlusion, rgb.g * occlusion, rgb.b * occlusion);
    }
    if (g.index) for (const v of g.index.array) out.indices.push(start + v);
    else for (let i = 0; i < p.count; i++) out.indices.push(start + i);
    return this;
  }
  box(c, x, y, z, w, h, d, rot = null, finish, bevel = 0) {
    if (bevel > 0) {
      const rounded = geo('b' + [w, h, d, bevel], () => new RoundedBoxGeometry(w, h, d, 1, bevel));
      return this.shape(rounded, c, x, y, z, 1, 1, 1, rot, finish);
    }
    return this.shape(cube, c, x, y, z, w, h, d, rot, finish);
  }
  ball(c, x, y, z, w, h = w, d = w, seg = 10, finish, rot) {
    return this.shape(
      geo('ball' + seg, () => new T.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.62)))),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      rot,
      finish,
      0.12
    );
  }
  rock(c, x, y, z, w, h = w, d = w, rot = null, detail = 0) {
    return this.shape(
      geo('rock' + detail, () => new T.DodecahedronGeometry(1, detail)),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      rot,
      'soft',
      0.16
    );
  }
  tube(c, x, y, z, r1, r2, h, seg = 12, rot = null, finish) {
    const r = Math.max(r1, r2);
    if (r < 0.0001) return this;
    const k1 = +(r1 / r).toFixed(3),
      k2 = +(r2 / r).toFixed(3);
    return this.shape(
      geo('tube' + [k1, k2, seg], () => new T.CylinderGeometry(k1, k2, 1, seg)),
      c,
      x,
      y,
      z,
      r,
      h,
      r,
      rot,
      finish,
      0.09
    );
  }
  rod(c, from, to, r = 0.04, sides = 7, finish) {
    const v = V(...to).sub(V(...from));
    const center = V(...from).addScaledVector(v, 0.5);
    const len = v.length();
    if (len < 0.0001) return this;
    const rotation = new T.Quaternion().setFromUnitVectors(unit, v.normalize());
    return this.tube(c, center.x, center.y, center.z, r, r, len, sides, rotation, finish);
  }
  beam(c, from, to, w = 0.09, d = 0.09, finish) {
    const v = V(...to).sub(V(...from)),
      m = V(...from).addScaledVector(v, 0.5),
      len = v.length();
    if (!len) return this;
    return this.box(
      c,
      m.x,
      m.y,
      m.z,
      w,
      len,
      d,
      new T.Quaternion().setFromUnitVectors(unit, v.normalize()),
      finish
    );
  }
  ring(c, x, y, z, r, t = 0.035, rot = null, finish = 'metal', seg = 28) {
    const k = +(t / r).toFixed(3);
    return this.shape(
      geo('torus' + [k, seg], () => new T.TorusGeometry(1, k, 6, seg)),
      c,
      x,
      y,
      z,
      r,
      r,
      r,
      rot,
      finish
    );
  }
  star(c, x, y, z, s, rot = null, finish = 'metal', points = 5, ratio = 0.48) {
    const g = geo('star' + [points, ratio], () => {
      const sh = new T.Shape();
      for (let i = 0; i < 2 * points; i++) {
        const rad = i % 2 ? ratio : 1;
        const u = (TAU * i) / (2 * points);
        sh[i === 0 ? 'moveTo' : 'lineTo'](Math.sin(u) * rad, Math.cos(u) * rad);
      }
      sh.closePath();
      return new T.ExtrudeGeometry(sh, {
        depth: 0.11,
        bevelSize: 0.035,
        bevelThickness: 0.03,
        bevelSegments: 1,
      });
    });
    return this.shape(g, c, x, y, z, s, s, s, rot, finish);
  }
  merge(parent, shadow = true) {
    for (const [finish, out] of Object.entries(this.buffers)) {
      const g = new T.BufferGeometry();
      for (const [name, key] of [
        ['position', 'positions'],
        ['color', 'colors'],
        ['normal', 'normals'],
      ])
        g.setAttribute(name, new T.Float32BufferAttribute(out[key], 3));
      g.setIndex(out.indices);
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g, finishes[finish]);
      mesh.castShadow = mesh.receiveShadow = shadow && finish !== 'glow';
      parent.add(mesh);
    }
    this.buffers = {};
    return parent;
  }
  group(shadow = true) {
    return this.merge(new T.Group(), shadow);
  }
}

let softMap;
export function glowMap() {
  if (softMap) return softMap;
  const side = 96,
    data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const p = (x + y * side) * 4,
        r = Math.hypot((x + 0.5) / side - 0.5, (y + 0.5) / side - 0.5) * 2;
      data[p] = data[p + 1] = data[p + 2] = 255;
      data[p + 3] = Math.round(255 * Math.pow(Math.max(0, 1 - r * r), 3));
    }
  softMap = new T.DataTexture(data, side, side);
  softMap.magFilter = softMap.minFilter = T.LinearFilter;
  softMap.needsUpdate = true;
  softMap.userData.shared = true;
  return softMap;
}
export function halo(parent, x, y, z, size, color, opacity = 0.6) {
  const m = new T.SpriteMaterial({
    map: glowMap(),
    color,
    depthWrite: false,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
  const s = new T.Sprite(m);
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  parent.add(s);
  return s;
}
export function contact(parent, x, y, z, w, d, opacity = 0.4) {
  const s = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map: glowMap(),
      transparent: true,
      color: 0x24152a,
      opacity,
      depthWrite: false,
    })
  );
  s.rotation.x = -Math.PI / 2;
  s.position.set(x, y, z);
  parent.add(s);
  return s;
}
export function dispose(group) {
  const unique = new Set();
  group.traverse((o) => {
    if (o.geometry && !o.isSprite && !o.geometry.userData.shared) unique.add(o.geometry);
    for (const m of o.material ? [o.material].flat() : []) {
      if (m.userData.shared) continue;
      if (m.map && !m.map.userData.shared) unique.add(m.map);
      unique.add(m);
    }
  });
  group.removeFromParent();
  for (const resource of unique) resource.dispose();
}
