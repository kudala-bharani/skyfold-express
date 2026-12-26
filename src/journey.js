import {
  clamp,
  damp,
  ease,
  mix,
  detect,
  driftTargets,
  makeLeg,
  nearestRail,
  SightHistory,
  stations,
  placed,
  pieces,
  setHorizontal,
  trackHeight,
} from './geometry.js';

import { Scan } from './scan.js';
import { ReachLesson, fittedControl } from './reach.js';

export const DWELL = 1.15;
// The transport has a longer watchdog for lost tracking. Stop accumulating
// game actions sooner. Only a new, on-target sample can finish a live hold.
export const POSE_FRESH_MS = 175;
export const AUTO_NEXT = 7;
export const LEAN_NEXT = 0.68;
export const GREETING = 5.6;
const point = () => ({ x: 0, y: 0 });
export function filmTimings(wide, final, reduced) {
  if (reduced) return { fold: 1.02, cross: final ? 6.55 : 3.65 };
  return { fold: wide ? 2.54 : 2.21, cross: final ? 9.82 : 4.85 };
}
// All interactions, including a measured blink, have to pass through the
// same geometry. A blink off the rails is always harmless.
export class Journey {
  constructor(notify = () => {}) {
    this.notify = notify;
    this.options = {
      relaxed: false,
      horizontal: false,
      dwell: false,
      scan: 0,
      reduced: false,
      mirror: false,
      sensitivity: 1,
    };
    this.mode = 'manual';
    this.interruptions = 0;
    this.status = 'stopped';
    this.resetSignal();
    this.pose = point();
    this.profile = null;
    this.lesson = null;
    this.blinks = 0;
    this.blinkSource = '';
    this.actionSource = '';
    this.lastBlink = -Infinity;
    this.view = point();
    this.aim = point();
    this.clock = 0;
    this.travel = 0;
    this.history = new SightHistory();
    this.phase = 'home';
    this.time = 0;
    this.paused = false;
    this.inspect = 0;
    this.look = false;
    this.lookAim = point();
    this.ride = point();
    this.liveFraming = 0;
    this.resetBook();
  }
  resetBook(variant = 0) {
    this.variant = variant;
    this.stamps = stations.map(() => false);
    this.stars = stations.map(() => false);
    this.index = 0;
    this.gala = false;
    this.receivedGala = false;
  }
  get resumeIndex() {
    const pending = this.stamps.indexOf(false);
    return pending < 0 ? 0 : pending;
  }
  get canRetake() {
    const stop = this.phase === 'home' ? this.resumeIndex : this.phase === 'greet' ? this.index : 0;
    return stop > 0 && !this.variant && this.stamps[0];
  }
  startGreeting(retake = false) {
    if (this.phase !== 'home' && this.phase !== 'greet') return;
    const normal = this.phase === 'home' ? this.resumeIndex : this.index;
    this.meet(retake && this.canRetake ? 0 : normal);
  }
  get perfect() {
    return this.completed === stations.length && this.collected === stations.length;
  }
  get scanning() {
    return this.options.scan === 2 || this.options.scan === 4;
  }
  get usingHold() {
    return !this.scanning && this.options.dwell;
  }
  get sideways() {
    return !!(this.leg?.flat || this.leg?.horizontal);
  }
  get last() {
    return this.index === stations.length - 1;
  }
  get live() {
    return this.mode === 'camera';
  }
  get unavailable() {
    return this.live && (this.status !== 'ready' || this.stalled);
  }
  get playable() {
    return this.phase === 'align' && !this.paused && !this.unavailable && !this.look && this.inspect < 0.012;
  }
  get times() {
    return filmTimings(this.leg?.cuts.length === 1, this.last, this.options.reduced);
  }
  get autoNext() {
    return (
      this.live && this.phase === 'arrived' && !this.last && !this.paused && !this.unavailable && !this.held
    );
  }
  get dtToNext() {
    return Math.max(0, AUTO_NEXT - this.delay);
  }
  get isStar() {
    return this.match === this.leg?.cuts.length;
  }
  get found() {
    return this.match >= 0;
  }
  get collected() {
    return this.stars.filter(Boolean).length;
  }
  get completed() {
    return this.stamps.filter(Boolean).length;
  }
  get awaiting() {
    return this.leg?.cuts.filter((c) => c.open === 1).length ?? 0;
  }
  get motion() {
    return !this.options.reduced;
  }
  enter(phase) {
    this.phase = phase;
    this.scan = null;
    this.liveFraming = Number(phase === 'cross' && this.live);
    // A new shot starts with the camera at its natural framing. Only the
    // current lean affects the view on the ride, never the previous target.
    this.ride = point();
    this.lookAim = point();
    this.time = 0;
    this.delay = 0;
    this.disarmNext();
    this.history.clear();
    this.notify('phase', phase);
  }
  open(index = 0) {
    this.index = index;
    this.leg = makeLeg(index, this.variant);
    if (this.options.horizontal && !this.scanning) setHorizontal(this.leg, true);
    // The first displayed spots must agree with the first input sample.
    driftTargets(this.leg, 0, this.scanning || this.options.relaxed || this.options.reduced);
    this.match = -1;
    this.hover = 0;
    this.idle = 0;
    this.guided = false;
    this.hunt = false;
    this.intro = index === 0 && !this.variant && !this.stamps[0];
    this.bonusKnown = this.scanning || !this.intro || !!this.stars[index];
    this.lastAction = '';
    this.actionSource = '';
    this.latched = 0;
    this.solved = [];
    this.spark = 0;
    this.folding = null;
    this.flight = 0;
    this.velocity = 0;
    this.wonStar = false;
    this.starAt = -Infinity;
    this.total = 0;
    this.unlocked = false;
    this.needsMotion = false;
    this.paused = false;
    this.inspect = 0;
    this.look = false;
    this.held = false;
    this.view = point();
    this.aim = point();
    this.eye = point();
    this.recommended = nearestRail(this.leg, this.view);
    this.steeredAt = -Infinity;
    this.lastGuidancePose = point();
    this.startX = this.leg.cuts[0].at - 2.65;
    this.endX = this.leg.cuts.at(-1).at + [2.83, 2.61, 2.81, 2.15, 2.79, 3.65][index];
    this.trainX = this.startX;
    this.enter('align');
  }
  // A first camera check has no target, score, or penalty. It automatically
  // gives way to the game even if the sensor never recognizes a blink.
  meet(index = 0) {
    this.index = index;
    this.leg = makeLeg(index, this.variant);
    this.paused = false;
    this.detach();
    this.held = false;
    this.velocity = 0;
    this.inspect = 0;
    this.look = false;
    this.aim = point();
    this.view = point();
    this.eye = point();
    this.lastHello = -Infinity;
    this.saluteMethod = '';
    this.actionSource = '';
    this.latched = 0;
    this.enter('greet');
  }
  fit() {
    if (this.scanning || !this.live || this.phase !== 'greet') return;
    this.lesson = new ReachLesson(this.options.horizontal);
    this.time = 0;
    this.lastHello = -Infinity;
  }
  skipFit() {
    this.lesson = null;
    this.time = 0;
    this.lastHello = -Infinity;
    this.view = point();
  }
  get waving() {
    return this.phase === 'greet' && this.time - this.lastHello < 1.36;
  }
  get boardingIn() {
    // A late hello gets room for the whole tip of Pip’s cap. Repeated
    // salutes can extend the practice by at most one second.
    const goodbye = Math.min(GREETING + 1.05, this.lastHello + 1.05);
    return Math.max(0, Math.max(GREETING, goodbye) - this.time);
  }
  salute(method = 'Key') {
    if (this.phase !== 'greet' || this.paused || this.unavailable || this.waving || this.lesson) return false;
    this.lastHello = this.time;
    this.saluteMethod = method;
    this.actionSource = method === 'Blink' ? this.blinkSource : '';
    this.notify('hello', method);
    return true;
  }
  lookAround(x, y) {
    if (this.live || this.paused || !this.motion || !Number.isFinite(x + y)) return;
    if (this.phase !== 'home' && this.phase !== 'cross') return;
    this.lookAim.x = clamp(x, -1, 1);
    this.lookAim.y = clamp(y, -1, 1);
  }
  pan(dt) {
    const p = this.live ? this.control : this.lookAim;
    for (const axis of ['x', 'y']) {
      const target =
        this.motion && !this.scanning && !(axis === 'y' && this.live && this.options.horizontal)
          ? p[axis]
          : 0;
      this.ride[axis] = damp(this.ride[axis], target, 5.45, dt);
    }
  }
  glance(x, y) {
    if (this.phase !== 'greet' || this.live || this.paused || !Number.isFinite(x + y)) return;
    this.aim.x = clamp(x, -1, 1);
    this.aim.y = clamp(y, -1, 1);
  }
  home() {
    this.detach();
    this.paused = false;
    this.look = false;
    this.inspect = 0;
    this.folding = null;
    this.view = point();
    this.aim = point();
    this.mode = 'manual';
    this.profile = null;
    this.lesson = null;
    this.enter('home');
  }
  detach() {
    this.scan = null;
    this.history.clear();
    this.releaseMatch();
    this.disarmNext();
  }
  disarmNext() {
    this.leaveArmed = false;
    this.leanTime = 0;
    this.centerTime = 0;
    this.leaveWay = 0;
  }
  // Require a return to center, then a fresh lean on the arrival screen.
  // A player who is still in their solving position will never accidentally skip.
  get leaveProgress() {
    return clamp(this.leanTime / LEAN_NEXT);
  }
  departure(dt, fresh = true) {
    if (!this.autoNext) return;
    const x = this.scanning ? 0 : this.control.x;
    if (!this.scanning && this.delay > 0.68 && !this.leaveArmed) {
      this.centerTime = Math.abs(x) < 0.21 ? this.centerTime + dt : 0;
      if (this.centerTime >= 0.18) this.leaveArmed = true;
    }
    if (this.leaveArmed && this.dtToNext > 0.05) {
      const sign = Math.abs(x) > 0.46 ? Math.sign(x) : 0;
      this.leanTime = sign && sign === this.leaveWay ? this.leanTime + dt : 0;
      this.leaveWay = sign;
    }
    if (!fresh) return;
    if (this.leaveProgress >= 1 && this.leaveWay < 0) {
      this.disarmNext();
      this.delay = 0;
      this.notify('review');
      return;
    }
    if (this.dtToNext === 0 || this.leaveProgress >= 1) {
      this.held = true;
      this.notify('next');
    }
  }
  // Changing comfort settings mid-ride must keep the same percentage
  // of track behind the engine and preserve a joint already sealed.
  setReduced(enabled) {
    const duration = this.times[this.phase];
    this.options.reduced = !!enabled;
    if (duration) this.time *= this.times[this.phase] / duration;
    if (this.options.reduced) {
      this.ride = point();
      this.lookAim = point();
    }
  }
  setScan(seconds) {
    const next = seconds === 2 || seconds === 4 ? seconds : 0;
    if (next === this.options.scan) return;
    if (!next && this.phase === 'align' && !this.live) {
      // The scanner may have parked on an open target. Restoring a player's
      // previous hold preference must not spend an automatic selection.
      this.aim = point();
      this.view = point();
      this.needsMotion = true;
    }
    this.options.scan = next;
    this.detach();
    this.guided = this.hunt = false;
    if (this.scanning) {
      this.needsMotion = false;
      this.lesson = null;
      this.bonusKnown = true;
    }
    this.setSideways(this.options.horizontal);
  }
  setSideways(enabled) {
    this.options.horizontal = !!enabled;
    if (!this.leg || this.phase !== 'align') return;
    this.detach();
    setHorizontal(this.leg, enabled && !this.scanning);
    this.recommended = nearestRail(this.leg, this.view);
    this.aim.y = this.sideways ? trackHeight(this.leg, this.aim.x) : this.view.y;
  }
  releaseMatch() {
    this.hover = 0;
    this.match = -1;
    this.leg?.cuts.forEach((c) => {
      if (c.open === 1) c.held = false;
    });
  }
  pause(value = true) {
    if (this.paused === value) return;
    this.paused = value;
    this.detach();
    this.look = false;
  }
  setMode(live) {
    this.needsMotion = !!(!live && this.live && !this.scanning && this.phase === 'align');
    this.detach();
    this.mode = live ? 'camera' : 'manual';
    // A fold can continue across a mode change. Its input belongs to the
    // previous session and must not be attributed to a new recording.
    this.latched = 0;
    this.lastAction = '';
    this.actionSource = '';
    this.delay = 0;
    this.lesson = null;
    this.profile = null;
    // Keep only the camera's current orientation while in flight. It
    // settles to neutral after the live controls and samples clear.
    if (this.phase !== 'cross') this.ride = point();
    this.lookAim = point();
    this.pose = point();
    this.blinks = 0;
    this.blinkSource = '';
    this.lastBlink = -Infinity;
    this.resetSignal();
    this.status = live ? 'starting' : 'stopped';
    this.aim = { ...this.view };
    this.held = false;
  }
  resetSignal() {
    this.lastPoseMs = null;
    this.evaluatedPose = null;
    this.signalTick = false;
    this.stalled = false;
    this.offTargetUntil = -Infinity;
  }
  checkSignal(ms) {
    if (
      this.live &&
      this.status === 'ready' &&
      this.lastPoseMs !== null &&
      ms - this.lastPoseMs > POSE_FRESH_MS
    ) {
      if (!this.stalled) {
        this.interruptions++;
        this.detach();
        this.lesson?.restart();
      }
      this.stalled = true;
    }
    return !this.unavailable;
  }
  setStatus(state, waitForPose = false) {
    if (state !== 'ready' && this.status === 'ready') this.interruptions++;
    if (state !== this.status) this.detach();
    if (state !== 'ready') {
      this.resetSignal();
      this.pose = point();
      this.lesson?.restart();
    }
    // A ready notification and the first sensor pose are separate packets.
    // Live transport must wait for both before the first playable frame.
    if (waitForPose && state === 'ready' && this.lastPoseMs === null) this.stalled = true;
    this.status = state;
  }
  move(x, y) {
    if (!this.playable || this.scanning || this.live || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x !== 0 || (y !== 0 && !this.sideways)) {
      this.needsMotion = false;
      this.steeredAt = this.clock;
    }
    this.aim.x = clamp(this.aim.x + x, -1, 1);
    this.aim.y = this.sideways ? trackHeight(this.leg, this.aim.x) : clamp(this.aim.y + y, -1, 1);
  }
  setPose(x, y, ms) {
    if (this.status !== 'ready' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (Number.isFinite(ms)) {
      if (this.lastPoseMs !== null && ms < this.lastPoseMs) return;
      this.checkSignal(ms);
      this.lastPoseMs = ms;
      this.stalled = false;
    }
    this.pose.x = clamp(x, -1, 1);
    this.pose.y = clamp(y, -1, 1);
    this.lesson?.sample(this.pose.x * (this.options.mirror ? -1 : 1), this.pose.y);
  }
  get control() {
    if (!this.live) return this.aim;
    return fittedControl(this.pose, this.options, this.profile);
  }
  get target() {
    if (this.found && !this.isStar) return this.leg.cuts[this.match];
    return this.recommended?.open === 1 ? this.recommended : nearestRail(this.leg, this.view);
  }
  get targetIndex() {
    return this.leg.cuts.indexOf(this.target);
  }
  get assisted() {
    return (
      this.hunt || this.guided || this.options.relaxed || this.sideways || this.index === 1 || this.idle > 5.5
    );
  }
  huntStar(enabled) {
    if (!this.playable || this.scanning || this.wonStar) return;
    this.detach();
    this.hunt = enabled;
    if (enabled) this.bonusKnown = true;
  }
  toggleInspect() {
    if (this.paused || this.phase !== 'align' || this.unavailable) return;
    this.look = !this.look;
    if (this.look) {
      this.lookAt = this.targetIndex;
      this.detach();
    }
  }
  blink({ source, ageMs }, ms, observing = false) {
    if (!this.live || !this.checkSignal(ms) || (this.paused && !observing)) return false;
    this.blinks++;
    this.blinkSource = source;
    this.lastBlink = ms;
    this.offTargetUntil = -Infinity;
    if (this.paused) return false;
    if (this.phase === 'greet') return this.salute('Blink');
    if (!this.playable || this.usingHold) return false;
    const frame = this.history.at(ms, ageMs);
    if (!frame || frame.index < 0) {
      this.offTargetUntil = ms + 620;
      return false;
    }
    return this.act('Blink', frame.index, frame);
  }
  act(method = 'Key', id = this.match, frame = null) {
    if (!this.playable) return false;
    const leg = this.leg;
    if (id < 0) {
      if (method === 'Key' && !this.scanning) {
        this.guided = true;
        this.notify('miss');
      }
      return false;
    }
    const isStar = id === leg.cuts.length;
    const c = isStar ? leg.bonus : leg.cuts[id];
    if (!c || c.open !== 1) return false;
    this.detach();
    this.idle = 0;
    this.needsMotion = false;
    this.lastAction = method + (isStar ? ' caught star' : ' joined rail');
    // A later blink may increment the live counter during the fold. It
    // must never change the signal credited for the action on the ticket.
    this.actionSource = method === 'Blink' ? this.blinkSource : '';
    this.latched = 1.18;
    if (isStar) {
      this.wonStar = true;
      this.starAt = this.clock;
      this.hunt = false;
      c.open = 0;
      this.stars[this.index] = true;
      this.notify('collect', method);
      return true;
    }
    // Put the last visible viewpoint on the exact sight line, even if the
    // report arrived after a small movement. Retain only the cut geometry.
    if (frame) {
      c.x = frame.x;
      c.y = frame.y;
    }
    const transforms = pieces(leg.cuts);
    const a = placed(transforms[id], [c.at, 0, 0]),
      b = placed(transforms[id + 1], [c.at, 0, 0]);
    const gap = Math.hypot(...a.map((v, i) => v - b[i]));
    this.folding = {
      id,
      gap,
      c,
      p: 0,
      method,
      from: { ...this.eye },
      last: this.awaiting === 1,
      burst: false,
    };
    this.solved.push({
      id,
      method,
      gap,
      layout: leg.cuts.map(({ x, y, h, open, at }) => ({ x, y, h, open, at })),
    });
    c.held = true;
    this.enter('fold');
    this.notify('join', this.folding);
    return true;
  }
  step(dt, ms) {
    dt = clamp(dt, 0, 0.1);
    if (!this.checkSignal(ms)) {
      this.signalTick = false;
      return;
    }
    const measured = this.live && this.lastPoseMs !== null;
    const fresh = !measured || this.lastPoseMs !== this.evaluatedPose;
    this.evaluatedPose = this.lastPoseMs;
    this.signalTick = fresh;
    if (this.paused) return;
    this.clock += dt;
    if (this.autoNext) this.delay += dt;
    this.time += dt;
    this.latched = clamp((this.latched ?? 0) - dt, 0, 1.2);
    if (!this.latched && !this.waving) this.actionSource = '';
    if (this.phase === 'home') {
      this.pan(dt);
      this.travel += this.motion ? 1.36 * dt : 0;
      return;
    }
    if (this.phase === 'greet') {
      this.travel += this.motion ? 0.62 * dt : 0;
      const c = this.control;
      for (const ax of ['x', 'y'])
        this.view[ax] = damp(this.view[ax], ax === 'y' && this.options.horizontal ? 0 : c[ax], 9.6, dt);
      if (this.lesson) {
        this.time = 0;
        const profile = this.lesson.advance(dt);
        if (profile) {
          this.lesson = null;
          this.profile = profile;
          if (profile.sideways) this.setSideways(true);
          this.notify('fit', profile);
        }
        return;
      }
      if (this.live && fresh && !this.held && this.boardingIn <= 0) {
        this.held = true;
        this.notify('board');
      }
      return;
    }
    if (this.phase === 'align') {
      this.inspect = this.options.reduced
        ? Number(this.look)
        : damp(this.inspect, this.look ? 1 : 0, 6.9, dt);
      if (!this.playable) return;
      this.idle += dt;
      if (!this.found) this.total += dt;
      const c = this.control;
      if (!!this.leg.horizontal !== (this.options.horizontal && !this.scanning))
        this.setSideways(this.options.horizontal);
      if (this.scanning) {
        this.scan ??= new Scan(this.leg, this.view, this.options.scan);
        this.scan.step(this.leg, dt, this.motion, this.aim);
        if (!this.motion) this.view = { ...this.aim };
      } else if (this.live) {
        this.aim.x = c.x;
        this.aim.y = this.sideways ? trackHeight(this.leg, c.x) : c.y;
      }
      for (const axis of ['x', 'y'])
        this.view[axis] = damp(this.view[axis], this.aim[axis], this.live ? 22 : 26, dt);
      if (this.sideways) this.view.y = trackHeight(this.leg, this.view.x);
      driftTargets(
        this.leg,
        this.total,
        this.scanning || this.options.relaxed || this.options.reduced || this.found
      );
      this.recommended = nearestRail(this.leg, this.view, this.recommended);
      if (
        this.live &&
        Math.hypot(
          this.view.x - this.lastGuidancePose.x,
          this.sideways ? 0 : this.view.y - this.lastGuidancePose.y
        ) > 0.075
      ) {
        this.lastGuidancePose = { ...this.view };
        this.steeredAt = this.clock;
      }
      const big = this.options.relaxed;
      const best = detect(this.leg, this.view, { wide: big, locked: this.match, hunt: this.hunt });
      // A path can pass directly through a different target. The only
      // selectable target is the one whose green window is currently open.
      const choosing = !this.scanning || (this.scan.open && this.scan.id === best?.i);
      const id = best?.reachable && choosing ? best.i : -1;
      if (id >= 0 || this.view.x > 0.16 || this.hunt) this.bonusKnown = true;
      if (this.match !== id) {
        // A pending measured blink can belong to the previous on-screen
        // match. A normal movement releases the latch, never its history.
        this.releaseMatch();
        this.match = id;
        if (id >= 0) {
          best.target.held = true;
          this.notify('ready', id);
        }
      }
      // A small magnetic zone makes the picture as unambiguous as the input
      // state. The raw control remains free to leave it in either direction.
      const magnet = this.found ? 1 : this.scanning ? 0 : ease((1.62 - (best?.ratio ?? 2)) / 0.62) * 0.67;
      for (const ax of ['x', 'y']) {
        const wish = mix(this.view[ax], best?.target[ax] ?? this.view[ax], magnet);
        this.eye[ax] =
          this.scanning && !this.motion ? wish : damp(this.eye[ax], wish, this.live ? 24 : 31, dt);
      }
      let aligned = this.found && !this.needsMotion;
      if (aligned && measured && this.usingHold) {
        // The smoothed picture can trail a head that has already moved away.
        const now = detect(this.leg, this.aim, { wide: big, locked: id, hunt: this.hunt });
        aligned = now?.reachable && now.i === id;
      }
      this.hover = aligned ? this.hover + dt : 0;
      // Record the actually displayed ring each frame. Animation can cross
      // the latch boundary in between two consecutive camera readings.
      if (this.live) this.history.push(ms, id, this.found ? best.target : this.eye);
      if (this.usingHold && fresh && this.hover >= DWELL) this.act('Dwell');
      return;
    }
    const { fold, cross } = this.times;
    if (this.phase === 'fold') {
      const f = this.folding,
        p = clamp(this.time / fold);
      f.p = p;
      for (const axis of ['x', 'y']) this.eye[axis] = mix(f.from[axis], f.c[axis], ease(p / 0.117));
      f.c.open = 1 - ease((p - 0.45) / 0.355);
      if (p >= 0.806 && !f.burst) {
        f.burst = true;
        f.c.open = 0;
        this.notify('spark', f.id);
      }
      if (p >= 1) {
        f.c.open = 0;
        if (f.last) {
          this.enter('cross');
          this.notify('depart');
        } else {
          this.aim = { x: f.c.x, y: f.c.y };
          this.view = { ...this.aim };
          this.idle = 0;
          this.folding = null;
          this.enter('align');
        }
      }
    } else if (this.phase === 'cross') {
      this.pan(dt);
      this.liveFraming = clamp(this.liveFraming + ((this.live ? 1 : -1) * dt) / 0.76);
      const end = this.last ? 0.54 : 0.95;
      const progress = clamp(this.time / (cross * end));
      const x = mix(this.startX, this.endX, ease(progress));
      this.travel += x - this.trainX;
      this.velocity = dt ? (x - this.trainX) / dt : 0;
      this.trainX = x;
      this.flight = progress;
      if (this.time >= cross) {
        this.stamps[this.index] = true;
        if (!this.receivedGala && this.perfect) {
          this.unlocked = true;
          this.gala = true;
          this.receivedGala = true;
        }
        this.velocity = 0;
        this.enter('arrived');
        this.notify('arrival');
      }
    } else if (this.autoNext) this.departure(dt, fresh);
  }
}
