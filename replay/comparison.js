// A reconstruction of the on-screen controls, never connected to a live sensor.
// Both copies run the shipping simulation. Only the sideways setting changes.
import { Journey, DWELL } from '../src/journey.js';
import { clamp, mix } from '../src/geometry.js';
import dots from './dots.json' with { type: 'json' };

export const BEGIN = 29;
export const RATE = 60;
export const LAST = ((dots.length - 1) * RATE) / 10;
export const END = BEGIN + LAST / RATE;
export const positionAt = (frame) => {
  const n = (clamp(frame, 0, LAST) * 10) / RATE;
  const i = Math.floor(n),
    a = dots[i],
    b = dots[Math.min(i + 1, dots.length - 1)];
  return { x: mix(a[0], b[0], n - i) / 27, y: mix(a[1], b[1], n - i) / 27 };
};

function newGame(horizontal, reduced, notify) {
  const g = new Journey((event) => {
    if (event === 'join' || event === 'collect') notify(event);
  });
  g.options.dwell = true;
  g.options.horizontal = horizontal;
  g.options.reduced = reduced;
  // 'camera' here selects the same filter, dwell and freshness gates as the
  // player used. No transport, sensor adapter or camera code is loaded.
  g.setMode(true);
  g.setStatus('ready');
  g.open(1);
  return g;
}

export class Comparison {
  constructor(reduced = false) {
    this.reduced = reduced;
    this.reset();
  }
  reset() {
    this.frame = -1;
    this.events = [[], []];
    this.games = [false, true].map((horizontal, index) => {
      const g = newGame(horizontal, this.reduced, (type) => {
        this.events[index].push({ type, frame: this.frame });
      });
      // Retain the identical station model on rewind, not its previous state.
      // This prevents a new island mesh and materials on every scrub.
      const previous = this.games?.[index]?.leg;
      if (previous) g.leg = Object.assign(previous, g.leg);
      return g;
    });
  }
  tick(point) {
    ++this.frame;
    this.cursor = point ?? positionAt(this.frame);
    const ms = (this.frame * 1000) / RATE;
    for (const g of this.games) {
      g.setPose(this.cursor.x, this.cursor.y, ms);
      // Leave a finished scene on the screen but keep both dials on the
      // same sample through the last frame, including with Reduce motion.
      if (g.phase === 'arrived') continue;
      g.step(this.frame ? 1 / RATE : 0, ms);
    }
  }
  seek(frame) {
    if (!Number.isFinite(frame)) return;
    const next = clamp(Math.round(frame), 0, LAST);
    if (next < this.frame) this.reset();
    while (this.frame < next) this.tick();
  }
}

export function readDial(game) {
  const rail = game.solved.length > 0;
  const star = game.wonStar;
  const progress = game.found ? clamp(game.hover / DWELL) : 0;
  const label =
    game.phase === 'arrived'
      ? 'Delivered'
      : game.phase === 'cross'
        ? 'Crossing'
        : rail
          ? 'Rails joined'
          : game.found
            ? game.isStar
              ? 'Holding star'
              : 'Holding rail'
            : star
              ? 'Star collected'
              : 'Looking for a match';
  return { rail, star, progress, label };
}
