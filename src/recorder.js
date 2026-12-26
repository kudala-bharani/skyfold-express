import { Music } from './sound.js';
import { drawGauge, validGauge } from './gauge.js';

// A detached game canvas. Only explicit opt-in adds the game's own audio.
// The caller owns consent, review and local save.
const W = 1280,
  H = 720,
  FPS = 30,
  MAX_MS = 90_000;
const FORMATS = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4',
  'video/webm;codecs=vp8',
  'video/webm;codecs=vp9',
  'video/webm',
];
const SOUND_FORMATS = [
  'video/mp4;codecs="avc1.42E01F,mp4a.40.2"',
  'video/mp4',
  'video/webm;codecs="vp8,opus"',
  'video/webm;codecs="vp9,opus"',
  'video/webm',
];
const STATIONS = [
  'Bramble Mill',
  'Bellflower Pier',
  'Copper Junction',
  'Firefly Falls',
  'Frostglass Peak',
  'Northlight Beacon',
];
// Only these game labels can appear in a frame. In particular, never draw a
// diagnostic message, an exception, the address bar, an API key or an input.
const MESSAGES = new Set([
  'Blink to join',
  'Hold to join',
  'Move to align',
  'Waiting for a match',
  'Blink off target',
  'Blink to catch star',
  'Hold to catch star',
  'Blink joined rail',
  'Dwell joined rail',
  'Key joined rail',
  'Blink caught star',
  'Dwell caught star',
  'Key caught star',
  'Pip blinked back',
]);
const STATUS = new Map([
  ['ready', 'Live head position'],
  ['starting', 'Starting sensor'],
  ['calibrating', 'Calibrating'],
  ['lost', 'Tracking interrupted'],
]);
const PHASES = new Map([
  ['greet', ['MEET PIP', 'Head-controlled view']],
  ['fold', ['LOCKED IN', 'Folding the track']],
  ['cross', ['CROSSING', 'Train in motion']],
  ['arrived', ['ARRIVED', 'Delivery complete']],
  ['paused', ['PAUSED', 'Game on hold']],
  ['photo', ['PHOTO REPLAY', 'Framing a postcard']],
  ['side', ['SIDE VIEW', 'Measuring the gap']],
  ['replay', ['REPLAY', 'Inspecting the fold']],
]);
const INK = '#113c3d',
  RED = '#ad402e',
  GOLD = '#eabe77',
  PAPER = '#fff1cf';
const PLAY = '#16684f',
  MUTED = '#526860';

function formats(list = FORMATS) {
  const recorder = globalThis.MediaRecorder;
  if (
    typeof recorder !== 'function' ||
    typeof globalThis.document?.createElement !== 'function' ||
    typeof globalThis.HTMLCanvasElement?.prototype.captureStream !== 'function'
  )
    return [];
  if (!recorder.isTypeSupported) return list.slice();
  return list.filter((type) => {
    try {
      return recorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function line(ctx, color, width, x1, y1, x2, y2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function disc(ctx, color, x, y, radius) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function label(ctx, text, x, y, limit, size, color = INK, body = false) {
  ctx.font = '700 ' + size + 'px ' + (body ? 'Nunito, sans-serif' : 'Barlow, sans-serif');
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, limit);
}

function backdrop(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#124848');
  bg.addColorStop(1, '#06272d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
}

// The game's markers live in HTML. Reconstruct just their geometry from the
// projected joints, never from an element, an SVG string or a screenshot.
function readSights(game, sights) {
  if (!sights) return null;
  const { pairs, open, match } = sights;
  if (
    !Array.isArray(pairs) ||
    pairs.length < 2 ||
    pairs.length > 4 ||
    !Array.isArray(open) ||
    open.length !== pairs.length ||
    !Number.isInteger(match) ||
    match < -1 ||
    match >= pairs.length ||
    (match >= 0 && !open[match])
  )
    return null;
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    if (typeof open[i] !== 'boolean' || !Array.isArray(pair) || pair.length !== 2) return null;
    for (const p of pair) {
      // A joint can be just outside the frame while moving the viewpoint.
      if (
        !Array.isArray(p) ||
        p.length !== 2 ||
        !Number.isFinite(p[0]) ||
        !Number.isFinite(p[1]) ||
        Math.abs(p[0]) > game.width * 2 ||
        Math.abs(p[1]) > game.height * 2
      )
        return null;
    }
  }
  return sights;
}

function stroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function shape(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
}

// Mirror the two 64-unit halves in panels.js around their projected centers.
function half(ctx, [x, y], size, direction, star, matched) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size * direction, size);
  if (star) shape(ctx, [0, -22, -6.5, -7.5, -22, -6, -10, 5, -13.5, 21, 0, 12.5]);
  else {
    ctx.beginPath();
    ctx.arc(0, 0, 18, -Math.PI / 2, Math.PI / 2, true);
  }
  ctx.shadowColor = matched ? (star ? '#fff7a6' : '#99ffd1') : '#13223888';
  ctx.shadowBlur = matched ? 6 : 2;
  ctx.shadowOffsetY = matched ? 0 : 2;
  stroke(ctx, '#153344', star ? 8 : 13);
  ctx.shadowColor = 'transparent';
  stroke(ctx, '#fff0b7', star ? 4 : 7);
  if (star) {
    ctx.closePath();
    ctx.fillStyle = '#ffbc36';
    ctx.fill();
    stroke(ctx, '#ffbf3b', 1);
    shape(ctx, [0, -18, -5, -6, -17, -5, 0, 0]);
    ctx.fillStyle = '#fff4ac';
    ctx.fill();
  } else {
    stroke(ctx, matched ? '#15b68c' : '#ffab23', 4);
    shape(ctx, [-18, -5, -13, 0, -18, 5, -23, 0]);
    ctx.closePath();
    ctx.fillStyle = '#fffbdc';
    ctx.fill();
    stroke(ctx, '#163849', 2);
  }
  ctx.restore();
}

export function drawSights(ctx, game, sights, x, y, w, h) {
  const { pairs, open, match } = sights;
  const project = ([u, v]) => [x + (u * w) / game.width, y + (v * h) / game.height];
  const vmin = Math.min(w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 0; i < pairs.length; i++) {
    if (!open[i]) continue;
    const star = i === pairs.length - 1,
      matched = i === match;
    const size = (star ? Math.max(34, vmin * 0.06) : Math.max(40, vmin * 0.0749)) / 64;
    const a = project(pairs[i][0]),
      b = project(pairs[i][1]);
    if (!star && Math.hypot(b[0] - a[0], b[1] - a[1]) >= 24 * size) {
      ctx.setLineDash([5 * size, 6 * size]);
      line(ctx, '#143b5099', 4 * size, ...a, ...b);
      line(ctx, '#ffda80', 2.8 * size, ...a, ...b);
      ctx.setLineDash([]);
    }
    half(ctx, a, size, 1, star, matched);
    half(ctx, b, size, -1, star, matched);
    if (matched) {
      ctx.save();
      ctx.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      ctx.scale(size, size);
      disc(ctx, star ? '#923e29' : '#0d635a', 0, 0, star ? 13 : 17.6);
      shape(ctx, [-8, 0, -2.6, 5.3, 8, -5.3]);
      stroke(ctx, star ? '#ffed9c' : '#ffffff', 3.3);
      ctx.restore();
    }
  }
  ctx.restore();
}

// Fit the full game viewport. The stop marks sit in spare letterbox space,
// never over the rail puzzle itself.
function landscape(ctx, game, station, sights, gauge) {
  const s = Math.min((W - 28) / game.width, 600 / game.height);
  const w = Math.round(game.width * s),
    h = Math.round(game.height * s);
  const x = Math.round((W - w) / 2),
    y = Math.round((628 - h) / 2);
  backdrop(ctx);
  ctx.drawImage(game, x, y, w, h);
  if (sights) drawSights(ctx, game, sights, x, y, w, h);
  if (validGauge(gauge)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    drawGauge(ctx, gauge, w, h);
    ctx.restore();
  }
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  if (x < 54) return;
  const mark = STATIONS.indexOf(station);
  for (const col of [Math.round(x / 2), W - Math.round(x / 2)]) {
    line(ctx, '#779388', 1, col, 38, col, 590);
    for (let i = 0; i < 6; i++) {
      const cy = 84 + i * 92;
      disc(ctx, GOLD, col, cy, i === mark ? 10 : 4);
      disc(ctx, INK, col, cy, i === mark ? 8 : 2.5);
      if (i === mark) disc(ctx, PAPER, col, cy, 5);
    }
  }
}

function ticket(ctx, station) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(14, 626, 1252, 80);
  ctx.strokeStyle = '#c7a168';
  ctx.lineWidth = 1;
  ctx.strokeRect(19.5, 631.5, 1241, 69);
  for (const edge of [14, 1266]) disc(ctx, '#082e31', edge, 666, 8);
  ctx.setLineDash([4, 4]);
  for (const col of [343, 665, 917]) line(ctx, '#ad986f', 1.5, col, 637, col, 695);
  ctx.setLineDash([]);
  // A winged mail seal.
  disc(ctx, RED, 66, 666, 24);
  disc(ctx, PAPER, 66, 666, 21);
  disc(ctx, RED, 66, 666, 19.5);
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      line(ctx, RED, 2.3, 66 + side * 22, 659 + i * 6, 66 + side * (36 - i * 3), 659 + i * 6);
    }
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 658, 24, 16);
  for (const x of [54, 78]) line(ctx, PAPER, 2, x, 658, 66, 667);
  label(ctx, 'SKYFOLD EXPRESS', 113, 664, 213, 30);
  label(ctx, station, 113, 688, 213, 18, MUTED, true);
}

function position(ctx, snapshot, state, resumed) {
  const x = 394,
    y = 666;
  ctx.strokeStyle = '#8da395';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 27, y - 27, 54, 54);
  line(ctx, '#8da395', 1, x - 27, y, x + 27, y);
  line(ctx, '#8da395', 1, x, y - 27, x, y + 27);
  const ready = state === 'ready';
  if (ready) {
    // The display uses the same normalized game axes, right and up positive.
    const cx = x + snapshot.x * 27,
      cy = y - snapshot.y * 27;
    disc(ctx, PAPER, cx, cy, 8);
    disc(ctx, RED, cx, cy, 6);
    disc(ctx, PAPER, cx, cy, 2);
  } else {
    line(ctx, RED, 3, x - 11, y - 11, x + 11, y + 11);
    line(ctx, RED, 3, x - 11, y + 11, x + 11, y - 11);
  }
  label(ctx, 'PRESAGE SMARTSPECTRA', 440, 661, 207, 22);
  disc(ctx, ready ? PLAY : RED, 445, 680, 5);
  const caption = ready && snapshot.scanning === true ? 'One switch · blinks' : STATUS.get(state);
  label(ctx, resumed ? 'Tracking resumed' : caption, 458, 686, 193, 17, ready ? PLAY : RED, true);
}

function blinks(ctx, count, source, flash, ready) {
  const color = flash ? RED : INK;
  const x = 710,
    y = 666;
  if (flash) {
    disc(ctx, '#fad696', x, y, 28);
    for (const side of [-1, 1]) line(ctx, RED, 3, x, y + 14 * side, x, y + 22 * side);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.quadraticCurveTo(x, y + (flash ? 13 : -25), x + 20, y);
  if (!flash) ctx.quadraticCurveTo(x, y + 25, x - 20, y);
  ctx.stroke();
  if (!flash) disc(ctx, color, x, y, 6.5);
  label(ctx, count + (count === 1 ? ' BLINK' : ' BLINKS'), 752, 661, 148, 24, color);
  const detail = !ready
    ? 'Last count'
    : count === 0
      ? 'This session'
      : source === 'blink'
        ? 'SDK blink'
        : source === 'eyes'
          ? 'Lid movement'
          : 'This session';
  label(ctx, detail, 752, 686, 149, 17, MUTED, true);
}

// The left counter always counts the current session. The right column
// credits the accepted input even after the player blinks again.
function creditedSource(cue, source) {
  if (!['Blink joined rail', 'Blink caught star', 'Pip blinked back'].includes(cue)) return '';
  return source === 'blink' ? 'SDK BLINK' : source === 'eyes' ? 'LID MOVEMENT' : '';
}

function crossing(ctx, phaseName, ready, aligned, star, cue, snapshot, credit) {
  const caught = cue.endsWith('caught star');
  const phase =
    PHASES.get(phaseName) ||
    (star
      ? ['STAR ALIGNED', 'Bonus in position']
      : caught
        ? ['STAR CAUGHT', 'Bonus collected']
        : aligned
          ? ['ALIGNED', 'Rails in position']
          : ['ALIGNING', 'Move to align']);
  if (star && cue === 'Blink to join') cue = 'Blink to catch star';
  if (star && cue === 'Hold to join') cue = 'Hold to catch star';
  let [title, detail] = ready ? phase : ['INPUT PAUSED', 'Waiting for tracking'];
  // Only bounded numbers and fixed game labels are drawn into the clip.
  const { span, holding } = snapshot;
  if (ready && phaseName === 'fold' && Number.isFinite(span) && span > 0 && span < 12) {
    title = span.toFixed(1) + ' TRAIN LENGTHS';
    detail = 'Before the rails join';
  }
  if (ready && phaseName === 'cross' && snapshot.leaning === true) detail = 'Head-controlled view';
  if (
    ready &&
    aligned &&
    phaseName === 'align' &&
    cue.startsWith('Hold') &&
    Number.isFinite(holding) &&
    holding > 0 &&
    holding <= 1
  ) {
    line(ctx, '#ddc393', 4, 945, 695, 1215, 695);
    line(ctx, PLAY, 4, 945, 695, 945 + 270 * holding, 695);
  }
  if (ready && snapshot.scanning === true && phaseName === 'greet') detail = 'Blink to greet Pip';
  if (ready && snapshot.scanning === true && phaseName === 'align' && !aligned && !caught) {
    title = 'SCANNING';
    detail = 'Blink on green';
  }
  const left = snapshot.scanLeft;
  if (
    ready &&
    snapshot.scanning === true &&
    aligned &&
    phaseName === 'align' &&
    cue.startsWith('Blink to') &&
    Number.isFinite(left) &&
    left > 0 &&
    left <= 1
  ) {
    line(ctx, '#ddc393', 4, 945, 695, 1215, 695);
    line(ctx, PLAY, 4, 945, 695, 945 + 270 * left, 695);
  }
  if (ready && credit) title = credit;
  const highlight = ready && (aligned || caught || phaseName === 'fold' || credit);
  label(ctx, title, 945, 661, 270, 24, highlight ? PLAY : ready ? INK : RED);
  label(ctx, ready && cue ? cue : detail, 945, 687, 271, 19, INK, true);
  // A short perforated edge, like the return portion of a railway ticket.
  for (let i = 0; i < 5; i++) disc(ctx, '#c8aa76', 1239, 644 + i * 11, 2.4);
}

// In-memory chapter stops let the player check what the take actually shows.
// Store the first occurrence of each game event. No poses, face measurements,
// full event history or key values are used in the review controls.
function chapter(run, now, kind) {
  if (!run.bookmarks.some((item) => item.kind === kind)) {
    run.bookmarks.push({ time: Math.max(0, now - run.started) / 1000, kind });
  }
}
function markChapters(run, now, phase, cue, aligned, star) {
  if (phase === 'greet' && cue === 'Pip blinked back') chapter(run, now, 'wave');
  if (phase === 'align' && aligned && !star) chapter(run, now, 'aligned');
  if (phase === 'align' && cue.endsWith('caught star')) chapter(run, now, 'star');
  if (phase === 'fold') {
    if (cue === 'Blink joined rail') chapter(run, now, 'blink');
    else if (cue === 'Dwell joined rail') chapter(run, now, 'hold');
    else if (cue === 'Key joined rail') chapter(run, now, 'key');
  }
  if (phase === 'cross') chapter(run, now, 'cross');
  if (phase === 'arrived') chapter(run, now, 'arrived');
  if (phase === 'replay') chapter(run, now, 'inspect');
}

// A clear action cue for small video players. Keep the lower ticket for
// provenance. The drawing only uses the renderer’s allow-listed outcomes.
function captionFor(phase, cue, aligned, star, span, station, holding) {
  if (phase === 'greet' && cue === 'Pip blinked back') return ['Pip blinked back', 'blink', true];
  if (phase === 'fold') {
    if (Number.isFinite(span) && span > 0 && span < 12)
      return ['Original gap  ·  ' + span.toFixed(1) + ' train lengths', 'depth', false];
    if (cue === 'Blink joined rail') return ['Blink accepted', 'blink', true];
    if (cue === 'Dwell joined rail') return ['Steady hold accepted', 'check', true];
    if (cue === 'Key joined rail') return ['Manual join', 'check', true];
  }
  if (phase !== 'align') return null;
  if (cue.endsWith('caught star')) return ['Star collected', 'star', true];
  if (aligned) {
    const wait = cue.startsWith('Hold');
    if (!wait && !cue.startsWith('Blink')) return null;
    const phrase = wait ? 'Hold still' : 'Blink';
    return [
      phrase + (star ? ' to catch the star' : ' to join the rails'),
      wait ? 'hold' : 'blink',
      true,
      wait && Number.isFinite(holding) ? Math.max(0, Math.min(1, holding)) : 0,
    ];
  }
  if (cue === 'Waiting for a match') return ['One switch  ·  Pip steers', 'depth', false];
  if (cue === 'Blink off target') return ['Blink  ·  no match yet', 'blink', false];
  if (cue === 'Move to align' && station === STATIONS[0]) return ['Lean to make one ring', 'depth', false];
  return null;
}
function drawCaption(ctx, item) {
  if (!item) return;
  const [words, kind, lit, fill = 0] = item;
  ctx.save();
  ctx.font = '810 28px Fraunces, serif';
  const width = Math.max(228, Math.min(632, Math.ceil(ctx.measureText(words).width) + 94));
  const x = (W - width) * 0.5,
    y = 28,
    mid = y + 29;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, width, 58, 29);
  else ctx.rect(x, y, width, 58);
  ctx.fillStyle = lit ? '#085649f7' : '#0c2f3ef7';
  ctx.fill();
  stroke(ctx, lit ? '#abffdb' : '#fbd588', 2.4);
  const k = x + 32;
  ctx.strokeStyle = GOLD;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (kind === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        r = i % 2 ? 7 : 15;
      ctx.lineTo(k + Math.sin(a) * r, mid - Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = GOLD;
    ctx.fill();
  } else if (kind === 'blink') {
    ctx.moveTo(k - 16, mid);
    ctx.quadraticCurveTo(k, mid + (lit && words === 'Blink accepted' ? 11 : -19), k + 16, mid);
    if (words !== 'Blink accepted') ctx.quadraticCurveTo(k, mid + 19, k - 16, mid);
    ctx.stroke();
    if (words !== 'Blink accepted') disc(ctx, GOLD, k, mid, 4.8);
  } else if (kind === 'check') {
    ctx.moveTo(k - 11, mid);
    ctx.lineTo(k - 4, mid + 7);
    ctx.lineTo(k + 12, mid - 9);
    ctx.stroke();
  } else if (kind === 'hold') {
    ctx.arc(k, mid, 12, -Math.PI * 0.5, Math.PI * 1.5);
    stroke(ctx, '#779689', 4);
    ctx.beginPath();
    ctx.arc(k, mid, 12, -Math.PI * 0.5, Math.PI * (2 * fill - 0.5));
    stroke(ctx, GOLD, 4);
  } else {
    ctx.arc(k - 4, mid, 11, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(k + 4, mid, 11, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.textBaseline = 'middle';
  ctx.fillText(words, x + 62, mid + 1, width - 87);
  ctx.restore();
}

function paint(run, game, snapshot, now) {
  const ctx = run.ctx;
  const station = STATIONS.includes(snapshot.station) ? snapshot.station : 'Mountain post';
  const valid = [snapshot.x, snapshot.y].every((n) => Number.isFinite(n) && Math.abs(n) <= 1);
  const state = snapshot.state === 'ready' && !valid ? 'lost' : snapshot.state;
  const ready = state === 'ready';
  const sights = ready && snapshot.phase === 'align' ? readSights(game, snapshot.sights) : null;
  const aligned = sights ? sights.match >= 0 : snapshot.aligned === true;
  const star = Boolean(sights && sights.match === sights.pairs.length - 1);
  const count = Number.isSafeInteger(snapshot.blinks) && snapshot.blinks >= 0 ? snapshot.blinks : 0;
  const greeting = snapshot.phase === 'greet';
  const measuring = snapshot.phase === 'replay' || snapshot.phase === 'side';
  const inactive = snapshot.phase === 'paused' || snapshot.phase === 'photo' || measuring;
  if (run.station !== station || !ready || inactive || greeting !== (run.phase === 'greet')) run.cueUntil = 0;
  if (ready && run.state && run.state !== 'ready') run.resumedUntil = now + 900;
  if (ready && run.state === 'ready' && count > run.blinks) run.flashUntil = now + 540;
  if (!ready || count < run.blinks) run.flashUntil = 0;
  // Starting mid-gesture is allowed. Preserve the counter and current view,
  // but skip one-shot cues that appeared before recording began.
  if (snapshot.message !== run.preRoll) run.preRoll = '';
  const message =
    !inactive &&
    !run.preRoll &&
    MESSAGES.has(snapshot.message) &&
    greeting === (snapshot.message === 'Pip blinked back')
      ? snapshot.message
      : '';
  const event = /joined rail|caught star/.test(message);
  if (ready && event && (message !== run.message || state !== run.state)) {
    run.cue = message;
    run.credit = creditedSource(message, snapshot.actionSource);
    run.cueUntil = now + 1150;
  }
  if (snapshot.phase === 'align' && aligned && !event) run.cueUntil = 0;
  const newEvent =
    count !== run.blinks ||
    state !== run.state ||
    snapshot.phase !== run.phase ||
    station !== run.station ||
    aligned !== run.aligned ||
    message !== run.message ||
    sights?.match !== run.match;
  run.station = station;
  run.state = state;
  run.phase = snapshot.phase;
  run.aligned = aligned;
  run.match = sights?.match;
  run.message = message;
  run.blinks = count;
  const slot = Math.floor(((now - run.started) * FPS) / 1000);
  if (slot === run.slot && !newEvent) return;
  run.slot = slot;
  landscape(ctx, game, station, sights, ready && measuring ? snapshot.gauge : undefined);
  ticket(ctx, station);
  position(ctx, snapshot, state, ready && now < run.resumedUntil);
  const held = now < run.cueUntil;
  const action = held ? run.cue : event || snapshot.phase === 'align' || greeting ? message : '';
  const credit = held ? run.credit : creditedSource(action, snapshot.actionSource);
  blinks(ctx, count, credit ? '' : snapshot.blinkSource, now < run.flashUntil, ready);
  crossing(ctx, snapshot.phase, ready, aligned, star, action, snapshot, credit);
  if (ready) {
    markChapters(run, now, snapshot.phase, message, aligned, star);
    const cue = now < run.cueUntil ? run.cue : message;
    drawCaption(
      ctx,
      captionFor(snapshot.phase, cue, aligned, star, snapshot.span, station, snapshot.holding)
    );
  }
  run.frames++;
}

export class CrossingRecorder {
  #run = null;
  #onFinish;
  #onError;

  constructor({ onFinish = () => {}, onError = () => {} } = {}) {
    this.#onFinish = onFinish;
    this.#onError = onError;
  }
  get supported() {
    return formats().length > 0;
  }
  get active() {
    return Boolean(this.#run && !this.#run.stopping);
  }

  start(gameCanvas, snapshot, music = null) {
    if (this.#run) return false;
    const choices = formats();
    const audioChoices = music && typeof globalThis.MediaStream === 'function' ? formats(SOUND_FORMATS) : [];
    if (!choices.length && !audioChoices.length) {
      this.#onError('This browser cannot record the game. Try a current desktop browser.');
      return false;
    }
    const run = (this.#run = {
      frames: 0,
      bookmarks: [],
      chunks: [],
      flashUntil: 0,
      resumedUntil: 0,
      cueUntil: 0,
      choices,
      audioChoices,
    });
    try {
      const canvas = (run.canvas = document.createElement('canvas'));
      canvas.width = W;
      canvas.height = H;
      run.ctx = canvas.getContext('2d', { alpha: false });
      // Some encoders use the canvas as it appears at captureStream() for
      // their very first frame. Prime it while the WebGL back buffer is fresh.
      if (gameCanvas !== undefined || snapshot !== undefined) {
        if (
          !(gameCanvas instanceof HTMLCanvasElement) ||
          gameCanvas === canvas ||
          !gameCanvas.width ||
          !gameCanvas.height ||
          snapshot?.state !== 'ready'
        ) {
          this.#fail(run, 'Wait for live tracking and a visible game before recording.');
          return false;
        }
        if (
          MESSAGES.has(snapshot.message) &&
          /joined rail|caught star|blinked back|off target/.test(snapshot.message)
        ) {
          run.preRoll = snapshot.message;
        }
        run.started = performance.now();
        paint(run, gameCanvas, snapshot, run.started);
      } else backdrop(run.ctx);
      run.stream = canvas.captureStream(FPS);
      if (audioChoices.length) this.#addSound(run, music);
      run.started = performance.now();
      run.timer = setTimeout(() => {
        if (this.#run === run) this.stop();
      }, MAX_MS);
      if (this.#encode(run)) return true;
    } catch {
      /* A missing canvas or unavailable stream is reported below. */
    }
    this.#fail(run, 'Could not start the game recorder. Try another desktop browser.');
    return false;
  }

  #addSound(run, music) {
    // Do not modify the original video stream. If audio support is missing
    // or an encoder refuses it, video-only recording still works.
    try {
      const [video] = run.stream.getVideoTracks();
      if (!video) return;
      const audio = (run.audio = Music.clipAudio(music));
      if (!audio) return;
      const stream = new MediaStream([video, audio.track]);
      if (stream.getAudioTracks()[0] === audio.track && stream.getVideoTracks()[0] === video)
        run.mixed = stream;
      else this.#removeSound(run);
    } catch {
      this.#removeSound(run);
    }
  }

  #removeSound(run) {
    run.mixed = null;
    run.audio?.release();
    run.audio = null;
  }

  #encode(run) {
    while (this.#run === run && ((run.mixed && run.audioChoices.length) || run.choices.length)) {
      if (run.mixed && !run.audioChoices.length) this.#removeSound(run);
      const type = (run.mixed ? run.audioChoices : run.choices).shift();
      try {
        const settings = { mimeType: type, videoBitsPerSecond: 5_000_000 };
        if (run.mixed) settings.audioBitsPerSecond = 160_000;
        const encoder = (run.encoder = new MediaRecorder(run.mixed || run.stream, settings));
        const current = () => this.#run === run && run.encoder === encoder;
        run.type = type;
        encoder.ondataavailable = (e) => {
          if (current() && e.data?.size) run.chunks.push(e.data);
        };
        encoder.onerror = () => {
          if (!current()) return;
          // A browser may report codec initialization failure asynchronously.
          // Never combine chunks across encoders or restart a take mid-clip.
          if (run.mixed && !run.stopping && !run.chunks.length && performance.now() - run.started < 500) {
            this.#detach(run);
            if (this.#encode(run)) return;
          }
          this.#fail(run, 'The video encoder stopped. Try a shorter clip.');
        };
        encoder.onstop = () => {
          if (current()) this.#finish(run);
        };
        encoder.start(1000);
        return this.#run === run && Boolean(run.encoder);
      } catch {
        if (run.encoder) this.#detach(run);
      }
    }
    return false;
  }

  draw(gameCanvas, snapshot) {
    if (!this.active) return;
    const run = this.#run,
      now = performance.now();
    if (now - run.started >= MAX_MS || !STATUS.has(snapshot?.state)) return this.stop();
    // Never accept a video element or non-canvas image source.
    if (!(gameCanvas instanceof HTMLCanvasElement) || gameCanvas === run.canvas) {
      return this.#fail(run, 'Recording requires the game canvas.');
    }
    if (!gameCanvas.width || !gameCanvas.height) return;
    try {
      paint(run, gameCanvas, snapshot, now);
    } catch {
      this.#fail(run, 'The game frame could not be captured. Please try again.');
    }
  }

  stop() {
    if (!this.active) return;
    const run = this.#run;
    run.stopping = true;
    clearTimeout(run.timer);
    run.ended = performance.now();
    // The last dataavailable event arrives after stop() and before onstop.
    run.watchdog = setTimeout(() => this.#fail(run, 'The video did not finish encoding.'), 10000);
    try {
      if (run.encoder.state !== 'inactive') run.encoder.stop();
    } catch {
      this.#fail(run, 'Could not finish the recording. Please try again.');
    }
  }

  discard() {
    if (this.#run) this.#release(this.#run);
  }

  #finish(run) {
    if (!run.frames || !run.chunks.length) {
      return this.#fail(run, 'The clip was empty. Record a few seconds of gameplay first.');
    }
    const mime = [run.chunks[0].type, run.encoder.mimeType, run.type]
      .map((t) => String(t).split(';')[0].trim().toLowerCase())
      .find((t) => t === 'video/mp4' || t === 'video/webm');
    const extension = mime === 'video/mp4' ? 'mp4' : 'webm';
    const sound = Boolean(run.mixed);
    const seconds = Math.min(MAX_MS, Math.max(0, (run.ended ?? performance.now()) - run.started)) / 1000;
    let blob;
    try {
      blob = new Blob(run.chunks, { type: mime });
    } catch {
      return this.#fail(run, 'Could not assemble the clip. Try a shorter recording.');
    }
    this.#release(run);
    // Events in the last few frames may disappear into an encoder's
    // final flush. Keep only chapter jumps with a little time to spare.
    const bookmarks = run.bookmarks.filter((b) => b.time + 0.14 < seconds);
    this.#onFinish({ blob, extension, seconds, sound, bookmarks });
  }

  #fail(run, message) {
    if (run !== this.#run) return;
    this.#release(run);
    this.#onError(message);
  }

  #detach(run) {
    const encoder = run.encoder;
    encoder.ondataavailable = encoder.onerror = encoder.onstop = null;
    try {
      if (encoder.state !== 'inactive') encoder.stop();
    } catch {
      /* Already stopped or detached. Continue releasing tracks. */
    }
    run.encoder = null;
  }

  #release(run) {
    this.#run = null;
    clearTimeout(run.timer);
    clearTimeout(run.watchdog);
    if (run.encoder) this.#detach(run);
    this.#removeSound(run);
    for (const track of run.stream?.getTracks() || []) {
      try {
        track.stop();
      } catch {
        /* Try every remaining track even after a device failure. */
      }
    }
    run.chunks.length = 0;
    if (run.canvas) run.canvas.width = run.canvas.height = 1;
  }
}
