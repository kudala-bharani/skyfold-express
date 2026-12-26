'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const workshop = import('../src/workshop.js');

test('the handbook loops through one move, one match, one crossing and one arrival', async () => {
  const { Practice } = await workshop;
  for (const fps of [15, 30, 60, 144]) {
    const p = new Practice();
    const seen = [p.phase];
    let train = 0,
      ready = 0;
    for (let i = 0; i < fps * 9; i++) {
      p.step(1 / fps);
      if (p.phase !== seen.at(-1)) seen.push(p.phase);
      if (p.phase === 'ready') ready++;
      if (p.phase !== 'align') {
        assert.equal(p.progress, 1);
        assert.ok(p.train >= train && p.train <= 1);
      } else assert.equal(p.train, 0);
      train = p.train;
    }
    assert.ok(ready / fps > 1.5);
    assert.deepEqual(seen, ['align', 'ready', 'cross', 'arrived', 'curtain', 'align']);
  }
});

test('taking over midway through the drag waits for the player to confirm', async () => {
  const { Practice } = await workshop;
  const p = new Practice();
  p.step(1.8);
  assert.ok(p.progress > 0 && p.progress < 1);
  const x = p.progress;
  p.control();
  p.step(25);
  assert.equal(p.progress, x);
  p.align(0.93);
  assert.equal(p.phase, 'ready');
  p.align(0.86);
  assert.equal(p.phase, 'ready');
  p.step(16);
  assert.equal(p.train, 0);
  p.align(0.6);
  assert.equal(p.phase, 'align');
  p.tap();
  assert.equal(p.phase, 'ready');
  p.tap();
  assert.equal(p.phase, 'cross');
  p.step(3);
  assert.equal(p.phase, 'arrived');
  p.step(50);
  assert.equal(p.train, 1);
  p.tap();
  assert.equal(p.phase, 'align');
  assert.equal(p.train, 0);
});

test('leaving the ring resets the entire hold, including in reduced motion', async () => {
  const { Practice } = await workshop;
  const { DWELL } = await import('../src/journey.js');
  for (const reduced of [false, true]) {
    const p = new Practice({ dwell: true, reduced });
    p.tap();
    p.step(DWELL - 0.01);
    p.align(0.4);
    p.tap();
    p.tap();
    p.step(DWELL - 0.01);
    assert.equal(p.phase, 'ready');
    p.step(0.02);
    assert.equal(p.phase, reduced ? 'arrived' : 'cross');
  }
});

// A DOM-free event harness keeps input, animation cancellation and
// keyboard-only play testable with the same Node install as the game.
async function mount(t, options = {}) {
  const { workshopHTML, mountWorkshop } = await workshop;
  class Element extends EventTarget {
    dataset = {};
    classList = { toggle() {} };
    attrs = {};
    setAttribute(k, v) {
      this.attrs[k] = v;
    }
    matches() {
      return true;
    }
    getBoundingClientRect() {
      return { left: 20, width: 420 };
    }
    setPointerCapture(id) {
      this.captured = id;
    }
    hasPointerCapture(id) {
      return this.captured === id;
    }
    releasePointerCapture() {
      this.captured = null;
    }
    send(type, props = {}) {
      const e = Object.assign(
        new Event(type, { cancelable: true }),
        { button: 0, isPrimary: true, pointerId: 1, clientX: 300, clientY: 80, detail: 1 },
        props
      );
      this.dispatchEvent(e);
      return e;
    }
  }
  const parts = {},
    slots = {};
  for (const [, name] of workshopHTML.matchAll(/data-wk="(.*?)"/g)) {
    assert.ok(!parts[name], name);
    parts[name] = new Element();
    parts[name].dataset.wk = name;
  }
  const host = Object.assign(new Element(), {
    isConnected: true,
    querySelectorAll: () => Object.values(parts),
    querySelector: (selector) => (slots[selector] ??= new Element()),
  });
  const queue = new Map();
  let id = 0,
    now = 10;
  globalThis.requestAnimationFrame = (cb) => {
    queue.set(++id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (key) => queue.delete(key);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const dispose = mountWorkshop(host, options);
  return {
    host,
    dispose,
    queue,
    parts,
    play: slots['.wk-play'],
    watch: slots['.wk-auto'],
    read: slots['.wk-read'],
    advance(ms) {
      for (let i = 0; i < ms; i += 20) {
        now += 20;
        for (const [key, cb] of [...queue]) {
          queue.delete(key);
          cb(now);
        }
        assert.ok(queue.size <= 1);
      }
    },
    get phase() {
      return host.dataset.phase;
    },
  };
}

test('each brass half accepts a drag and releasing it never launches the train', async (t) => {
  const ui = await mount(t, { reduced: true, live: true });
  const { play, watch, queue, read } = ui;
  assert.equal(watch.hidden, true);
  assert.equal(queue.size, 0);
  assert.match(play.attrs['aria-label'], /by hand/);
  for (const [start, end] of [
    [300, 230],
    [160, 230],
  ]) {
    play.send('pointerdown', { clientX: start });
    play.send('pointermove', { clientX: end });
    play.send('pointerup', { clientX: end });
    play.send('click', { clientX: end });
    assert.equal(ui.phase, 'ready');
    assert.match(read.textContent, /Space/);
    play.send('pointerdown');
    play.send('pointerup');
    play.send('click');
    assert.equal(ui.phase, 'arrived');
    assert.match(read.textContent, /made it/);
    assert.equal(queue.size, 0);
    play.send('click');
    assert.equal(ui.phase, 'align');
  }
  ui.dispose();
});

test('moving a visible arc to the midpoint works even on the smallest phones', async (t) => {
  const ui = await mount(t, { reduced: true });
  for (const width of [230, 260, 320, 390, 420, 512]) {
    ui.play.getBoundingClientRect = () => ({ left: 20, width });
    const start = 20 + Math.round((width * 358) / 560);
    const end = 20 + width / 2;
    ui.play.send('pointerdown', { clientX: start });
    ui.play.send('pointermove', { clientX: end, pointerId: 2 });
    assert.equal(ui.phase, 'align');
    ui.play.send('pointermove', { clientX: end });
    ui.play.send('pointerup', { clientX: end });
    ui.play.send('click', { clientX: end });
    assert.equal(ui.phase, 'ready');
    ui.play.send('click');
    assert.equal(ui.phase, 'arrived');
    ui.play.send('click');
  }
  ui.dispose();
});

test('keyboard takeover stops the loop and repeated keys never trigger a second step', async (t) => {
  const ui = await mount(t);
  const { play, watch, advance } = ui;
  advance(1600);
  play.send('focus');
  advance(5000);
  assert.equal(ui.phase, 'align');
  assert.match(watch.attrs['aria-label'], /Watch/);
  assert.ok(play.send('keydown', { key: 'ArrowLeft' }).defaultPrevented);
  assert.equal(ui.phase, 'ready');
  play.send('keydown', { key: 'ArrowRight' });
  assert.equal(ui.phase, 'align');
  play.send('keydown', { key: ' ' });
  play.send('keydown', { key: ' ', repeat: true });
  assert.equal(ui.phase, 'ready');
  play.send('keydown', { key: 'Enter' });
  advance(2500);
  assert.equal(ui.phase, 'arrived');
  play.send('click', { detail: 0 });
  assert.equal(ui.phase, 'align');
  ui.dispose();
});

test('pause freezes the paper theatre and disposal releases its frame and pointer', async (t) => {
  const ui = await mount(t);
  const { play, watch, parts, advance, queue, dispose } = ui;
  advance(5000);
  assert.equal(ui.phase, 'cross');
  const before = parts.engine.attrs.transform;
  watch.send('click');
  advance(1200);
  assert.equal(queue.size, 0);
  assert.equal(parts.engine.attrs.transform, before);
  watch.send('click');
  advance(100);
  assert.equal(ui.phase, 'cross');
  assert.notEqual(parts.engine.attrs.transform, before);
  play.send('pointerdown');
  assert.equal(play.captured, 1);
  dispose();
  assert.equal(queue.size, 0);
  assert.equal(play.captured, null);
  watch.send('click');
  play.send('click');
  assert.equal(queue.size, 0);
});

test('reduced motion spends frames only on an active hold and keeps the reset inert', async (t) => {
  const ui = await mount(t, { reduced: true, dwell: true });
  const { play, queue, advance } = ui;
  assert.equal(queue.size, 0);
  play.send('click');
  advance(1120);
  assert.equal(ui.phase, 'ready');
  advance(100);
  assert.equal(ui.phase, 'arrived');
  assert.equal(queue.size, 0);
  play.send('click');
  advance(12000);
  assert.equal(ui.phase, 'align');
  assert.equal(queue.size, 0);
  ui.dispose();
});
