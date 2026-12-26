import * as T from 'three';

// A strip grows on either side of an actual 3D path in the eye plane.
// The thread has a bright enamel core, an amber edge and an airy halo.
// One continuous strip for each thread, regardless of its length on screen.
const threadVertex = `
  attribute float extent;
  attribute vec3 slope;
  attribute vec2 ink;
  varying vec3 v;
  void main() {
    vec4 here = modelViewMatrix * vec4(position, 1.);
    vec3 tangent = mat3(modelViewMatrix) * slope;
    vec3 wing = cross(tangent,here.xyz);
    wing *= inversesqrt(max(.0000001,dot(wing,wing)));
    here.xyz += wing * extent;
    v = vec3(uv.y, ink);
    gl_Position = projectionMatrix * here;
  }`;
const threadFragment = `
  varying vec3 v;
  void main() {
    float w=abs(v.x);
    float halo=1.-smoothstep(.085,1.,w);
    float strand=1.-smoothstep(.126,.232,w);
    float center=1.-smoothstep(.023,.134,w);
    vec3 bronze=mix(vec3(1.,.44,.055),vec3(.08,.76,.73),v.z);
    vec3 honey=mix(vec3(1.,.81,.22),vec3(.54,1.,.9),v.z);
    vec3 daylight=mix(vec3(1.,1.,.86),vec3(.96,1.,1.),v.z);
    vec3 dye=mix(mix(bronze,honey,strand),daylight,center);
    gl_FragColor=vec4(dye,v.y*min(1.,strand+.31*halo*halo));
  }`;
const flashVertex = `
  attribute vec4 bloom;
  varying vec2 v;
  varying vec2 params;
  void main() {
    vec4 here = modelViewMatrix * vec4(position, 1.);
    v=uv;
    params=bloom.zw;
    float s=sin(bloom.y),c=cos(bloom.y);
    here.xy += mat2(c,s,-s,c) * uv * bloom.x;
    gl_Position=projectionMatrix*here;
  }`;
const flashFragment = `
  varying vec2 v;
  varying vec2 params;
  void main() {
    vec2 d=abs(v);
    float core=length(v);
    float halo=max(0.,1.-core);
    float point=pow(sqrt(d.x)+sqrt(d.y),2.);
    float stroke=1.-smoothstep(.71,1.,point);
    vec3 dye=mix(vec3(1.,.61,.073),vec3(.22,.94,.92),params.y);
    vec3 color=mix(dye,vec3(1.,1.,.94),smoothstep(.04,.69,stroke+halo*.43));
    gl_FragColor=vec4(color,min(1.,stroke+.52*halo*halo)*params.x);
  }`;
function buffer(g, name, width, count, dynamic = true) {
  const data = new Float32Array(width * count);
  const attr = new T.BufferAttribute(data, width);
  if (dynamic) attr.setUsage(T.DynamicDrawUsage);
  g.setAttribute(name, attr);
  return data;
}
function drawable(parent, geometry, vertexShader, fragmentShader, name) {
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    transparent: true,
    fog: false,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 7;
  parent.add(mesh);
  return mesh;
}
function refresh(geometry, names) {
  for (const name of names) geometry.attributes[name].needsUpdate = true;
}
export function thread(parent, steps = 48) {
  const geometry = new T.BufferGeometry();
  const count = 2 * (steps + 1);
  const pos = buffer(geometry, 'position', 3, count);
  const wing = buffer(geometry, 'slope', 3, count);
  const extent = buffer(geometry, 'extent', 1, count);
  const ink = buffer(geometry, 'ink', 2, count);
  const uv = buffer(geometry, 'uv', 2, count, false);
  const idx = [];
  for (let i = 0; i <= steps; i++) {
    const k = 2 * i;
    if (i < steps) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    uv.set([i / steps, -1, i / steps, 1], 4 * i);
  }
  geometry.setIndex(idx);
  const mesh = drawable(parent, geometry, threadVertex, threadFragment, 'Enamel thread');
  const writes = ['position', 'extent', 'slope', 'ink'];
  const point = new T.Vector3();
  // sample(t, xyz) supplies a point on the spline and returns its width.
  function draw(sample, alpha, hue = 0) {
    if (alpha <= 0.001) {
      mesh.visible = false;
      return;
    }
    for (let i = 0; i <= steps; i++) {
      const r = sample(i / steps, point);
      const k = 2 * i;
      for (let m = k; m < k + 2; m++) {
        point.toArray(pos, 3 * m);
        extent[m] = m === k ? -r : r;
        ink[2 * m] = alpha;
        ink[2 * m + 1] = hue;
      }
    }
    for (let i = 0; i <= steps; i++) {
      const a = 6 * Math.max(0, i - 1),
        b = 6 * Math.min(steps, i + 1);
      for (let j = 0; j < 3; j++) wing[6 * i + j] = wing[6 * i + 3 + j] = pos[b + j] - pos[a + j];
    }
    mesh.visible = true;
    refresh(geometry, writes);
  }
  return { mesh, draw };
}

// A single draw call for all the four-pointed flecks. Using quads instead of
// gl_PointSize keeps them physically the same size when resolution changes.
export function glints(parent, maximum = 128) {
  const geometry = new T.BufferGeometry();
  const pos = buffer(geometry, 'position', 3, 4 * maximum);
  const bloom = buffer(geometry, 'bloom', 4, 4 * maximum);
  const uv = buffer(geometry, 'uv', 2, 4 * maximum, false);
  const idx = [];
  for (let n = 0; n < maximum; n++) {
    const k = 4 * n;
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    uv.set([-1, -1, 1, -1, 1, 1, -1, 1], 8 * n);
  }
  geometry.setIndex(idx);
  const mesh = drawable(parent, geometry, flashVertex, flashFragment, 'Royal mail • glints');
  mesh.renderOrder = 8;
  let i = 0;
  const writes = ['position', 'bloom'];
  return {
    mesh,
    begin() {
      i = 0;
    },
    put(x, y, z, r, turn, alpha, hue = 0) {
      if (i >= maximum || alpha < 0.01 || r <= 0) return;
      const k = 4 * i++;
      for (let m = k; m < k + 4; m++) {
        const p = m * 3,
          h = m * 4;
        pos[p] = x;
        pos[p + 1] = y;
        pos[p + 2] = z;
        bloom[h] = r;
        bloom[h + 1] = turn;
        bloom[h + 2] = alpha;
        bloom[h + 3] = hue;
      }
    },
    finish() {
      mesh.visible = i > 0;
      geometry.setDrawRange(0, 6 * i);
      if (mesh.visible) refresh(geometry, writes);
      return i;
    },
  };
}
