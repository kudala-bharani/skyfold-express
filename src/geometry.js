// The track has no hidden loading zone. It is an honest perspective illusion.
// Each island gets a different uniform scale about the player's future eye.
// Neighbouring rails coincide on the retina at that eye, even at different depths.
export const D = 23,
  ELEVATION = (13 * Math.PI) / 180,
  CY = 0.64;
export const EYE_X = 8.4,
  EYE_Y = 5.6;
const cosine = Math.cos(ELEVATION),
  sine = Math.sin(ELEVATION);
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;

export function eye({ x, y }) {
  return [x * EYE_X, CY + y * EYE_Y * cosine + D * sine, D * cosine - y * EYE_Y * sine];
}

// h is a signed difference in reciprocal scale, not a displacement. Summation
// permits several cuts with different vanishing points, in any solve order.
// Adjacent transformed points P'=(P+U)/w share a ray from C when
// w₂ - w₁ = h,  U₂ - U₁ = h*C. Collapse h to zero to weld the two worlds.
export function pieces(cuts) {
  let w = 0,
    ux = 0,
    uy = 0,
    uz = 0;
  const stations = [{ w, ux, uy, uz }];
  for (const cut of cuts) {
    const [cx, cy, cz] = eye(cut);
    const h = cut.h * cut.open;
    w += h;
    ux += h * cx;
    uy += h * cy;
    uz += h * cz;
    stations.push({ w, ux, uy, uz });
  }
  return stations.map((s) => {
    const scale = 1 / (1 + s.w - w / 2);
    return { scale, x: (s.ux - ux / 2) * scale, y: (s.uy - uy / 2) * scale, z: (s.uz - uz / 2) * scale };
  });
}
export function placed({ scale, x, y, z }, p) {
  return [p[0] * scale + x, p[1] * scale + y, p[2] * scale + z];
}
export function projected([x, y, z], view) {
  const up = (y - CY) * cosine - z * sine;
  const depth = (y - CY) * sine + z * cosine;
  return [(x * D - view.x * EYE_X * depth) / (D - depth), (up * D - view.y * EYE_Y * depth) / (D - depth)];
}

export const stations = [
  {
    name: 'Bramble Mill',
    season: 0,
    landmark: 'mill',
    sigil: 'sun',
    title: 'A letter from the north',
    note: 'Two sky whales are lost. The beacon keeper needs a jar of sunshine.',
    cuts: [[-0.63, 0, 0.54]],
    flat: true,
    bonus: [0.69, 0],
    radius: 0.142,
  },
  {
    name: 'Bellflower Pier',
    season: 0,
    landmark: 'harbour',
    sigil: 'anchor',
    title: 'A jar of sunshine',
    note: 'The balloonist sends down the last light of day. Keep it safe until nightfall.',
    cuts: [[0.59, 0.51, 0.46]],
    bonus: [-0.48, -0.41],
    radius: 0.157,
  },
  {
    name: 'Copper Junction',
    season: 1,
    landmark: 'clock',
    sigil: 'clock',
    title: 'Six o’clock',
    note: 'The clock chimes as the sun disappears. One more stop before the snow.',
    cuts: [
      [-0.64, 0.44, 0.33],
      [0.55, -0.48, 0.33],
    ],
    bonus: [0.47, 0.62],
    radius: 0.15,
  },
  {
    name: 'Firefly Falls',
    season: 1,
    landmark: 'falls',
    sigil: 'leaf',
    title: 'A song above the falls',
    note: 'The fireflies light your way. Listen for a whale above the rushing water.',
    cuts: [[0.47, -0.24, 0.48]],
    bonus: [-0.62, 0.51],
    drift: 0.27,
    radius: 0.175,
  },
  {
    name: 'Frostglass Peak',
    season: 2,
    landmark: 'dome',
    sigil: 'moon',
    title: 'Two shapes in the dark',
    note: 'The telescope finds a mother and her calf. The beacon is just ahead.',
    cuts: [
      [0.53, 0.48, 0.32],
      [-0.48, -0.45, 0.32],
    ],
    drift: 0.16,
    bonus: [0.16, -0.6],
    radius: 0.16,
  },
  {
    name: 'Northlight Beacon',
    season: 2,
    landmark: 'beacon',
    sigil: 'star',
    title: 'The whales are home.',
    note: 'Your light will guide them through the longest night.',
    cuts: [
      [-0.69, -0.34, 0.26],
      [0.49, -0.54, 0.26],
      [-0.41, 0.58, 0.26],
    ],
    drift: 0.105,
    bonus: [0.67, 0.59],
    radius: 0.148,
  },
];

export function makeLeg(index, variant = 0) {
  const src = stations[index];
  let seed = (variant * 7919 + index * 3361 + 8311) >>> 0;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sign = variant && variant % 2 ? -1 : 1;
  const cuts = src.cuts.map(([x, y, h], i) => {
    if (variant) {
      x = sign * Math.sign(x) * (0.39 + 0.28 * rng());
      y = src.flat ? 0 : Math.sign(y) * (0.26 + 0.3 * rng());
    }
    const at =
      src.cuts.length === 1 ? 0 : (i - (src.cuts.length - 1) * 0.5) * (src.cuts.length === 3 ? 3.08 : 4.4);
    return { x, y, originX: x, originY: y, at, h: h * Math.sign(x), open: 1 };
  });
  const bonus = {
    x: src.bonus[0] * sign,
    y: src.bonus[1],
    originX: src.bonus[0] * sign,
    originY: src.bonus[1],
    open: 1,
  };
  // Shuffled falls can start closer to the neutral pose. Keep a still
  // player outside the latch even at the innermost point of the drift.
  const drift = variant && src.landmark === 'falls' ? 0.19 : src.drift;
  return { ...src, index, cuts, bonus, variant, drift };
}
// One-dimensional play keeps the actual 3D sight lines. Spread targets on
// each side of center into separate lanes and smoothly supply the height.
// Fixed points for already joined cuts never move during a settings change.
export function setHorizontal(leg, on) {
  leg.horizontal = !!on;
  const points = leg.cuts.concat(leg.bonus);
  if (!on) {
    for (const p of points)
      if (p.open === 1) {
        p.x = p.originX;
        p.y = p.originY;
      }
    leg.profile = null;
    return;
  }
  for (const side of [-1, 1]) {
    const group = points
      .filter((t) => Math.sign(t.originX) === side)
      .sort((a, b) => Math.abs(a.originX) - Math.abs(b.originX));
    group.forEach((p, i) => {
      if (p.open !== 1) return;
      p.x = side * (group.length === 1 ? 0.605 : i === 0 ? 0.31 : 0.783);
      p.y = p.originY;
    });
  }
  leg.profile = points
    .filter((p) => p.open === 1)
    .map(({ x, y }) => ({ x, y }))
    .concat({ x: 0, y: 0 })
    .sort((a, b) => a.x - b.x);
}
export function trackHeight(leg, x) {
  if (leg.flat) return 0;
  const path = leg.profile;
  if (x <= path[0].x) return path[0].y;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (x <= b.x) return mix(a.y, b.y, ease((x - a.x) / (b.x - a.x)));
  }
  return path.at(-1).y;
}
export function driftTargets(leg, time, freeze = false) {
  if (!leg.drift || freeze || leg.horizontal) return;
  for (let i = 0; i < leg.cuts.length; i++) {
    const c = leg.cuts[i];
    if (c.open !== 1 || c.held) continue;
    c.x = c.originX + leg.drift * Math.sin(0.64 * time + i * 2.4);
    c.y = c.originY + leg.drift * Math.cos(0.82 * time + i * 1.3);
  }
}
export function distance(a, b) {
  return Math.hypot(a.x - b.x, (a.y - b.y) * 0.8);
}
export function detect(leg, view, { stars = true, wide = false, locked = -1, hunt = false } = {}) {
  const targets = leg.cuts.slice();
  if (stars) targets.push(leg.bonus);
  let best = null;
  targets.forEach((target, i) => {
    if (target.open !== 1) return;
    const star = target === leg.bonus;
    if (hunt && !star) return;
    const radius = (star ? 0.118 : leg.radius) * (wide ? 1.45 : 1);
    const d = leg.horizontal ? Math.abs(target.x - view.x) : distance(target, view);
    const ratio = d / radius;
    const reachable = ratio <= (locked === i ? 1.35 : 1);
    if (
      !best ||
      (locked === i && reachable) ||
      ((best.i !== locked || !best.reachable) && ratio < best.ratio)
    )
      best = { i, target, star, radius, d, ratio, reachable };
  });
  return best;
}
// Select the rail with the resting layout, then point at its current,
// moving end. A motionless player should never get conflicting directions
// because a different island has started to drift into range.
export function nearestRail(leg, view, previous) {
  const d = (c) =>
    leg.horizontal
      ? Math.abs(c.x - view.x)
      : Math.hypot((c.originX ?? c.x) - view.x, ((c.originY ?? c.y) - view.y) * 0.8);
  let best = previous?.open === 1 ? previous : undefined;
  let score = best ? d(best) - 0.125 : Infinity;
  for (const c of leg.cuts) {
    if (c.open !== 1 || c === previous) continue;
    const next = d(c);
    if (next < score) {
      best = c;
      score = next;
    }
  }
  return best;
}
export function markPositions(leg) {
  const [x, y, z] = eye(leg.bonus),
    p = [0.65, 3.76, -1.8];
  // Two reliefs of a brass star only appear whole from this hidden viewpoint.
  return [-0.135, 0.135].map((t) => [
    p[0] + (x - p[0]) * t,
    p[1] + (y - p[1]) * t,
    p[2] + (z - p[2]) * t,
    1 - t,
  ]);
}

// input timestamps in milliseconds. Accommodate high-refresh-rate monitors.
// A blink that arrived a little late counts at the original *visible* pose.
export class SightHistory {
  constructor() {
    this.clear();
  }
  clear() {
    this.frames = [];
  }
  push(now, index, view) {
    this.frames.push({ now, index, x: view.x, y: view.y });
    while (this.frames.length > 256 || now - this.frames[0].now > 450) this.frames.shift();
  }
  at(now, ageMs) {
    const t = now - clamp(Number.isFinite(ageMs) ? ageMs : 0, 0, 300);
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i];
      if (f.now <= t + 5) return t - f.now < 115 ? f : null;
    }
    return null;
  }
}
