import { Quaternion, Vector3 } from 'three';
import { clamp, ease } from './geometry.js';

// Longitudinal centre, angle above the handrail, outer radius.
export const starChart = [
  [-0.361, 0.587, 0.048],
  [-0.182, 0.837, 0.071],
  [0.066, 0.593, 0.046],
  [0.233, 0.781, 0.092],
  [0.517, 0.542, 0.055],
  [0.692, 0.784, 0.073],
];

const pair = 2 * 8 * 3; // two sides, eight facets, three vertices each
const all = (1 << starChart.length) - 1;
const landing = 1; // Firelight's medal has just reached the cab door at 0.98 s.

// No new meshes or materials. Only the end of the metal draw changes. Even
// on an out-of-order run, every stamp keeps its place in the constellation.
export function postmarks(geometry) {
  const {
    index,
    attributes: { position, normal },
  } = geometry;
  const start = index.count - starChart.length * pair;
  const first = index.array[start];
  const vertices = position.array.slice(first * 3),
    normals = normal.array.slice(first * 3);
  const axis = new Vector3(),
    pivot = new Vector3(),
    p = new Vector3(),
    turn = new Quaternion();
  let earned = 0,
    shown = 0,
    fresh = -1,
    posed = -1,
    progress = 1,
    previous = 1;
  geometry.setDrawRange(0, start);

  function upload(attribute, offset) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(offset, attribute.array.length - offset);
    attribute.needsUpdate = true;
  }

  // A raised stud turns once in the light, then seats against the boiler.
  // The highlight travels with its cut metal faces. No emissive pulse.
  function seat(slot, t) {
    const rise = ease(t / 0.34),
      dip = ease((t - 0.34) / 0.33);
    const scale = 1.44 * rise - 0.51 * dip + 0.07 * ease((t - 0.67) / 0.33);
    const tilt = 0.42 * (rise - ease((t - 0.31) / 0.57)) - 0.28 * (1 - rise);
    const [x, a] = starChart[slot];
    let j = slot * pair * 3;
    for (let side = 1; side >= -1; side -= 2) {
      axis.set(0, Math.sin(a), side * Math.cos(a));
      pivot.set(x, 1.173, 0).addScaledVector(axis, 0.445);
      turn.setFromAxisAngle(axis, side * tilt);
      const end = j + (pair * 3) / 2;
      for (; j < end; j += 3) {
        const k = first * 3 + j;
        p.fromArray(vertices, j)
          .sub(pivot)
          .applyQuaternion(turn)
          .multiplyScalar(scale)
          .add(pivot)
          .addScaledVector(axis, 0.017 * (rise - dip))
          .toArray(position.array, k);
        p.fromArray(normals, j).applyQuaternion(turn).toArray(normal.array, k);
      }
    }
  }

  function display(gala) {
    const slot = !gala && progress > 0 && progress < 1 ? fresh : -1;
    const visible = gala ? all : progress === 0 ? earned & ~(1 << fresh) : earned;
    if (visible !== shown) {
      let k = start;
      for (let id = 0; id < starChart.length; id++)
        if (visible & (1 << id)) {
          const offset = first + id * pair;
          for (let j = 0; j < pair; j++) index.array[k++] = offset + j;
        }
      if (k > start) upload(index, start);
      geometry.setDrawRange(0, k);
      shown = visible;
    }
    if (slot === posed && (slot < 0 || progress === previous)) return;
    // Restore the precise cast if a scrub, restart or livery swap interrupts
    // the settling motion, even if another stamp is already on the way.
    if (posed >= 0 && posed !== slot) {
      position.array.set(vertices, first * 3);
      normal.array.set(normals, first * 3);
    }
    if (slot >= 0) seat(slot, progress);
    upload(position, first * 3);
    upload(normal, first * 3);
    posed = slot;
    previous = progress;
  }

  function update(game, gala) {
    let mask = 0;
    if (game?.stars) for (let i = 0; i < starChart.length; i++) if (game.stars[i]) mask |= 1 << i;
    const age = game?.wonStar && game.motion !== false ? game.clock - game.starAt : Infinity;
    const slot = game?.index ?? -1;
    // A stamp cannot disappear during a run. A smaller collection means
    // the album changed. Keep previously earned stars still on repeat visits.
    const sameBook = (earned & mask) === earned;
    const repeat = sameBook && earned & (1 << slot) && fresh !== slot;
    fresh = slot >= 0 && mask & (1 << slot) && !repeat && age < landing + 0.57 ? slot : -1;
    earned = mask;
    progress = fresh < 0 ? 1 : clamp((age - landing) / 0.57);
    display(gala);
  }
  return { display, update };
}
