import * as T from 'three';
import { V } from './craft.js';
import { ease, mix, TAU } from './geometry.js';
import { glints, thread } from './streamers.js';

const { sin, cos } = Math;

// The view through the telescope. The silvered edge belongs to the surface,
// so that the travelling stars stay attached as the whales turn and dive.
function glass() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
    uniforms: { power: { value: 0 } },
    vertexShader: `
      varying vec3 facet;
      varying vec3 eye;
      varying vec3 local;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.0);
        facet = normalMatrix*normal;
        local = position;
        eye = -p.xyz;
        gl_Position = projectionMatrix*p;
      }
    `,
    fragmentShader: `
      varying vec3 facet;
      varying vec3 eye;
      varying vec3 local;
      uniform float power;
      void main() {
        float rim = 1.0 - abs(dot(normalize(facet),normalize(eye)));
        float frost = smoothstep(0.12,0.95,rim);
        vec3 sapphire = vec3(0.11,0.21,0.56);
        vec3 water = vec3(0.091,0.51,0.74);
        vec3 ray = vec3(0.62,1.0,0.96);
        vec3 color = mix(sapphire,water,smoothstep(-0.52,0.56,local.y));
        vec2 site = floor(local.xy*14.);
        vec2 cell = fract(local.xy*14.)-0.5;
        float index = fract(sin(dot(site,vec2(27.087,13.527)))*7701.627);
        float freckle = smoothstep(0.72,0.99,index) * (1.0-smoothstep(0.0,0.21,length(cell)));
        color=mix(color,ray,min(1.0,frost+freckle));
        gl_FragColor=vec4(color,power*(0.49+0.48*frost));
      }
    `,
  });
}

function outline() {
  const pos = [],
    idx = [],
    muscles = [];
  // Cross sections of the body, fins, and forked tail are swept on
  // different axes. A shared phase travels down the trunk to both flukes.
  function sweep(rows, axis, count = 14) {
    const first = pos.length / 3;
    for (let i = 0; i < rows.length; i++) {
      const [x, y, z, a, b] = rows[i];
      for (let j = 0; j < count; j++) {
        const n = first + i * count + j,
          m = first + i * count + ((j + 1) % count);
        const u = a * cos((TAU * j) / count),
          v = b * sin((TAU * j) / count);
        if (axis === 'body') pos.push(x, y + u, z + v);
        if (axis === 'wing') pos.push(x + u, y + u * 0.57 + v, z);
        if (axis === 'tail') pos.push(x + u, y + v, z);
        muscles.push(axis === 'wing' ? 1 : 0);
        if (i + 1 < rows.length) idx.push(n, m, n + count, m, m + count, n + count);
      }
    }
  }
  sweep(
    [
      [-3.02, 0.077, 0, 0, 0],
      [-2.94, 0.062, 0, 0.139, 0.179],
      [-2.71, 0.016, 0, 0.291, 0.364],
      [-2.32, 0, 0, 0.422, 0.509],
      [-1.72, 0.005, 0, 0.536, 0.591],
      [-1.21, 0.041, 0, 0.594, 0.604],
      [-0.72, 0.066, 0, 0.573, 0.57],
      [-0.12, 0.068, 0, 0.507, 0.495],
      [0.48, 0.063, 0, 0.394, 0.375],
      [1.08, 0.056, 0, 0.264, 0.201],
      [1.44, 0.06, 0, 0.174, 0.131],
      [1.79, 0.056, 0, 0.114, 0.104],
      [2.14, 0.065, 0, 0.078, 0.093],
      [2.31, 0.044, 0, 0, 0],
    ],
    'body',
    24
  );
  sweep(
    [
      [0.34, 0.438, 0, 0, 0],
      [0.71, 0.444, 0, 0.097, 0.059],
      [0.93, 0.537, 0, 0.078, 0.039],
      [1.12, 0.643, 0, 0, 0],
    ],
    'body',
    8
  );
  for (const sign of [-1, 1]) {
    sweep(
      [
        [-1.26, -0.064, sign * 0.34, 0, 0],
        [-1.089, -0.143, sign * 0.483, 0.206, 0.08],
        [-0.792, -0.428, sign * 0.767, 0.261, 0.065],
        [-0.285, -0.747, sign * 0.978, 0.211, 0.05],
        [0.186, -0.938, sign * 1.104, 0.112, 0.031],
        [0.487, -1.012, sign * 1.181, 0, 0],
      ],
      'wing',
      12
    );
    sweep(
      [
        [2.171, 0.032, 0, 0.112, 0.069],
        [2.194, 0.054 - 0.158 * sign, sign * 0.278, 0.197, 0.071],
        [2.369, 0.071 - 0.331 * sign, sign * 0.628, 0.188, 0.041],
        [2.621, 0.112 - 0.466 * sign, sign * 0.866, 0.102, 0.023],
        [2.946, 0.184 - 0.592 * sign, sign * 1.013, 0, 0],
      ],
      'tail',
      12
    );
  }
  const geo = new T.BufferGeometry();
  const position = new T.Float32BufferAttribute(pos, 3);
  geo.setAttribute('position', position.setUsage(T.DynamicDrawUsage));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.attributes.normal.setUsage(T.DynamicDrawUsage);
  const rest = position.array.slice();
  const bend = (x, t) => 0.439 * ease((x - 0.06) / 2.56) * sin(t - 1.047 * x);
  function stroke(t) {
    for (let i = 0; i < position.count; i++) {
      const x = rest[3 * i],
        y = rest[3 * i + 1],
        z = rest[3 * i + 2];
      const arc = muscles[i] ? 0.138 * ease(Math.abs(z) - 0.36) * sin(t + 0.46 * z) : bend(x, t);
      position.setY(i, y + arc);
    }
    position.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { geo, stroke, bend };
}

function chart(parent, small) {
  const group = new T.Group();
  const { geo, stroke, bend } = outline();
  const body = new T.Mesh(geo, glass());
  body.material.forceSinglePass = true;
  body.frustumCulled = false;
  body.name = small ? 'Calf in starlight' : 'Mother in starlight';
  group.add(body);
  parent.add(group);
  const stitches = thread(group, 10),
    stars = glints(group, 23);
  const sites = [
    [-2.497, 0.229, 0.369],
    [-1.93, 0.363, 0.432],
    [-1.61, 0.237, 0.57],
    [-1.18, 0.412, 0.488],
    [-0.658, 0.278, 0.561],
    [-0.092, 0.419, 0.384],
    [0.329, 0.198, 0.417],
    [0.009, 0.104, 0.52],
    [-0.658, 0.278, 0.561],
    [0.009, 0.104, 0.52],
    [1.089, 0.129, 0.22],
  ];
  return (t, alpha, compact, anchor) => {
    const reveal = ease((t - (small ? 0.32 : 0.015)) / 0.73);
    const opacity = reveal * alpha;
    group.visible = opacity > 0.002;
    const phase = (small ? 2.06 : 1.55) * t + (small ? 0.79 : 0);
    const size = (small ? 0.452 : 0.991) * (1 - 0.18 * compact);
    const slide = 0.76 * (t - 1.18);
    group.position.set(
      -6.16 + 1.31 * compact - slide + (small ? 2.81 : 0),
      2.98 + 0.27 * compact + 0.115 * sin(phase) + (small ? 0.942 : 0),
      -6.71 + (small ? -1.67 : 0) + 0.37 * slide
    );
    group.rotation.set(
      -0.23 + 0.12 * cos(phase),
      0.577 + 0.086 * sin(phase),
      -0.081 + 0.082 * cos(phase),
      'YXZ'
    );
    group.scale.setScalar(size);
    if (anchor) {
      group.updateMatrix();
      anchor.set(...sites[4]).applyMatrix4(group.matrix);
    }
    if (!group.visible) return;
    stroke(phase);
    body.material.uniforms.power.value = opacity;
    stitches.draw(
      (u, p) => {
        const [x, y, z] = sites[Math.round(u * 10)];
        p.set(x, y + bend(x, phase), z);
        return 0.026 * size;
      },
      opacity * 0.76,
      1
    );
    stars.begin();
    for (let i = 0; i < sites.length; i++) {
      if (i === 8 || i === 9) continue;
      const [x, y, z] = sites[i];
      const r = (i === 4 ? 0.198 : 0.097) * size * (0.82 + 0.18 * sin(3.13 * t + i));
      stars.put(x, y + bend(x, phase), z, r, 0, opacity, i % 3 === 0 ? 0.18 : 0.89);
    }
    stars.put(-1.69, -0.016, 0.622, 0.118 * size, 0, opacity, 0.1);
    stars.finish();
  };
}

// Follow the actual azimuth and elevation of the instrument in landmarks.js.
export function observatory(root) {
  const mother = chart(root, false),
    calf = chart(root, true);
  const ray = thread(root, 52),
    sparks = glints(root, 28);
  const guide = new T.CubicBezierCurve3(V(), V(), V(), V());
  const p = V(),
    axis = V();
  return (t, alpha, compact, towerX, time) => {
    const sky = alpha * (1 - ease((t - 2.12) / 1.21));
    mother(t, sky, compact, guide.v3);
    calf(t, sky, compact);
    const yaw = 1.158 - 0.205 + 0.229 * sin(0.428 * time);
    const elevation = 0.816 + 0.099 * sin(time * 0.706);
    axis.set(sin(yaw) * cos(elevation), sin(elevation), cos(yaw) * cos(elevation));
    guide.v0.set(towerX, 1.777, -2.46).addScaledVector(axis, 1.895);
    guide.v1.copy(guide.v0).addScaledVector(axis, 1.61);
    guide.v2.set(-0.102, 4.49, -3.72);
    const head = ease((t + 0.49) / 0.89),
      tail = ease((t + 0.08) / 0.91);
    const shine = alpha * ease((t + 0.51) / 0.21) * (1 - ease((t - 0.31) / 0.52));
    ray.draw(
      (u, p) => {
        guide.getPoint(mix(tail, head, u), p);
        return 0.045 * ease(3 * u);
      },
      0.78 * shine,
      1
    );
    sparks.begin();
    for (let i = 0; i < 24; i++) {
      const v = i / 23;
      guide.getPoint(mix(tail, head, v), p);
      p.y += 0.22 * (1 - v) * sin(i * 4.91);
      sparks.put(p.x, p.y, p.z, i === 23 ? 0.258 : 0.068, i * 1.51, v * shine, 0.87);
    }
    sparks.finish();
  };
}
