import { placed, clamp, mix, ease } from './geometry.js';

// Full-size engine, bumper to pilot, when both sections are on the ground.
// Directly checked against the 3D mesh in tests/projection.test.cjs.
export const ENGINE_LENGTH = 3.697;

// Each quarter-engine tick is projected separately. Even though the gap
// appears as a straight line, equal distances in world space are unequal
// on screen. A flat CSS ruler would distort its scale as the camera turns.
export function gaugePoints(transforms, cut, id, project) {
  const at = [cut.at, 0, 0];
  const a = placed(transforms[id], at),
    b = placed(transforms[id + 1], at);
  const length = Math.hypot(...a.map((v, i) => b[i] - v)) / ENGINE_LENGTH;
  const marks = [];
  for (let i = 1; i / 4 < length - 0.005; i++) {
    const t = i / 4 / length;
    marks.push(project(a.map((v, j) => mix(v, b[j], t))));
  }
  return { a: project(a), b: project(b), marks, length };
}

// All positions use fractions of the viewport so the same marks can be
// drawn onto a live crossing video without recording the user interface.
export function inspectGauge(game, world) {
  const shot = world.replay;
  const id = shot ? shot.id : game.lookAt;
  if (
    (!shot && (game.phase !== 'align' || game.inspect < 0.1)) ||
    game.unavailable ||
    !world.level?.transforms
  )
    return;
  const cut = (shot?.cuts ?? game.leg.cuts)[id];
  if (!cut || cut.open <= 0) return;
  const alpha = ease(((shot ? shot.rot : game.inspect) - 0.12) / 0.5);
  if (!alpha) return;
  const p = gaugePoints(world.level.transforms, cut, id, (coordinates) => {
    const [x, y] = world.point(coordinates);
    return [x / world.width, y / world.height];
  });
  return { ...p, alpha };
}

export function validGauge(gauge) {
  if (
    !gauge ||
    !Number.isFinite(gauge.length) ||
    gauge.length < 0.005 ||
    gauge.length > 12 ||
    !Number.isFinite(gauge.alpha) ||
    gauge.alpha <= 0 ||
    gauge.alpha > 1 ||
    !Array.isArray(gauge.marks) ||
    gauge.marks.length > 48
  )
    return false;
  return [gauge.a, gauge.b, ...gauge.marks].every(
    (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v > -0.15 && v < 1.15)
  );
}

export function drawGauge(ctx, gauge, w, h) {
  if (!validGauge(gauge)) return;
  const { marks, a, b, length } = gauge;
  const dx = (b[0] - a[0]) * w,
    dy = (b[1] - a[1]) * h,
    d = Math.hypot(dx, dy);
  if (d <= 14) return;
  const scale = clamp(Math.min(w, h) / 660, 0.76, 1.65);
  const nx = -dy / d,
    ny = dx / d;
  const ink = '#142e3e',
    gold = '#ffca61',
    paper = '#fff4c6';
  const seg = (x, y, u, v, color, thickness) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness * scale;
    ctx.stroke();
  };
  const start = [a[0] * w, a[1] * h],
    end = [b[0] * w, b[1] * h];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = gauge.alpha * ease((d - 14) / 28);
  const details = d / length;
  for (let j = 0; j < 2; j++) {
    const weight = j === 0 ? 5.4 : 2.5,
      color = j === 0 ? ink : gold;
    seg(...start, ...end, color, weight);
    for (let k = 0; k < marks.length; k++) {
      const q = (k + 1) % 4;
      if ((q % 2 && details < 60 * scale) || (q === 2 && details < 35 * scale)) continue;
      const x = marks[k][0] * w,
        y = marks[k][1] * h;
      const r = (q === 0 ? 9.3 : q === 2 ? 6.2 : 3.7) * scale;
      if (Math.hypot(x - end[0], y - end[1]) < 10 * scale) continue;
      seg(
        x - nx * r,
        y - ny * r,
        x + nx * r,
        y + ny * r,
        j === 0 ? ink : q ? gold : paper,
        weight * (q ? 0.78 : 1)
      );
    }
  }
  for (const [x, y] of [start, end]) {
    for (const [r, c] of [
      [8, ink],
      [6.1, gold],
      [4.2, ink],
      [2.42, paper],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r * scale, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  // Keep the label horizontal and offset from the midpoint on either side.
  const lift = Math.min(51 * scale, Math.max(32 * scale, d * 0.096));
  const k = dx < 0 ? -1 : 1;
  const cx = clamp((start[0] + end[0]) * 0.5 - nx * lift * k, 79 * scale, w - 79 * scale);
  const cy = clamp((start[1] + end[1]) * 0.5 - Math.max(0.8, ny * k) * lift, 22 * scale, h - 22 * scale);
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const label = length.toFixed(1);
  ctx.font = '900 15px Nunito,sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = label + (label === '1.0' ? ' train length' : ' train lengths');
  const span = Math.ceil(ctx.measureText(words).width * 0.5) + 16;
  ctx.beginPath();
  ctx.roundRect(-span, -16, span * 2, 32, 16);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = gold;
  ctx.stroke();
  ctx.fillStyle = paper;
  ctx.fillText(words, 0, 0.45);
  ctx.restore();
}
export function updateGauge(canvas, gauge, w, h) {
  canvas.hidden = !gauge;
  if (!gauge) return;
  const dpr = clamp(devicePixelRatio, 1, 1.6);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawGauge(ctx, gauge, w, h);
}
