import * as T from 'three';
import { V, randomSeed } from './craft.js';
import { clamp, ease, mix, TAU } from './geometry.js';
import { glints, thread } from './streamers.js';
import { observatory } from './starchart.js';

const { sin, cos, PI } = Math;
const ink = '#0a3052',
  teal = '#147e8d',
  jade = '#39b8bc',
  folded = '#d18b56';
const paper = '#fff7d8',
  ivory = '#ffdea4',
  scarlet = '#e44c36',
  brass = '#ffb83d';

// Six o'clock. The head, keel and forked tail hold their folds, the two
// wings open along their own creases. All six birds share a single draw.
function paperSwallows(root) {
  const points = [],
    colors = [];
  let hinge = 0;
  function facet(color, a, b, c) {
    const paint = new T.Color(color);
    for (const [x, y, z] of [a, b, c]) {
      points.push({ x, y, z, hinge });
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  const nape = [-0.176, 0.106, 0],
    crown = [-0.258, 0.126, 0],
    chin = [-0.273, -0.021, 0];
  const beak = [-0.397, 0.043, 0],
    breast = [-0.117, -0.117, 0],
    tail = [0.239, 0, 0];
  for (const side of [-1, 1]) {
    hinge = 0;
    const pt = (x, y, z) => [x, y, side * z];
    const cheek = pt(-0.228, 0.042, 0.08),
      bridge = pt(-0.308, 0.056, 0.036);
    const shoulder = pt(-0.125, 0.022, 0.104),
      back = pt(0.118, 0.009, 0.073);
    const point = pt(0.515, 0.019, 0.161);
    facet(brass, beak, bridge, chin);
    facet(ink, beak, crown, bridge);
    facet(teal, bridge, crown, cheek);
    facet(ink, crown, nape, cheek);
    facet(ink, cheek, nape, shoulder);
    facet(paper, bridge, chin, cheek);
    facet(scarlet, chin, shoulder, cheek);
    facet(paper, chin, breast, shoulder);
    facet(ivory, breast, back, shoulder);
    facet(folded, breast, tail, back);
    facet(teal, nape, shoulder, back);
    facet(jade, nape, tail, back);
    facet(ink, tail, point, back);
    facet(teal, point, back, pt(0.351, 0.047, 0.138));
    const eye = pt(-0.258, 0.074, 0.074);
    const edge = (i) => pt(eye[0] + 0.021 * cos((i * PI) / 4), eye[1] + 0.021 * sin((i * PI) / 4), 0.076);
    for (let i = 0; i < 8; i++) facet(ink, eye, edge(i), edge(i + 1));
    facet(paper, pt(-0.274, 0.079, 0.077), pt(-0.261, 0.089, 0.077), pt(-0.258, 0.074, 0.077));
    hinge = side;
    const rootA = pt(-0.139, 0.043, 0.043),
      rootB = pt(0.132, 0.024, 0.038);
    const leading = pt(-0.097, 0.08, 0.241),
      elbow = pt(-0.003, 0.107, 0.247);
    const notch = pt(0.136, 0.031, 0.256),
      stripe = pt(0.142, 0.02, 0.387);
    const tip = pt(0.282, -0.049, 0.583),
      corner = pt(0.199, 0.014, 0.472);
    facet(paper, rootA, leading, elbow);
    facet(ivory, rootA, rootB, elbow);
    facet(folded, rootB, elbow, notch);
    facet(paper, leading, elbow, tip);
    facet(ivory, elbow, stripe, tip);
    facet(paper, elbow, notch, stripe);
    facet(scarlet, notch, stripe, corner);
    facet(ink, corner, notch, tip);
    facet(scarlet, stripe, corner, tip);
  }
  const geometry = new T.BufferGeometry();
  const birds = [
    // Release, speed, climb, approach, scale
    [0, 2.75, -0.25, 3.79, 1.03],
    [0.076, 2.95, 0.3, 2.2, 0.92],
    [0.167, 2.45, -0.17, 1.11, 0.8],
    [0.246, 2.29, 0.52, 1.02, 0.84],
    [0.347, 1.83, -0.24, 0.85, 0.74],
    [0.465, 1.76, 0.27, 0.68, 0.68],
  ];
  const position = new T.BufferAttribute(new Float32Array(points.length * 3 * birds.length), 3);
  geometry.setAttribute('position', position.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      birds.flatMap(() => colors),
      3
    )
  );
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.87,
    flatShading: true,
    side: T.DoubleSide,
  });
  material.forceSinglePass = true;
  const flock = new T.Mesh(geometry, material);
  flock.name = 'Six folded swallows';
  flock.frustumCulled = false;
  root.add(flock);
  const pos = V(),
    velocity = V(),
    p = V(),
    euler = new T.Euler();
  const orientation = new T.Quaternion();
  function path(v, bird, compact, towerX, out) {
    const [, speed, climb, approach] = bird;
    const rise = 1 - Math.exp(-3.93 * v);
    out.set(
      0.765 + (towerX - 1.31) * (1 - ease(v / 0.93)) - speed * v - 0.53 * v * v,
      2.817 + rise * (0.496 + climb) + 0.98 * ease((v - 1.31) / 1.01),
      -3.53 + approach * (v - 0.115 * v * v) * (1 - 0.39 * compact)
    );
  }
  return (t, alpha, compact, towerX) => {
    let index = 0;
    for (let i = 0; i < birds.length; i++) {
      const bird = birds[i],
        v = (t - bird[0] + 0.057) * (1 - 0.18 * compact);
      if (v <= 0 || v >= 3.03) continue;
      path(v, bird, compact, towerX, pos);
      path(v + 0.01, bird, compact, towerX, velocity);
      velocity.sub(pos);
      const beat = 13.92 * v + 0.77 * i;
      const bank = 0.29 * sin(3.11 * v + i * 1.21) - 0.14;
      const heading = Math.atan2(velocity.z, -velocity.x);
      const pitch = -Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z));
      orientation.setFromEuler(euler.set(bank, heading, pitch, 'YZX'));
      pos.y += 0.043 * sin(beat - 1.23);
      const scale = bird[4] * ease(v / 0.117) * (1 - ease((v - 2.39) / 0.64));
      const flap = 0.13 + 0.89 * sin(beat) * (1 - 0.57 * ease((v - 1.08) / 0.67));
      for (const { x, y, z, hinge } of points) {
        p.set(x, y, z);
        if (hinge) {
          const tip = ease((Math.abs(z) - 0.17) / 0.39);
          const roll = flap - tip * (0.25 * cos(beat) + 0.09);
          const dy = y - 0.032,
            dz = z - hinge * 0.042;
          p.y = 0.032 + cos(roll) * dy + hinge * sin(roll) * dz;
          p.z = hinge * 0.042 + cos(roll) * dz - hinge * sin(roll) * dy;
        }
        p.multiplyScalar(scale).applyQuaternion(orientation).add(pos);
        position.setXYZ(index++, p.x, p.y, p.z);
      }
    }
    geometry.setDrawRange(0, index);
    position.needsUpdate = true;
    flock.visible = index > 0;
    if (material.transparent !== alpha < 1) {
      material.transparent = alpha < 1;
      material.needsUpdate = true;
    }
    material.opacity = alpha;
  };
}

function clock(root) {
  const flight = paperSwallows(root);
  const halo = thread(root, 64),
    stars = glints(root, 64);
  const turn = -0.205;
  const dial = V(0, 2.19 - 0.205, -2.46 + 1.07 * cos(turn));
  const rng = randomSeed(816);
  const motes = Array.from({ length: 37 }, () => [rng(), rng(), rng()]);
  return (t, alpha, compact, towerX) => {
    dial.x = towerX + 1.07 * sin(turn);
    flight(t, alpha, compact, towerX);
    const wave = clamp((t + 0.065) / 0.97);
    const r = 0.524 + 0.508 * wave;
    halo.draw(
      (u, p) => {
        p.set(r * sin(u * TAU) * cos(turn), r * cos(u * TAU), -r * sin(u * TAU) * sin(turn)).add(dial);
        return 0.051;
      },
      0.83 * sin(wave * PI) * alpha
    );
    stars.begin();
    const spark = Math.exp(-(((t - 0.04) / 0.31) ** 2));
    stars.put(towerX, 4.094 - 0.205, -2.46 + 0.162, 0.358, 0, spark * alpha);
    for (let i = 0; i < 12; i++) {
      const angle = (i * TAU) / 12,
        x = r * sin(angle);
      stars.put(
        dial.x + x * cos(turn),
        dial.y + r * cos(angle),
        dial.z - x * sin(turn),
        0.098,
        -angle,
        alpha * sin(wave * PI)
      );
    }
    for (const [start, height, depth] of motes) {
      const v = clamp((t - 0.65 * start) / (1.18 + 0.76 * depth));
      stars.put(
        towerX - 0.56 - (6.4 + depth) * v,
        2.91 + (height - 0.37) * sin(v * PI) + 0.21 * sin(7 * v) - v * v * 0.31,
        -3.16 + v * (3.48 * depth - 0.51),
        0.035 + 0.056 * start,
        1.24 * v,
        0.79 * sin(v * PI) * alpha
      );
    }
    stars.finish();
  };
}

// Firefly lanterns have a dark amber rim so that their warm cores still
// read against the peach sunset. Each pair of wings beats independently.
function fireflies(root, count) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)
  );
  const spot = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const flight = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('spot', spot.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('flight', flight.setUsage(T.DynamicDrawUsage));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 spot;
      attribute vec4 flight;
      varying vec2 local;
      varying vec3 flicker;
      void main() {
        float c = cos(flight.w), s = sin(flight.w);
        local = position.xy;
        flicker = flight.xyz;
        vec4 p = modelViewMatrix * vec4(spot.xyz,1.0);
        p.xy += mat2(c,s,-s,c) * local * spot.w;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 local;
      varying vec3 flicker;
      void main() {
        float d = length(local);
        float fog = max(0.0, 1.0 - d);
        float lamp = 1.0 - smoothstep(0.144,0.304,d);
        vec2 wing = vec2(abs(local.x),local.y) - vec2(0.22,0.19);
        wing.y -= wing.x * (0.64 + 0.33 * flicker.y);
        float petal = 1.0 - smoothstep(0.07,0.168,length(wing * vec2(0.51,1.35)));
        vec3 body = mix(vec3(0.8,0.29,0.031),vec3(1.0,0.76,0.043),smoothstep(0.299,0.562,d));
        vec3 light = mix(vec3(1.0,0.96,0.49),vec3(1.0,1.0,0.98),flicker.z);
        vec3 color = mix(body,light,clamp(1.3 * lamp + 0.74 * petal,0.0,1.0));
        float alpha = min(1.0,1.05*lamp+0.84*petal+1.36*fog*fog);
        gl_FragColor = vec4(color,alpha * flicker.x);
      }
    `,
  });
  const cloud = new T.Mesh(geometry, material);
  cloud.name = 'Fireflies';
  cloud.frustumCulled = false;
  cloud.renderOrder = 8;
  root.add(cloud);
  let i = 0;
  return {
    put(p, r, alpha, beat, glow, turn) {
      if (alpha < 0.005) return;
      spot.setXYZW(i, p.x, p.y, p.z, r);
      flight.setXYZW(i++, alpha, beat, glow, turn);
    },
    finish() {
      geometry.instanceCount = i;
      cloud.visible = i > 0;
      i = 0;
      spot.needsUpdate = flight.needsUpdate = true;
    },
  };
}

// A glimpse of the flukes diving back through a golden spray. Fireflies
// launch from the actual lip of the stream, coalesce, then fall like rain.
function falls(root) {
  const rng = randomSeed(371),
    count = 216,
    perimeter = 132;
  const fire = fireflies(root, count + 60),
    shine = glints(root, 86);
  const fluke = new T.CatmullRomCurve3([
    V(0, 0.265, 0.08),
    V(0.48, 0.59, 0.11),
    V(1.27, 0.798, 0.01),
    V(2.43, 0.856, -0.127),
    V(3.08, 1.12, -0.116),
    V(2.91, 0.661, -0.102),
    V(2.41, 0.199, -0.143),
    V(1.77, -0.079, -0.069),
    V(0.83, -0.274, 0.04),
    V(0.428, -0.614, 0.114),
    V(0.329, -1.13, 0.182),
  ]);
  const rims = [thread(root, 64), thread(root, 64)];
  const spray = [thread(root, 28), thread(root, 28)];
  const place = new T.Matrix4(),
    orient = new T.Quaternion(),
    rotation = new T.Euler();
  const p = V(),
    dest = V(),
    origin = V(),
    size = V();
  const swarm = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const v = i < perimeter ? Math.floor(i / 2) / (perimeter / 2 - 1) : rng();
    const rim = fluke.getPointAt(v);
    rim.x *= side;
    if (i >= perimeter) {
      const spread = rng() ** 0.76;
      rim.x *= 0.7 + 0.3 * spread;
      rim.y = mix(0.16 + 0.13 * Math.abs(rim.x), rim.y, spread);
      rim.z += rng() * 0.31;
    }
    const seed = rng();
    return {
      rim,
      v,
      side,
      seed,
      angle: rng() * TAU,
      lift: rng(),
      rise: -0.58 + 0.51 * rng(),
      fall: 1.47 + 0.23 * v + 0.148 * rng(),
      span: 0.95 + 0.3 * rng(),
      size: i < perimeter ? 0.133 + 0.071 * rng() : 0.072 + 0.056 * rng(),
    };
  });
  function target(point, sign, t, out) {
    out.copy(point);
    out.z += 0.37 * sin(1.4 * t + sign * 0.83) * out.x;
    out.y += 0.032 * out.x * out.x * cos(2.18 * t + sign * 0.83);
    out.applyMatrix4(place);
  }
  return (t, alpha, compact, towerX) => {
    const lip = towerX - 0.07 - 1.953;
    const sink = ease((t - 1.16) / 0.96);
    origin.set(-6.02 + 1.4 * compact, 3.18 + 0.63 * compact - 0.79 * sink, -6.18);
    orient.setFromEuler(rotation.set(-0.128 + 0.31 * sink, 0.54, -0.032 + 0.05 * sin(2.31 * t), 'YXZ'));
    size.setScalar(1 - 0.12 * compact);
    place.compose(origin, orient, size);
    const drawn = ease((t - 0.62) / 0.22) * (1 - ease((t - 1.46) / 0.29));
    shine.begin();
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1;
      rims[i].draw((u, p) => {
        fluke.getPoint(u, p);
        p.x *= sign;
        target(p, sign, t, p);
        return 0.118 * (1 - ease((u - 0.86) / 0.14));
      }, alpha * drawn);
      const splash = alpha * ease((t - 0.7) / 0.36) * (1 - ease((t - 1.52) / 0.34));
      function fountain(u, out) {
        out
          .set(sign * (0.35 + 1.771 * u), -1.105 + 0.48 * sin(u * 3.29), 0.176 + u * 0.86)
          .applyMatrix4(place);
        return 0.049 * (1 - u);
      }
      spray[i].draw(fountain, splash, 0.35);
      if (splash > 0)
        for (let j = 0; j < 25; j++) {
          const u = (j * 0.633 + t * 0.96) % 1;
          fountain(u, p);
          p.y += 0.296 * sin(4.55 * j) * sin(u * PI);
          p.z += 0.44 * sin(j);
          fire.put(p, 0.12 * size.x, splash * sin(u * PI), sin(j + t * 21), 0.82, u * 3);
        }
    }
    for (const bug of swarm) {
      const { rim, side, angle, lift, seed } = bug;
      const u = clamp((t - bug.rise) / bug.span),
        v = 1 - u;
      const drop = clamp((t - bug.fall) / 1.04);
      if (u === 0 || drop === 1) continue;
      target(rim, side, t, dest);
      const beat = angle + 6.2 * t;
      const wiggle = (0.016 + 0.29 * v) * u;
      p.set(
        (lip + 0.56 * cos(angle)) * v ** 3 -
          (3.11 + 0.67 * lift) * 3 * v * v * u -
          (4.09 + seed) * 3 * v * u * u +
          dest.x * u ** 3,
        -0.174 * v ** 3 +
          (0.17 + 0.84 * lift) * 3 * v * v * u +
          (3.88 + 0.7 * seed) * 3 * v * u * u +
          dest.y * u ** 3,
        2.671 * v ** 3 + (2.3 + 0.28 * seed) * 3 * v * v * u - 0.68 * 3 * v * u * u + dest.z * u ** 3
      );
      p.x += wiggle * sin(beat) + (side * (1.51 + 1.44 * lift) + cos(angle)) * drop;
      p.y += wiggle * cos(beat) + drop * (0.81 + 1.41 * seed - 4.06 * drop);
      p.z += 0.06 * cos(beat * 0.7) + 2.83 * drop * sin(angle);
      const glow = 0.5 + 0.5 * sin(beat * 1.25);
      const power = alpha * ease(u * 7) * (1 - ease((drop - 0.21) / 0.79));
      const r = bug.size * (0.78 + 0.22 * glow) * (0.434 + 0.819 * u * u + 0.19 * compact);
      fire.put(p, r, power, sin(beat * 3.8), glow, 0.42 * sin(beat));
      if (seed > 0.78) shine.put(p.x, p.y, p.z + 0.04, 1.12 * r, angle, power * glow);
    }
    fire.finish();
    shine.finish();
  };
}

// Author every cue relative to the arrival chime. It runs exactly once even
// if the global scenery clock is already hours into a session.
export function vignette(index) {
  const root = new T.Group();
  root.name = ['Six o’clock', 'A song above the falls', 'Two shapes in the dark'][index - 2];
  root.visible = false;
  const play = [clock, falls, observatory][index - 2](root);
  const stop = [3.56, 2.98, 3.33][index - 2];
  let previous, priorAlpha, priorAspect, priorClock;
  function update(time, game, _cam, aspect = 16 / 9) {
    const arrived = game.phase === 'arrived';
    if (!arrived && game.phase !== 'cross') {
      root.visible = false;
      return;
    }
    const cue = arrived ? game.time : game.time - game.times.cross;
    const t = game.motion ? cue : 1.19;
    const alpha = game.motion ? 1 : ease((cue + 0.21) / 0.72);
    root.visible = alpha > 0 && t >= -0.58 && t < stop;
    if (!root.visible) return;
    root.position.x = game.endX;
    const clock = game.motion && index === 4 ? time : 0;
    if (previous === t && priorAlpha === alpha && priorAspect === aspect && priorClock === clock) return;
    previous = t;
    priorAlpha = alpha;
    priorAspect = aspect;
    priorClock = clock;
    // Each locomotive halts a different distance into the terminal platform.
    const towerX = game.leg.cuts.at(-1).at + 4.89 + 0.07 - game.endX;
    const compact = 1 - ease((aspect - 0.99) / 0.77);
    play(t, alpha, compact, towerX, clock);
  }
  return { root, update };
}
