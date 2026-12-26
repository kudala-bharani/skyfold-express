import { logo, round, icon, iris } from './ink.js';
import { localApp } from './live.js';
import { ENGINE_LENGTH, inspectGauge, updateGauge } from './gauge.js';
import { MIN_REACH } from './reach.js';
import { coach, paintCoach } from './coach.js';
import { DWELL } from './journey.js';
import { stations, clamp } from './geometry.js';

const small = (n) => String(n).padStart(2, '0');
const select = (id) => document.getElementById(id);
export const tell = (el, t) => {
  if (el.textContent !== t) el.textContent = t;
};
export const show = (el, on) => {
  if (el.hidden === !!on) el.hidden = !on;
};
const active = (el, on) => el.classList.toggle('active', on);
const switchIcon = (el, name) => {
  if (el.dataset.art !== name) {
    el.innerHTML = icon(name);
    el.dataset.art = name;
  }
};
const action = (id, label, glyph, cls = '') =>
  '<button id="' + id + '" class="ticket ' + cls + '">' + icon(glyph) + '<span>' + label + '</span></button>';
const secondary = (id, label, glyph, cls = '') =>
  '<button id="' + id + '" class="tiny ' + cls + '">' + icon(glyph) + '<span>' + label + '</span></button>';

function joinPart(dir, star) {
  const path = star ? 'M0 -22L-6.5 -7.5 -22 -6 -10 5 -13.5 21 0 12.5' : 'M0 -18A18 18 0 1 0 0 18';
  return `<svg class="piece ${dir > 0 ? 'east' : 'west'}" viewBox="-32 -32 64 64" aria-hidden="true" fill="none">
    <g transform="scale(${dir},1)" stroke-linecap="round" stroke-linejoin="round">
      <path d="${path}" stroke="#153344" stroke-width="${star ? 8 : 13}"/>
      <path d="${path}" stroke="#fff0b7" stroke-width="${star ? 4 : 7}"/>
      <path d="${path}${star ? 'Z' : ''}" fill="${star ? '#ffbc36' : 'none'}" stroke="currentColor" stroke-width="${star ? 1 : 4}"/>
      ${star ? '<path d="M0 -18 -5 -6 -17 -5 0 0Z" fill="#fff4ac"/>' : '<path d="M-18 -5 -13 0 -18 5 -23 0Z" stroke="#163849" stroke-width="2" fill="#fffbdc"/>'}
    </g></svg>`;
}
function pair(star = false) {
  const el = document.createElement('div');
  el.className = 'pair' + (star ? ' bonus' : '');
  el.innerHTML =
    '<i class="dash"></i>' +
    joinPart(1, star) +
    joinPart(-1, star) +
    '<div class="valid">' +
    icon(star ? 'star' : 'tick') +
    '</div>';
  return el;
}
function locate(el, x, y) {
  el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
}
function updatePair(el, a, b, locked, focus) {
  const [line, left, right, check] = el.children;
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.hypot(dx, dy);
  locate(left, ...a);
  locate(right, ...b);
  locate(check, a[0] + dx / 2, a[1] + dy / 2);
  line.style.transform =
    'translate(' + a[0].toFixed(1) + 'px,' + a[1].toFixed(1) + 'px) rotate(' + Math.atan2(dy, dx) + 'rad)';
  line.style.width = d.toFixed(1) + 'px';
  line.hidden = d < 24;
  el.classList.toggle('matched', locked);
  el.classList.toggle('chosen', focus);
}
const arrowWords = [
  'right',
  'up and right',
  'up',
  'up and left',
  'left',
  'down and left',
  'down',
  'down and right',
];
// Keep direction words stable near a sector boundary. The needle still
// points at the exact unrounded angle on every frame.
export function direction(dx, dy, previous) {
  const angle = (Math.atan2(dy, dx) * 4) / Math.PI;
  const prior = arrowWords.indexOf(previous);
  if (prior >= 0 && Math.abs(((angle - prior + 20) % 8) - 4) < 0.66) return previous;
  return arrowWords[(8 + Math.round(angle)) % 8];
}
export function stopText(g) {
  const count = g.awaiting;
  const prefix = 'STOP ' + small(g.index + 1);
  return g.phase === 'align' && g.leg.cuts.length > 1 && count > 0
    ? prefix + '  ·  ' + count + (count === 1 ? ' GAP LEFT' : ' GAPS LEFT')
    : prefix + '   /   ' + small(stations.length);
}

export class Panels {
  constructor(game, world) {
    this.game = game;
    this.world = world;
    this.nodes = {};
    const cameraLabel = localApp() ? 'Play with camera' : 'Camera setup';
    select('interface').innerHTML = `
      <div id="curtain"></div>
      <div id="title">
        <div class="crest">${logo()}</div>
        <div class="launch">
          ${action('play', 'Play now', 'play', 'gold play')}
          <button id="sensor" class="ticket sea" aria-labelledby="sensor-name" aria-describedby="sensor-how">${icon('camera')}
           <span><strong id="sensor-name">${cameraLabel}</strong><small id="sensor-how">Lean and blink · SmartSpectra</small></span>
          </button>
          <div class="foot">${secondary('how', 'How to play', 'booklet')}${secondary('meet', 'Meet Pip', 'letter')}${secondary('itinerary', 'My route', 'map')}</div>
        </div>
      </div>
      <div id="ingame" hidden>
        <section id="cabin" hidden>
          ${secondary('greetExit', 'Title screen', 'left')}
          <div id="greeting">
            <span id="fit-arrow" hidden aria-hidden="true">${icon('arrow')}</span>
            <div>
              <p class="kicker" id="pip-caption">Pip • your conductor</p>
              <h2 id="pip-words">Move to look around</h2>
              <p id="fit-hint" hidden>Only as far as feels comfortable</p>
              <div id="fit-line" hidden aria-hidden="true"><span id="fit-fill"></span></div>
            </div>
            ${secondary('wave', 'Say hello', 'pointer')}
            ${action('board', 'Play now', 'arrow', 'gold')}
          </div>
        </section>
        <canvas id="gauge" hidden aria-hidden="true"></canvas>
        <div id="joint-layer" aria-hidden="true"></div>
        <div class="stop-label" id="stop-label">
          <span id="sigil"></span>
          <div><p class="stop-number" id="stop-number"></p><h2 id="stop-name"></h2></div>
        </div>
        <button id="star-box" title="Help me find the hidden star">${icon('star')}<span id="star-total">0 / 6</span><span id="star-pick">Find star</span></button>
        <div id="live-strip" hidden>
          <div class="scope"><i id="head-dot"></i></div>
          <div><b id="live-state">SmartSpectra</b><span id="blink-count">0 blinks</span></div>
          <span id="blink-eye">${icon('eye')}</span>
          ${round('center', 'Recenter head position', 'focus')}
          ${round('record', 'Record a crossing', 'record')}
          ${round('camoff', 'Stop camera', 'stop')}
        </div>
        <div id="align-hud">
          ${coach}
          <div id="tools">
            ${secondary('hint', 'Hint', 'light')}${secondary('side', 'Side view', 'flip')}
          </div>
          <div id="prompt-wrap">
            <button id="prompt">
              <span id="prompt-medal">${icon('arrow')}</span>
              <span class="prompt-words"><strong id="prompt-head"></strong><span id="prompt-sub"></span></span>
              <span id="key-cap" aria-hidden="true">␣</span>
              <span id="dwell"></span>
            </button>
          </div>
          <div id="compass" role="group" aria-label="View guide" hidden>
            <button id="compass-tap" title="Tap the gold circle or drag the dot" aria-label="Aim at the suggested spot"></button>
            <div id="map-cross"></div>
            <span id="goal-dot"></span>
            <span id="aim-dot"></span>
          </div>
          <button id="holdFix" class="tiny" hidden>${icon('clock')} No blink? Use Hold to join</button>
        </div>
        <div id="view-caption" hidden><span id="magic"></span><strong id="proof"></strong></div>
        <button id="foldReview" class="tiny" hidden>${icon('flip')}<span>See the trick</span></button>
        <div id="arrival" hidden>
          <button id="seal" aria-label="View your postcard"></button>
          <div class="arrival-text"><p id="tag"></p><h2 id="news"></h2><p id="letter"></p><p id="lean-tip" hidden></p></div>
          <div class="join-actions">
            ${action('next', 'Next stop', 'arrow', 'gold')}
            <div class="foot">${secondary('postcard', 'Postcard', 'card')}${secondary('repeat', 'Replay', 'redo')}</div>
          </div>
        </div>
        <div id="tracking" hidden>
          <div class="tracker-content"><span id="tracker-icon">${icon('focus')}</span>
            <div><h2 id="track-state"></h2><p id="track-message"></p></div>
            ${secondary('fallback', 'Switch to manual', 'key')}
          </div>
        </div>
      </div>
      <div class="top-commands">
        ${round('savedClip', 'Review recording', 'save', 'clip')}
        ${round('music', 'Mute sound', 'sound')}
        ${round('options', 'Settings', 'settings')}
        ${round('pause', 'Pause', 'pause')}
      </div>
      <div id="notice" hidden></div>
      <div id="speak" class="sr" aria-live="polite" aria-atomic="true"></div>
      ${iris()}
      <dialog id="sheet" aria-labelledby="sheet-title"></dialog>`;
    for (const el of document.querySelectorAll('#interface [id]')) this.nodes[el.id] = el;
    for (const [el, name] of [
      [this.nodes.hint, 'Hint'],
      [this.nodes.side, 'Side view'],
    ]) {
      el.setAttribute('aria-label', name);
      el.title = name;
    }
    this.nodes.savedClip.hidden = true;
    this.nodes.pause.hidden = true;
    this.noticeTimer = 0;
    this.flashTimer = 0;
    this.pairs = [];
    this.subheadline = '';
    this.state = '';
    this.recording = false;
  }
  alert(text, time = 2750) {
    const el = this.nodes.notice;
    clearTimeout(this.noticeTimer);
    tell(el, text);
    el.hidden = false;
    this.announce(text);
    this.noticeTimer = setTimeout(() => {
      el.hidden = true;
    }, time);
  }
  announce(t) {
    tell(this.nodes.speak, t);
  }
  music(on) {
    const el = this.nodes.music;
    switchIcon(el, on ? 'sound' : 'mute');
    el.title = on ? 'Mute sound' : 'Enable sound';
    el.setAttribute('aria-label', el.title);
  }
  prepare() {
    const n = this.nodes,
      g = this.game,
      l = g.leg;
    const home = g.phase === 'home';
    show(n.title, home);
    show(n.ingame, !home);
    show(n.pause, !home);
    show(n.options, home);
    document.body.classList.toggle('playing', !home);
    document.body.classList.toggle('live', g.live);
    n.notice.hidden = true;
    if (home) {
      this.announce('Skyfold Express');
      return;
    }
    if (g.phase === 'greet') {
      this.announce('Meet Pip, your conductor.');
      return;
    }
    this.announce(
      l.name +
        '. ' +
        (g.scanning
          ? 'Wait for the check, then select.'
          : g.sideways
            ? 'Move left or right to join the rings.'
            : 'Line up the rings.')
    );
    this.pairs = l.cuts.map(() => pair()).concat(pair(true));
    n['joint-layer'].replaceChildren(...this.pairs);
    n.sigil.innerHTML = icon(l.sigil);
    tell(n['stop-name'], l.name);
    tell(n['stop-number'], stopText(g));
    this.updateStar();
    this.state = '';
  }
  updateStar() {
    const g = this.game,
      n = this.nodes;
    tell(n['star-total'], g.collected + ' / ' + stations.length);
    active(n['star-box'], !!g.stars[g.index]);
    const mayHunt = !g.scanning && g.phase === 'align' && !g.wonStar;
    const banked = !!g.stars[g.index];
    const retry = g.phase === 'arrived' && !banked;
    n['star-box'].disabled = !(mayHunt || retry);
    n['star-box'].title = mayHunt
      ? g.hunt
        ? 'Return to the track'
        : banked
          ? 'Already collected. Follow the star again for fun.'
          : 'Help me find the hidden star'
      : retry
        ? 'Replay this stop with directions to the hidden star'
        : 'Stars collected';
    show(n['star-pick'], mayHunt || retry);
    tell(
      n['star-pick'],
      retry ? 'Replay for star' : g.hunt ? 'Find rail' : banked ? 'Catch again' : 'Find star'
    );
  }
  phase() {
    const g = this.game,
      n = this.nodes;
    this.state = '';
    if (g.phase === 'home' || g.phase === 'greet' || (g.phase === 'align' && g.leg !== this.leg)) {
      this.prepare();
      this.leg = g.phase === 'home' ? null : g.leg;
    }
    const arriving = g.phase === 'arrived',
      playing = g.phase === 'align';
    show(n.cabin, g.phase === 'greet');
    show(n.pause, g.phase !== 'home' && g.phase !== 'greet');
    document.body.classList.toggle('greeting', g.phase === 'greet');
    show(n['align-hud'], playing);
    show(n['joint-layer'], playing);
    show(n.arrival, arriving);
    if (arriving || playing) {
      this.updateStar();
      tell(n['stop-number'], stopText(g));
      this.direction = null;
    }
    show(n.foldReview, arriving);
    show(n['stop-label'], arriving || playing);
    show(n['star-box'], arriving || (playing && g.bonusKnown));
    show(n['view-caption'], g.phase === 'fold');
    if (arriving) {
      const scored = g.wonStar;
      n.arrival.classList.toggle('new-train', g.unlocked);
      n.seal.innerHTML = icon(g.leg.sigil);
      n.seal.className = scored ? 'won' : '';
      tell(
        n.tag,
        g.unlocked
          ? 'SIX STARS  •  NIGHT MAIL UNLOCKED'
          : g.last
            ? 'NORTHLIGHT BEACON   •   ' + g.collected + ' OF 6 STARS'
            : g.leg.name + (scored ? '   •   STAR COLLECTED' : '   •   STAMPED')
      );
      tell(n.news, g.leg.title);
      tell(n.letter, g.leg.note);
      this.announce(n.news.textContent.replace(/\.$/, '') + '. ' + n.letter.textContent);
      const title = g.last ? 'My route' : 'Next stop';
      n.next.innerHTML = icon(g.last ? 'map' : 'arrow') + '<span>' + title + '</span>';
    }
  }
  sensor(state, message) {
    const n = this.nodes;
    document.body.classList.toggle('live', this.game.live);
    show(n['live-strip'], this.game.live);
    tell(
      n['track-state'],
      { starting: 'Starting the camera', calibrating: 'Find your center', lost: 'Tracking paused' }[state] ||
        'Camera off'
    );
    tell(
      n['track-message'],
      state === 'starting' ? 'Allow camera access for the local game if your computer asks.' : message
    );
    tell(n['live-state'], state === 'ready' ? 'Presage live' : state === 'lost' ? 'Paused' : 'Presage');
    if (message) this.announce(message);
  }
  record(on, queued = false) {
    const el = this.nodes.record;
    this.recording = on;
    this.queued = queued;
    this.started = performance.now();
    switchIcon(this.nodes.camoff, on ? 'camoff' : 'stop');
    active(el, on);
    el.classList.toggle('queued', queued);
    switchIcon(el, on ? 'stop' : queued ? 'close' : 'record');
    el.title = on ? 'Stop recording' : queued ? 'Cancel queued recording' : 'Record a crossing';
    el.setAttribute('aria-label', el.title);
  }
  updatePosition(g, ms) {
    const n = this.nodes,
      c = g.control;
    const usable = !g.unavailable;
    n['head-dot'].style.transform = 'translate(' + c.x * 13 + 'px,' + -c.y * 13 + 'px)';
    n['head-dot'].hidden = !usable;
    tell(
      n['blink-count'],
      usable && g.playable && !g.found && ms < g.offTargetUntil
        ? 'Blink · no match'
        : g.blinks + ' blink' + (g.blinks === 1 ? '' : 's')
    );
    const b = ms - g.lastBlink < 240;
    active(n['blink-eye'], b);
    switchIcon(n['blink-eye'], b ? 'shut' : 'eye');
    const elapsed = Math.min(90, Math.floor(Math.max(0, ms - this.started) / 1000));
    if (usable && !this.queued) {
      tell(
        n['live-state'],
        this.recording ? 'REC  ' + Math.floor(elapsed / 60) + ':' + small(elapsed % 60) : 'Presage live'
      );
    } else if (this.queued && !g.stalled && g.status !== 'lost') tell(n['live-state'], 'REC pending');
    n['live-state'].classList.toggle('timing', this.recording && usable);
    n.center.disabled = !usable;
    show(n.record, n.savedClip.hidden);
    n.record.disabled = (!usable || !!g.lesson) && !this.recording && !this.queued;
  }
  updatePrompt() {
    const n = this.nodes,
      g = this.game,
      live = g.live;
    if (this.lastScan !== g.scanning) {
      this.lastScan = g.scanning;
      this.updateStar();
    }
    show(n['star-box'], g.bonusKnown);
    const target = g.hunt || g.isStar ? g.leg.bonus : g.target,
      near = g.found
        ? g.match
        : g.scanning && g.scan
          ? g.scan.id
          : g.hunt
            ? g.leg.cuts.length
            : g.targetIndex;
    const view = g.view;
    const dx = target.x - view.x,
      dy = g.sideways ? 0 : target.y - view.y;
    const way = direction(dx, dy, this.direction);
    this.direction = way;
    const ready = g.found,
      star = g.isStar,
      help = g.assisted;
    const label = live ? 'Lean' : matchMedia('(pointer:coarse)').matches ? 'Swipe' : 'Drag';
    const flat = g.sideways;
    const free = g.usingHold && !g.needsMotion;
    const ref = free ? 'Hold' : live ? 'Blink' : matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click';
    const left = g.awaiting;
    const peek = g.look;
    const med = n['prompt-medal'];
    const hint = live
      ? 'Move your head a little at a time'
      : matchMedia('(pointer:coarse)').matches
        ? 'Drag anywhere on the sky'
        : 'Or hold the arrow keys';
    const keycap = ready && !g.scanning && !live && !free && !peek && !matchMedia('(pointer:coarse)').matches;
    let main, sub, symbol;
    if (peek) {
      main = 'Return to your view';
      sub = 'Each long mark is one train length';
      symbol = 'flip';
    } else if (g.scanning) {
      if (ready) {
        const verb = live ? 'Blink' : matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Press';
        main = verb + (star ? ' to catch the star' : ' to join the rails');
        sub = (live ? 'Or press Space' : 'Space or tap the sky') + ' · ' + g.options.scan + ' seconds';
        symbol = live ? 'shut' : star ? 'star' : 'tick';
      } else {
        main = near === g.leg.cuts.length ? 'Next up · Star' : 'Next up · Rail';
        sub = live ? 'Blink when this turns green' : 'Space or tap when this turns green';
        symbol = 'clock';
      }
    } else if (g.hunt && !star) {
      main = label + ' ' + way;
      sub = 'Bring the star halves together';
      symbol = 'arrow';
    } else if (ready) {
      main = ref + (star ? ' to catch the star' : ' to join the rails');
      sub = free
        ? 'Stay in place for a moment'
        : live
          ? 'A natural blink is enough'
          : keycap
            ? 'Or press the space bar'
            : star
              ? g.stars[g.index]
                ? 'Already on your pass'
                : 'Bonus • one per stop'
              : left > 1
                ? 'Join this part of the track'
                : 'Set the train in motion';
      symbol = free ? 'clock' : live ? 'shut' : star ? 'star' : 'tick';
    } else if (help) {
      main = label + ' ' + way;
      sub = g.guided
        ? live
          ? 'Lean the white dot into the gold ring'
          : 'Drag the dot or tap the gold ring'
        : flat
          ? live
            ? 'Bring the two gold halves together'
            : matchMedia('(pointer:coarse)').matches
              ? 'Slide the two gold halves together'
              : 'Match the gold halves or hold ' + (dx < 0 ? '←' : '→')
          : g.leg.index === 1
            ? 'Match the height of both rails'
            : hint;
      symbol = 'arrow';
    } else {
      main = left > 1 ? 'Close ' + left + ' gaps in any order' : flat ? 'Line up the rings' : 'Make one ring';
      sub = live
        ? 'Lean left, right, up or down'
        : matchMedia('(pointer:coarse)').matches
          ? 'Drag the gold halves together'
          : 'Drag or hold the arrow keys';
      symbol = live ? 'focus' : 'pointer';
    }
    if (g.latched > 0 && g.lastAction.endsWith('caught star') && !ready && !peek) {
      main = 'Star collected';
      sub = g.scanning ? 'The rails are next' : 'Now line up the rails';
      symbol = 'star';
    }
    show(n.hint, !g.scanning);
    show(n.holdFix, !g.scanning && live && !free && ready && !peek && g.hover >= 3.5);
    const state = [main, sub, symbol, g.found, g.live, help, g.guided, g.look].join('/');
    if (this.state !== state) {
      this.state = state;
      tell(n['prompt-head'], main);
      tell(n['prompt-sub'], sub);
      show(n['key-cap'], keycap);
      show(n.dwell, (g.scanning || free) && ready && !peek);
      switchIcon(med, symbol);
      active(n.prompt, ready && !peek && (!g.hunt || star));
      active(n.hint, g.guided);
      n['joint-layer'].classList.toggle('seeking-star', g.hunt);
      n['joint-layer'].classList.toggle('following', g.guided || g.found || (help && !flat));
      n.hint.disabled = peek || ready;
      n['star-box'].disabled = peek || g.wonStar || g.scanning;
      tell(n.side.lastElementChild, peek ? 'Front view' : 'Side view');
      n.side.title = n.side.lastElementChild.textContent;
      n.side.setAttribute('aria-label', n.side.title);
      show(n.compass, !g.scanning && help && (!flat || g.guided || g.hunt) && !peek);
      n['compass-tap'].hidden = live;
      n['compass-tap'].disabled = live || ready;
      n['joint-layer'].hidden = peek;
      active(n.side, peek);
      this.announce(main + '. ' + sub);
      n.prompt.style.pointerEvents = ready || peek ? 'auto' : 'none';
      n.prompt.setAttribute('aria-disabled', String(!ready && !peek));
      n.prompt.tabIndex = ready || peek ? 0 : -1;
    }
    const deg = -Math.atan2(dy, dx);
    med.style.transform = symbol === 'arrow' ? 'rotate(' + deg + 'rad)' : 'none';
    if (ready && g.scanning) n.dwell.style.transform = 'scaleX(' + g.scan.left + ')';
    else if (ready && free) n.dwell.style.transform = 'scaleX(' + clamp(g.hover / DWELL) + ')';
    if (!n.compass.hidden) {
      n['goal-dot'].style.transform =
        'translate(' + target.x * 29 + 'px,' + (flat ? 0 : -target.y * 29) + 'px)';
      n['aim-dot'].style.transform = 'translate(' + view.x * 29 + 'px,' + (flat ? 0 : -view.y * 29) + 'px)';
    }
    if (peek) n.coach.hidden = true;
    else {
      const list = this.world.joints();
      paintCoach(n, g, list[near], this.steering, this.world.width, this.world.height);
      for (let i = 0; i < list.length; i++) {
        const el = this.pairs[i],
          c = g.leg.cuts[i] || g.leg.bonus;
        show(el, c.open === 1 && (c !== g.leg.bonus || g.bonusKnown));
        if (!el.hidden) updatePair(el, ...list[i], i === g.match, i === near);
      }
    }
  }
  paint(ms) {
    const g = this.game,
      n = this.nodes;
    show(n['live-strip'], g.live);
    show(n.foldReview, g.phase === 'arrived' && !this.world.replay);
    if (g.phase === 'home') {
      tell(
        n.play.lastElementChild,
        g.scanning ? 'Play one switch' : g.options.horizontal && g.usingHold ? 'Play sideways' : 'Play now'
      );
      tell(
        n['sensor-how'],
        g.scanning
          ? 'Blink to choose · SmartSpectra'
          : g.options.dwell
            ? 'Lean and hold · SmartSpectra'
            : 'Lean and blink · SmartSpectra'
      );
      return;
    }
    this.gauge = inspectGauge(g, this.world);
    updateGauge(n.gauge, this.gauge, this.world.width, this.world.height);
    if (g.live && g.stalled) {
      tell(n['track-state'], 'Waiting for a fresh reading');
      tell(n['track-message'], 'The train will wait. Keep your face in view.');
      tell(n['live-state'], 'Paused');
    }
    show(n.tracking, g.unavailable);
    if (g.live) this.updatePosition(g, ms);
    if (g.phase === 'greet') {
      show(n.greeting, !g.unavailable);
      show(n.wave, !g.live);
      const a = g.lesson;
      n.greeting.classList.toggle('measuring', !!a);
      for (const key of ['fit-arrow', 'fit-hint', 'fit-line']) show(n[key], !!a);
      if (a) {
        tell(n['pip-caption'], 'Fit my reach   •   ' + (a.i + 1) + ' of ' + a.count);
        n['fit-arrow'].firstElementChild.style.transform = 'rotate(' + a.step.angle + 'deg)';
        n['fit-fill'].style.transform = 'scaleX(' + a.progress + ')';
        n['fit-arrow'].classList.toggle('seen', a.best >= MIN_REACH);
      } else {
        tell(
          n['pip-caption'],
          g.profile
            ? g.profile.weakX
              ? 'Pip   •   Try higher sensitivity'
              : g.profile.sideways
                ? 'Pip   •   Sideways only'
                : 'Pip   •   Reach fitted'
            : 'Pip   •   Your conductor'
        );
      }
      const message = a
        ? a.prompt
        : g.profile && g.time < 1.58
          ? 'Return to center'
          : g.waving
            ? g.saluteMethod === 'Blink'
              ? 'Pip blinked back!'
              : 'Hello, traveler!'
            : g.live
              ? g.scanning
                ? 'Blink when the prompt turns green'
                : g.options.dwell
                  ? 'Lean and Pip will follow'
                  : 'Lean to look. Blink to wave.'
              : matchMedia('(pointer:coarse)').matches
                ? 'Drag to look around'
                : 'Move your pointer or use arrows';
      tell(n['pip-words'], message);
      if (this.lastPip !== message) {
        this.lastPip = message;
        this.announce(message + (a ? '. Move only as far as feels comfortable.' : ''));
      }
      tell(
        n.board.lastElementChild,
        a
          ? 'Skip setup'
          : g.live
            ? 'Board now  ·  ' + Math.ceil(g.boardingIn)
            : g.completed
              ? 'Continue'
              : 'Play now'
      );
      return;
    }
    if (g.phase === 'align') {
      show(n['align-hud'], !g.unavailable);
      show(n['joint-layer'], !g.unavailable && !g.look);
      if (!g.unavailable) this.updatePrompt();
    }
    if (g.phase === 'fold') {
      const f = g.folding;
      const t = f.p;
      tell(
        n.magic,
        f.method === 'Blink' ? 'BLINK DETECTED' : f.method === 'Dwell' ? 'HOLD DETECTED' : 'ALIGNED'
      );
      tell(
        n.proof,
        t > 0.808
          ? g.live && f.last && g.motion
            ? 'Lean to see the train'
            : 'Rails joined'
          : g.motion && t > 0.28
            ? 'Gap  ·  ' + (f.gap / ENGINE_LENGTH).toFixed(1) + ' train lengths'
            : 'One line of sight'
      );
    }
    if (g.phase === 'arrived') {
      const live = g.autoNext;
      if (!g.last)
        tell(n.next.lastElementChild, live ? 'Next stop  ·  ' + Math.ceil(g.dtToNext) : 'Next stop');
      show(n['lean-tip'], live || (g.scanning && !g.last));
      if (g.scanning && !live && !g.last) tell(n['lean-tip'], 'Space or tap the sky for the next stop.');
      if (live)
        tell(
          n['lean-tip'],
          g.scanning
            ? 'The next stop opens automatically.'
            : g.leaveArmed
              ? 'Lean left to replay or right to go.'
              : 'Center first to choose with a lean.'
        );
      for (const [btn, dir] of [
        [n.foldReview, -1],
        [n.next, 1],
      ]) {
        if (live && g.leaveWay === dir)
          btn.style.setProperty('--lean', Math.round(g.leaveProgress * 100) + '%');
        else btn.style.removeProperty('--lean');
      }
      tell(n.foldReview.lastElementChild, live && g.leaveArmed ? 'Lean left · Replay' : 'See the trick');
    }
  }
}
