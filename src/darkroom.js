import { V } from './craft.js';
import { clamp, ease, mix } from './geometry.js';
import { shotFor } from './lens.js';
import { postcardRatio } from './postcard.js';

const heroes = [0.19, 0.31, 1.18, 1.18, 1.18, 0.38];
const holds = [3.5, 3.65, 3.9, 3.55, 3.8, 5];
const center = Object.freeze({ x: 0, y: 0 });
const number = (n, fallback = 0) => (Number.isFinite(n) ? n : fallback);

// Times are relative to the arrival bell. The first instant is the moment
// the final joint locks, just before the locomotive begins to roll.
export function photoRange(game) {
  return { min: -game.times.cross, max: holds[game.index], hero: heroes[game.index] };
}

// Build only the data consumed by the scenery, train and camera. The route
// identity lets Railway reuse its existing model. Every other nested value
// is immutable and separate from the live Journey and its input history.
function freezeFrame(game, moment) {
  const { index, leg, motion, last, startX, endX } = game;
  const { cross, fold } = game.times;
  const arrived = moment >= 0;
  const time = arrived ? moment : cross + moment;
  const run = cross * (last ? 0.54 : 0.95);
  const flight = arrived ? 1 : clamp(time / run);
  const trainX = mix(startX, endX, ease(flight));
  // The derivative of Journey's smoothstep gives the speed at the shutter
  // instant, so seeking backwards cannot reverse the bell or the sunshine.
  const velocity = ((endX - startX) * 6 * flight * (1 - flight)) / run;
  const id = game.folding?.id ?? leg.cuts.length - 1;
  const { x, y, h, at } = leg.cuts[id];
  const c = Object.freeze({ x, y, h, at, open: 0 });
  return Object.freeze({
    index,
    leg,
    motion,
    last,
    startX,
    endX,
    trainX,
    flight,
    velocity,
    time,
    phase: arrived ? 'arrived' : 'cross',
    times: Object.freeze({ cross, fold }),
    clock: game.clock - game.time + moment,
    travel: game.travel - (endX - trainX),
    wonStar: !!game.wonStar,
    stars: Object.freeze(game.stars?.slice() ?? []),
    starAt: game.starAt,
    gala: !!game.gala && (arrived || !game.unlocked),
    folding: Object.freeze({ id, p: 1, last: true, c }),
    eye: Object.freeze({ x, y }),
    ride: center,
    liveFraming: 0,
    view: center,
    paused: true,
    unavailable: false,
  });
}

const geometric = (a, b, t) => a * Math.pow(b / a, t);

// The off-axis camera can be aiming several metres away from the centre
// of its picture. Recover that focal point before moving the photographer.
function basis(yaw, pitch) {
  const sx = Math.sin(yaw),
    cx = Math.cos(yaw),
    sy = Math.sin(pitch),
    cy = Math.cos(pitch);
  return { back: V(sx * cy, sy, cx * cy), right: V(cx, 0, -sx), up: V(-sx * sy, cy, -cx * sy) };
}
function photograph(frame, aspect, x, y, zoom) {
  const base = shotFor(frame, aspect);
  if (!x && !y && !zoom) return base;
  const ray = base.position.clone().sub(base.target);
  const d = ray.length(),
    width = base.ratio * d * aspect;
  const yaw = Math.atan2(ray.x, ray.z),
    pitch = Math.atan2(ray.y, Math.hypot(ray.x, ray.z));
  const axes = basis(yaw, pitch);
  const focus = base.target
    .clone()
    .addScaledVector(axes.right, width * base.ox)
    .addScaledVector(axes.up, (-width * base.oy) / aspect);

  // At half zoom leave space above the train for its delivery. Continue
  // smoothly into a portrait of the conductor at the top of the range.
  const moment = frame.phase === 'arrived' ? frame.time : frame.time - frame.times.cross;
  const reveal = frame.last ? ease((moment + 4.6) / 2.14) : ease((moment + 1.92) / 1.6);
  const z = ease(zoom);
  const medium = 16 * z * z * (1 - z) * (1 - z) * reveal;
  const closeWidth = Math.max(1.36, 1.34 * aspect);
  // A longer, shallower push for the escort keeps both whales in shot.
  // This curve stays strictly increasing, including at the midpoint.
  const tall = frame.index > 0 && !frame.last;
  const hold = frame.last ? 0.366 : tall ? 0.263 : 0.212;
  const bridge = (1 - Math.abs(1 - 2 * z) ** 1.125) * reveal;
  const u = z - hold * bridge;
  const span = geometric(width, closeWidth, u),
    distance = geometric(d, 2.61, u);
  const focusWeight = (width - span) / (width - closeWidth);
  const actor = V(frame.trainX - 1.076, 1.48, 0.713);
  const delta = focus.clone().sub(actor);
  focus.lerp(actor, focusWeight);
  focus.x += (frame.last ? -0.56 : tall ? 0.055 : 0.45) * medium;
  focus.y += (frame.last ? 0.782 : tall ? 0.55 : 0.452) * medium;
  const follow = 1 - ease(frame.flight);
  const turn = mix(yaw, 0.363 + 0.165 * follow, u);
  const pan = Math.min(mix(0.429, 0.249, u), 1.31 - Math.sign(x) * turn);
  const azimuth = turn + pan * x;
  const ox = mix(base.ox, 0, u),
    oy = mix(base.oy, 0, u);
  // Limit the orbit itself so a full downward lean remains responsive
  // even on low passes, where a fixed arc could dip below the rails.
  const rise = mix(pitch, 0.132, u),
    vertical = mix(0.206, 0.168, u),
    offset = (span * oy) / aspect;
  const floor =
    Math.asin(clamp((0.44 - focus.y) / Math.hypot(distance, offset), -1, 1)) - Math.atan2(offset, distance);
  const tilt = rise + y * (y < 0 ? Math.min(vertical, Math.max(0, rise - floor)) : vertical);
  const rotated = basis(azimuth, tilt);

  // Orbit about the cab when the final joint closes at the opposite
  // end of the bridge. Its optical centre can be ten metres from Pip.
  const pivot = ease((delta.length() - 4) / 3.25);
  if (pivot) {
    const keep = (1 - focusWeight) * (1 - 0.12 * (x * x + y * y));
    const local = actor
      .addScaledVector(rotated.right, delta.dot(axes.right) * keep)
      .addScaledVector(rotated.up, delta.dot(axes.up) * keep)
      .addScaledVector(rotated.back, ((delta.dot(axes.back) * distance) / d) * (1 - u));
    focus.lerp(local, pivot);
  }
  const target = focus
    .addScaledVector(rotated.right, -span * ox)
    .addScaledVector(rotated.up, (span * oy) / aspect);
  const position = target.clone().addScaledVector(rotated.back, distance);
  // The paper mat can crop the top of the delivery or the ends of a
  // whale's tail. Leave breathing room at medium zoom in that dimension.
  // Keep the original full view and the cab close-up at the two extremes.
  const mat = postcardRatio(frame.index, aspect);
  const fit =
    mat < aspect
      ? Math.min(aspect, frame.last ? 1.02 : 1.136) / mat
      : frame.last
        ? 1
        : mat / Math.max(1.09, aspect);
  const printWidth = span * Math.pow(Math.max(1, fit), bridge);
  return { position, target, ratio: printWidth / distance / aspect, ox, oy };
}

export function composePhoto(game, aspect, options = {}) {
  const { min, max, hero } = photoRange(game);
  const moment = clamp(number(options.moment, hero), min, max);
  const x = clamp(number(options.x), -1, 1),
    y = clamp(number(options.y), -1, 1);
  const zoom = clamp(number(options.zoom));
  const frame = freezeFrame(game, moment);
  return {
    frame,
    shot: photograph(frame, Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9, x, y, zoom),
  };
}
