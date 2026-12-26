import * as T from 'three';
import { V, randomSeed } from './craft.js';
import { clamp, ease, mix, TAU } from './geometry.js';
import { filmTimings } from './journey.js';
import { createWhale } from './whale.js';

const { sin, cos } = Math;
const landing = filmTimings(true, true, false).cross;
const light = 5.39,
  greeting = 6.94,
  kiss = 7.93;
const bell = (t, center, width) => Math.exp(-(((t - center) / width) ** 2));

// Seconds from the start of the crossing, xyz from the engine stop, bank,
// heading and pitch. The mother turns broadside to catch the signal. The
// little one dives much more steeply, then rides in her slipstream.
const motherPath = [
  [4.85, 25.4, 3.2, -10.3, 0.05, 0.27, -0.29],
  [6.08, 7.8, 4.84, -7.71, -0.09, 0.29, -0.17],
  [6.94, 2.11, 5.54, -6.08, -0.13, 0.23, -0.036],
  [7.61, -0.66, 5.05, -5.36, -0.29, 0.19, -0.032],
  [8.26, -2.44, 4.44, -5.05, -0.33, 0.14, -0.087],
  [9.01, -4.55, 3.93, -4.98, -0.18, 0.1, -0.115],
  [landing, -5.54, 3.94, -4.88, -0.17, 0.21, -0.082],
];
const calfPath = [
  [4.85, 31.1, 2.32, -13.51, -0.38, 0.41, -0.56],
  [6.08, 14.9, 5.72, -10.1, -0.27, 0.31, -0.39],
  [6.94, 7.7, 6.92, -7.81, -0.12, 0.31, -0.068],
  [7.61, 2.55, 7.07, -6.44, 0.04, 0.29, 0.143],
  [8.04, 0.88, 6.41, -5.53, 0.056, 0.25, 0.259],
  [8.66, 0.76, 6.31, -5.37, 0.023, 0.014, 0.003],
  [9.18, 0.57, 6.04, -5.71, -0.17, 0.09, -0.204],
  [landing, 0.94, 5.93, -5.94, -0.17, 0.28, -0.102],
];

// Time-weighted cubic tangents keep velocity continuous across the uneven
// beats. Only the flight path ends here. Buoyancy and tail strokes continue.
function fly(group, path, t, small) {
  const end = path.length - 1;
  let i = 0;
  while (i + 1 < end && t > path[i + 1][0]) i++;
  const a = path[i],
    b = path[i + 1],
    l = path[Math.max(i - 1, 0)],
    r = path[Math.min(end, i + 2)];
  const dt = b[0] - a[0],
    u = clamp((t - a[0]) / dt);
  function value(j) {
    const from = (b[j] - l[j]) / (b[0] - l[0]);
    const to = b === r ? 0 : (r[j] - a[j]) / (r[0] - a[0]);
    return mix(a[j], b[j], ease(u)) + dt * u * (1 - u) * mix(from, -to, u);
  }
  const d = t - landing,
    glide = ease((d + 0.49) / 1.35);
  group.position.set(
    value(1) - glide * (0.24 * sin(0.325 * d) + (small ? -0.44 * cos(0.579 * d) : 0)),
    value(2) + glide * (small ? 0.21 * sin(0.79 * d + 1.2) : 0.14 * sin(0.453 * d)),
    value(3) - glide * (0.56 * sin(0.286 * d) + (small ? 0.54 * sin(0.618 * d) : 0))
  );
  group.rotation.set(
    value(4) + glide * (small ? 0.21 * sin(0.568 * d) : 0.14 * sin(0.407 * d)),
    value(5) + glide * (small ? 0.17 * sin(0.371 * d) : 0.098 * sin(0.318 * d)),
    value(6) + glide * (small ? 0.121 * sin(0.807 * d) : 0.045 * sin(0.473 * d)),
    'YXZ'
  );
  group.updateMatrix();
}

function family(root) {
  const mom = createWhale(),
    calf = createWhale();
  mom.group.name = 'Mother';
  calf.group.name = 'Calf';
  mom.group.scale.setScalar(1.036);
  calf.group.scale.setScalar(0.457);
  root.add(mom.group, calf.group);
  const back = mom.pin(0.49, 0.44, 0.017);
  const chin = calf.pin(-4.56, Math.PI);
  const touch = V(),
    delta = V();
  function stage(t) {
    fly(mom.group, motherPath, t, false);
    fly(calf.group, calfPath, t, true);
    const glide = ease((t - 5.95) / 0.76) * (1 - ease((t - 7.6) / 0.67));
    const rest = ease((t - 9.3) / 1.85);
    const bank = 0.95 * mom.group.rotation.x * ease((t - 6.27) / 0.94) * (1 - ease((t - 8.03) / 0.99));
    mom.update(t + 0.79, {
      blink: bell(t, kiss + 0.07, 0.154),
      light: bell(t, greeting + 0.43, 0.59),
      glide: glide + 0.27 * rest,
      bank: bank + 0.06 * rest,
      stroke: 1 - 0.31 * rest,
    });
    calf.update(t * 1.32 - 1.64, {
      blink: bell(t, kiss - 0.055, 0.141),
      light: bell(t, kiss + 0.28, 0.51),
      glide: 0.4 * glide,
      stroke: 1 - 0.16 * rest,
    });
    // As she settles into a hover, the mother nods on each downstroke.
    // The little one lifts with the far fluke on the return stroke.
    if (rest) {
      const low = delta.copy(mom.tips[1]).applyMatrix4(mom.group.matrix);
      mom.group.rotation.z += 0.083 * rest * ease((2.72 - low.y) / 0.72);
      mom.group.updateMatrix();
    }
    // Connect two moving points on the actual skin, including flex, roll
    // and heave. This also keeps the nuzzle intact on a slow or paused frame.
    touch.copy(back).applyMatrix4(mom.group.matrix);
    const nuzzle = ease((t - 7.38) / 0.47) * (1 - ease((t - 8.036) / 0.53));
    if (nuzzle > 0) {
      delta.copy(chin).applyMatrix4(calf.group.matrix).sub(touch);
      calf.group.position.addScaledVector(delta, -nuzzle);
      calf.group.updateMatrix();
    }
    if (t > 8.29) {
      const tail = delta.copy(mom.tips[0]).applyMatrix4(mom.group.matrix);
      calf.group.position.y += 0.56 * ease((tail.y - 4.53) / 1.1) * ease((t - 8.29) / 0.71);
      calf.group.updateMatrix();
    }
  }
  stage(greeting);
  const star = mom.stars[0].point.clone().applyMatrix4(mom.group.matrix);
  return { mom, calf, touch, star, stage };
}

// The night sky is painted on a sphere. This much closer translucent sheet
// ripples in depth. Its width grows with distance, like an arc around the
// station, keeping the pleats soft even near the edge of a very wide frame.
function northernLights(root) {
  const uniforms = { clock: { value: 0 }, power: { value: 0 }, surge: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    vertexShader: `
      uniform float clock;
      varying vec2 sheet;
      void main() {
        float x = (uv.x - 0.5) * 66.0 - 5.5;
        float t = clock * 0.21;
        float a = x * 0.22 + t;
        float b = x * 0.64 - t * 1.13;
        float yaw = 0.94 * sin(a) + 0.49 * sin(b) + 0.2 * sin(1.93*b);
        float z = -18.4 + 3.8 * cos(a + 0.5) + 1.97 * sin(b + 0.83);
        vec3 p = vec3(
          1.25 + (x - 1.25 + yaw + uv.y * (1.5 + sin(a))) * (12.5 - z) / 30.9,
          5.13 + 1.34 * sin(a + 0.46) + 0.47 * cos(b) + uv.y * 8.75,
          z
        );
        sheet = vec2(x, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float clock;
      uniform float power;
      uniform float surge;
      varying vec2 sheet;
      void main() {
        float x = sheet.x;
        float y = sheet.y;
        float t = clock * 0.17;
        float strand = x + 0.54 * sin(x * 0.93 - t) + t;
        float ribs = 0.71 + 0.16 * sin(strand * 4.3) + 0.08 * sin(x * 13.0 - t);
        float lace = (1.0 - smoothstep(0.034, 0.109, fwidth(x))) * sin(strand * 27.0);
        float beam = exp(-4.1 * abs(y - 0.148)) * smoothstep(0.0, 0.15, y);
        float hem = exp(-23.0 * abs(y - 0.134)) * smoothstep(0.018, 0.137, y);
        float flow = 0.8 + 0.2 * sin(x * 0.54 + t * 1.31);
        float right = 0.22 + 0.78 * smoothstep(-16.0, 2.0, x);
        vec3 jade = vec3(0.016, 0.79, 0.53);
        vec3 azure = vec3(0.029, 0.33, 0.87);
        vec3 violet = vec3(0.54, 0.14, 0.85);
        vec3 hue = mix(jade, azure, smoothstep(0.135, 0.36, y));
        hue = mix(hue, violet, smoothstep(0.34, 0.68, y));
        float strength = beam * (ribs + lace * 0.066) + hem * 0.29;
        float intensity = strength * flow * right * power * (0.42 + 0.23 * surge);
        gl_FragColor = vec4(hue, intensity * (1.0 - smoothstep(0.79, 1.0, y)));
        #include <colorspace_fragment>
      }
    `,
  });
  material.forceSinglePass = true;
  const curtain = new T.Mesh(new T.PlaneGeometry(1, 1, 220, 1), material);
  curtain.name = 'Northern lights';
  curtain.frustumCulled = false;
  root.add(curtain);
  return (t, strength) => {
    uniforms.clock.value = t - landing;
    uniforms.power.value = strength;
    uniforms.surge.value = bell(t, kiss + 0.16, 0.82);
  };
}

// All of the airborne flecks, guide star and glimmers on the whales' skin
// share one instanced quad. Their soft light is local, with no bloom pass.
function glints(root, count) {
  const geo = new T.InstancedBufferGeometry();
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const data = (name, width) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * width), width);
    geo.setAttribute(name, a.setUsage(T.DynamicDrawUsage));
    return a;
  };
  const center = data('center', 4),
    tint = data('tint', 4),
    star = data('star', 1);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute vec4 center, tint;
      attribute float star;
      varying vec4 tone;
      varying vec3 coords;
      void main() {
        tone = tint;
        coords = vec3(position.xy, star);
        vec4 p = modelViewMatrix * vec4(center.xyz, 1.0);
        p.xy += position.xy * center.w;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec4 tone;
      varying vec3 coords;
      void main() {
        vec2 p = abs(coords.xy);
        float d = dot(p, p);
        float aura = 0.28 * exp(-4.8 * d);
        float core = exp(-29.0 * d);
        float crossLight = exp(-68.0 * p.x * p.y - 2.6 * d);
        float alpha = aura + mix(core, crossLight + core * 0.4, coords.z);
        gl_FragColor = vec4(tone.rgb, alpha * tone.a);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.name = 'Guiding stars';
  root.add(mesh);
  let i = 0;
  function add(p, radius, color, alpha, twinkle = 0) {
    if (alpha < 0.007) return;
    center.setXYZW(i, p.x, p.y, p.z, radius);
    tint.setXYZW(i, color.r, color.g, color.b, alpha);
    star.setX(i++, twinkle);
  }
  function finish() {
    geo.instanceCount = i;
    i = 0;
    center.needsUpdate = tint.needsUpdate = star.needsUpdate = true;
  }
  return { add, finish };
}

const steps = 60;
function threads(root, count) {
  const geo = new T.BufferGeometry();
  const capacity = count * (steps + 1) * 3;
  const pos = new T.BufferAttribute(new Float32Array(capacity * 3), 3);
  const rgba = new T.BufferAttribute(new Float32Array(capacity * 4), 4);
  geo.setAttribute('position', pos.setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color', rgba.setUsage(T.DynamicDrawUsage));
  const idx = [];
  for (let n = 0; n < count; n++) {
    for (let j = 0; j < steps; j++) {
      const k = 3 * (n * (steps + 1) + j);
      idx.push(k, k + 1, k + 3, k + 3, k + 1, k + 4, k + 1, k + 2, k + 4, k + 4, k + 2, k + 5);
    }
  }
  geo.setIndex(idx);
  const material = new T.MeshBasicMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    vertexColors: true,
    toneMapped: false,
    fog: false,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'Silk trails';
  mesh.frustumCulled = false;
  root.add(mesh);
  let i = 0;
  const prev = V();
  function stitch(p, width, color, alpha) {
    const dx = p.x - prev.x,
      dy = p.y - prev.y;
    const start = i % (3 * (steps + 1)) === 0;
    const scale = start ? 0 : width / Math.max(0.0001, Math.hypot(dx, dy));
    for (let k = -1; k <= 1; k++) {
      pos.setXYZ(i, p.x - k * dy * scale, p.y + k * dx * scale, p.z);
      rgba.setXYZW(i++, color.r, color.g, color.b, k === 0 ? alpha : 0);
    }
    prev.copy(p);
  }
  function finish() {
    geo.setDrawRange(0, (i / ((steps + 1) * 3)) * steps * 12);
    i = 0;
    pos.needsUpdate = rgba.needsUpdate = true;
  }
  return { stitch, finish };
}

const gold = new T.Color('#ffc250'),
  cream = new T.Color('#fff5c2');
const aqua = new T.Color('#70f9ef'),
  ice = new T.Color('#a0d9ff');
function stardust(root, { mom, calf, touch, star }) {
  const rng = randomSeed(874);
  const dust = Array.from({ length: 50 }, () => ({
    age: rng(),
    angle: rng() * TAU,
    scale: rng(),
    spray: rng(),
    speed: rng(),
  }));
  const sparks = glints(root, 320);
  const silk = threads(root, 5);
  const p = V(),
    tip = V();
  const guide = new T.CubicBezierCurve3(
    V(1.31, 3.962, -2.46),
    V(1.22, 6.1, -1.68),
    V(-3.12, 7.06, -3.58),
    star
  );
  let alpha = 1,
    size = 1;
  function signal(t) {
    if (t <= light || t >= greeting + 0.44) return;
    const progress = clamp((t - light) / (greeting - light));
    const end = progress * (1.62 - 0.62 * progress);
    const tail = ease((t - light - 0.57) / (greeting - light - 0.13));
    const hot = ease(progress * 10) * (1 - ease((t - greeting) / 0.32));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      guide.getPoint(mix(tail, end, u), p);
      silk.stitch(p, 0.012 + 0.022 * u, gold, hot * ease(u));
    }
    for (const d of dust) {
      const u = (d.age + progress * 1.1) % 1;
      guide.getPoint(mix(end, tail, u), p);
      const spray = u * d.spray * 0.63;
      p.x += spray * cos(d.angle);
      p.y += spray * sin(d.angle) - u * u * 0.26;
      p.z += spray * sin(d.angle * 4.0);
      sparks.add(p, (0.045 + d.scale * 0.072) * size, d.scale < 0.5 ? gold : cream, hot * sin(u * Math.PI));
    }
    guide.getPoint(end, p);
    const handoff = hot * (1 - ease((t - greeting + 0.17) / 0.24));
    sparks.add(p, 0.86, gold, 0.43 * handoff);
    sparks.add(p, 0.336, cream, handoff, 1);
  }
  function pulse(whale, t, beat, speed) {
    for (const [i, node] of whale.stars.entries()) {
      const wave = bell(t, beat + speed * i, 0.18);
      const shimmer = (0.5 + 0.5 * sin(2.32 * t - i * 2.71)) ** 7;
      p.copy(node.point).applyMatrix4(whale.group.matrix);
      const radius = node.size * 0.034 * whale.group.scale.x;
      sparks.add(p, radius * 2, gold, alpha * (0.071 + 0.41 * wave));
      sparks.add(p, radius * (0.61 + wave), cream, alpha * (0.11 + 0.4 * shimmer + wave), 1);
    }
  }
  function greetingGlow(t) {
    const flash = bell(t, kiss + 0.094, 0.255);
    p.copy(touch);
    p.z += 0.31;
    sparks.add(p, 1.01, gold, 0.34 * flash);
    sparks.add(p, 0.286, cream, flash, 1);
    if (t < kiss || t > kiss + 1.22) return;
    for (let j = 0; j < 17; j++) {
      const d = dust[j];
      const u = clamp((t - kiss - 0.23 * d.age) / (0.72 + 0.26 * d.speed));
      p.copy(touch);
      p.x += u * (1.1 * cos(d.angle) - 0.43);
      p.y += u * (1.75 + 0.76 * d.spray - 0.74 * u);
      p.z += 0.18 + u * sin(d.angle);
      sparks.add(p, size * (0.035 + 0.067 * d.scale), cream, sin(u * Math.PI) * 0.78, 0.6);
    }
  }
  function trail(whale, side, t, strength) {
    const small = whale === calf;
    const band = small ? aqua : ice;
    const length = small ? 8.91 : 11.41;
    const phase = 2.6 * side + (small ? 0.71 * t : 0.52 * t);
    tip.copy(whale.tips[side]).applyMatrix4(whale.group.matrix);
    function drift(u) {
      const a = phase - 5.94 * u;
      const high = (small ? 5.54 : 4.18) + 0.85 * sin(a) + 1.44 * u;
      p.set(
        tip.x + length * u,
        mix(tip.y, high, ease(1.92 * u)) + 0.6 * u * sin(2 * a),
        tip.z - 5.33 * u + 1.04 * u * cos(a)
      );
    }
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      drift(u);
      const width = 0.022 + 0.112 * u;
      silk.stitch(p, width, band, 0.35 * strength * ease(u * 14) * (1 - ease(u)));
    }
    for (const d of dust) {
      const u = (d.age + phase * 0.13 + t * (0.13 + 0.066 * d.speed)) % 1;
      drift(u);
      const spread = (0.11 + 1.4 * u) * d.spray;
      p.y += spread * sin(d.angle);
      p.z += spread * cos(d.angle);
      const hot = strength * ease(u * 9) * (1 - ease(u)) * (0.66 + 0.28 * sin(phase * 3.84 + d.angle));
      sparks.add(
        p,
        (0.03 + 0.102 * d.scale ** 2) * size,
        d.scale > 0.91 ? cream : band,
        hot,
        d.scale > 0.91 ? 1 : 0
      );
    }
  }
  return (t, opacity, aspect) => {
    alpha = opacity;
    size = mix(1.4, 1, ease((aspect - 0.52) / 0.95));
    signal(t);
    pulse(mom, t, greeting, 0.243);
    pulse(calf, t, kiss, 0.185);
    greetingGlow(t);
    for (let side = 0; side < 2; side++) {
      trail(mom, side, t, opacity * ease((t - greeting) / 1.17));
      trail(calf, side, t, opacity * ease((t - kiss) / 0.87));
    }
    silk.finish();
    sparks.finish();
  };
}

// Clone shared enamel only for the dissolve, so the train and scenery always
// keep their own materials. The final fully opaque pose writes depth normally.
function fadeWhales(pair) {
  const copies = new Map();
  for (const whale of [pair.mom, pair.calf]) {
    whale.group.traverse((o) => {
      const m = o.material;
      if (!m) return;
      if (!copies.has(m)) {
        const own = m.userData.shared ? m.clone() : m;
        own.userData.shared = false;
        copies.set(m, own);
      }
      o.material = copies.get(m);
    });
  }
  return (opacity) => {
    for (const m of copies.values()) {
      if (m.transparent !== opacity < 1) {
        m.transparent = opacity < 1;
        m.needsUpdate = true;
      }
      m.opacity = opacity;
    }
  };
}

export function escort() {
  const root = new T.Group();
  root.name = 'The way home';
  root.visible = false;
  const pair = family(root);
  const curtain = northernLights(root);
  const dust = stardust(root, pair);
  let fade, previous, lastAspect, visibility;
  function update(game, _clock, aspect = 16 / 9) {
    const arrived = game.phase === 'arrived';
    const t = !game.motion ? landing : arrived ? landing + game.time : game.time;
    const reveal = arrived ? 1 : game.motion ? ease((t - 5.16) / 0.4) : ease((game.time - 3.49) / 1.14);
    root.visible = (arrived || game.phase === 'cross') && reveal > 0;
    if (!root.visible) return;
    root.position.x = game.endX;
    if (previous === t && lastAspect === aspect && visibility === reveal) return;
    if (previous !== t) pair.stage(t);
    if (reveal !== visibility) {
      if (reveal < 1) fade ??= fadeWhales(pair);
      fade?.(reveal);
    }
    curtain(t, reveal * ease((t - light) / 1.32));
    dust(t, reveal, aspect);
    visibility = reveal;
    previous = t;
    lastAspect = aspect;
  }
  return { root, update };
}
