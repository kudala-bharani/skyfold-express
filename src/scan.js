// Timed single-switch scanning. One target at a time, with a neutral gap
// between choices. The normal projection, match and input checks still run.
import { clamp, ease } from './geometry.js';

export const TRAVEL = 1.14,
  RETURN = 0.73,
  REST = 0.38;

export class Scan {
  constructor(leg, view, seconds) {
    this.seconds = seconds;
    this.length = RETURN + REST + TRAVEL + seconds;
    this.targets = leg.cuts.map((_, i) => i).filter((i) => leg.cuts[i].open === 1);
    if (leg.bonus.open === 1) this.targets.unshift(leg.cuts.length);
    this.origin = { ...view };
    this.i = 0;
    this.age = 0;
    this.open = false;
    this.left = 0;
  }
  get id() {
    return this.targets[this.i] ?? -1;
  }
  step(leg, dt, motion, aim) {
    if (this.id < 0) return;
    const point = () => (this.id === leg.cuts.length ? leg.bonus : leg.cuts[this.id]);
    this.age += dt;
    if (this.age >= this.length) {
      this.origin = { x: point().x, y: point().y };
      this.i = (this.i + 1) % this.targets.length;
      this.age -= this.length;
    }
    const arrival = RETURN + REST + TRAVEL;
    this.open = this.age >= arrival;
    this.left = clamp((this.length - this.age) / this.seconds);
    const entering = this.age >= RETURN;
    const weight = motion
      ? entering
        ? ease((this.age - RETURN - REST) / TRAVEL)
        : 1 - ease(this.age / RETURN)
      : Number(this.open);
    const goal = entering ? point() : this.origin;
    aim.x = goal.x * weight;
    aim.y = goal.y * weight;
  }
}
