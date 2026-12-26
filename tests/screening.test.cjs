'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const player = import('../src/screening.js');
const secret = 'PRIVATE_DIAGNOSTIC';

// Synthetic media events only. The player never receives a real recording.
class Element extends EventTarget {
  attrs = {};
  children = [];
  textContent = '';
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
  append(node) {
    this.children.push(node);
  }
  send(type, fields) {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    this.dispatchEvent(event);
    return event;
  }
}

function range(end, start = 0) {
  return { length: 1, start: () => start, end: () => end };
}

async function mount(t, clip = {}, overrides = {}, unsupported = false) {
  const { mountScreening } = await player;
  const fields = {};
  const holder = Object.assign(new Element(), {
    ownerDocument: { createElement: () => new Element() },
    querySelector(selector) {
      const name = selector.slice('.screen-'.length);
      if (!this.innerHTML.includes('class="screen-' + name + '"')) return null;
      const el = (fields[name] = new Element());
      if (name === 'position') el.type = unsupported ? 'text' : 'range';
      return el;
    },
    replaceChildren() {
      this.innerHTML = '';
    },
  });
  const video = Object.assign(
    new Element(),
    {
      controls: true,
      readyState: 4,
      paused: true,
      muted: false,
      ended: false,
      currentTime: 0,
      duration: 20,
      seekable: range(20),
      starts: 0,
      play() {
        this.starts++;
        if (this.ended) this.currentTime = 0;
        this.ended = this.paused = false;
        this.send('play');
        return Promise.resolve();
      },
      pause() {
        this.paused = true;
        this.send('pause');
      },
    },
    overrides
  );
  const dispose = mountScreening(video, holder, clip);
  t.after(dispose);
  return { video, holder, dispose, ...fields };
}

test('preview waits for Play and follows pause, time, replay and optional mute', async (t) => {
  const { video, play, position, sound, time, note } = await mount(t, { sound: true });
  assert.equal(video.starts, 0);
  assert.equal(video.controls, false);
  assert.equal(play.attrs['aria-label'], 'Play recording');
  assert.equal(sound.attrs['aria-label'], 'Mute recording');
  assert.equal(position.disabled, false);
  assert.equal(time.textContent, '0:00 / 0:20');
  assert.equal(note.textContent, '');
  play.send('click');
  assert.equal(play.attrs['aria-label'], 'Pause recording');
  video.currentTime = 11.25;
  video.send('timeupdate');
  assert.equal(position.value, '11.25');
  assert.equal(position.attrs['aria-valuetext'], '0:11.2 of 0:20');
  sound.send('click');
  assert.equal(video.muted, true);
  video.send('volumechange');
  assert.equal(sound.attrs['aria-label'], 'Unmute recording');
  video.send('click');
  assert.equal(video.paused, true);
  video.ended = true;
  video.send('ended');
  assert.equal(play.attrs['aria-label'], 'Replay recording');
  const space = position.send('keydown', { key: ' ' });
  assert.equal(space.defaultPrevented, true);
  assert.equal(video.currentTime, 0);
  assert.equal(video.starts, 2);
  position.send('keydown', { key: ' ', repeat: true });
  assert.equal(video.paused, false);
});

test('three jumps review a join, crossing and arrival without auto-playing', async (t) => {
  const bookmarks = Object.freeze([
    { kind: 'wave', time: 0.5 },
    { kind: 'aligned', time: 1 },
    { kind: 'key', time: 2 },
    { kind: 'star', time: 5 },
    { kind: 'hold', time: 9 },
    { kind: 'aligned', time: 12 },
    { kind: 'blink', time: 13 },
    { kind: 'cross', time: 15.6 },
    { kind: 'arrived', time: 19.98 },
  ]);
  const { video, play, sound, stops, position } = await mount(t, { bookmarks });
  assert.equal(sound, undefined);
  assert.equal(stops.hidden, false);
  const [join, crossing, arrival] = stops.children;
  assert.equal(stops.children.length, 3);
  assert.match(join.title, /Blink join/);
  assert.match(crossing.title, /Crossing/);
  assert.match(arrival.title, /Arrival/);
  join.send('click');
  assert.equal(video.starts, 0);
  assert.ok(video.currentTime >= 13 && video.currentTime < 13.2);
  assert.equal(join.attrs['aria-current'], 'true');
  play.send('click');
  crossing.send('click');
  assert.equal(video.paused, true);
  assert.equal(join.attrs['aria-current'], 'false');
  assert.equal(crossing.attrs['aria-current'], 'true');
  arrival.send('click');
  assert.ok(video.currentTime >= 19.98 && video.currentTime < video.duration);
  position.value = '4.6';
  position.send('input');
  assert.equal(video.currentTime, 4.6);
  assert.equal(video.paused, true);
  assert.equal(video.starts, 1);
});

test('unindexed media keeps playback and an estimated clock, then enables seeking if indexed', async (t) => {
  const { play, video, stops, note, time, position } = await mount(
    t,
    { seconds: 12.3, bookmarks: [{ kind: 'hold', time: 4 }] },
    { duration: Infinity, seekable: { length: 0 } }
  );
  assert.equal(time.textContent, '0:00 / 0:12');
  assert.equal(stops.hidden, true);
  assert.equal(position.disabled, true);
  assert.match(note.textContent, /Seeking is unavailable/);
  position.value = '5';
  position.send('input');
  assert.equal(video.currentTime, 0);
  play.send('click');
  assert.equal(video.paused, false);
  video.seekable = range(Infinity);
  video.send('progress');
  assert.equal(position.disabled, true);
  video.duration = 12;
  video.seekable = range(12);
  video.send('durationchange');
  assert.equal(position.disabled, false);
  assert.equal(note.textContent, '');
  assert.equal(stops.hidden, false);
  assert.match(stops.children[0].title, /Hold join/);
  Object.defineProperty(video, 'currentTime', {
    get: () => 3,
    set() {
      throw new Error(secret);
    },
  });
  position.value = '10';
  position.send('input');
  assert.equal(stops.hidden, true);
  assert.equal(position.disabled, true);
  assert.doesNotMatch(note.textContent, new RegExp(secret));
  assert.equal(play.disabled, false);
});

test('a partial clip never invents a join or prints untrusted event labels', async (t) => {
  const bookmarks = [
    null,
    { kind: secret, time: 0.1 },
    { kind: '__proto__', time: 0.2 },
    { kind: 'blink', time: '0.1' },
    { kind: 'hold', time: Infinity },
    { kind: 'arrived', time: -1 },
    { kind: 'cross', time: 150 },
    { kind: 'inspect', time: 0.3 },
    { kind: 'aligned', time: 0.1 },
    { kind: 'blink', time: 2 },
    { kind: 'cross', time: 4 },
    { kind: 'arrived', time: 9 },
  ];
  const { time, stops, position } = await mount(t, { bookmarks }, { duration: 0.6, seekable: range(0.6) });
  assert.equal(time.textContent, '0:00.0 / 0:00.6');
  assert.equal(position.disabled, false);
  assert.equal(stops.children.length, 2);
  assert.match(stops.children[0].title, /Aligned/);
  assert.match(stops.children[1].title, /Replay/);
  for (const b of stops.children) assert.doesNotMatch(b.innerHTML, new RegExp(secret));
});

test('nearby events stay distinct and keyboard seeks respect the playable range', async (t) => {
  const bookmarks = [
    { kind: 'aligned', time: 2 },
    { kind: 'key', time: 2.05 },
    { kind: 'cross', time: 5 },
  ];
  const { position, video, stops } = await mount(t, { bookmarks }, { seekable: range(20, 0.1) });
  const [aligned, join] = stops.children;
  aligned.send('click');
  assert.ok(video.currentTime >= 2 && video.currentTime < 2.05);
  join.send('click');
  assert.match(join.title, /Manual join/);
  assert.equal(join.attrs['aria-current'], 'true');
  assert.equal(aligned.attrs['aria-current'], 'false');
  video.currentTime = 5;
  assert.ok(position.send('keydown', { key: 'ArrowRight' }).defaultPrevented);
  assert.equal(video.currentTime, 6);
  position.send('keydown', { key: 'ArrowRight', shiftKey: true });
  assert.equal(video.currentTime, 6.1);
  assert.equal(position.attrs['aria-valuetext'], '0:06.1 of 0:20');
  position.send('keydown', { key: 'ArrowRight', altKey: true });
  assert.equal(video.currentTime, 6.1);
  video.currentTime = 0.5;
  position.send('keydown', { key: 'ArrowLeft' });
  assert.equal(video.currentTime, 0.1);
  assert.equal(video.starts, 0);
});

test('playback failures show fixed messages and leave the native fallback intact on failed setup', async (t) => {
  const { play, video, note, position } = await mount(
    t,
    {},
    {
      play: () => Promise.reject(new Error(secret)),
    }
  );
  play.send('click');
  await Promise.resolve();
  assert.match(note.textContent, /Try Play again/);
  video.error = { message: secret };
  video.send('error');
  assert.doesNotMatch(note.textContent, new RegExp(secret));
  assert.match(note.textContent, /still save/);
  assert.equal(play.disabled, true);
  assert.equal(position.disabled, true);
  const fallback = await mount(t, {}, {}, true);
  assert.equal(fallback.video.controls, true);
  assert.equal(fallback.holder.innerHTML, '');
});

test('closing the sheet removes listeners and ignores a pending playback rejection', async (t) => {
  let rejectPlay;
  const { dispose, video, holder, note, play, time } = await mount(
    t,
    {},
    {
      play() {
        this.starts++;
        return new Promise((resolve, reject) => {
          rejectPlay = reject;
        });
      },
    }
  );
  play.send('click');
  dispose();
  dispose();
  rejectPlay(new Error(secret));
  await Promise.resolve();
  assert.equal(note.textContent, '');
  assert.equal(holder.innerHTML, '');
  assert.equal(video.controls, true);
  video.currentTime = 15;
  video.send('timeupdate');
  video.send('click');
  play.send('click');
  assert.equal(video.starts, 1);
  assert.equal(time.textContent, '0:00 / 0:20');
});
