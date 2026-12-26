import * as T from 'three';
import { atmosphere, airborne, balloon } from './weather.js';
import { createLocomotive } from './locomotive.js';
import { tracks, steamFX, cradle, sparkleBurst } from './rail.js';
import { starWings } from './badge.js';
import { firelight } from './firelight.js';
import { sunlight } from './sunlight.js';
import { vignette } from './vignettes.js';
import { letter } from './letter.js';
import { escort } from './escort.js';
import { lanterns, platform } from './scenery.js';
import { dispose, V, Kit } from './craft.js';
import { ease, markPositions, pieces, placed } from './geometry.js';
import { PixelBudget } from './resolution.js';
import { applyShot, shotFor, focusOf } from './lens.js';

function flyer() {
  const root = new T.Group(),
    list = [];
  for (const s of [-1, 1]) {
    const kit = new Kit();
    kit.ball('#eaf2ff', 0.01, 0.031, 0.21 * s, 0.131, 0.031, 0.273, 7);
    kit.ball('#43505e', -0.033, -0.02, 0.526 * s, 0.093, 0.024, 0.201, 7, null, [s * 0.26, s * 0.31, 0]);
    const wing = kit.group(false);
    root.add(wing);
    list.push(wing);
  }
  const k = new Kit();
  k.ball('#fff2d4', 0, 0, 0, 0.22, 0.079, 0.074, 7);
  k.rod('#da7f27', [0.16, 0.036, 0], [0.307, 0.043, 0], 0.034);
  k.merge(root, false);
  return {
    root,
    update(t) {
      list[0].rotation.x = 0.34 + 0.59 * Math.sin(t * 3.9);
      list[1].rotation.x = -list[0].rotation.x;
    },
  };
}

function titleDressing() {
  const root = new T.Group();
  const air = [
    balloon('#d44822', '#ffefbb', true),
    balloon('#1b8797', '#fff1c8', true),
    balloon('#e69731', '#fff0cc', true),
  ];
  const birds = Array.from({ length: 5 }, flyer);
  for (const o of air) root.add(o);
  for (const o of birds) root.add(o.root);
  // Place the procession on a plane well beyond the hero, at a readable
  // screen height even on a portrait display. It remains fully 3D.
  const d = 21;
  const forward = V(),
    up = V(),
    right = V(),
    anchor = V();
  return {
    root,
    update(t, cam, aspect) {
      cam.getWorldDirection(forward);
      right.crossVectors(forward, cam.up).normalize();
      up.crossVectors(right, forward).normalize();
      anchor.copy(cam.position).addScaledVector(forward, d);
      const h = 2 * d * Math.tan((cam.fov * Math.PI) / 360),
        w = h * aspect;
      const ox = cam.view.offsetX / cam.view.width,
        oy = cam.view.offsetY / cam.view.height;
      const mobile = aspect < 1.06;
      const set = (o, x, y, size) => {
        o.position
          .copy(anchor)
          .addScaledVector(right, (x - 0.5 + ox) * w)
          .addScaledVector(up, (0.5 - y - oy) * h);
        o.scale.setScalar(size * Math.min(w, h));
      };
      const spots = mobile
        ? [
            [0.871, 0.337, 0.057],
            [0.064, 0.43, 0.031],
            [0.91, 0.72, 0.022],
          ]
        : [
            [0.928, 0.284, 0.059],
            [0.493, 0.151, 0.029],
            [0.52, 0.656, 0.021],
          ];
      air.forEach((o, i) => {
        const [x, y, k] = spots[i];
        set(o, x + 0.012 * Math.sin(t * 0.25 + i * 3), y + Math.cos(t * 0.356 + i) * 0.013, k);
        o.rotation.set(0.048, i + t * 0.094, 0.034 * Math.sin(t * 0.762 + i));
      });
      birds.forEach((o, i) => {
        const phase = (t * 0.012 + 0.503) % 1.36;
        const x = phase - 0.14 - i * 0.031,
          y = 0.087 + 0.021 * Math.sin(1 + t * 0.29 + i * 0.68) + Math.abs(i - 2) * 0.024;
        set(o.root, x, y, 0.016);
        o.root.rotation.y = -0.23 + 0.3 * Math.sin(t * 0.56 + i);
        o.update(t + i * 0.88);
      });
    },
  };
}

export class Railway {
  constructor(canvas, { compact = false } = {}) {
    this.canvas = canvas;
    const gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.gl = gl;
    gl.toneMapping = T.ACESFilmicToneMapping;
    this.cam = new T.PerspectiveCamera(34, 1, 0.065, 160);
    const scene = (this.scene = new T.Scene());
    // Two small views in the public comparison share the same frame budget.
    this.quality =
      compact || matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 ? 1 : 2;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    this.weather = atmosphere(scene, gl, this.quality);
    this.train = createLocomotive();
    this.steam = steamFX(this.train);
    this.sparks = sparkleBurst(scene);
    this.lightMail = firelight(scene);
    this.wings = starWings(scene);
    this.title = titleDressing();
    this.spur = tracks(-35.36, 8.16, 0, true, true);
    // On an ultrawide display the vanishing point is in frame. Continue
    // the same sleeper rhythm until atmospheric haze hides the far end.
    this.spur.add(tracks(-86.36, -35.36, 0, false, true));
    this.title.root.add(this.spur);
    scene.add(this.title.root);
    this.zones = new Map();
    this.level = null;
    this.t = 0;
    this.width = 0;
    this.height = 0;
    this.pixels = new PixelBudget(this.quality);
    this.resize();
  }
  resize() {
    const w = Math.max(1, this.canvas.clientWidth),
      h = Math.max(1, this.canvas.clientHeight);
    const ratio = this.pixels.ratio(w, h, devicePixelRatio);
    if (w === this.width && h === this.height && ratio === this.gl.getPixelRatio()) return;
    this.width = w;
    this.height = h;
    this.aspect = w / h;
    this.gl.setDrawingBufferSize(w, h, ratio);
  }
  budget(frameTime) {
    if (this.pixels.sample(frameTime)) this.resize();
  }
  unload() {
    this.steam.reset();
    this.sparks.update(2);
    this.train.group.removeFromParent();
    if (this.level) {
      dispose(this.level.root);
      this.level = null;
    }
    this.zones.forEach((z) => {
      z.root.visible = false;
    });
  }
  home() {
    this.unload();
    this.weather.light(0);
    this.title.root.visible = true;
    this.scene.add(this.train.group);
    this.train.group.position.set(0, 0, 0);
  }
  load(leg) {
    this.unload();
    this.title.root.visible = false;
    this.weather.light(leg.season);
    if (!this.zones.has(leg.season)) {
      const zone = airborne(leg.season);
      this.zones.set(leg.season, zone);
      this.scene.add(zone.root);
    }
    const zone = this.zones.get(leg.season);
    zone.root.visible = true;
    const root = new T.Group(),
      parts = [],
      updates = [];
    const head = leg.cuts[0].at,
      tail = leg.cuts.at(-1).at;
    this.scene.add(root);
    const limits = [head - 16.32, ...leg.cuts.map((c) => c.at), tail + 16.32];
    for (let i = 0; i < limits.length - 1; i++) {
      const part = new T.Group(),
        a = limits[i],
        b = limits[i + 1];
      part.add(tracks(a, b, leg.season, true));
      if (i === 0) part.add(tracks(a - 31.28, a, leg.season, false));
      if (i === limits.length - 2) part.add(tracks(b, b + 31.28, leg.season, false));
      if (i === 0 || i === limits.length - 2) {
        const isEnd = i > 0;
        const building = platform(leg, isEnd);
        building.root.position.x = isEnd ? tail + 4.89 : head - 5.99;
        part.add(building.root);
        updates.push(building.update);
      } else updates.push(cradle(part, (a + b) / 2, leg.season));
      root.add(part);
      parts.push(part);
    }
    if (leg.index === 3) {
      const lights = lanterns();
      root.add(lights.root);
      updates.push(lights.update);
    }
    let whales;
    if (leg.index === 5) {
      whales = escort();
      root.add(whales.root);
      whales.root.visible = false;
    }
    parts[0].add(this.train.group);
    this.train.group.position.set(head - 2.65, 0, 0);
    const sun = leg.index >= 1 ? sunlight() : null;
    if (sun) parts[0].add(sun.root);
    const envelope = leg.index === 0 ? letter() : null;
    if (envelope) root.add(envelope.root);
    const story = leg.index >= 2 && leg.index <= 4 ? vignette(leg.index) : null;
    if (story) root.add(story.root);
    this.level = { leg, root, parts, zone, updates, whales, sun, envelope, story };
  }
  flare(i) {
    const leg = this.level?.leg;
    if (!leg) return;
    const p = i === -1 ? V(...markPositions(leg)[0].slice(0, 3)) : focusOf(leg.cuts, i).center;
    this.sparks.fire(...p.toArray());
  }
  point(coords) {
    const p = V(...coords.slice(0, 3)).project(this.cam);
    return [(p.x + 1) * 0.5 * this.width, (1 - p.y) * 0.5 * this.height];
  }
  joints() {
    const { leg, transforms } = this.level;
    return leg.cuts
      .map((c, i) => {
        const here = [c.at, 0.428, 0.02];
        return [this.point(placed(transforms[i], here)), this.point(placed(transforms[i + 1], here))];
      })
      .concat([markPositions(leg).map((p) => this.point(p))]);
  }
  frame(game, dt) {
    const photo = this.photo;
    if (photo) {
      game = photo.frame;
      dt = 0;
    }
    const greeting = game.phase === 'greet';
    const home = game.phase === 'home' || greeting;
    if (home && (!this.title.root.visible || !this.train.group.parent)) this.home();
    else if (!home && this.level?.leg !== game.leg) this.load(game.leg);
    if (game.paused || game.unavailable) dt = 0;
    const time = photo?.sceneTime ?? (this.t += dt * (game.motion ? 1 : 0.12));
    const replay = this.replay;
    const shot = photo?.shot ?? replay?.shot ?? shotFor(game, this.aspect);
    applyShot(this.cam, shot, this.width, this.height);
    this.weather.update(time, dt);
    if (home) {
      this.spur.position.x = -game.travel % 1.36;
      this.title.update(time, this.cam, this.aspect);
    } else {
      const level = this.level;
      const transforms = (level.transforms = pieces(replay?.cuts ?? game.leg.cuts));
      level.parts.forEach((o, i) => {
        const tr = transforms[i];
        o.position.set(tr.x, tr.y, tr.z);
        o.scale.setScalar(tr.scale);
      });
      level.zone.update(time);
      const power =
        game.index === 5
          ? game.phase === 'arrived'
            ? 1
            : game.phase === 'cross'
              ? game.motion
                ? ease((game.time - 5.24) / 0.38)
                : ease((game.time - 3.45) / 0.4)
              : 0
          : ease((game.flight - 0.35) / 0.6);
      for (const update of level.updates) update(time, replay ? 0 : power);
      if (level.sun) {
        if (replay) level.sun.root.visible = false;
        else level.sun.update(time, game);
      }
      if (level.story) {
        if (replay) level.story.root.visible = false;
        else level.story.update(time, game, this.cam, this.aspect);
      }
      if (level.envelope) {
        if (replay) level.envelope.root.visible = false;
        else level.envelope.update(time, game);
      }
      if (level.whales) {
        if (replay) level.whales.root.visible = false;
        else level.whales.update(game, time, this.aspect);
      }
      this.train.group.position.x = replay ? game.startX : game.trainX;
    }
    const speed = home ? (game.motion ? (greeting ? 0.62 : 1.36) : 0) : game.velocity;
    const guest = greeting ? { view: game.view, age: game.time - game.lastHello } : null;
    this.train.setGala(game.gala);
    this.train.update(
      time,
      replay ? game.travel - (game.endX - game.startX) : game.travel,
      speed,
      !replay && game.phase === 'arrived' && game.time < 2.55,
      guest,
      replay ? { phase: 'replay', motion: game.motion, stars: game.stars } : game
    );
    this.steam.update(time, dt, speed, game.motion, home ? 0 : game.leg.season);
    this.lightMail.update(game, home ? null : this.level.transforms, this.cam, !!replay || !!photo);
    this.wings.update(game, this.width, this.height, dt, !!replay || !!photo, this.lightMail.starPosition);
    this.sparks.update(game.motion && !replay ? dt : 2);
    this.gl.render(this.scene, this.cam);
  }
  printPhoto(game, high = false) {
    const original = this.gl.getPixelRatio();
    const quality = high
      ? Math.max(original, Math.min(3.45, Math.sqrt(2880000 / (this.width * this.height))))
      : original;
    try {
      if (quality !== original) this.gl.setPixelRatio(quality);
      this.frame(game, 0);
      return this.capture();
    } finally {
      if (quality !== original) {
        this.gl.setPixelRatio(original);
        this.frame(game, 0);
      }
    }
  }
  capture() {
    const frame = document.createElement('canvas');
    frame.width = this.canvas.width;
    frame.height = this.canvas.height;
    frame.getContext('2d').drawImage(this.canvas, 0, 0);
    return frame;
  }
}
