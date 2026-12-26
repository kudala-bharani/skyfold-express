import { Railway } from './world.js';
import { catchHalf, dragView, aimOnMap } from './steering.js';
import { Journey, DWELL } from './journey.js';
import { ENGINE_LENGTH } from './gauge.js';
import { Music } from './sound.js';
import { Panels } from './panels.js';
import { Illusion } from './illusion.js';
import { Framer } from './framer.js';
import { Desk } from './desk.js';
import { CrossingRecorder } from './recorder.js';
import { LiveSession } from './live.js';

const $ = (id) => document.getElementById(id);
const game = new Journey(event);
// Presets only affect play preferences. The player still chooses how to
// start. These flags never open a camera or bypass the consent screen.
const preferences = new URLSearchParams(location.search);
if (preferences.has('sideways')) {
  game.setSideways(true);
  game.options.dwell = true;
} else if (preferences.has('switch')) {
  game.setScan(preferences.get('switch') === '4' ? 4 : 2);
}
game.options.reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.body.classList.toggle('still', game.options.reduced);
const music = new Music();
const canvas = $('stage');
let world,
  ui,
  ready = false,
  then = performance.now();
try {
  world = new Railway(canvas);
} catch (error) {
  $('loading').innerHTML =
    '<div><span class="compass">✦</span>The railway needs WebGL 2.<br>Try a recent Safari, Chrome or Firefox<br>with hardware acceleration on.</div>';
  throw error;
}
ui = new Panels(game, world);
// A silent first launch for shared rooms. M still toggles it in either direction.
if (preferences.has('quiet')) {
  music.toggle();
  ui.music(music.enabled);
}
const keys = new Set();
let drag = null,
  following = null,
  busy = false,
  stopping = null,
  forcedPause = false,
  manualAttention = false;
let queuedTake = null;
const rec = new CrossingRecorder({
  onFinish: (clip) => desk.finish(clip),
  onError: (message) => {
    ui.record(false);
    desk.refreshTake();
    ui.alert(message, 4300);
  },
});
const sensor = new LiveSession({
  onPose: ({ x, y }) => game.setPose(x, y, performance.now()),
  onBlink: (event) => {
    if (busy) return;
    const previous = game.blinks;
    const observing = (illusion.active || framer.active) && !desk.sheet.open;
    game.blink(event, performance.now(), observing);
    if (observing && game.blinks > previous) framer.blink();
  },
  onStatus: receive,
});
const desk = new Desk({
  ui,
  game,
  music,
  world,
  rec,
  release,
  play,
  take,
  startCamera,
  stop,
  recenter,
  record,
  home,
  travel,
  reviewing: () => illusion.active || framer.active,
  framePhoto: () => framer.open(),
  restore() {
    then = performance.now();
    ui.state = '';
  },
});
const illusion = new Illusion({ ui, game, world, release, music, inDialog: () => desk.sheet.open });
const framer = new Framer({ game, world, ui, music, release, desk });
$('foldReview').onclick = () => illusion.open();
const skip = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
async function change(fn) {
  if (busy || illusion.active || framer.active) return;
  busy = true;
  release();
  game.detach();
  const wipe = $('wipe');
  $('interface').inert = true;
  if (game.motion) music.fx('turn');
  wipe.classList.add('cover');
  if (!game.options.reduced) await skip(263);
  fn();
  if (document.hidden && game.phase !== 'home') {
    game.pause(true);
    forcedPause = true;
  }
  world.frame(game, 0);
  ui.paint(performance.now());
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      wipe.classList.remove('cover');
      $('interface').inert = false;
      busy = false;
    })
  );
}
function receive({ state, message, cleanupFailed = false }) {
  if (cleanupFailed) manualAttention = true;
  if (state === 'stopped' || state === 'error') {
    queuedTake = null;
    framer.close();
    illusion.close();
    if ($('live-notice')) $('live-notice').hidden = true;
    if (game.live) {
      rec.stop();
      ui.record(false);
      game.setMode(false);
      ui.sensor('stopped', message);
      if (!document.hidden && state === 'error') desk.error(message, cleanupFailed);
      else ui.alert(message + ' Manual controls are available.', 4500);
    } else if (state === 'error') {
      if (cleanupFailed && !document.hidden) desk.error(message, true);
      else ui.alert(message, 6000);
    }
    return;
  }
  if (!game.live) return;
  game.setStatus(state, true);
  ui.sensor(state, message);
}
function stop(quiet = false) {
  queuedTake = null;
  const wasLive = game.live;
  if (wasLive) {
    framer.close();
    illusion.close();
    rec.stop();
    ui.record(false);
    game.setMode(false);
    ui.sensor('stopped', 'Stopping camera…');
    if ($('live-notice')) $('live-notice').hidden = true;
    if (!quiet) ui.alert('Stopping camera…');
  }
  if (stopping) return stopping;
  stopping = sensor
    .stop()
    .then((confirmed) => {
      if (confirmed && wasLive && quiet) ui.announce('Camera off.');
      if (confirmed && wasLive && !quiet) ui.alert('Camera off. You can keep playing manually.');
      if (!confirmed) ui.alert('Could not confirm shutdown. Quit the local game server.', 8500);
      return confirmed;
    })
    .finally(() => {
      stopping = null;
    });
  return stopping;
}
async function startCamera(apiKey, takeChoice = null, fit = false) {
  if (busy || game.live || document.hidden) return;
  music.unlock();
  if (stopping && !(await stopping)) return;
  if (document.hidden || busy || game.live || desk.sheet.open) return;
  game.startGreeting(takeChoice?.retake === true);
  game.setMode(true);
  if (fit && game.phase === 'greet') game.fit();
  if (takeChoice && !desk.clip && !rec.active && rec.supported) {
    queuedTake = { sound: takeChoice.sound === true };
    ui.record(false, true);
  }
  ui.sensor('starting', 'Connecting to SmartSpectra…');
  return sensor.start({ consent: true, apiKey });
}
async function recenter() {
  if (!game.live || game.unavailable) return;
  game.detach();
  if (!(await sensor.recenter()) && game.live) ui.alert('Wait for a steady reading and try again.');
}
function record() {
  if (queuedTake) {
    queuedTake = null;
    ui.record(false);
    ui.alert('Recording canceled.');
    return;
  }
  if (rec.active) {
    rec.stop();
    ui.record(false);
    return;
  }
  if (!game.unavailable && game.live && !game.lesson) desk.offerClip();
}
function snapshot() {
  const ratio = canvas.width / world.width;
  const sights = game.playable
    ? {
        pairs: world.joints().map((pair) => pair.map(([x, y]) => [ratio * x, ratio * y])),
        match: game.match,
        open: game.leg.cuts
          .concat(game.leg.bonus)
          .map((t) => t.open === 1 && (t !== game.leg.bonus || game.bonusKnown)),
      }
    : undefined;
  const { x, y } = game.control;
  return {
    sights,
    gauge: ui.gauge,
    scanning: game.scanning,
    scanLeft: game.scanning && game.found ? game.scan?.left : null,
    holding: game.playable && game.usingHold && game.found ? Math.min(1, game.hover / DWELL) : 0,
    span:
      game.phase === 'fold' && game.folding?.p > 0.29 && game.folding.p < 0.785 && game.motion
        ? game.folding.gap / ENGINE_LENGTH
        : null,
    leaning: game.phase === 'cross' && game.motion && (game.index !== 5 || game.flight < 0.61),
    x,
    y,
    blinks: game.blinks,
    blinkSource: game.blinkSource,
    actionSource: game.actionSource,
    state: game.stalled ? 'lost' : game.status,
    station: game.leg.name,
    aligned: game.playable && game.found,
    phase: desk.sheet.open
      ? 'paused'
      : framer.active
        ? 'photo'
        : illusion.active
          ? 'replay'
          : game.paused
            ? 'paused'
            : game.look
              ? 'side'
              : game.phase,
    message:
      game.phase === 'greet'
        ? game.waving && game.saluteMethod === 'Blink'
          ? 'Pip blinked back'
          : ''
        : game.latched > 0 && !(game.playable && game.found)
          ? game.lastAction
          : game.playable && !game.found && performance.now() < game.offTargetUntil
            ? 'Blink off target'
            : !game.found || !game.playable
              ? game.scanning
                ? 'Waiting for a match'
                : 'Move to align'
              : game.isStar
                ? game.usingHold
                  ? 'Hold to catch star'
                  : 'Blink to catch star'
                : game.usingHold
                  ? 'Hold to join'
                  : 'Blink to join',
  };
}
function take(sound = false) {
  if (
    !game.live ||
    !game.checkSignal(performance.now()) ||
    game.lastPoseMs === null ||
    document.hidden ||
    desk.sheet.open ||
    game.lesson
  )
    return false;
  world.frame(game, 0);
  ui.paint(performance.now());
  return rec.start(canvas, snapshot(), sound ? music : null);
}
function capture() {
  if (rec.active && game.live) rec.draw(canvas, snapshot());
}
function home() {
  stop(true);
  music.score(false);
  change(() => {
    game.home();
    world.home();
  });
}
function travel(i) {
  change(() => newLeg(i));
}
function event(kind, item) {
  switch (kind) {
    case 'phase':
      ui.phase();
      break;
    case 'ready':
      // Stop an arrow-driven sweep on the first reachable ring. The next
      // deliberate press can still move to a star or a different seam.
      keys.clear();
      music.fx('ready');
      break;
    case 'hello':
      music.fx('ready');
      break;
    case 'fit':
      music.fx('starlight');
      break;
    case 'board':
      board();
      break;
    case 'collect':
      world.flare(-1);
      ui.updateStar();
      music.fx('star');
      break;
    case 'spark':
      world.flare(item);
      music.fx('join');
      break;
    case 'join':
      music.fx('ready');
      release();
      break;
    case 'depart':
      music.fx(game.index === 0 || game.index === 5 ? 'depart' : 'short');
      break;
    case 'arrival':
      music.fx('seal');
      if (game.unlocked || game.index === 1) music.fx('starlight');
      else if (game.index === 2) music.fx('clock');
      else if (game.index === 3) music.fx('song');
      desk.remember();
      if (game.live && game.last) {
        // Preserve the actual last frame before disarming the sensor.
        capture();
        stop(true);
        ui.announce('Camera stopping. ' + game.leg.title);
      }
      break;
    case 'next':
      next();
      break;
    case 'review':
      illusion.open();
      break;
    case 'miss':
      ui.alert(
        game.hunt
          ? 'Bring both halves of the star together first.'
          : 'First bring the two halves of a ring together.'
      );
      break;
  }
}
function newLeg(i) {
  desk.frozen = null;
  game.open(i);
  world.load(game.leg);
  music.score(game.leg.season === 2);
}
function board() {
  if (busy || game.phase !== 'greet' || game.unavailable) return;
  if (game.lesson) {
    game.skipFit();
    return;
  }
  game.held = true;
  change(() => newLeg(game.index));
}
function play() {
  music.unlock();
  game.setMode(false);
  change(() => newLeg(game.resumeIndex));
}
function next() {
  if (game.phase !== 'arrived' || busy || game.paused || illusion.active) return;
  if (game.last) {
    desk.route();
    return;
  }
  change(() => newLeg(game.index + 1));
}
function release() {
  keys.clear();
  following = null;
  ui.steering = false;
  drag = null;
}
function hint() {
  if (game.scanning) return;
  if (game.hunt) game.huntStar(false);
  game.guided = !game.guided;
  ui.updateStar();
  ui.state = '';
}
$('play').onclick = play;
$('meet').onclick = () => {
  music.unlock();
  change(() => game.meet(game.resumeIndex));
};
$('wave').onclick = () => game.salute();
$('greetExit').onclick = home;
$('board').onclick = board;
$('music').onclick = () => {
  music.toggle();
  ui.music(music.enabled);
};
$('hint').onclick = hint;
const sight = $('compass-tap');
function steerDot(event) {
  if (event.pointerId !== following || busy) return;
  aimOnMap(game, $('compass').getBoundingClientRect(), event.clientX, event.clientY);
}
sight.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary || game.live || busy || !game.playable) return;
  following = e.pointerId;
  sight.setPointerCapture(following);
  steerDot(e);
};
sight.onpointermove = steerDot;
sight.onlostpointercapture = () => {
  following = null;
};
sight.onclick = (e) => {
  if (e.detail !== 0 || game.live || busy || !game.playable) return;
  const goal = game.hunt ? game.leg.bonus : game.target;
  game.move(goal.x - game.aim.x, goal.y - game.aim.y);
};
$('holdFix').onclick = () => {
  if (game.scanning || !game.live || !game.playable || !game.found) return;
  game.options.dwell = true;
  game.detach();
  ui.state = '';
};
$('star-box').onclick = () => {
  if (game.phase === 'arrived' && !game.stars[game.index] && !game.paused && !game.unavailable) {
    change(() => {
      newLeg(game.index);
      game.huntStar(true);
      ui.updateStar();
    });
    return;
  }
  if (game.scanning || !game.playable || game.wonStar || busy) return;
  game.huntStar(!game.hunt);
  ui.state = '';
  ui.updateStar();
};
$('side').onclick = () => game.toggleInspect();
$('prompt').onclick = () => {
  if (game.look) game.toggleInspect();
  else game.act();
};
$('next').onclick = next;
$('repeat').onclick = () => change(() => newLeg(game.index));
$('pause').onclick = () => desk.pauseMenu();
$('center').onclick = recenter;
$('record').onclick = record;
$('savedClip').onclick = () => desk.review();
$('sensor').onclick = () => desk.camera();
$('fallback').onclick = $('camoff').onclick = () => stop();
$('postcard').onclick = $('seal').onclick = () => desk.postcard();
$('itinerary').onclick = () => desk.route();
$('options').onclick = () => desk.settings();
$('how').onclick = () => desk.basics();
const suspend = () => {
  framer.close();
  illusion.close();
  release();
  desk.clearField();
  if (game.live || sensor.active || queuedTake) stop(true);
  if (!['home', 'greet'].includes(game.phase) && !desk.sheet.open) {
    game.pause(true);
    forcedPause = true;
  }
  music.hidden(true);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else {
    then = performance.now();
    music.hidden(false);
    if (manualAttention) desk.error('Could not confirm camera shutdown. Quit the local game server.', true);
    else if (forcedPause && !desk.sheet.open && game.phase !== 'home') desk.pauseMenu();
    forcedPause = false;
  }
});
addEventListener('pagehide', suspend);
addEventListener('pageshow', () => {
  if (!document.hidden && forcedPause) {
    forcedPause = false;
    desk.pauseMenu();
  }
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  suspend();
  $('loading').hidden = false;
  $('loading').innerHTML = '<div>Graphics paused. If the picture doesn’t return, reload to restart.</div>';
});
canvas.addEventListener('webglcontextrestored', () => {
  $('loading').hidden = true;
  if (forcedPause && !desk.sheet.open) desk.pauseMenu();
  forcedPause = false;
  music.hidden(false);
});
addEventListener('resize', () => world.resize());
addEventListener('blur', release);
addEventListener('keydown', (e) => {
  if (framer.active) {
    framer.key(e);
    return;
  }
  if (illusion.active) {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      illusion.close();
    } else if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      if (!e.repeat) illusion.toggle();
    } else if (e.key.toLowerCase() === 'm' && !e.repeat) $('music').click();
    return;
  }
  if (e.metaKey || e.altKey || e.ctrlKey || busy || game.paused || !ready) return;
  const k = e.key.toLowerCase();
  if (game.phase === 'greet') {
    const dir = axis(new Set([k]));
    if (e.repeat || ((k === ' ' || k === 'enter') && document.activeElement?.matches('button:focus-visible')))
      return;
    if (k === 'escape') {
      e.preventDefault();
      home();
    } else if (k === 'enter') {
      e.preventDefault();
      board();
    } else if (k === ' ' && !document.activeElement?.matches('button:focus-visible')) {
      e.preventDefault();
      game.salute();
    } else if (dir.x || dir.y) {
      e.preventDefault();
      if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
      game.glance(dir.x, dir.y);
    } else if (k === 'm') $('music').click();
    return;
  }
  if (k === 'escape' || k === 'p') {
    if (!e.repeat && game.phase !== 'home') {
      e.preventDefault();
      if (game.look) game.toggleInspect();
      else desk.pauseMenu();
    }
    return;
  }
  if (k === 'r' && game.live && !e.repeat) {
    recenter();
    return;
  }
  const space = k === ' ' || k === 'enter';
  if (
    space &&
    document.activeElement?.tagName === 'BUTTON' &&
    document.activeElement.matches(':focus-visible')
  )
    return;
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 's', 'd', 'w'].includes(k)) {
    e.preventDefault();
    if (game.playable && !game.live) {
      if (e.repeat && !keys.has(k)) return;
      // Arrow input returns control to the puzzle after a keyboard user
      // visits Hint, Pause or Settings. Tab still lets them choose buttons.
      if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
      if (!keys.has(k)) {
        const dir = axis(new Set([k]));
        game.move(dir.x * 0.039, dir.y * 0.039);
      }
      keys.add(k);
    }
  } else if (space) {
    e.preventDefault();
    if (e.repeat) return;
    if (game.phase === 'home') play();
    else if (game.phase === 'arrived') next();
    else if (game.look) game.toggleInspect();
    else game.act();
  } else if (!e.repeat && k === 'h' && game.phase === 'align') hint();
  else if (!e.repeat && k === 'v') game.toggleInspect();
  else if (!e.repeat && k === 'm') $('music').click();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.target.closest('button') || e.target === canvas) document.activeElement?.blur?.();
  },
  true
);
document.addEventListener('click', (e) => {
  if (e.detail > 0 && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
});
canvas.addEventListener('pointerdown', (e) => {
  if (game.phase === 'greet' && !game.live && !busy && e.isPrimary && e.button === 0) {
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, travel: 0, hello: true };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (busy || e.button !== 0 || !e.isPrimary) return;
  // A single contact anywhere on the sky can operate the whole route.
  // Act on press so a release over the next choice cannot select it.
  if (game.scanning) {
    if (game.playable) game.act();
    else if (game.phase === 'arrived' && !game.last && !game.paused) next();
    return;
  }
  if (!game.playable || game.live) return;
  const grip = catchHalf(
    game,
    world.joints(),
    e.clientX,
    e.clientY,
    Math.max(27, Math.min(62, Math.min(world.width, world.height) * 0.051))
  );
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, travel: 0, match: game.match, grip };
  ui.steering = true;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointerleave', () => game.lookAround(0, 0));
canvas.addEventListener('pointermove', (e) => {
  if ((game.phase === 'home' || game.phase === 'cross') && e.isPrimary) {
    game.lookAround((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    return;
  }
  if (game.phase === 'greet' && e.isPrimary) {
    game.glance((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    if (drag?.hello) drag.travel = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    return;
  }
  if (drag && e.pointerId === drag.id) {
    const size = Math.max(135, Math.min(innerWidth * 0.32, innerHeight * 0.44, 414));
    dragView(game, drag, e.clientX, e.clientY, size);
  }
});
canvas.addEventListener('lostpointercapture', release);
canvas.addEventListener('pointerup', (e) => {
  // A deliberate tap on the assembled brass ring works as a button.
  // Releasing a drag or tapping a still-open seam can never launch a train.
  if (drag?.hello && drag.id === e.pointerId && drag.travel < 9) game.salute();
  if (
    drag &&
    !drag.hello &&
    drag.id === e.pointerId &&
    drag.travel < 5 &&
    game.playable &&
    (!game.found || drag.grip)
  ) {
    if (drag.grip?.target === game.leg.bonus) game.huntStar(true);
    game.guided = true;
    ui.updateStar();
    ui.state = '';
  }
  if (
    drag &&
    drag.id === e.pointerId &&
    drag.travel < 9 &&
    game.playable &&
    game.found &&
    game.match === drag.match
  ) {
    const [a, b] = world.joints()[game.match];
    if (
      Math.hypot(e.clientX - (a[0] + b[0]) / 2, e.clientY - (a[1] + b[1]) / 2) <
      Math.max(31, world.height * 0.048)
    )
      game.act();
  }
  release();
});
function axis(set) {
  return {
    x: Number(set.has('arrowright') || set.has('d')) - Number(set.has('arrowleft') || set.has('a')),
    y: Number(set.has('arrowup') || set.has('w')) - Number(set.has('arrowdown') || set.has('s')),
  };
}
let note = false,
  pausedFrame = null;
function render(now) {
  const raw = Math.max(0, (now - then) / 1000);
  then = now;
  const dt = Math.min(0.082, raw);
  if (keys.size && game.playable) {
    const m = axis(keys);
    game.move(m.x * dt * 0.884, m.y * dt * 0.884);
  }
  ui.steering = !!drag || following !== null || keys.size > 0;
  if (!busy && !desk.sheet.open) game.step(dt, now);
  if (!desk.sheet.open) {
    illusion.tick(dt);
    framer.tick(dt);
  }
  music.movement(game, busy || desk.sheet.open || document.hidden || illusion.active);
  const stillPhoto = framer.active && !rec.active && !game.live;
  const frozen = game.paused && !illusion.active && !framer.active && !rec.active && !game.live;
  const flags = stillPhoto
    ? world.photo
    : frozen
      ? [
          world.width,
          world.height,
          game.gala,
          game.phase,
          game.index,
          game.status,
          game.options.reduced,
        ].join('/')
      : null;
  if (flags === null || pausedFrame !== flags) {
    if (ready && !game.paused && !game.unavailable && !busy) world.budget(raw);
    world.frame(game, dt);
    ui.paint(now);
    if (
      queuedTake &&
      game.live &&
      game.lastPoseMs !== null &&
      !game.lesson &&
      !game.unavailable &&
      !busy &&
      !document.hidden &&
      !desk.sheet.open
    ) {
      const { sound } = queuedTake;
      queuedTake = null;
      ui.record(rec.start(canvas, snapshot(), sound ? music : null));
    }
    capture();
  }
  pausedFrame = flags;
  if (!ready && game.clock > 0.43) {
    $('loading').hidden = true;
    ready = true;
  }
  if (game.last && game.phase === 'cross' && game.time > game.times.cross * 0.425 && !note) {
    note = true;
    music.fx('whale');
  }
  if (game.phase === 'align') note = false;
  requestAnimationFrame(render);
}
game.home();
requestAnimationFrame(render);
