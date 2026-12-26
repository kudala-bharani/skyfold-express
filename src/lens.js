import { V } from './craft.js';
import { D, EYE_X, EYE_Y, ELEVATION, eye, ease, mix, pieces, placed } from './geometry.js';

// Camera paths use width at a focal plane. Off-axis projection is essential:
// looking AT the track while moving would put two points on a different ray.
export function windowShot(view, n, aspect) {
  const planeW = Math.max((aspect < 1 ? 15.9 : 16.68) + n * 1.82, 11.16 * aspect),
    planeH = planeW / aspect;
  const position = V(...eye(view));
  const target = position.clone().add(V(0, -D * Math.sin(ELEVATION), -D * Math.cos(ELEVATION)));
  return {
    position,
    target,
    ratio: planeH / D,
    ox: (-view.x * EYE_X) / planeW,
    oy: (view.y * EYE_Y) / planeH,
  };
}
export function lens(position, target, w, aspect, ox = 0, oy = 0) {
  return { position, target, ratio: w / position.distanceTo(target) / aspect, ox, oy };
}
export function blend(a, b, f) {
  if (f <= 0) return a;
  if (f >= 1) return b;
  const position = a.position.clone().lerp(b.position, f);
  const target = a.target.clone().lerp(b.target, f);
  return {
    position,
    target,
    ratio: mix(a.ratio, b.ratio, f),
    ox: mix(a.ox, b.ox, f),
    oy: mix(a.oy, b.oy, f),
  };
}
export function applyShot(cam, shot, w, h) {
  cam.fov = (2 * Math.atan(shot.ratio / 2) * 180) / Math.PI;
  cam.setViewOffset(w, h, w * shot.ox, h * shot.oy, w, h);
  cam.position.copy(shot.position);
  cam.lookAt(shot.target);
  cam.updateMatrixWorld();
}
const levelLook = { x: 0, y: 0 };
export function homeShot(t, aspect, motion, look = levelLook, age = 3) {
  const mov = motion ? Math.sin(t * 0.265) : 0;
  const portrait = aspect < 1.06;
  const reveal = motion ? 1 - ease((age - 0.34) / 1.72) : 0;
  const follow = motion ? 1 - reveal : 0;
  const pos = V(
    3.73 + mov * 0.24 + 0.89 * reveal + 0.56 * follow * look.x,
    2.5 + 0.085 * mov - 0.66 * reveal + 0.29 * follow * look.y,
    4.68 - 0.83 * reveal - 0.23 * look.x * follow
  );
  const aim = V(0, 1.086, 0);
  if (portrait)
    return lens(pos, aim, Math.max(4.51, 5.39 * aspect), aspect, 0.014, aspect > 0.8 ? 0.02 : -0.004);
  const w = Math.max(7.76, 4.16 * aspect) * (1 - 0.075 * reveal);
  return lens(pos, aim, w, aspect, -0.184, 0);
}

// The camera is just outside the cab. Let the world move behind Pip
// while his face stays framed in the engine window across aspect ratios.
export function cabShot(game, aspect) {
  const near = game.motion ? 1 : 0,
    { x, y } = game.view;
  const target = V(-1.046, 1.456, 0.683);
  const position = V(-0.115 + x * 0.48 * near, 1.802 + y * 0.37 * near, 3.28 - x * 0.118 * near);
  return lens(position, target, Math.max(1.42, 1.526 * aspect), aspect, 0, 0.038);
}

export function focusOf(cuts, id) {
  const c = cuts[id],
    gs = pieces(cuts);
  const a = V(...placed(gs[id], [c.at, 0, 0])),
    b = V(...placed(gs[id + 1], [c.at, 0, 0]));
  return { a, b, center: a.clone().lerp(b, 0.5) };
}
export function revealShot(cuts, id, aspect) {
  const { center } = focusOf(cuts, id);
  const c = cuts[id],
    sign = Math.sign(c.x);
  center.y += 0.21;
  const pos = center.clone().add(V(-sign * 16.8, 11.88, 14.4));
  return lens(pos, center, Math.max(16.6 + cuts.length * 1.39, 11.7 * aspect), aspect, 0, 0);
}
export function foldShot(game, aspect) {
  const base = windowShot(game.eye, game.leg.cuts.length, aspect);
  const f = game.folding;
  if (!game.motion)
    return game.phase === 'align' && game.look && game.lookAt >= 0
      ? revealShot(game.leg.cuts, game.lookAt, aspect)
      : base;
  if (f && game.phase !== 'align') {
    const side = revealShot(game.leg.cuts, f.id, aspect);
    const degree = ease((f.p - 0.061) / 0.344) * (f.last ? 1 : 1 - ease((f.p - 0.731) / 0.269));
    return blend(base, side, degree);
  }
  if (game.inspect > 0 && game.lookAt >= 0) {
    return blend(base, revealShot(game.leg.cuts, game.lookAt, aspect), ease(game.inspect));
  }
  return base;
}
// Each departure has its own arc, blocking and focal width. All points
// are relative to the engine, so the wheels stay in contact during the move.
//                   yaw start/end    height     push   aim x/y      min height
const excursions = [
  [0.92, 0.19, 2.87, 1.59, 7.69, 0.21, 1.14, 4.43], // Mill, low and close
  [-0.87, 0.48, 4.63, 2.35, 8.53, 0.35, 1.36, 5.25], // Pier, move past the cab
  [1.08, -0.14, 2.04, 1.83, 8.73, 0.26, 1.18, 4.78], // Clock, side silhouette
  [-0.89, -0.03, 1.45, 4.06, 8.11, 0.51, 1.11, 5.17], // Falls, climb into spray
  [0.73, -0.35, 7.23, 2.31, 8.18, 0.31, 1.14, 5.55], // Peak, crane over the roof
  [0.71, 0.36, 2.37, 2.16, 7.93, 0.24, 1.21, 4.78], // Beacon, jar of sunshine
];
export function passingShot(x, q, aspect, index = 0, look = levelLook, approach = 0) {
  const [start, finish, high, low, radius, aimX, aimY, frame] = excursions[index];
  const u = ease((q - 0.055) / 0.79);
  const surge = Math.sin(u * Math.PI);
  const entry = approach ? Math.sign(approach) * Math.abs(start) : start;
  const yaw = mix(entry, finish, u) + 0.295 * look.x;
  const boom = mix(high, low, u) + 0.955 * look.y - (index === 0 ? 0.74 : 0.23) * surge;
  const d = radius - 0.57 * surge;
  const pos = V(x + d * Math.sin(yaw), Math.max(0.56, boom), d * Math.cos(yaw));
  const target = V(x + aimX, aimY + 0.099 * look.y, -0.14);
  const moving = lens(
    pos,
    target,
    Math.max(5.75, frame * aspect) * (1 + 0.134 * (1 - surge)),
    aspect,
    0,
    0.015
  );
  if (index === 5) {
    // Lead the rising jar with a little sky above it, clear of the live
    // camera controls. Tall screens already have headroom. The arrival
    // blend releases this framing as the light reaches the beacon.
    const lift = ease((q - 0.39) / 0.37) * ease((aspect - 0.47) / 0.55);
    const headroom = mix(0.208, 0.126, ease((aspect - 1.06) / 0.43));
    const handoff = lens(
      V(x + mix(6.74, 2.14, ease(q)), 3.17 + 0.75 * Math.cos(q * 5.7), 8.39),
      V(x + 0.88, 1.13, -0.46),
      Math.max(8.83, 5.91 * aspect) * (1 + 0.133 * lift),
      aspect,
      0,
      0.047 * ease(q) - headroom * lift
    );
    return carriageArc(moving, handoff, ease((q - 0.292) / 0.318));
  }
  return moving;
}
// Interpolating Cartesian positions across the front of the train can
// cut through the arc and unintentionally zoom past the subject. Interpolate
// bearing, elevation, optical distance and framing width independently.
export function carriageArc(a, b, f) {
  if (f <= 0) return a;
  if (f >= 1) return b;
  const from = a.position.clone().sub(a.target),
    to = b.position.clone().sub(b.target);
  const ra = from.length(),
    rb = to.length();
  const yaw = mix(Math.atan2(from.x, from.z), Math.atan2(to.x, to.z), f);
  const pitch = mix(Math.asin(from.y / ra), Math.asin(to.y / rb), f);
  const distance = mix(ra, rb, f);
  const focus = ease(f) * 0.42 + f * 0.58;
  const target = a.target.clone().lerp(b.target, focus);
  const radius = Math.cos(pitch) * distance;
  const position = target
    .clone()
    .add(V(radius * Math.sin(yaw), distance * Math.sin(pitch), radius * Math.cos(yaw)));
  const ratio = (mix(a.ratio * ra, b.ratio * rb, f) * (1 + 0.048 * Math.sin(f * Math.PI))) / distance;
  return { position, target, ratio, ox: mix(a.ox, b.ox, f), oy: mix(a.oy, b.oy, f) };
}
export function arrivalShot(game, aspect) {
  const x = game.endX;
  const still = game.motion ? 1 : 0;
  const arc = game.phase === 'arrived' ? Math.sin(game.time * 0.249) * still : 0;
  const small = aspect < 1;
  if (game.last) {
    const aim = V(x - 1.94, 2.47, -2.82);
    // In live play the calf passes behind the controls. Follow it up
    // after the beacon lights, then settle before the camera switches off.
    const follow =
      game.motion && game.phase === 'cross'
        ? ease(game.liveFraming ?? Number(!!game.live)) *
          ease((game.time - 5.1) / 1.85) *
          ease((game.times.cross - game.time) / 1.08)
        : 0;
    return lens(
      V(x + 1.25 + arc * 0.511, 4.07, 12.5),
      aim,
      Math.max(17.48, 11.73 * aspect),
      aspect,
      0,
      0.044 - 0.086 * follow * ease((aspect - 0.5) / 0.48)
    );
  }
  const aim = V(x + 0.68, 1.296, -0.89);
  return lens(
    V(x + 4.38 + 0.52 * arc, 3.43, 8.77),
    aim,
    Math.max(8.35, 7.62 * aspect),
    aspect,
    0,
    small ? 0.02 : 0.047
  );
}
export function shotFor(game, aspect) {
  if (game.phase === 'greet') return cabShot(game, aspect);
  if (game.phase === 'home') return homeShot(game.clock, aspect, game.motion, game.ride, game.time);
  if (game.phase === 'align' || game.phase === 'fold') return foldShot(game, aspect);
  if (game.phase === 'arrived') return arrivalShot(game, aspect);
  const f = game.time,
    q = game.flight;
  if (!game.motion) return blend(foldShot(game, aspect), arrivalShot(game, aspect), ease(q));
  const moving = passingShot(game.trainX, q, aspect, game.index, game.ride, -game.folding?.c.x);
  if (f < 1.78) return carriageArc(foldShot(game, aspect), moving, ease(f / 1.78));
  const close = game.last ? ease((f - 3.89) / 2.45) : ease((q - 0.58) / 0.42);
  return carriageArc(moving, arrivalShot(game, aspect), close);
}
