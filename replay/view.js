import { Railway } from '../src/world.js';
import { drawSights } from '../src/recorder.js';
import { clamp, trackHeight } from '../src/geometry.js';
import { BEGIN, Comparison, LAST, RATE, readDial } from './comparison.js';

const $ = (name) => document.getElementById(name);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const comparison = new Comparison(reduced);
const schedule = $('scrub');
schedule.max = LAST;
const timeOf = (frame) => BEGIN + frame / RATE;
const frameAt = (time) => Math.round((time - BEGIN) * RATE);
const printTime = (frame) => '0:' + timeOf(frame).toFixed(1);
const setText = (el, value) => {
  if (value !== el.textContent) el.textContent = value;
};
const setPos = (el, x, y) => el.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
const tint = (slider) =>
  slider.style.setProperty(
    '--pct',
    (100 * (Number(slider.value) - Number(slider.min))) / (Number(slider.max) - Number(slider.min)) + '%'
  );
const names = ['Two axes', 'Sideways only'];
const maps = names.map((title, i) => {
  const article = $('paper').content.firstElementChild.cloneNode(true);
  $('paper').parentElement.appendChild(article);
  const el = (selector) => article.querySelector(selector);
  el('h2').textContent = title;
  const canvas = el('.landscape'),
    ink = el('.ink'),
    pen = ink.getContext('2d');
  const g = comparison.games[i];
  const star = g.leg.bonus,
    rail = g.leg.cuts[0];
  setPos(el('.star'), star.x * 46 - 8, -star.y * 30 - 8);
  setPos(el('.tunnel'), rail.x * 46, -rail.y * 30);
  if (g.sideways) {
    const path = Array.from({ length: 81 }, (_, n) => {
      const x = n / 40 - 1;
      return (n ? 'L' : 'M') + (x * 46).toFixed(2) + ' ' + (-trackHeight(g.leg, x) * 30).toFixed(2);
    });
    el('.profile').setAttribute('d', path.join(' '));
  }
  return {
    article,
    el,
    canvas,
    ink,
    pen,
    status: el('.status'),
    pin: el('.pin'),
    star: el('.star-stamp'),
    rail: el('.rail-stamp'),
    meter: el('.meter i'),
    explain: el('.explain'),
  };
});

let mode = 'replay',
  running = false,
  frame = 0,
  last,
  job = 0,
  played = false;
let resumeAt = 0,
  savedPlayback = false,
  repaint = true;
const startView = frameAt(36.8);
comparison.seek(startView);
frame = comparison.frame;
const notify = (msg) => setText($('report'), msg);
function readout() {
  const reports = comparison.games.map((g, i) => {
    const item = maps[i],
      { rail, star, progress, label } = readDial(g);
    setText(item.status, label);
    item.status.classList.toggle('good', rail || star || g.found);
    item.star.classList.toggle('done', star);
    item.rail.classList.toggle('done', rail);
    item.star.setAttribute('aria-label', star ? 'Star caught' : 'Star not caught');
    item.rail.setAttribute('aria-label', rail ? 'Rail joined' : 'Rail unjoined');
    item.meter.style.transform = 'scaleX(' + (rail ? 1 : progress) + ')';
    setPos(item.pin, g.view.x * 46, -g.view.y * 30);
    const text = rail
      ? g.phase === 'arrived'
        ? 'The mail made it!'
        : 'The bridge is complete.'
      : g.found
        ? 'Hold · ' + Math.min(100, Math.floor(progress * 100)) + '%'
        : i === 0
          ? mode === 'replay'
            ? 'Almost no vertical movement.'
            : 'You choose both directions.'
          : star
            ? 'Move right to the rail.'
            : 'Height follows the curve.';
    setText(item.explain, text);
    return names[i] + '. ' + label + '. ' + (star ? 'Star caught. ' : '') + (rail ? 'Rail joined.' : '');
  });
  return reports.join(' ');
}

function scene(item, game, dt, jump) {
  if (!item.world) return;
  const { world, pen, ink } = item;
  if (jump) {
    world.weather.update(world.t, 1);
    world.steam.reset();
    world.sparks.update(2);
  }
  if (!jump && game.wonStar && !item.starred) world.flare(-1);
  if (!jump && game.folding?.burst && !item.burst) world.flare(0);
  item.starred = game.wonStar;
  item.burst = !!game.folding?.burst;
  const pace = game.motion ? 1 : 0.12;
  world.t = 3 + (game.clock - dt) * pace;
  world.frame(game, dt);
  const w = world.width,
    h = world.height;
  const density = Math.min(devicePixelRatio, 2);
  if (ink.width !== Math.round(w * density) || ink.height !== Math.round(h * density)) {
    ink.width = Math.round(w * density);
    ink.height = Math.round(h * density);
  }
  pen.setTransform(ink.width / w, 0, 0, ink.height / h, 0, 0);
  pen.clearRect(0, 0, w, h);
  if (game.phase === 'align') {
    // Reuse the game's actual projected joint locations and brass sights.
    const sights = { pairs: world.joints(), open: [true, !game.wonStar], match: game.match };
    const scale = clamp(h / 365, 0.52, 1);
    pen.save();
    pen.scale(scale, scale);
    drawSights(pen, world, sights, 0, 0, w / scale, h / scale);
    pen.restore();
  }
}
function fallback(item) {
  item.world = null;
  item.el('.fallback').hidden = false;
  item.el('.warming').hidden = true;
}
function narrate() {
  const t = timeOf(comparison.frame);
  const right = comparison.games[1];
  if (mode === 'manual') {
    if (right.solved.length && comparison.games[0].solved.length)
      return 'Both trains are through. One needed your vertical input. The other followed the rail’s height.';
    if (right.solved.length)
      return 'You joined the sideways rail. Add vertical movement to lift the other rail into place.';
    if (right.wonStar) return 'One star aboard. Move right toward the ring and wait for the bar to fill.';
    return 'Move the slider to steer both trains. The red dots show where each view is looking.';
  }
  if (t < 31.5) return 'A quick pass over the star is too short. The progress bar empties when I move away.';
  if (t < 33.65) return 'I settle on the left. The curved guide lowers the view and the star comes together.';
  if (t < 35.85) return 'Now I move back across the middle. The second target sits higher than the first.';
  if (t < 37.05)
    return 'Both views move right. The curved guide lifts one viewpoint until the two brass arcs meet.';
  if (t < 39.6) return 'A 1.15-second hold starts the fold. The other train is still waiting for height.';
  return 'One star and one crossing with Sideways only. Neither target matched on two axes in this replay.';
}
function paint(dt = 0, jump = false) {
  const report = readout();
  maps.forEach((item, i) => {
    try {
      scene(item, comparison.games[i], dt, jump);
    } catch (e) {
      console.warn('3D view unavailable', e);
      fallback(item);
    }
  });
  if (mode === 'replay') {
    schedule.value = String(comparison.frame);
    tint(schedule);
    const time = printTime(comparison.frame);
    setText($('clock'), time);
    schedule.setAttribute('aria-valuetext', time + ' in the original film');
    for (const el of document.querySelectorAll('[data-time]')) {
      el.classList.toggle('at', Math.abs(Number(el.dataset.time) - timeOf(comparison.frame)) < 0.18);
    }
  }
  setText($('caption'), narrate());
  if (jump || mode === 'manual' || running) notify(report);
}
function startRun(flag) {
  running = flag;
  $('run')
    .querySelector('use')
    .setAttribute('href', flag ? '#pause' : '#play');
  setText(
    $('run').querySelector('b'),
    flag
      ? 'Pause'
      : !played
        ? 'Replay both'
        : frame >= LAST
          ? 'Play again'
          : frame === 0
            ? 'Replay both'
            : 'Continue'
  );
  last = undefined;
  if (flag) requestPaint();
}
function gotoFrame(n) {
  frame = clamp(Math.round(n), 0, LAST);
  played = true;
  startRun(false);
  comparison.seek(frame);
  paint(0, true);
}
function requestPaint() {
  if (!job && !document.hidden) job = requestAnimationFrame(loop);
}
function pointer() {
  return { x: Number($('lr').value) / 100, y: Number($('ud').value) / 100 };
}
function loop(now) {
  job = 0;
  const delta = last === undefined ? 0 : clamp((now - last) / 1000, 0, 0.12);
  last = now;
  if (mode === 'replay' && running) {
    frame = Math.min(LAST, frame + delta * RATE);
    const old = comparison.frame;
    comparison.seek(frame);
    paint((comparison.frame - old) / RATE);
    if (frame >= LAST) startRun(false);
  } else if (mode === 'manual') {
    const old = comparison.frame,
      control = pointer();
    frame += Math.min(delta, 0.08) * RATE;
    while (comparison.frame < Math.round(frame)) comparison.tick(control);
    paint((comparison.frame - old) / RATE);
    // Park the simulation when idle. Every new slider input wakes it.
    const moving = comparison.games.some(
      (g) =>
        g.phase === 'fold' ||
        g.phase === 'cross' ||
        (g.phase === 'align' &&
          (g.found ||
            g.clock - g.starAt < 2.5 ||
            Math.abs(g.view.x - control.x) > 0.0001 ||
            (!g.sideways && Math.abs(g.view.y - control.y) > 0.0001)))
    );
    if (!moving && now > manualUntil) {
      last = undefined;
      return;
    }
  } else if (repaint) paint(0, true);
  repaint = false;
  if (running || mode === 'manual') requestPaint();
}
let manualUntil = 0;
function wake() {
  manualUntil = performance.now() + 800;
  requestPaint();
}
function resetPad() {
  mode = 'manual';
  $('transport').hidden = true;
  $('manual').hidden = false;
  for (const name of ['lr', 'ud']) {
    $(name).value = '0';
    $(name).dispatchEvent(new Event('input'));
  }
  $('height-control').open = false;
  comparison.reset();
  comparison.tick(pointer());
  last = undefined;
  frame = 0;
  paint(0, true);
  $('lr').focus({ preventScroll: true });
  wake();
}
$('run').onclick = () => {
  if (!running && (!played || frame >= LAST)) gotoFrame(0);
  startRun(!running);
};
$('rewind').onclick = () => gotoFrame(0);
schedule.oninput = () => gotoFrame(Number(schedule.value));
for (const el of document.querySelectorAll('[data-time]'))
  el.onclick = () => gotoFrame(frameAt(Number(el.dataset.time)));
$('take').onclick = () => {
  resumeAt = frame;
  savedPlayback = played;
  startRun(false);
  resetPad();
};
$('reset').onclick = resetPad;
for (const name of ['lr', 'ud']) {
  const el = $(name);
  el.oninput = () => {
    tint(el);
    const value = Number(el.value),
      horizontal = name === 'lr';
    const side = horizontal ? (value > 0 ? 'right' : 'left') : value > 0 ? 'up' : 'down';
    el.setAttribute('aria-valuetext', value ? Math.abs(value) + ' percent ' + side : 'Center');
    wake();
  };
}
$('height-control').ontoggle = () => {
  if (!$('height-control').open && mode === 'manual') {
    $('ud').value = '0';
    $('ud').dispatchEvent(new Event('input'));
  }
};
$('back').onclick = () => {
  mode = 'replay';
  $('manual').hidden = true;
  $('transport').hidden = false;
  comparison.reset();
  gotoFrame(resumeAt);
  played = savedPlayback;
  startRun(false);
  $('run').focus({ preventScroll: true });
};
document.addEventListener('visibilitychange', () => {
  last = undefined;
  if (document.hidden) {
    if (running) startRun(false);
    if (job) cancelAnimationFrame(job);
    job = 0;
    if (mode === 'manual') comparison.games.forEach((g) => g.detach());
  } else {
    repaint = true;
    wake();
  }
});
function refit() {
  maps.forEach((item) => item.world?.resize());
  repaint = true;
  requestPaint();
}
window.addEventListener('resize', refit);
window.addEventListener('pageshow', refit);
function init3D() {
  for (const item of maps) {
    try {
      item.world = new Railway(item.canvas, { compact: true });
      item.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        item.el('.fallback').hidden = false;
      });
      item.canvas.addEventListener('webglcontextrestored', () => {
        item.el('.fallback').hidden = true;
        refit();
      });
    } catch {
      fallback(item);
    }
    item.el('.warming').hidden = true;
  }
  paint(0, true);
  // The sky texture decodes asynchronously. Allow a paused preview to refresh.
  for (const ms of [120, 450, 1200, 2800]) setTimeout(refit, ms);
}
paint();
requestAnimationFrame(() => requestAnimationFrame(init3D));
