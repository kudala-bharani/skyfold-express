import * as T from 'three';
import { clamp, ease, markPositions, mix, placed, TAU } from './geometry.js';
import { V, randomSeed } from './craft.js';
import { glints, thread } from './streamers.js';

const { sin, cos, PI } = Math;
// A thread grows out of each rail, even if this is the middle gap and
// its two islands are still transformed by other, unsolved cuts.
export function stitchFrame(transforms, cut, id, side) {
  const rivet = [cut.at, 0.032, 0.43 * side];
  const a = V(...placed(transforms[id], rivet)),
    b = V(...placed(transforms[id + 1], rivet));
  const dist = a.distanceTo(b);
  const across = b.clone().sub(a);
  across
    .set(across.z, 0, -across.x)
    .normalize()
    .multiplyScalar(Math.sign(cut.h) || 1);
  const height = Math.min(2.3, dist * 0.245);
  return { a, b, across, side, height };
}
export function seamPoint(path, t, turn, out) {
  const { a, b, across, height, side } = path;
  const envelope = sin(t * PI) * height;
  // Two strands of mail thread cross twice and uncurl as the seam shuts.
  const angle = t * TAU * 1.26 - turn;
  out.lerpVectors(a, b, t).addScaledVector(across, side * envelope * (0.51 * cos(angle) + 0.14));
  out.y += envelope * (0.78 + 0.26 * side * sin(angle) + 0.13 * cos(t * TAU));
  return out;
}
// Delivered stars land precisely on the raised badge on the left cab door.
export function deliveryPoint(a, b, t, out) {
  const p = ease(t);
  out.lerpVectors(a, b, p);
  const arc = sin(t * PI);
  out.x += arc * (0.78 + 0.88 * sin(PI * 1.51 * t));
  out.y += arc * (1.2 - 0.54 * cos(TAU * t));
  out.z += arc * 1.39;
  return out;
}
function medal(parent) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (i * TAU) / 10;
    const r = i % 2 ? 0.54 : 1;
    shape[i ? 'lineTo' : 'moveTo'](r * sin(angle), r * cos(angle));
  }
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSize: 0.094,
    bevelThickness: 0.15,
    bevelSegments: 2,
  });
  geo.center();
  const body = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color: '#ffb51b',
      metalness: 0.38,
      roughness: 0.27,
      emissive: '#ad4f06',
      emissiveIntensity: 0.51,
    })
  );
  const inlay = new T.Mesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({ color: '#fff2a5', side: T.DoubleSide, toneMapped: false })
  );
  inlay.position.z = 0.258;
  inlay.scale.setScalar(0.816);
  body.add(inlay);
  body.visible = false;
  parent.add(body);
  return body;
}

export function firelight(parent) {
  const root = new T.Group();
  root.name = 'Postmaster’s silk';
  parent.add(root);
  const stream = [thread(root, 64), thread(root, 64)];
  const runner = [thread(root, 32), thread(root, 32)];
  const dust = glints(root, 184),
    parcel = medal(root),
    tail = thread(root, 42);
  const rng = randomSeed(851228);
  const motes = Array.from({ length: 24 }, (_, i) => ({
    k: (i + rng() * 0.6) / 24,
    theta: TAU * rng(),
    spin: 1.2 + 2.25 * rng(),
    radius: 0.04 + rng() * 0.12,
    life: rng(),
    hue: rng() > 0.72 ? 1 : 0,
  }));
  const point = V(0, 0, 0);
  function star(game, transforms, cam) {
    const age = game.clock - game.starAt;
    if (!game.wonStar || age < 0 || !(age < 1.25)) return;
    const t = clamp(age / 0.98);
    const a = V(...markPositions(game.leg)[0].slice(0, 3));
    const b = V(...placed(transforms[0], [game.trainX - 1.113, 0.999, 0.67]));
    const size = transforms[0].scale;
    const intensity = 1 - ease((age - 0.91) / 0.34);
    const scale = (0.286 + 0.111 * sin(PI * t) - 0.231 * ease((t - 0.65) / 0.35)) * intensity;
    deliveryPoint(a, b, t, parcel.position);
    parcel.visible = scale > 0.003;
    parcel.scale.setScalar(scale * size);
    parcel.quaternion.copy(cam.quaternion);
    parcel.rotateY(-TAU * ease(t));
    parcel.rotateZ(0.31 * sin(TAU * t) - 0.069 * sin(t * PI * 3));
    const start = Math.max(0, (age - 0.42) / 0.98);
    tail.draw(
      (u, out) => {
        deliveryPoint(a, b, mix(start, t, u), out);
        return 0.32 * (0.01 + 0.99 * u) * size;
      },
      intensity * ease(age / 0.13)
    );
    for (const m of motes) {
      const u = (age - 0.012 - m.k * 0.54) / 0.98;
      if (u < 0 || u > 1) continue;
      const r = m.k * (0.34 + 0.39 * sin(PI * u));
      const roll = m.theta + age * m.spin;
      deliveryPoint(a, b, u, point);
      dust.put(
        point.x + r * cos(roll),
        point.y + r * sin(roll),
        point.z + 0.2 * m.k,
        m.radius * (1.15 - m.k * 0.46),
        roll,
        intensity * ease(u / 0.08),
        m.hue
      );
    }
    if (age > 0.85) {
      const q = clamp((age - 0.85) / 0.4);
      dust.put(b.x, b.y, b.z + 0.06, size * 0.64 * sin(PI * q), 0.14 + 0.39 * q, 1 - q * 0.77);
    }
  }
  function pull(game, transforms) {
    const { c, id, p } = game.folding;
    if (p < 0.197 || p >= 0.81) return;
    const head = ease((p - 0.221) / 0.256);
    const power = ease((p - 0.2) / 0.15) * (1 - ease((p - 0.744) / 0.065));
    const turn = (p - 0.18) * 4.63;
    for (let j = 0; j < 2; j++) {
      const path = stitchFrame(transforms, c, id, j === 0 ? -1 : 1);
      const hue = j === 0 ? 0 : 0.94;
      // Opposed heads cross in the air. The path ends at the actual steel,
      // which stays visible until the bridge fully closes.
      const resolve = (t, out) => seamPoint(path, j ? 1 - t : t, turn, out);
      stream[j].draw(
        (t, out) => {
          resolve(head * t, out);
          return (0.146 + 0.155 * sin(PI * t) + 0.122 * t * t) * (0.82 + 0.21 * power);
        },
        power,
        hue
      );
      resolve(head, point);
      const light = ease((p - 0.206) / 0.061);
      dust.put(point.x, point.y + 0.021, point.z, 0.51 + 0.16 * sin(p * 17), p * 2.68, power, hue);
      for (const m of motes) {
        const u = (m.k + 0.34 * p) % 1;
        const radius = 0.48 * sin(PI * u);
        const angle = m.theta + m.spin * turn * 2;
        resolve(head * u, point);
        const twinkle = 0.66 + 0.34 * sin(TAU * m.life + p * 42);
        dust.put(
          point.x + radius * cos(angle),
          point.y + radius * sin(angle),
          point.z + radius * 0.31 * cos(angle),
          (0.061 + m.radius) * twinkle,
          angle,
          power * light,
          hue
        );
      }
    }
  }
  function runners(game, transforms) {
    const f = game.folding;
    if (!f || f.p < 0.779) return;
    const age = (f.p - 0.79) * game.times.fold + (game.phase === 'cross' ? game.time : 0);
    if (age < 0 || age > 1.3) return;
    const alpha = ease(age / 0.078) * (1 - ease((age - 0.56) / 0.73));
    const width = 9.4 * ease(age / 1.36) + 0.13;
    // Traveling reflection on rail tops after the mechanical latch closes.
    // Never paint over a still-open gap on either side of the latch.
    const cuts = game.leg.cuts;
    const left =
      cuts
        .slice(0, f.id)
        .filter((c) => c.open > 0)
        .at(-1)?.at ?? -25;
    const right = cuts.slice(f.id + 1).find((c) => c.open > 0)?.at ?? 25;
    const tr = transforms[f.id];
    // A narrow gold shower and a double star mark the contact point.
    const cx = f.c.at * tr.scale + tr.x,
      flash = ease(age / 0.063) * (1 - ease((age - 0.089) / 0.48));
    if (flash > 0.001) {
      dust.put(cx, tr.y + 0.12, tr.z + 0.18, 1.04 * tr.scale, 0.08 + age * 0.54, flash);
      dust.put(cx, tr.y + 0.12, tr.z + 0.19, 0.63 * tr.scale, 0.91 + age, -0.01 + 0.98 * flash);
    }
    for (const m of motes) {
      const p = clamp((age - 0.025 - m.life * 0.067) / (0.56 + m.k * 0.39));
      if (p <= 0 || p >= 1) continue;
      const distance = p * (0.56 + 1.02 * m.life) * tr.scale;
      const x = cx + Math.cos(m.theta) * distance;
      const z = tr.z + Math.sin(m.theta) * distance;
      const y = tr.y + 0.087 + tr.scale * Math.sin(Math.PI * p) * (0.18 + 1.15 * m.k);
      dust.put(x, y, z, m.radius * 1.45, p * m.spin + age, 1 - ease((p - 0.38) / 0.62), m.hue);
    }
    for (let j = 0; j < 2; j++) {
      const s = j === 0 ? -1 : 1;
      const limit = s < 0 ? f.c.at - left : right - f.c.at;
      const extent = Math.min(width, limit);
      const z = 0.43;
      const x0 = f.c.at * tr.scale + tr.x;
      const y = 0.043 * tr.scale + tr.y;
      runner[j].draw((t, out) => {
        const dist = extent * t;
        out.set(x0 + tr.scale * dist * s, y, z * tr.scale + tr.z);
        return 0.32 * ease((dist - width + 4) / 4) * (0.75 + 0.25 * sin(t * PI));
      }, alpha);
      for (const m of motes) {
        const dist = width - 3 * m.k;
        if (dist < 0 || dist > limit) continue;
        dust.put(
          x0 + tr.scale * dist * s,
          y + 0.027 + sin(m.k * PI) * (0.05 + m.life * 0.37),
          tr.z + z * tr.scale + 0.09 * cos(m.theta),
          m.radius * 1.22,
          age * m.spin * 2,
          alpha * (1 - m.k),
          m.hue
        );
      }
      if (width <= limit)
        dust.put(x0 + tr.scale * width * s, y, z * tr.scale + tr.z, 0.32, 0.21 + age, alpha);
    }
  }
  function update(game, transforms, cam, replay = false) {
    root.visible = false;
    if (replay || !game.motion || !transforms || !['align', 'fold', 'cross'].includes(game.phase)) return;
    const collect = game.wonStar && game.clock - game.starAt < 1.25;
    const closure = game.phase === 'fold' || (game.phase === 'cross' && game.time < 1.31);
    if (!collect && !closure) return;
    for (let j = 0; j < 2; j++) stream[j].mesh.visible = runner[j].mesh.visible = false;
    parcel.visible = tail.mesh.visible = false;
    dust.begin();
    if (collect) star(game, transforms, cam);
    if (game.phase === 'fold') pull(game, transforms);
    if (closure) runners(game, transforms);
    dust.finish();
    root.visible = true;
  }
  return {
    root,
    update,
    get starPosition() {
      return root.visible && parcel.visible ? parcel.position : null;
    },
  };
}
