import { ease, clamp, damp } from './geometry.js';
import { blend, revealShot, windowShot } from './lens.js';
import { ENGINE_LENGTH } from './gauge.js';
import { icon } from './ink.js';

// A slow, scrubbable replay of the *geometry* of the last successful join.
// The viewpoint is computed from the game's target. No camera samples, raw
// poses, user history or additional video are needed to reproduce the fold.
export function replayGeometry(solve, progress, aspect) {
  const t = clamp(progress),
    rot = ease((t - 0.08) / 0.35),
    fold = ease((t - 0.57) / 0.33);
  const cuts = solve.layout.map((c) => ({ ...c }));
  const c = cuts[solve.id];
  c.open = 1 - fold;
  const front = windowShot(c, cuts.length, aspect),
    side = revealShot(cuts, solve.id, aspect);
  return { id: solve.id, cuts, shot: blend(front, side, rot), rot, fold };
}
export class Illusion {
  constructor({ game, world, ui, music, release, inDialog = () => false }) {
    this.inDialog = inDialog;
    this.game = game;
    this.world = world;
    this.ui = ui;
    this.music = music;
    this.release = release;
    const pane = (this.pane = document.createElement('div'));
    pane.id = 'theatre';
    pane.hidden = true;
    pane.innerHTML = `<section id="roll" aria-labelledby="scene-caption">
      <div class="replay-line">
        <div><p id="take" class="kicker"></p><h2 id="scene-caption">Your line of sight</h2></div>
        <button class="tiny" id="back-from-show">${icon('left')} Back</button>
      </div>
      <div class="replay-line" id="timeline">
        <button id="running" aria-label="Play replay"></button>
        <input aria-label="Unfold the illusion" type="range" id="unfold" min="0" max="1000" step="1" value="0">
        <button class="tiny" id="other-cut">Next gap ${icon('arrow')}</button>
      </div>
      <p id="leanReplay" hidden>Lean left or right to change the view. Hold right at the end to return.</p>
      <div class="replay-line" id="jump">
        <button data-t="0">Aligned</button>
        <button data-t=".5">Side view</button>
        <button data-t="1">Joined</button>
      </div></section>`;
    document.getElementById('ingame').append(pane);
    const find = (id) => pane.querySelector('#' + id);
    this.range = find('unfold');
    this.playBtn = find('running');
    this.caption = find('scene-caption');
    this.tag = find('take');
    this.more = find('other-cut');
    this.instructions = find('leanReplay');
    this.returnButton = find('back-from-show');
    find('back-from-show').onclick = () => this.close();
    this.range.oninput = () => this.scrub(Number(this.range.value) / 1000);
    this.playBtn.onclick = () => this.toggle();
    this.more.onclick = () => this.select((this.id + 1) % game.solved.length);
    for (const b of pane.querySelectorAll('button[data-t]'))
      b.onclick = () => this.scrub(Number(b.dataset.t));
  }
  get active() {
    return !this.pane.hidden;
  }
  open() {
    const g = this.game;
    if (g.phase !== 'arrived' || g.unavailable || g.paused || !g.solved.length || this.active) return;
    this.release();
    g.pause();
    this.world.steam.reset();
    this.pane.hidden = false;
    document.body.classList.add('replaying');
    this.ui.nodes.pause.hidden = true;
    this.instructions.hidden = !g.live;
    this.select(0);
    this.range.focus({ preventScroll: true });
  }
  close() {
    if (!this.active) return;
    this.world.replay = null;
    this.game.pause(this.inDialog());
    this.game.delay = 0;
    this.game.held = false;
    this.game.disarmNext();
    this.release();
    this.pane.hidden = true;
    this.ui.nodes.pause.hidden = false;
    document.body.classList.remove('replaying');
    this.ui.nodes.foldReview.hidden = false;
    if (!this.inDialog()) this.ui.nodes.foldReview.focus({ preventScroll: true });
  }
  select(id) {
    this.id = id;
    this.progress = 0;
    const count = this.game.solved.length,
      item = this.game.solved[id];
    this.more.hidden = count === 1;
    const input = { Key: 'Manual', Blink: 'Blink', Dwell: 'Hold' }[item.method] || 'Manual';
    this.tag.textContent =
      'REPLAY' +
      (count > 1 ? ' ' + (id + 1) + ' / ' + count : '') +
      '   •   ' +
      input +
      '   •   ' +
      this.game.leg.name;
    this.lean = this.game.live;
    this.interruptions = this.game.interruptions;
    this.exitTime = 0;
    this.elapsed = 0;
    this.neutralTime = 0;
    this.playing(!this.lean && this.game.motion);
    this.update();
  }
  toggle() {
    if (this.progress >= 1) this.progress = 0;
    this.lean = false;
    this.playing(!this.run);
  }
  playing(on) {
    this.run = on;
    this.playBtn.innerHTML = icon(on ? 'pause' : this.progress >= 1 ? 'redo' : 'play');
    this.playBtn.setAttribute('aria-label', on ? 'Pause replay' : 'Play replay');
  }
  scrub(t) {
    this.lean = false;
    this.progress = clamp(t);
    this.playing(false);
    this.update();
  }
  tick(dt) {
    if (!this.active) return;
    if (this.game.phase !== 'arrived' || !this.game.solved[this.id]) {
      this.close();
      return;
    }
    if (this.interruptions !== this.game.interruptions) {
      this.interruptions = this.game.interruptions;
      this.exitTime = 0;
    }
    if (this.game.unavailable || this.inDialog()) {
      this.exitTime = 0;
      return;
    }
    if (this.game.live) {
      this.elapsed += dt;
      if (this.lean) {
        const x = this.game.control.x;
        const target = clamp(0.5 + x * 0.84);
        this.progress = damp(this.progress, target, 7.25, dt);
        this.exitTime = x > 0.635 && this.progress > 0.97 ? this.exitTime + dt : 0;
        const label =
          this.exitTime > 0.22
            ? 'Keep leaning right to return  ·  ' + Math.max(1, Math.ceil(2 - this.exitTime))
            : 'Lean to explore. Hold right at the end to return.';
        if (this.instructions.textContent !== label) this.instructions.textContent = label;
        if ((this.exitTime >= 2 || this.elapsed >= 26) && this.game.signalTick !== false) {
          this.close();
          return;
        }
      } else {
        if (this.instructions.textContent !== 'Use the slider or Back to return.')
          this.instructions.textContent = 'Use the slider or Back to return.';
      }
    }
    if (this.run) {
      this.progress = clamp(this.progress + dt / 7.6);
      if (this.progress === 1) this.playing(false);
    }
    this.update();
  }
  update() {
    const item = this.game.solved[this.id],
      t = this.progress;
    const value = String(Math.round(t * 1000));
    if (this.range.value !== value) this.range.value = value;
    const r = (this.world.replay = replayGeometry(item, t, this.world.aspect));
    const words =
      r.rot < 0.04
        ? 'From the right spot, a perfect fit.'
        : r.fold < 0.04
          ? 'The gap spans ' + (item.gap / ENGINE_LENGTH).toFixed(1) + ' train lengths.'
          : r.fold < 0.98
            ? 'The islands fold together.'
            : this.id === this.game.solved.length - 1
              ? 'One continuous railway.'
              : 'This gap is closed.';
    if (this.caption.textContent !== words) {
      this.caption.textContent = words;
      this.ui.announce(words);
    }
    this.range.setAttribute('aria-valuetext', Math.round(t * 100) + '%, ' + words);
  }
}
