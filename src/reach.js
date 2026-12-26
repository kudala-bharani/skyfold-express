import { clamp } from './geometry.js';

// An optional, skippable introduction to camera movement. Each direction
// has its own scale. Never ask for the player's maximum range of motion.
const prompts = [
  { axis: 'x', side: -1, key: 'left', angle: 180, copy: 'Move gently left' },
  { axis: 'x', side: 1, key: 'right', angle: 0, copy: 'Move gently right' },
  { axis: 'y', side: 1, key: 'up', angle: -90, copy: 'Move gently up' },
  { axis: 'y', side: -1, key: 'down', angle: 90, copy: 'Move gently down' },
];
export const REACH_SEC = 2.85;
const QUIET = 0.24;
export const MIN_REACH = 0.15;
const scaleFor = (span) => (span < MIN_REACH ? 1 : clamp(0.91 / span, 1, 5.4));

// Keep only the peak of three successive, credible readings. A single
// glitch cannot decide a player's range, even on a fast display.
export class ReachLesson {
  constructor(sideways = false) {
    this.count = sideways ? 2 : 4;
    this.i = 0;
    this.limit = {};
    this.restart();
  }
  restart() {
    this.clock = 0;
    this.best = 0;
    this.prev = 0;
    this.older = 0;
  }
  get step() {
    return prompts[this.i];
  }
  get progress() {
    return clamp(this.clock / REACH_SEC);
  }
  get prompt() {
    return this.step?.copy ?? 'Return to center';
  }
  sample(x, y) {
    if (!this.step || this.clock < QUIET || !Number.isFinite(x + y)) return;
    const v = clamp(this.step.side * (this.step.axis === 'x' ? x : y));
    this.best = Math.max(this.best, Math.min(v, this.prev, this.older));
    this.older = this.prev;
    this.prev = v;
  }
  advance(dt) {
    this.clock += clamp(dt, 0, 0.1);
    if (this.clock < REACH_SEC) return;
    this.limit[this.step.key] = this.best;
    this.i++;
    this.restart();
    if (this.i < this.count) return;
    const { left, right, up = 0, down = 0 } = this.limit;
    return {
      left: scaleFor(left),
      right: scaleFor(right),
      up: scaleFor(up),
      down: scaleFor(down),
      sideways: this.count === 2 || Math.min(up, down) < MIN_REACH,
      weakX: Math.min(left, right) < MIN_REACH,
    };
  }
}

export function fittedControl(pose, options, profile) {
  const x = pose.x * (options.mirror ? -1 : 1),
    y = pose.y;
  const sx = profile ? (x < 0 ? profile.left : profile.right) : 1;
  const sy = profile ? (y < 0 ? profile.down : profile.up) : 1;
  return { x: clamp(x * options.sensitivity * sx, -1, 1), y: clamp(y * options.sensitivity * sy, -1, 1) };
}
