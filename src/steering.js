import { clamp, mix } from './geometry.js';

// The projected ends are handles as well as a sight. Sliding EITHER one
// towards its mate sweeps the same physical camera as dragging empty sky.
// No input here ever calls act(). A second, deliberate gesture joins a rail.
export function catchHalf(game, pairs, x, y, radius) {
  if (!game.playable || game.live) return null;
  let best = null;
  let distance = radius;
  pairs.forEach(([a, b], i) => {
    const target = game.leg.cuts[i] ?? game.leg.bonus;
    const star = target === game.leg.bonus;
    if (i === game.match) return;
    if (target.open !== 1 || (star && !game.bonusKnown) || (game.hunt && !star)) return;
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const d = Math.hypot(x - from[0], y - from[1]);
      if (d > distance) continue;
      const dx = to[0] - from[0],
        dy = to[1] - from[1];
      const length = Math.hypot(dx, dy);
      if (length < 2) continue;
      distance = d;
      best = {
        target,
        start: { ...game.aim },
        x,
        y,
        dx: dx / length,
        dy: dy / length,
        // Both halves travel. The grip arrives at the midpoint, the
        // same place the next tap will confirm. Overshoot is harmless.
        length: Math.max(7, length * 0.5),
        active: false,
      };
    }
  });
  return best;
}

export function dragView(game, drag, x, y, size) {
  const grip = drag.grip;
  let dx = x - drag.x,
    dy = y - drag.y;
  drag.travel += Math.hypot(dx, dy);
  drag.x = x;
  drag.y = y;
  if (!game.playable || game.live) return;
  if (grip) {
    const sx = x - grip.x,
      sy = y - grip.y;
    const along = sx * grip.dx + sy * grip.dy;
    if (!grip.active) {
      if (Math.hypot(sx, sy) < 4) return;
      // Let an ordinary sky swipe start even on top of a handle.
      grip.active = along > 0.42 * Math.hypot(sx, sy);
      if (!grip.active) {
        drag.grip = null;
        dx = sx;
        dy = sy;
      }
    }
    if (grip.active) {
      const t = clamp(along / grip.length);
      const a = grip.start,
        b = grip.target;
      game.move(mix(a.x, b.x, t) - game.aim.x, mix(a.y, b.y, t) - game.aim.y);
      return;
    }
  }
  // In the first lesson a long swipe shouldn't miss the only ring. Once
  // there, the player can reverse or start a fresh drag to go exploring.
  if (game.intro && !game.hunt && !game.wonStar && drag.match < 0) {
    const target = game.target;
    if (
      target &&
      dx * target.x > 0 &&
      Math.abs(game.aim.x) <= Math.abs(target.x) &&
      Math.abs(game.aim.x + dx / size) >= Math.abs(target.x)
    ) {
      game.move(target.x - game.aim.x, 0);
      return;
    }
  }
  game.move(dx / size, -dy / size);
}

// The brass sight in Hint can also be used as a small trackpad. Its
// center and travel match the two visible dots, including CSS scaling.
export function aimOnMap(game, rect, clientX, clientY) {
  if (!game.playable || game.live || !rect.width || !rect.height) return false;
  const target = game.hunt ? game.leg.bonus : game.target;
  if (!target) return false;
  const x = (clientX - rect.left) / rect.width - 0.5;
  const y = 0.5 - (clientY - rect.top) / rect.height;
  if (!Number.isFinite(x + y)) return false;
  const scale = 78 / 29;
  let u = clamp(x * scale, -1, 1);
  let v = game.sideways ? 0 : clamp(y * scale, -1, 1);
  if (Math.hypot(u - target.x, game.sideways ? 0 : v - target.y) < 0.295) {
    u = target.x;
    v = target.y;
  }
  game.move(u - game.aim.x, v - game.aim.y);
  return true;
}
