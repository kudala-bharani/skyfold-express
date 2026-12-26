import { clamp, ease, mix } from './geometry.js';
import { DWELL } from './journey.js';

// Keep the demonstration on the route itself. SVGs are small, retained and
// translated in screen space so they remain crisp on phones and retina panels.
export const coach = `
  <div id="coach" aria-hidden="true" hidden>
    <svg id="lesson-ring" viewBox="-40 -40 80 80">
      <circle r="34" fill="none" stroke="#fff4c6" stroke-width="2.8"/>
      <path d="M0-40V-28M40 0H28M0 40V28M-40 0H-28" stroke="white" stroke-width="3.8" stroke-linecap="round"/>
    </svg>
    <svg id="lesson-arrow" viewBox="-32 -17 64 34" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M-22 0H21M11 -10L22 0L11 10" stroke="#0d3547" stroke-width="10"/>
      <path d="M-22 0H21M11 -10L22 0L11 10" stroke="#ffe191" stroke-width="5"/>
    </svg>
    <svg id="lesson-hand" viewBox="-39 -6 78 88" stroke="#112f41" stroke-width="3.7" stroke-linejoin="round" stroke-linecap="round">
      <path fill="#fff7cf" d="M-5 52C-11 45-17 35-21 30C-26 24-21 19-16 21L-6 29V6A6 6 0 0 1 6 6V19Q13 15 17 21Q23 19 26 25Q33 24 33 31L32 43Q32 47 27 55L27 61H-5Z"/>
      <path d="M-6 44L-17 27Q-12 33-4 35L-1 40Q1 47 30 43L25 55H-4Z" fill="#f1c892" stroke="none"/>
      <path d="M6 19V26M17 21V27M26 25V30" stroke-width="2.8"/>
      <path d="M-2 5V23M-18 25L-14 29" stroke-width="3.9" stroke="#fff"/>
      <rect x="-9" y="52" width="40" height="17" rx="6.5" fill="#205171"/>
      <path d="M-5 63H27" stroke="#ffce60" stroke-width="3.6"/>
      <circle cx="21" cy="61" r="4.5" fill="#ffc33e" stroke-width="2.4"/>
    </svg>
    <svg id="lesson-head" viewBox="-37 -37 74 74" stroke="#102e40" stroke-width="3.8" stroke-linecap="round">
      <circle fill="#fbd7a8" cx="-23" cy="4" r="7"/><circle fill="#fbd7a8" cx="23" cy="4" r="7"/>
      <rect x="-23" y="-25" width="46" height="52" rx="22" fill="#ffdfaf"/>
      <path d="M-22 0Q-5-5 5-16Q12-6 23-5Q29-30 0-30Q-26-30-22 0" fill="#284857"/>
      <path d="M-9 3V6M10 3V6M-4 14Q0 18 5 14" fill="none"/>
      <path d="M-15 9L-12 10M15 9L12 10" stroke="#eb906d"/>
    </svg>
  </div>`;

const transform = (node, x, y, scale, rotate = 0) => {
  node.style.transform =
    'translate3d(' +
    x.toFixed(1) +
    'px,' +
    y.toFixed(1) +
    'px,0) rotate(' +
    rotate.toFixed(3) +
    'rad) scale(' +
    scale.toFixed(3) +
    ')';
};
const visible = (node, show) => (node.style.visibility = show ? 'visible' : 'hidden');

export function coachPlan(game, pair, pressed, width, height) {
  if (!pair || game.look || !game.playable || game.needsMotion) return null;
  let [a, b] = pair;
  if (game.scanning) {
    if (!game.found || !game.scan) return null;
    return {
      hold: game.scan.left,
      mx: (a[0] + b[0]) / 2,
      my: (a[1] + b[1]) / 2,
      scale: clamp(Math.min(width, height) / 850, 0.62, 1.25),
    };
  }
  const goal = game.hunt ? game.leg.bonus : game.target;
  // Near and far alternate along a folded route. Choose the handle whose
  // on-screen direction agrees with the sky swipe or the player's lean.
  const ux = goal.x - game.view.x,
    uy = game.sideways ? 0 : game.view.y - goal.y;
  if ((a[0] - b[0]) * ux + (a[1] - b[1]) * uy < 0) [a, b] = [b, a];
  const dx = a[0] - b[0],
    dy = a[1] - b[1],
    dist = Math.hypot(dx, dy);
  const ready = game.found,
    intro = game.intro && !game.wonStar && !game.hunt;
  const moving = Math.hypot(game.aim.x - game.view.x, game.aim.y - game.view.y) > 0.055;
  const explicit = game.guided || game.hunt;
  // Let the player see their own response. If they pause at a later stop,
  // show a shorter nudge, with a full demonstration available through Hint.
  if ((pressed || game.clock - game.steeredAt < 0.48) && !(ready && game.options.dwell)) return null;
  if (!ready && (moving || (!intro && !explicit && game.idle < 5.5))) return null;
  const small = Math.min(width, height);
  const scale = clamp(small / 850, 0.62, 1.25);
  const mx = (a[0] + b[0]) / 2,
    my = (a[1] + b[1]) / 2;
  if (ready) {
    if (game.options.dwell) return { hold: clamp(game.hover / DWELL), mx, my, scale };
    if (!intro || game.isStar || game.live || !game.motion || game.hover > 4.1) return null;
    const t = game.hover % 2.05;
    const press = ease((t - 0.36) / 0.22) * (1 - ease((t - 0.58) / 0.29));
    const alpha = ease((t - 0.12) / 0.32) * (1 - ease((t - 1.29) / 0.42));
    return {
      mx,
      my,
      scale,
      ready,
      alpha,
      press,
      angle: 0,
      arrow: false,
      showGuide: true,
      x: mx + (20 - 9 * press) * scale,
      y: my + (41 - 24 * press) * scale,
    };
  }
  if (dist < scale * 39 || game.latched > 0) return null;
  const angle = game.live || game.sideways ? Math.atan2(uy, ux) : Math.atan2(dy, dx);
  const t = (game.idle + 0.26) % 2.85;
  const alpha = game.motion ? 0.22 + 0.78 * ease(t / 0.35) * (1 - ease((t - 2.19) / 0.54)) : 1;
  const press = game.motion ? ease((t - 0.29) / 0.29) * (1 - ease((t - 1.66) / 0.34)) : 0;
  const fraction = game.motion ? ease((t - 0.58) / 1.12) : 0.18;
  const showGuide = (intro || explicit || game.idle > 9) && height > 340;
  const live = game.live;
  const amount = mix(0.018, 0.5, fraction);
  const anchorX = live ? mx + Math.cos(angle) * (fraction - 0.5) * scale * 58 : mix(b[0], a[0], amount);
  const anchorY = live ? my + Math.sin(angle) * (fraction - 0.5) * scale * 58 : mix(b[1], a[1], amount);
  return {
    mx,
    my,
    scale,
    ready,
    alpha,
    press,
    angle,
    live,
    arrow: dist > scale * 80,
    arrowScale: Math.min(scale, dist / 139),
    showGuide,
    x: anchorX + (live ? 0 : 5 * scale),
    y: anchorY + (live ? 81 : 43 - 23 * press) * scale,
  };
}

export function paintCoach(n, g, pair, pressed, width, height) {
  const p = coachPlan(g, pair, pressed, width, height);
  n.coach.hidden = !p;
  if (!p) return;
  const { mx, my, scale, ready, angle, arrow, showGuide, live } = p;
  const ring = n['lesson-ring'],
    hand = n['lesson-hand'],
    head = n['lesson-head'],
    guide = n['lesson-arrow'];
  if (p.hold !== undefined) {
    visible(guide, false);
    visible(head, false);
    visible(hand, false);
    visible(ring, true);
    transform(ring, mx, my, scale * 1.07, -Math.PI / 2);
    ring.style.opacity = '1';
    ring.firstElementChild.style.strokeDasharray = Math.max(0.01, p.hold) * 214 + ' 215';
    ring.lastElementChild.style.visibility = 'hidden';
    return;
  }
  visible(guide, !!arrow);
  visible(hand, !!showGuide && !live);
  visible(head, !!showGuide && live);
  visible(ring, ready);
  if (arrow) {
    const travel = g.motion ? 6 * Math.sin(4.3 * g.idle) * scale : 0;
    transform(guide, mx + Math.cos(angle) * travel, my + Math.sin(angle) * travel, p.arrowScale, angle);
  }
  if (ready) {
    transform(ring, mx, my, scale * (1.1 + 0.25 * p.press));
    ring.style.opacity = String(0.82 * p.press);
    ring.firstElementChild.style.strokeDasharray = 'none';
    ring.lastElementChild.style.visibility = 'visible';
  }
  if (showGuide) {
    const node = live ? head : hand;
    node.style.opacity = String(p.alpha);
    const tilt = live ? (Math.cos(angle) * 0.15 * (p.x - mx)) / scale / 24 : -0.26 + 0.09 * p.press;
    transform(node, p.x, p.y, scale * (live ? 1 : 0.95 - 0.085 * p.press), tilt);
  }
}
