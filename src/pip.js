import { DynamicDrawUsage } from 'three';
import { clamp, ease, mix } from './geometry.js';

const { sin, cos, max, abs } = Math;
const ramp = (t, a, b) => ease((t - a) / (b - a));
const beat = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));

// Each action has an anticipation, a read and a follow-through. The shapes
// below use the game clock only. Scrubbing time or pausing a recording
// cannot add a gesture or detach the moving trim from the model.
export function ride(coach, bell, clapper, time, phase, moving, cheer, game) {
  if (game?.motion === false) {
    coach.position.y = coach.rotation.x = 0;
    bell.rotation.z = clapper.rotation.z = 0;
    return;
  }
  const arrival = game?.phase === 'arrived';
  const departure = game?.phase === 'cross';
  const t = game?.time ?? time;
  // The springs compress on braking, rebound once and settle. Rolling
  // about the long axis keeps the exact buffer-to-buffer length intact.
  const spring = arrival || departure ? (1 - ramp(t, 0.75, 1.62)) * Math.exp(-2.7 * t) * sin(14 * t) : 0;
  coach.position.y = 0.004 * moving * sin(phase * 2) - (arrival ? 0.014 : 0.009) * spring;
  coach.rotation.x = 0.0034 * moving * cos(phase) + 0.004 * spring;
  let decay = 0;
  if (arrival) decay = (1 - ramp(t, 1.9, 2.55)) * Math.exp(-t * 0.86);
  else if (departure) decay = (1 - ramp(t, 1.2, 2.35)) * Math.exp(-t * 1.2);
  else if (!game && cheer) decay = 1;
  // The clapper hangs behind the swinging bell, limited by its flared rim.
  bell.rotation.z = 0.087 * moving * sin(phase) + 0.56 * decay * sin(10.8 * t);
  const swing = -0.12 * moving * sin(phase - 0.12) - 0.58 * decay * sin(10.8 * t - 0.22) * ramp(t, 0, 0.06);
  clapper.rotation.z = clamp(swing, -0.57, 0.57);
}

// Transport whole cross-sections to keep each tail ring and scarf stripe
// closed. We use the same transform on both copies of a colour boundary.
// This touches only the moving vertices and keeps every GPU buffer in place.
function flex(part, paths) {
  const geometry = part.children[0].geometry;
  const { position, normal } = geometry.attributes;
  position.setUsage(DynamicDrawUsage);
  normal.setUsage(DynamicDrawUsage);
  const original = position.array.slice(),
    normals = normal.array.slice();
  geometry.boundingSphere.radius += 0.24;
  const p = position.array,
    n = normal.array;
  return function poseCloth(t, moving, energy, still) {
    let base = 0;
    for (let ribbon = 0; ribbon < paths.length; ribbon++) {
      const { centres, seg } = paths[ribbon];
      const tail = paths.length === 1;
      const rows = centres.length - 1,
        stride = 3 * seg;
      let ox = centres[0].x,
        oy = centres[0].y,
        oz = centres[0].z;
      for (let row = 0; row <= rows; row++) {
        const s = row / rows,
          c = centres[row];
        // Bend the tip a beat later than the root, like a dress hem in wind.
        let pitch = 0,
          roll = 0;
        if (!still && tail) {
          const curl = ramp(s, 0.48, 0.93);
          pitch = s * (0.24 * sin(t * 2.42 - 2.2 * s) + 0.13 * energy * sin(7 * t - 4.2 * s));
          roll = curl * (0.19 * sin(2.98 * t - 2.3 * s) - 0.11 + energy * 0.16 * cos(7 * t - 4 * s));
        } else if (!still) {
          const wind = 6.1 * t - 4.3 * s + 1.1 * ribbon;
          pitch = s * (0.09 + 0.24 * sin(wind - 0.28));
          roll = s * (0.27 - 0.56 * moving + (0.21 + 0.15 * moving) * sin(wind) + 0.09 * energy);
        }
        const a = cos(pitch),
          b = sin(pitch),
          d = cos(roll),
          e = sin(roll);
        if (row) {
          const prev = centres[row - 1];
          const x = c.x - prev.x,
            y = c.y - prev.y,
            z = c.z - prev.z;
          const py = a * y - b * z;
          ox += d * x - e * py;
          oy += e * x + d * py;
          oz += b * y + a * z;
        }
        const first = base + stride * max(0, 2 * row - 1);
        const end = first + stride * (row === 0 || row === rows ? 1 : 2);
        for (let i = first; i < end; i += 3) {
          const x = original[i] - c.x,
            y = original[i + 1] - c.y,
            z = original[i + 2] - c.z;
          const nx = normals[i],
            ny = normals[i + 1],
            nz = normals[i + 2];
          const py = a * y - b * z,
            qy = a * ny - b * nz;
          p[i] = ox + d * x - e * py;
          p[i + 1] = oy + e * x + d * py;
          p[i + 2] = oz + b * y + a * z;
          n[i] = d * nx - e * qy;
          n[i + 1] = e * nx + d * qy;
          n[i + 2] = b * ny + a * nz;
        }
      }
      base += stride * 2 * rows;
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  };
}

// Close toward the smiling lash, with the reflection disappearing behind
// the lid first. A flat squash would turn the bright glints into bars.
function curveBlink(eye) {
  const glints = eye.children.find((mesh) => mesh.material.name.endsWith('catch'));
  const layers = eye.children
    .filter((mesh) => mesh !== glints)
    .map((mesh) => {
      const { position, normal } = mesh.geometry.attributes;
      position.setUsage(DynamicDrawUsage);
      normal.setUsage(DynamicDrawUsage);
      return { mesh, position, normal, p: position.array.slice(), n: normal.array.slice() };
    });
  let old = 0;
  return function close(blink) {
    if (old === blink) return;
    old = blink;
    const depth = ramp(blink, 0.08, 0.5),
      bend = ease(blink),
      height = 1 - 0.97 * blink;
    glints.visible = blink < 0.43;
    glints.position.z = -0.016 * depth;
    glints.scale.y = 1 - 0.53 * blink;
    eye.scale.z = 1 - 0.64 * bend;
    eye.position.z = 0.005 * bend;
    for (const { mesh, position, normal, p, n } of layers) {
      if (mesh.material.name.endsWith('glass')) mesh.position.z = -0.011 * depth;
      if (!blink) {
        position.array.set(p);
        normal.array.set(n);
      } else
        for (let i = 0; i < p.length; i += 3) {
          const x = p[i] / 0.046;
          position.array[i + 1] = height * p[i + 1] + bend * (0.014 - 0.019 * x * x);
          // Transform normals by the inverse transpose of this curved fold.
          const ny = n[i + 1] / height,
            nx = n[i] + (0.038 / 0.046) * x * bend * ny,
            nz = n[i + 2];
          const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          normal.array[i] = nx * scale;
          normal.array[i + 1] = ny * scale;
          normal.array[i + 2] = nz * scale;
        }
      position.needsUpdate = normal.needsUpdate = true;
    }
  };
}

export function animatePip({
  head,
  coat,
  band,
  cap,
  tail,
  plume,
  ribbon,
  streamers,
  arm,
  paw,
  features,
  mouth,
  glint,
}) {
  let fur, cloth, lastTime, lastMoving, lastEnergy, lastStill;
  return function posePip(t, moving, cheer, guest, game) {
    const phase = game?.phase;
    const welcome = !!guest;
    const title = !welcome && (phase === 'home' || (!game && !cheer));
    const still = game?.motion === false;
    const movement = still ? 0 : 1;
    const age = game?.time ?? t;
    const greeting = Number.isFinite(guest?.age) ? guest.age : -10;
    const align = phase === 'align';
    const fold = phase === 'fold';
    const crossing = phase === 'cross';
    const arrived = phase === 'arrived';
    const final = !!game?.last;
    const progress = game?.folding?.p ?? 0;
    const arrival = arrived ? age : crossing ? age - game.times.cross : -10;
    const gotStar = align && game.latched > 0 && game.lastAction?.endsWith('caught star');
    const starTime = gotStar ? 1.18 - game.latched : -10;
    const star = beat(starTime, 0.03, 0.26, 0.75, 1.16);
    const anticipation = align ? ramp(game.hover ?? 0, 0.02, 0.24) : fold ? 1 - ramp(age, 0, 0.27) : 0;
    const weld = fold ? beat(progress, 0.68, 0.8, 0.87, 1) : 0;
    const celebrate = beat(arrival, -0.25, 0.23, 1.68, 2.5);
    const board = crossing ? beat(age, 0.02, 0.44, 1.65, 2.12) : 0;
    const salute = beat(greeting, 0.065, 0.37, 1.03, 1.35);
    const bow = beat(greeting, 0.02, 0.235, 0.29, 0.52);
    const titleTime = (t + 0.14) % 8.6;
    const hello = title ? (still ? 0.78 : beat(titleTime, 0.56, 0.94, 2.26, 2.95)) : 0;
    const curious = title && !still ? beat(titleTime, 4.02, 4.64, 5.63, 6.13) : 0;
    const whale = final ? beat(arrival, -4, -2.35, -0.72, 0.22) : 0;
    const wave = max(hello, star, celebrate, salute, board * 0.87, !game && cheer ? 1 : 0);
    const delight = max(star, celebrate, salute, weld * 0.6, whale, hello * 0.75);
    const breath = movement * sin(t * 2.15);
    const x = guest?.view?.x ?? 0,
      y = guest?.view?.y ?? 0;
    const lift = beat(greeting, 0.26, 0.43, 0.53, 0.74);
    const jump = max(lift, beat(starTime, 0.075, 0.25, 0.3, 0.52), beat(arrival, -0.04, 0.18, 0.28, 0.5));
    const excited = movement * (jump - 0.94 * bow - 0.34 * anticipation - 0.42 * weld);
    // During each greeting, tilt the whole coat about the weight-bearing
    // paw. The second paw arrives at the top of the arc after the elbow.
    coat.scale.set(1 - 0.012 * excited, 1 + 0.019 * excited + 0.009 * breath, 1 - 0.007 * excited);
    coat.rotation.z = movement * (-0.027 * x + 0.023 * wave);
    coat.position.z = 0.009 * wave * movement;
    band.rotation.z = movement * (0.04 * wave + 0.022 * sin(2.44 * t + 0.13));
    const waveTime = welcome
      ? greeting
      : gotStar
        ? starTime
        : celebrate > 0
          ? arrival
          : crossing
            ? age
            : titleTime;
    const sweep = movement * sin(waveTime * 11.3 - 0.94);
    const hand = movement * sin(waveTime * 11.3 - 1.67);
    // Lean away from the raised paw as it crosses the player's line of
    // sight. Keep tracking them with both eyes throughout the turn.
    const lean = wave * (title ? 0.59 : max(0, x));
    arm.rotation.set(
      -0.416 + wave * 0.478,
      -0.093 + wave * 0.04,
      -0.523 + wave * (1.19 + 0.14 * sweep) - 0.116 * lean
    );
    arm.position.set(0.213 + 0.021 * wave, 0.105, 0.076 + 0.061 * wave);
    arm.scale.set(1 + 0.12 * wave, 1, 1 + 0.14 * wave);
    paw.rotation.set(0.068 * wave, -0.04 + wave * (0.16 + 0.07 * hand), 0.09 + wave * (0.3 + 0.42 * hand));
    paw.scale.setScalar(1 + 0.025 * excited);

    // Glance at the bridge first, turn to the player as the train arrives,
    // then look up into the light where the whales appear.
    const forward = align || fold ? 1 : crossing ? 1 - ramp(game.flight ?? 0, 0.04, 0.91) : 0;
    const glance = title ? 0.17 * sin(t * 0.93 + 0.15) * movement : 0;
    const focus = welcome ? x : movement * (0.54 * forward - 0.54 * whale + 0.41 * curious);
    const height = welcome
      ? y
      : movement * (0.46 * star + 0.86 * whale + 0.28 * curious - 0.32 * anticipation);
    const direction =
      (welcome ? 0.33 + 0.47 * focus : title ? 0.52 + glance : 0.389 + 0.54 * focus) - 0.145 * lean;
    const amplitude = still ? 0.38 : 1;
    const roll = amplitude * (0.08 * wave - 0.116 * x - 0.102 * curious + 0.034 * breath + 0.028 * lean);
    const nod = amplitude * (0.164 * bow - 0.043 * lift + 0.087 * weld - 0.035 * jump);
    head.rotation.set(-0.088 + 0.017 * breath - 0.234 * height * amplitude + nod, direction, roll);
    // Pull the chin back slightly as the shoulders rise. Leave space
    // under the curved edge of the cab roof, even at the end of a lean.
    const tuck =
      movement * ((0.005 + 0.006 * abs(x)) * salute + (0.004 + 0.007 * abs(y)) * lift + 0.003 * abs(x));
    head.position.set(
      (0.014 * focus - 0.012 * wave - 0.015 * lean) * amplitude,
      0.331 + 0.002 * breath + 0.003 * excited - tuck,
      0.136 + 0.011 * wave * amplitude
    );
    head.scale.set(1 - 0.014 * excited, 1 + 0.01 * excited, 1 - 0.006 * excited);
    const tip = movement * (0.089 * bow - 0.057 * lift + 0.04 * jump);
    cap.rotation.set(-0.074 + tip, -0.1 + 0.028 * wave, 0.069 + 0.026 * wave - 0.39 * tip);
    cap.position.y = 0.131 + movement * 0.002 * lift;
    // A brief traveling reflection rewards the greeting. It is deliberately
    // subtler than the scene's gold collectible and never flashes on idle.
    const shine =
      movement * max(beat(greeting, 0.49, 0.61, 0.65, 0.84), beat(starTime, 0.22, 0.38, 0.44, 0.6));
    glint.visible = shine > 0.02;
    glint.scale.setScalar(0.001 + shine);
    glint.position.x =
      0.038 * (2 * ramp(welcome ? greeting : starTime, welcome ? 0.49 : 0.22, welcome ? 0.84 : 0.6) - 1);
    glint.position.y = 0.1 + glint.position.x * 0.37;
    glint.rotation.z = 0.41 * shine;

    const blinkT = t % 7.1;
    const excitement = movement * (0.89 * delight + 0.41 * jump);
    // Pip only answers a real greeting here. Delay until the player's eyes
    // have reopened; a spontaneous blink could look like a false detection.
    for (const feature of features) {
      const { side, ear, brow, gaze, eye, lid } = feature;
      const lag = side === 1 ? 0.017 : 0;
      const response = beat(greeting - lag, 0.185, 0.264, 0.392, 0.52);
      const blink = welcome
        ? response
        : max(
            movement * beat(blinkT, 1.444, 1.505, 1.535, 1.619),
            movement * beat(blinkT, 4.813, 4.865, 4.906, 4.98),
            movement * beat(blinkT, 5.081, 5.136, 5.154, 5.221),
            beat(starTime, 0.116, 0.192, 0.337, 0.45)
          );
      // Drift across the curved mask, staying just proud of the fur.
      const dx = 0.009 * focus,
        dy = 0.008 * height;
      gaze.position.set(0.106 * side + dx, -0.017 + dy, 0.205 - 0.32 * side * dx + 0.04 * dy);
      gaze.rotation.set(-0.09 * height, side * 0.208 + 0.112 * focus, 0);
      feature.close ??= curveBlink(eye);
      feature.close(blink);
      eye.scale.x = 1 - 0.07 * blink + 0.025 * excitement;
      eye.scale.y = 1 + 0.06 * excitement;
      eye.visible = blink < 0.985;
      lid.visible = blink > 0.49;
      lid.scale.y = 0.34 + 0.66 * blink;
      brow.rotation.x = -0.03 * excitement + 0.039 * blink + 0.027 * movement * side * focus;
      const wiggle = movement * beat((t + side * 0.089 + 6.5) % 6.5, 3.61, 3.68, 3.74, 3.97);
      const flick = beat(greeting - 3 * lag, 0.21, 0.363, 0.438, 0.695);
      ear.rotation.set(
        -0.056 * movement * height - 0.085 * excitement + 0.08 * wiggle,
        -side * 0.125 * wiggle,
        side *
          (0.19 * wiggle + amplitude * (0.185 * flick - 0.13 * bow + 0.118 * star - 0.068 * anticipation)) +
          0.096 * amplitude * focus +
          0.019 * breath
      );
    }
    const smile = max(delight, 0.22 * wave);
    mouth.visible = smile > 0.16;
    mouth.scale.set(mix(0.75, 1, smile), max(0.02, smile), 0.31 + 0.69 * smile);
    if (!fur) {
      fur = flex(tail, [plume]);
      cloth = flex(ribbon, streamers);
    }
    if (
      lastStill !== still ||
      (!still && (lastTime !== t || lastMoving !== moving || lastEnergy !== delight))
    ) {
      fur(t, moving, delight, still);
      cloth(t, moving, delight, still);
      lastTime = t;
      lastMoving = moving;
      lastEnergy = delight;
      lastStill = still;
    }
  };
}
