import * as T from 'three';
import { Kit, V } from './craft.js';
import { TAU, clamp, ease, mix } from './geometry.js';

const { sin, cos, PI } = Math;
const brass = '#f4ae35',
  gold = '#ffda73',
  bronze = '#a95722',
  red = '#da3823',
  ink = '#192c3c';
const amber = new T.Color('#ff9c22'),
  cream = new T.Color('#ffed99'),
  white = new T.Color('#fffbe1');
const flat = [PI / 2, 0, 0],
  metal = 'metal',
  glow = 'glow';

// The boiler's upper grab rail runs at y=1.29, z=.515. The jar hangs in
// the gap between two bands, outboard of the copper pipe and the panda.
const clipX = -0.252,
  clipY = 1.361,
  clipZ = 0.719,
  bail = 0.268;
const pickupLead = 0.36,
  pickupTime = 1.3,
  lift = 3.25,
  delivery = 5.39;

function hanger() {
  const k = new Kit();
  for (const side of [-1, 1]) {
    const x = side * 0.055;
    k.tube(bronze, x, -0.071, -0.204, 0.028, 0.028, 0.032, 10, [0, 0, PI / 2], metal);
    k.rod(brass, [x, -0.071, -0.204], [0, 0, -0.133], 0.012, 7, metal);
  }
  k.rod(brass, [0, 0, -0.14], [0, 0, 0.009], 0.014, 8, metal);
  k.ball(gold, 0, 0, 0.014, 0.022, 0.023, 0.021, 9, metal);
  return k.group(false);
}

// The translucent shoulder and the warm rear wall are separate surfaces.
// The sparks are really inside the bottle. No screen capture or refraction
// pass is needed to show them through the rolled lip and curved glass.
function glass(body) {
  const profile = [
    [-0.149, 0.067],
    [-0.143, 0.109],
    [-0.131, 0.134],
    [-0.112, 0.147],
    [-0.08, 0.153],
    [0.031, 0.156],
    [0.069, 0.152],
    [0.09, 0.139],
    [0.11, 0.114],
    [0.122, 0.1],
    [0.144, 0.101],
  ];
  const geo = new T.LatheGeometry(
    profile.map(([y, r]) => new T.Vector2(r, y)),
    32
  );
  const p = geo.attributes.position;
  const colors = [],
    edge = new T.Color('#c4410c'),
    core = new T.Color('#ff9417'),
    tint = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      v = clamp(1 - Math.abs(y + 0.022) * 6.08);
    tint.copy(edge).lerp(core, Math.sqrt(v));
    colors.push(tint.r, tint.g, tint.b, 0.69 + 0.173 * v);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  const inside = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      toneMapped: false,
    })
  );
  const outside = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: { opacity: { value: 1 } },
      vertexShader: `
      varying vec3 n, eye;
      varying float h;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        eye=-p.xyz;
        h=position.y;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 n, eye;
      varying float h;
      uniform float opacity;
      void main(){
        vec3 normal=normalize(n);
        float facing=clamp(dot(normal,normalize(eye)),0.,1.);
        float rim=pow(1.-facing,1.4);
        float lip=smoothstep(.067,.143,abs(h+.01));
        // Two long, curved window reflections with a thin, hot edge.
        float sx=normal.x+.08*normal.y;
        float stripe=1.-smoothstep(.019,.077,abs(sx+.632));
        stripe*=smoothstep(-.079,-.037,h)*(1.-smoothstep(.049,.097,h));
        float streak=1.-smoothstep(.006,.035,abs(sx-.832));
        streak*=smoothstep(-.11,-.07,h)*(1.-smoothstep(.014,.065,h));
        float spot=pow(max(0.,dot(normal,normalize(vec3(-.39,.61,.72)))),48.);
        float sheen=clamp(stripe*.78+streak*.61+spot*.92,0.,1.);
        vec3 honey=mix(vec3(1.,.47,.023),vec3(1.,.214,.012),lip);
        honey=mix(honey,vec3(1.,.88,.34),rim);
        vec3 c=mix(honey,vec3(1.,.991,.839),sheen);
        float a=min(.97,.12+.69*rim+.25*lip+.72*sheen);
        gl_FragColor=vec4(c,a*opacity);
        #include <colorspace_fragment>
      }`,
    })
  );
  inside.renderOrder = 1;
  outside.renderOrder = 3;
  body.add(inside, outside);
  return { inside, outside };
}
function flask() {
  const body = new T.Group(),
    kit = new Kit();
  const band = (c, y, r, h, finish = metal) => kit.tube(c, 0, y, 0, r, r, h, 24, null, finish);
  // Brass shoe and finely ribbed, cherry-enamel screw cap.
  band(bronze, -0.143, 0.115, 0.029);
  kit.ring(gold, 0, -0.131, 0, 0.128, 0.011, flat, metal, 24);
  kit.ring(brass, 0, -0.15, 0, 0.107, 0.008, flat, metal, 24);
  band(bronze, 0.125, 0.113, 0.028);
  band(red, 0.151, 0.119, 0.041, 'paint');
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24;
    kit.box(
      i % 3 === 0 ? gold : '#9e2322',
      0.119 * sin(a),
      0.15,
      0.119 * cos(a),
      0.007,
      0.034,
      0.006,
      [0, a, 0],
      metal
    );
  }
  band(gold, 0.175, 0.124, 0.012);
  band(brass, 0.183, 0.107, 0.011);
  band(ink, 0.19, 0.085, 0.006, 'paint');
  kit.star(gold, 0, 0.193, 0, 0.063, [-PI / 2, 0, 0]);
  kit.ring(gold, 0, 0.132, 0, 0.117, 0.007, flat, metal, 24);
  // A bail with little riveted ears. Its crown is the pivot of the swing.
  const arc = new T.TorusGeometry(0.158, 0.009, 7, 24, PI);
  kit.shape(arc, brass, 0, bail - 0.158, 0, 1, 1, 1, null, metal);
  for (const side of [-1, 1]) {
    kit.rod(bronze, [side * 0.158, 0.11, 0], [side * 0.151, 0.062, 0], 0.011, 7, metal);
    kit.ball(gold, side * 0.153, 0.058, 0, 0.018, 0.023, 0.02, 8, metal);
  }
  // Wax seal and forked tails of the vermilion mail ribbon.
  kit.ring(red, 0, 0.112, 0, 0.113, 0.009, flat, 'paint', 24);
  kit.box(red, -0.11, 0.066, 0.121, 0.026, 0.098, 0.012, [0.16, -0.18, -0.674]);
  kit.box('#ff6044', -0.058, 0.066, 0.145, 0.022, 0.108, 0.012, [-0.56, 0.06, 0.228]);
  kit.tube(bronze, -0.074, 0.106, 0.102, 0.035, 0.036, 0.022, 12, flat, metal);
  kit.tube(red, -0.074, 0.106, 0.116, 0.032, 0.032, 0.012, 12, flat);
  kit.star(gold, -0.074, 0.106, 0.124, 0.024);
  kit.merge(body, false);
  const trim = body.children.slice();
  const walls = glass(body);
  // One larger, many-pointed sun and smaller glints drifting around it.
  const sun = new Kit();
  sun.star('#ffde4f', 0, 0, 0, 0.09, null, glow, 8, 0.515);
  sun.ball('#fff9b4', 0, 0, 0.008, 0.048, 0.048, 0.023, 12, glow);
  const center = sun.group(false);
  body.add(center);
  return { body, trim, walls, center };
}

// Fireflies, haloes and the luminous thread all share one additive mesh.
// Positions are evaluated from the current flight, including older samples
// along the tail. A pause or a dropped frame cannot stretch the trail.
function sparks(root) {
  const g = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(2048 * 3), 3);
  const rgba = new T.BufferAttribute(new Float32Array(2048 * 4), 4);
  const index = new T.BufferAttribute(new Uint16Array(8192), 1);
  g.setAttribute('position', xyz);
  g.setAttribute('color', rgba);
  g.setIndex(index);
  for (const attr of [xyz, rgba, index]) attr.setUsage(T.DynamicDrawUsage);
  const m = new T.MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  m.forceSinglePass = true;
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  root.add(mesh);
  let n = 0,
    k = 0;
  function vertex(x, y, z, c, a) {
    xyz.setXYZ(n, x, y, z);
    rgba.setXYZW(n, c.r, c.g, c.b, a);
    return n++;
  }
  function tri(a, b, c) {
    index.array[k++] = a;
    index.array[k++] = b;
    index.array[k++] = c;
  }
  function fan(x, y, z, r, c, opacity, star = false, spin = 0) {
    if (r < 0.0001 || opacity <= 0) return;
    const middle = vertex(x, y, z, c, opacity),
      count = star ? 8 : 16;
    for (let i = 0; i < count; i++) {
      const a = spin + (i * TAU) / count,
        s = star && i % 2 ? r * 0.244 : r;
      vertex(x + s * cos(a), y + s * sin(a), z, c, star ? 0.76 * opacity : 0);
      tri(middle, middle + i + 1, middle + ((i + 1) % count) + 1);
    }
  }
  function spark(x, y, z, r, a, angle) {
    fan(x, y, z, r * 2.13, amber, a * 0.381);
    fan(x, y, z, r, white, a, true, angle);
  }
  function glowAt(p, r, alpha) {
    fan(p.x, p.y, p.z, r, amber, 0.58 * alpha);
    fan(p.x, p.y, p.z + 0.001, r * 0.54, cream, 0.29 * alpha);
  }
  const P = V(),
    Q = V();
  function streak(path, p, t) {
    const count = 23;
    let previous;
    for (let j = 0; j <= count; j++) {
      const a = j / count,
        q = p - a * 0.283;
      path(q, P);
      path(q - 0.003, Q);
      const wobble = 0.041 * sin(q * 26 + 1.2);
      const angle = Math.atan2(P.x - Q.x, Q.y - P.y);
      const r = 0.045 * (1 - a),
        x = P.x + 0.035 * cos(q * 21),
        y = P.y + wobble;
      const strength = (1 - a) * ease(q * 9) * (1 - ease((q - 0.902) / 0.097));
      const v = vertex(x - r * cos(angle), y - r * sin(angle), P.z, amber, 0);
      vertex(x, y, P.z, cream, 0.81 * strength);
      vertex(x + r * cos(angle), y + r * sin(angle), P.z, amber, 0);
      if (j) {
        tri(previous, previous + 1, v);
        tri(v, previous + 1, v + 1);
        tri(previous + 1, previous + 2, v + 1);
        tri(v + 1, previous + 2, v + 2);
      }
      previous = v;
      const phi = 39.401 * j + t * 1.89;
      const radius = 0.056 + 0.32 * a;
      spark(
        P.x + radius * cos(phi),
        P.y + radius * sin(phi) - a * a * 0.155,
        P.z + 0.062 * sin(phi * 2),
        (j % 4 === 0 ? 0.094 : 0.047) * (0.58 + 0.51 * sin(phi * 4.72) ** 2),
        strength,
        phi * 0.39
      );
    }
  }
  function scatter(origin, p, t, radius) {
    const u = clamp(p);
    if (u === 0 || u === 1) return;
    for (let j = 0; j < 15; j++) {
      const a = (j * TAU) / 15 + 0.33 * sin(4 * j),
        r = radius * (1 - (1 - u) ** 3) * (0.44 + 0.377 * cos(j * 4.9) ** 2);
      const size = j % 3 === 0 ? 0.11 : 0.056;
      spark(
        origin.x + r * cos(a),
        origin.y + r * sin(a) + u * 0.122,
        origin.z + 0.232 * cos(j * 5),
        size * (1 - u * 0.65),
        sin(PI * u) ** 0.64,
        t * 2.54 + j * 1.49
      );
    }
    glowAt(origin, 0.89 * radius, sin(PI * u) ** 2);
  }
  return {
    start() {
      n = k = 0;
    },
    finish() {
      g.setDrawRange(0, k);
      mesh.visible = k > 0;
      xyz.needsUpdate = rgba.needsUpdate = index.needsUpdate = true;
    },
    spark,
    glowAt,
    streak,
    scatter,
  };
}

function bezier(a, b, c, d, u) {
  const v = 1 - u;
  return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
}

export function sunlight() {
  const root = new T.Group(),
    handle = new T.Group(),
    hook = hanger();
  root.name = 'A jar of sunshine';
  const { body, center, walls, trim } = flask();
  body.position.y = -bail;
  handle.add(body);
  root.add(hook, handle);
  const motes = sparks(root);
  const dock = V(),
    basket = V(),
    beacon = V(),
    point = V(),
    local = V(),
    burst = V();
  // The clasp and interior sun use private materials, so dissolving the
  // jar for reduced motion cannot dim the paint on the locomotive.
  const solids = [...trim, ...center.children, ...hook.children].map((mesh) => {
    const m = mesh.material.clone();
    m.userData.shared = false;
    mesh.material = m;
    return m;
  });
  let lastOpacity = 1;
  function opacity(value) {
    if (value === lastOpacity) return;
    for (const m of solids) {
      if (m.transparent !== value < 1) {
        m.transparent = value < 1;
        m.needsUpdate = true;
      }
      m.opacity = value;
    }
    walls.inside.material.opacity = value;
    walls.outside.material.uniforms.opacity.value = value;
    lastOpacity = value;
  }

  let stage = 0,
    launchSpeed = 0,
    current = 0;
  function curve(p, out) {
    const f = clamp(p);
    if (stage === 1) {
      // The jar rises left of the balloon basket, clears the whistle, and
      // curls back to the hook. Ease into the stop without a hard corner.
      const u = f * (1 + f - f * f);
      out.set(
        bezier(basket.x, basket.x - 1.297, dock.x + 0.381, dock.x, u),
        bezier(basket.y, 4.032, 3.211, dock.y, u),
        bezier(basket.z, -1.552, 1.593, dock.z, u)
      );
    } else if (stage === 5) {
      // The train is still moving during the launch. Approach the lantern
      // horizontally through the opening beneath its copper roof.
      const u = f,
        v = 1 - u;
      out.set(
        mix(beacon.x, dock.x - launchSpeed * (current - p), v * v * (1 + 0.86 * u)) - 0.148 * u * v,
        mix(dock.y, beacon.y, ease(u)) + 3.055 * sin(PI * u) * v ** 1.3,
        mix(dock.z, beacon.z, ease(u)) + 0.83 * sin(PI * u) * v
      );
    } else out.copy(dock);
  }

  function update(t, game) {
    const { index, phase, time, trainX, motion } = game;
    root.visible = false;
    if (index === 0 || phase === 'home') return;
    const end = game.leg.cuts.at(-1).at + 4.89;
    let p = 0,
      alpha = 1;
    stage = 0;
    if (index === 1) {
      if (phase !== 'cross' && phase !== 'arrived') return;
      const seconds = phase === 'arrived' ? time : time - (game.times?.cross ?? (motion ? 4.85 : 3.65));
      if (seconds <= -pickupLead) return;
      if (motion) {
        const tilt = 0.046 * sin(t * 0.76);
        // Track the wicker basket on Bellflower's free balloon.
        basket.set(end - 2.57 + 1.842 * sin(tilt), 3.78 + 0.16 * sin(t) - 1.747 * cos(tilt), -2.456);
        p = (seconds + pickupLead) / (pickupTime + pickupLead);
        if (p < 1.32) stage = 1;
      } else alpha = ease((seconds + pickupLead) / pickupLead);
    } else if (index === 5) {
      if (phase === 'arrived') return;
      if (phase === 'cross') {
        if (motion && time >= lift) {
          p = (time - lift) / (delivery - lift);
          if (p >= 1.32) return;
          beacon.set(end + 0.07, 2.981, -2.46);
          stage = 5;
        } else if (!motion) alpha = 1 - ease((time - 3.45) / 0.4);
      }
    }
    if (alpha <= 0) return;
    root.visible = true;
    opacity(alpha);
    dock.set(trainX + clipX, clipY - bail, clipZ);
    hook.position.set(trainX + clipX, clipY, clipZ);
    const flying = stage !== 0;
    const u = flying ? clamp(p) : 0;
    const airborne = sin(PI * u);
    const appear = stage === 1 ? ease(u / 0.122) : 1;
    const pour = stage === 5 ? 1 - ease((u - 0.705) / 0.264) : 1;
    const scale = (1 + 0.647 * airborne) * appear * pour;
    const clock = motion ? t : 0;
    const swing = motion ? 0.063 * sin(clock * 3.33) + 0.025 * cos(clock * 4.91) : 0;
    current = p;
    launchSpeed = stage === 5 ? (game.velocity || 0) * (delivery - lift) : 0;
    curve(u, point);
    handle.visible = scale > 0.001;
    handle.position.copy(point);
    handle.position.y += bail * scale;
    handle.scale.setScalar(scale);
    handle.rotation.set(0, 0.153 + 0.213 * airborne, swing + 0.369 * sin(TAU * u) * airborne);
    center.position.set(0.022 * cos(clock * 2.05), -0.019 + 0.02 * sin(clock * 2.91), 0.019);
    center.rotation.z = 0.2 * sin(clock * 1.48);
    center.scale.setScalar(0.921 + 0.104 * sin(clock * 3.47));

    motes.start();
    if (handle.visible) {
      // Apply the same pendulum transform to the light and to the glass.
      handle.updateMatrix();
      point.set(0, -bail - 0.013, 0.086).applyMatrix4(handle.matrix);
      motes.glowAt(
        point,
        (0.415 + 0.021 * sin(clock * 4.13) + 0.136 * airborne) * scale,
        (0.392 + 0.163 * airborne) * alpha
      );
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + 0.708 * clock;
        local.set(0.111 * cos(a), -bail - 0.01 + 0.085 * sin(a * 3 + clock * 0.727), 0.076 * sin(a) + 0.02);
        local.applyMatrix4(handle.matrix);
        const pulse = sin(i * 4.7 + clock * 3.1) ** 2;
        motes.spark(
          local.x,
          local.y,
          local.z,
          0.027 * scale * (0.61 + 0.78 * pulse),
          (0.4 + 0.6 * pulse) * alpha,
          a
        );
      }
    }
    if (flying) {
      motes.streak(curve, p, t);
      burst.copy(stage === 1 ? dock : beacon);
      if (stage === 5) burst.z += 0.361;
      motes.scatter(burst, (p - 0.939) / 0.381, t, stage === 1 ? 0.636 : 1);
    }
    motes.finish();
  }
  root.visible = false;
  return { root, update };
}
