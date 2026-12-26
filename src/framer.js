import { clamp, damp } from './geometry.js';
import { icon } from './ink.js';
import { composePhoto, photoRange } from './darkroom.js';
import { postcardRatio } from './postcard.js';

// The viewfinder works entirely on the train diorama. It has no MediaStream,
// camera start method, key input, storage or file-writing capability.
export class Framer {
  constructor({ game, world, ui, music, release, desk }) {
    Object.assign(this, { game, world, ui, music, release, desk });
    const pane = (this.pane = document.createElement('section'));
    pane.id = 'finder';
    pane.hidden = true;
    pane.setAttribute('aria-label', 'Frame the illustrated postcard');
    pane.innerHTML = `
      <div id="photo-mat" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div id="glass" aria-hidden="true"></div>
      <div id="camera-heading">
        <button class="tiny" id="stop-frame">${icon('left')} Back</button>
        <div class="shot-title"><span class="kicker">Postcard</span><h2 id="print-location"></h2></div>
      </div>
      <div class="shot-tools">
        <p id="framing-help" aria-live="polite"></p>
        <div class="shot-controls">
          <label><span>${icon('clock')} Moment</span><input id="moment" aria-label="Moment of the ride" type="range" step=".01"></label>
          <label><span>${icon('focus')} Zoom</span><input id="zoom" aria-label="Zoom" type="range" min="0" max="100" step="1" value="0"></label>
          <div class="shot-actions">
            <button class="tiny" id="reset-frame" aria-label="Restore the suggested view" title="Restore the suggested view">${icon('redo')}</button>
            <button class="ticket gold" id="use-frame">${icon('tick')} Use view</button>
          </div>
        </div>
      </div>`;
    document.getElementById('ingame').appendChild(pane);
    const get = (id) => pane.querySelector('#' + id);
    this.help = get('framing-help');
    this.moment = get('moment');
    this.zoom = get('zoom');
    this.mat = get('photo-mat');
    this.caption = get('print-location');
    this.pick = get('use-frame');
    get('stop-frame').onclick = () => this.finish(false);
    get('reset-frame').onclick = () => this.reset();
    this.pick.onclick = () => this.finish(true);
    this.moment.oninput = this.zoom.oninput = () => this.describe();
    const glass = get('glass');
    glass.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      document.activeElement?.blur?.();
      glass.setPointerCapture(e.pointerId);
      this.start = { pointer: e.pointerId, x: e.clientX, y: e.clientY, a: this.dx, b: this.dy };
    };
    glass.onpointermove = (e) => {
      if (this.start?.pointer !== e.pointerId) return;
      const { x, y, a, b } = this.start;
      const size = Math.max(90, Math.min(innerWidth, innerHeight) * 0.34);
      this.dx = clamp(a + (e.clientX - x) / size, -1, 1);
      this.dy = clamp(b + (y - e.clientY) / size, -1, 1);
    };
    glass.onlostpointercapture = () => {
      this.start = null;
    };
    glass.onwheel = (e) => {
      if (!Number.isFinite(e.deltaY) || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.magnify(-Math.sign(e.deltaY) * 3);
    };
  }
  get active() {
    return !this.pane.hidden;
  }
  magnify(by) {
    this.zoom.value = clamp(Number(this.zoom.value) + by, 0, 100);
    this.describe();
  }
  describe() {
    const t = Number(this.moment.value);
    const when =
      Math.abs(t) < 0.02
        ? 'Arrival'
        : Math.abs(t).toFixed(1) + ' s ' + (t < 0 ? 'before' : 'after') + ' arrival';
    this.moment.setAttribute('aria-valuetext', when);
    this.zoom.setAttribute('aria-valuetext', this.zoom.value + ' percent');
  }
  reset() {
    this.dx = this.dy = this.x = this.y = 0;
    this.moment.value = this.range.hero;
    this.zoom.value = 0;
    this.describe();
  }
  open() {
    if (this.game.phase !== 'arrived' || this.active || this.world.replay || this.desk.sheet.open) return;
    this.release();
    this.pane.hidden = false;
    this.range = photoRange(this.game);
    this.moment.min = this.range.min;
    this.moment.max = this.range.max;
    this.caption.textContent = this.game.leg.name;
    this.game.pause(true);
    this.world.steam.reset();
    this.base = this.world.t - this.game.time * (this.game.motion ? 1 : 0.12);
    this.lastBounds = null;
    this.exposure = null;
    this.buffer = 0.85;
    this.start = null;
    this.reset();
    this.tick(0);
    document.body.classList.add('framing');
    this.moment.focus({ preventScroll: true });
    this.ui.announce('Frame a postcard. Choose a moment or move the viewpoint. Escape goes back.');
  }
  bounds() {
    const { width: w, height: h } = this.world;
    const key = w + '/' + h;
    if (key === this.lastBounds) return;
    this.lastBounds = key;
    const ratio = postcardRatio(this.game.index, w / h);
    const x = Math.max(0, (w - h * ratio) / 2);
    const y = Math.max(0, (h - w / ratio) / 2);
    this.mat.style.inset = y + 'px ' + x + 'px';
  }
  key(e) {
    if (!this.active || e.metaKey || e.altKey || e.ctrlKey) return;
    const k = e.key.toLowerCase(),
      element = document.activeElement;
    if (k === 'escape') {
      e.preventDefault();
      this.finish(false);
      return;
    }
    if (k === 'm' && !e.repeat) {
      this.music.toggle();
      this.ui.music(this.music.enabled);
      return;
    }
    if (element?.type === 'range' && (k.startsWith('arrow') || k === 'home' || k === 'end')) return;
    if ((k === ' ' || k === 'enter') && element?.tagName === 'BUTTON') return;
    if (k === ' ' || k === 'enter') {
      e.preventDefault();
      if (!e.repeat) this.finish(true);
      return;
    }
    if (k === 'r') this.reset();
    else if (k === '-' || k === '_') this.magnify(-4);
    else if (k === '+' || k === '=') this.magnify(4);
    else if (k === 'arrowleft' || k === 'a') this.dx = clamp(this.dx - 0.08, -1, 1);
    else if (k === 'arrowright' || k === 'd') this.dx = clamp(this.dx + 0.08, -1, 1);
    else if (k === 'arrowup' || k === 'w') this.dy = clamp(this.dy + 0.08, -1, 1);
    else if (k === 'arrowdown' || k === 's') this.dy = clamp(this.dy - 0.08, -1, 1);
    else return;
    e.preventDefault();
  }
  tick(dt) {
    if (!this.active) return;
    const g = this.game;
    if (g.phase !== 'arrived') {
      this.close();
      return;
    }
    this.bounds();
    if (g.unavailable) {
      this.buffer = 0.85;
      return;
    }
    this.buffer = Math.max(0, this.buffer - dt);
    const cue = g.live
      ? g.options.dwell
        ? 'Lean to look around. Choose Use view to frame it.'
        : 'Lean to look around. Blink to pick this view.'
      : 'Drag to look around. Slide back through the ride.';
    if (this.help.textContent !== cue) this.help.textContent = cue;
    const p = g.live ? g.control : null;
    const aimX = clamp(this.dx + (p?.x ?? 0), -1, 1);
    const aimY = clamp(this.dy + (g.options.horizontal ? 0 : (p?.y ?? 0)), -1, 1);
    this.x = g.motion ? damp(this.x, aimX, 13, dt) : aimX;
    this.y = g.motion ? damp(this.y, aimY, 13, dt) : aimY;
    const moment = Number(this.moment.value);
    // Once a manual view settles, reuse its exact frozen composition.
    // A photo slider, changing viewport or fresh movement wakes it up.
    const zoom = Number(this.zoom.value) / 100;
    const old = this.exposure;
    if (
      old &&
      this.world.photo &&
      old.moment === moment &&
      old.zoom === zoom &&
      old.bounds === this.lastBounds &&
      Math.abs(old.x - this.x) < 0.00002 &&
      Math.abs(old.y - this.y) < 0.00002
    )
      return;
    this.exposure = { moment, zoom, x: this.x, y: this.y, bounds: this.lastBounds };
    const photo = composePhoto(g, this.world.aspect, { moment, x: this.x, y: this.y, zoom });
    photo.sceneTime = this.base + moment * (g.motion ? 1 : 0.12);
    this.world.photo = photo;
  }
  blink() {
    if (
      this.active &&
      this.game.live &&
      !this.game.unavailable &&
      !this.game.options.dwell &&
      this.buffer <= 0 &&
      !this.start
    )
      this.finish(true);
  }
  finish(save) {
    if (!this.active) return;
    if (save) {
      if (this.game.unavailable) return;
      this.tick(0);
      // Only update the in-memory postcard. A separate Save PNG button
      // on the preview is the sole action that writes a download.
      if (!this.desk.remember(true) && !this.desk.remember(false)) {
        this.ui.alert('Couldn’t save this view. Try again or go back.');
        this.buffer = 0.85;
        return;
      }
      this.music.fx('seal');
    }
    this.close();
    this.desk.postcard();
  }
  close() {
    if (!this.active) return;
    this.pane.hidden = true;
    this.start = null;
    document.body.classList.remove('framing');
    this.world.photo = null;
    this.game.pause(this.desk.sheet.open);
    this.game.delay = 0;
    this.game.held = false;
    this.game.disarmNext();
    this.release();
    if (!this.desk.sheet.open) this.ui.nodes.postcard?.focus({ preventScroll: true });
  }
}
