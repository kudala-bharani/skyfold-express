import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Kit, randomSeed, halo, glowMap } from './craft.js';
import { TAU, clamp } from './geometry.js';
import dayUrl from '../assets/images/morning.webp';
import duskUrl from '../assets/images/dusk.webp';
import nightUrl from '../assets/images/night.webp';

export const seasons = [
  {
    sky: 0xceeaff,
    haze: 0xedf5ff,
    earth: 0xffd6b4,
    key: 0xffeacd,
    light: 2.38,
    hemi: 1.78,
    env: 0.56,
    exposure: 1.08,
    metal: '#275366',
    trim: '#f6bb50',
    roof: '#c33424',
    plaster: '#ffdd98',
    grass: '#a9bf42',
    bush: '#539550',
    fir: '#12765b',
    accent: '#f85e46',
    rock: '#785959',
    shade: '#44374b',
  },
  {
    sky: 0xffc9b9,
    haze: 0xfbc8ad,
    earth: 0xcd7397,
    key: 0xffcb80,
    light: 2.2,
    hemi: 1.74,
    env: 0.55,
    exposure: 1.19,
    metal: '#295161',
    trim: '#ffb43d',
    roof: '#2f6971',
    plaster: '#ffe5b2',
    grass: '#ea9029',
    bush: '#dc4f26',
    fir: '#704366',
    accent: '#ffdb66',
    rock: '#925449',
    shade: '#4e2940',
  },
  {
    sky: 0x96caff,
    haze: 0x4773ad,
    earth: 0x7464b3,
    key: 0xaccfff,
    light: 1.8,
    hemi: 1.36,
    env: 0.44,
    exposure: 1.1,
    metal: '#325776',
    trim: '#e69449',
    roof: '#a62b3b',
    plaster: '#ffd19d',
    grass: '#dbecff',
    bush: '#83cde1',
    fir: '#2c7287',
    accent: '#ff6347',
    rock: '#677399',
    shade: '#302d56',
  },
];
const skyVertex = `
varying vec3 ray;
void main(){
  vec4 p=inverse(projectionMatrix) * vec4(position.xy,1.0,1.0);
  ray=vec3(vec4(p.xyz,0.0) * viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
}`;
const skyFragment = `
varying vec3 ray;
uniform float time;
uniform sampler2D clouds;
uniform vec3 sky;
uniform vec3 horizon;
uniform float strength;
uniform float sunset;
uniform float night;
float rand(vec2 p) {
  return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);
}
void main(){
  vec3 dir=normalize(ray);
  float phi=atan(dir.x,-dir.z);
  float elevation=asin(clamp(dir.y,-1.,1.));
  // The painting is a partial panorama. Extend only the outer edges into
  // the rear hemisphere. The game, like a window, is viewed from the front.
  float u=phi/3.0+0.5+.002*sin(time*.02);
  u+=night*(.093+phi*.108);
  float v=mix(.445+(elevation+.08)*.64,.748+elevation*.824,night);
  // A second bank, offset in longitude, covers steep downward views
  // without stretching the last row of pixels into vertical streaks.
  float vy=clamp(v,.004,.996);
  vec3 col=texture2D(clouds,vec2(u,vy)).rgb;
  if(v<.087){
    float layer=v+.232;
    vec3 lower=texture2D(clouds,vec2(u*1.18+.167,clamp(layer,.004,.996))).rgb;
    vec3 base=mix(vec3(.332,.561,.84),vec3(.572,.244,.295),sunset);
    base=mix(base,vec3(.006,.025,.105),night);
    lower=mix(base,lower,smoothstep(.001,.086,layer));
    col=mix(lower,col,smoothstep(.005,.087,v));
  }
  if(v>.935){
    vec3 zenith=mix(vec3(.001,.417,.675),vec3(.21,.134,.389),sunset);
    zenith=mix(zenith,vec3(.001,.004,.034),night);
    col=mix(col,zenith,smoothstep(.935,1.0,v));
  }
  vec3 grad=mix(horizon,sky,smoothstep(-.12,.52,elevation));
  col=mix(grad,col,strength);
  // Thin sunlit haze along the cloud sea, with the light on camera right.
  vec3 sunDir=normalize(vec3(.63,.33-sunset*.32,-1.0));
  float glow=pow(max(0.,dot(dir,sunDir)),27.0);
  col+=vec3(1.,.86,.63)*glow*(.19+sunset*.11)*(1.0-night);
  if(night>.5){
    vec3 moon=normalize(vec3(-.517,.146,-1.));
    float r=distance(dir,moon);
    col+=vec3(.55,.92,1.)*(.36*exp(-12.*r)+.34*exp(-28.*r));
    col=mix(col,vec3(.96,1.,1.),1.-smoothstep(.032,.0335,r));
    vec2 sc=vec2(phi,elevation)*37.;
    vec2 star=fract(sc)-.5;
    float seed=rand(floor(sc));
    col+=vec3(.65,.86,1.)*step(.918,seed)*smoothstep(-.41,-.04,elevation)*exp(-1350.*dot(star,star))*(.72+.28*sin(seed*167.+time*1.6));
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

export function atmosphere(scene, renderer, quality) {
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: {
        clouds: { value: null },
        time: { value: 0 },
        sky: { value: new T.Color() },
        horizon: { value: new T.Color() },
        strength: { value: 0 },
        night: { value: 0 },
        sunset: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  );
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);
  const u = sky.material.uniforms;
  const maps = [dayUrl, duskUrl, nightUrl].map((src) => {
    const image = new T.TextureLoader().load(src, (t) => {
      t.userData.ready = true;
    });
    image.colorSpace = T.SRGBColorSpace;
    image.wrapS = T.MirroredRepeatWrapping;
    image.anisotropy = 2;
    return image;
  });
  const hemi = new T.HemisphereLight(0xffffff, 0xa9908a, 1.3);
  const key = new T.DirectionalLight(0xffe8bb, 2.3);
  const rim = new T.DirectionalLight(0xd1f7ff, 1.25);
  const fill = new T.DirectionalLight(0xfff1cd, 0.72);
  rim.position.set(-7, 6, -12);
  fill.position.set(-5, 1, 7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, bottom: -12, top: 12, near: 1, far: 61 });
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.00023;
  key.shadow.radius = 2;
  key.shadow.camera.updateProjectionMatrix();
  scene.add(hemi, key, rim, fill, key.target);
  scene.fog = new T.Fog(0xe1eeff, 30, 85);
  const pmrem = new T.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const env = pmrem.fromScene(studio, 0.031);
  scene.environment = env.texture;
  studio.dispose();
  pmrem.dispose();
  let index = -1;
  function light(i) {
    if (i === index) return;
    index = i;
    const pal = seasons[i];
    u.clouds.value = maps[i];
    u.strength.value = maps[i].userData.ready ? 1 : 0;
    u.night.value = i === 2 ? 1 : 0;
    u.sunset.value = i === 1 ? 1 : 0;
    u.sky.value.set(pal.sky);
    u.horizon.value.set(pal.haze);
    hemi.color.set(pal.sky);
    hemi.groundColor.set(pal.earth);
    hemi.intensity = pal.hemi;
    key.color.set(pal.key);
    key.intensity = pal.light;
    key.position.set(i === 1 ? 17 : 12, i === 1 ? 12 : 20, 9);
    rim.color.set(i === 2 ? 0xa0eaff : i === 1 ? 0xffb798 : 0xffe6bf);
    rim.intensity = i === 2 ? 2.4 : 1.43;
    fill.color.set(i === 2 ? 0xffb679 : 0xfff4dd);
    fill.intensity = i === 2 ? 0.81 : 0.49;
    scene.environmentIntensity = pal.env;
    renderer.toneMappingExposure = pal.exposure;
    scene.fog.color.set(pal.haze);
    scene.fog.near = i === 2 ? 29 : 31;
    scene.fog.far = i === 2 ? 74 : 82;
  }
  light(0);
  return {
    light,
    update(t, dt) {
      u.time.value = t;
      if (maps[index].userData.ready) u.strength.value = clamp(u.strength.value + dt * 3.8);
    },
  };
}

// Alternating sewn gores of the balloon. The pear-shaped envelope is a
// revolved profile with hand placed ropes, stays, brass mouth and wicker basket.
export function balloon(color, cream, rich = false) {
  const kit = new Kit();
  const knots = [
    [-1.27, 0.2],
    [-1.14, 0.29],
    [-0.88, 0.5],
    [-0.53, 0.78],
    [-0.21, 0.93],
    [0.06, 1],
    [0.34, 0.985],
    [0.6, 0.885],
    [0.83, 0.68],
    [1.01, 0.35],
    [1.07, 0.1],
  ];
  const sections = 12,
    sides = rich ? 4 : 3;
  for (let k = 0; k < sections; k++) {
    const pts = [],
      idx = [];
    const w = sides + 1;
    for (let j = 0; j < knots.length; j++) {
      const [y, r] = knots[j];
      for (let l = 0; l <= sides; l++) {
        const angle = ((k + l / sides) * TAU) / sections,
          radius = r * (1 + 0.045 * Math.sin((l * Math.PI) / sides));
        pts.push(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
        const a = j * w + l;
        if (j > 0 && l > 0) idx.push(a - w - 1, a - w, a - 1, a - w, a, a - 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    kit.shape(g, k % 2 === 0 ? cream : color, 0, 0, 0, 1, 1, 1, null, 'rim');
    if (k % 3 === 0) {
      const rad = (k * TAU) / sections;
      kit.rod(
        '#604133',
        [Math.sin(rad) * 0.48, -0.91, Math.cos(rad) * 0.48],
        [Math.sin(rad) * 0.2, -1.9, Math.cos(rad) * 0.2],
        0.014,
        5
      );
    }
  }
  kit.tube('#dd9636', 0, -1.25, 0, 0.232, 0.195, 0.15, 20);
  kit.tube('#99522a', 0, -1.94, 0, 0.237, 0.18, 0.29, 8);
  kit.tube('#ffb445', 0, -1.805, 0, 0.24, 0.25, 0.065, 8);
  kit.ball('#f3ba49', 0, 1.07, 0, 0.126, 0.065, 0.126);
  const group = kit.group(false);
  if (rich) halo(group, 0, -1.4, 0, 1, '#ffab43', 0.58);
  return group;
}

export function airborne(index) {
  const root = new T.Group(),
    objects = [],
    pal = seasons[index],
    rng = randomSeed(21 + index);
  // Keep the puzzle's horizon clear. These few distant islands live well
  // outside the track, visible only on an oblique view or pass-by.
  const distant = new Kit();
  for (let i = 0; i < (index === 2 ? 0 : 8); i++) {
    const x = (i % 2 ? 1 : -1) * (31 + 8 * rng()),
      y = (i % 4 > 1 ? 10 : -10) + 6 * rng(),
      z = -27 - rng() * 19;
    const r = 1.69 + rng() * 1.51;
    distant.rock(pal.rock, x, y - r * 0.65, z, r, r * 1.16, r, [0.1, rng(), 0], 1);
    distant.tube(pal.grass, x, y + 0.053 * r, z, 0.86 * r, 0.948 * r, r * 0.232, 11);
    for (let j = 0; j < 9; j++) {
      const h = 0.95 + rng() * 2.15;
      distant.tube(
        j % 2 ? pal.fir : pal.bush,
        x + (rng() - 0.5) * r * 1.36,
        y + h * 0.5,
        z + (rng() - 0.5) * r,
        0.01,
        h * 0.29,
        h,
        7
      );
    }
  }
  distant.merge(root, false);
  const colors = ['#d94726', '#289c9c', '#dca632', '#b84238'];
  const spots = [
    [-11.1, 4.91, -21, 0.939],
    [16.6, 3.85, -24, 1.26],
    [17, -8.5, -12, 0.669],
    [-19, -6.15, -14, 0.931],
  ];
  spots.forEach(([x, y, z, scale], i) => {
    if (index === 2 || (index === 1 && i % 2 === 0)) return;
    const o = balloon(colors[i % 4], '#ffeeb8', false);
    o.position.set(x, y, z);
    o.scale.setScalar(scale);
    root.add(o);
    objects.push({ o, x, y, z, i });
  });
  const motes = stars(
    index === 2 ? 240 : 125,
    index === 0 ? 0xffffe2 : index === 1 ? 0xffdc7b : 0xd1f8ff,
    rng
  );
  root.add(motes);
  return {
    root,
    update(t) {
      for (const { o, x, y, i } of objects) {
        o.position.x = x + Math.sin(t * 0.055 + i) * 1.45;
        o.position.y = y + Math.sin(t * 0.28 + i) * 0.43;
        o.rotation.z = 0.054 * Math.sin(t * 0.38 + i);
        o.rotation.y = t * 0.037 + i;
      }
      motes.rotation.y = t * 0.017;
      motes.position.y = Math.sin(t * 0.15) * 0.4;
      motes.material.opacity = (index === 2 ? 0.8 : 0.52) + 0.1 * Math.sin(t * 2);
    },
  };
}

function stars(n, color, rng) {
  const g = new T.BufferGeometry(),
    points = [];
  for (let i = 0; i < n; i++) points.push((rng() - 0.5) * 35, (rng() - 0.5) * 20, (rng() - 0.8) * 28);
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  return new T.Points(
    g,
    new T.PointsMaterial({
      map: glowMap(),
      size: 0.097,
      color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      toneMapped: false,
    })
  );
}
