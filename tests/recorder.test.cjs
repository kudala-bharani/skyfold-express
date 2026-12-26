'use strict';

// A deterministic canvas and codec double. No web browser, SDK or camera.
const test = require('node:test');
const assert = require('node:assert/strict');

const MP4 = 'video/mp4;codecs=avc1.42E01F';
const WEBM = 'video/webm;codecs=vp8';
const MP4_SOUND = 'video/mp4;codecs="avc1.42E01F,mp4a.40.2"';
const WEBM_SOUND = 'video/webm;codecs="vp8,opus"';
const forbidden = 'TEST_SECRET_DO_NOT_RENDER';
const live = {
  state: 'ready',
  x: 0.5,
  y: 0.25,
  blinks: 3,
  blinkSource: 'blink',
  station: 'Northlight Beacon',
  phase: 'align',
  aligned: true,
  message: 'Blink to join',
};
const sights = {
  pairs: [
    [
      [480, 270],
      [960, 270],
    ],
    [
      [1200, 540],
      [1440, 810],
    ],
  ],
  open: [true, true],
  match: -1,
};

async function rig(t, options = {}) {
  const { CrossingRecorder } = await import('../src/recorder.js');
  const { Music } = await import('../src/sound.js');
  const errors = [],
    clips = [],
    captures = [],
    codecs = [],
    timers = new Set();
  const destinations = [],
    connections = new Set();
  let now = 100;
  function install(name, value) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => (prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name]));
  }
  t.mock.method(performance, 'now', () => now);
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const timer = { fn, due: now + ms };
    timers.add(timer);
    return timer;
  });
  t.mock.method(globalThis, 'clearTimeout', (timer) => timers.delete(timer));
  function advance(ms, fire = true) {
    now += ms;
    for (const timer of [...timers]) {
      if (fire && timer.due <= now) {
        timers.delete(timer);
        timer.fn();
      }
    }
  }
  class Stream {
    constructor(tracks) {
      if (tracks.length > 1 && options.badCombination) throw Error(forbidden);
      this.tracks = tracks;
    }
    getTracks() {
      return this.tracks;
    }
    getAudioTracks() {
      return this.tracks.filter((track) => track.kind === 'audio');
    }
    getVideoTracks() {
      return this.tracks.filter((track) => track.kind === 'video');
    }
  }
  class AudioContext {
    constructor() {
      this.state = 'running';
      this.destination = { speaker: true };
      this.currentTime = 0;
      if (options.noDestination) this.createMediaStreamDestination = undefined;
    }
    createGain() {
      return {
        context: this,
        connect(dest) {
          if (options.connectFailure && !dest.speaker) throw Error(forbidden);
          connections.add(dest);
        },
        disconnect(dest) {
          connections.delete(dest);
        },
        gain: { setTargetAtTime() {} },
      };
    }
    createMediaStreamDestination() {
      if (options.destinationFailure) throw Error(forbidden);
      const track = {
        kind: 'audio',
        readyState: options.deadAudio ? 'ended' : 'live',
        stops: 0,
        stop() {
          this.stops++;
          this.readyState = 'ended';
        },
      };
      const sink = { track, stream: new Stream([track]) };
      destinations.push(sink);
      return sink;
    }
  }
  class Canvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.text = [];
      this.circles = [];
      this.draws = [];
      this.track = {
        kind: 'video',
        stops: 0,
        stop() {
          this.stops++;
        },
      };
    }
    getContext(type, settings) {
      this.context = { type, settings };
      const film = this;
      return {
        createLinearGradient: () => ({ addColorStop() {} }),
        fillText: (text) => this.text.push(text),
        drawImage: (...args) => {
          if (options.badDraw) throw Error(forbidden);
          this.draws.push(args);
          this.text = [];
          this.circles = [];
          this.translations = [];
          this.scales = [];
          this.rects = [];
          this.strokes = [];
          this.fills = [];
          this.clips = 0;
        },
        arc: (x, y, radius) => this.circles.push({ x, y, radius }),
        translate: (...args) => this.translations.push(args),
        scale: (...args) => this.scales.push(args),
        rect: (...args) => this.rects.push(args),
        clip: () => this.clips++,
        stroke() {
          film.strokes.push(this.strokeStyle);
        },
        fill() {
          film.fills.push(this.fillStyle);
        },
        roundRect() {},
        measureText(text) {
          return { width: text.length * 8 };
        },
        closePath() {},
        save() {},
        restore() {},
        strokeRect() {},
        beginPath() {},
        fillRect() {},
        moveTo() {},
        lineTo() {},
        setLineDash() {},
        quadraticCurveTo() {},
      };
    }
    captureStream(rate) {
      this.first = { drawn: this.draws.length, text: [...this.text], marks: this.translations?.length || 0 };
      this.rate = rate;
      captures.push(this);
      if (options.badStream) throw Error(forbidden);
      return new Stream([this.track]);
    }
  }
  class Recorder {
    static isTypeSupported(type) {
      return !options.formats || options.formats.includes(type);
    }
    constructor(stream, spec) {
      this.state = 'inactive';
      this.mimeType = spec.mimeType;
      this.audioBitsPerSecond = spec.audioBitsPerSecond;
      this.stream = stream;
      this.stops = 0;
      codecs.push(this);
      if (options.noEncoder || (options.rejectAudio && stream.getAudioTracks().length))
        throw Error(forbidden);
    }
    start(ms) {
      if (options.failStart === this.mimeType) throw Error(forbidden);
      this.timeslice = ms;
      this.state = 'recording';
    }
    data(s, type = this.mimeType) {
      this.ondataavailable?.({ data: new Blob([s], { type }) });
    }
    stop() {
      this.state = 'inactive';
      this.stops++;
      if (options.badStop) throw Error(forbidden);
    }
    finish() {
      this.onstop?.();
    }
  }
  install('HTMLCanvasElement', Canvas);
  install('MediaStream', Stream);
  install('AudioContext', AudioContext);
  install('document', {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return new Canvas();
    },
  });
  install('MediaRecorder', options.noMedia ? undefined : Recorder);
  const source = new Canvas(1920, 1080);
  const music = new Music();
  const app = new CrossingRecorder({
    onFinish: (clip) => clips.push(clip),
    onError: (text) => errors.push(text),
  });
  t.after(() => app.discard());
  return {
    app,
    source,
    clips,
    errors,
    captures,
    codecs,
    timers,
    advance,
    music,
    destinations,
    connections,
    draw: (snapshot = {}, ms = 40) => {
      advance(ms);
      app.draw(source, { ...live, ...snapshot });
    },
    get film() {
      return captures.at(-1);
    },
    get codec() {
      return codecs.at(-1);
    },
  };
}

test('a missing browser API is harmless, and construction alone never captures', async (t) => {
  const r = await rig(t, { noMedia: true });
  assert.equal(r.app.supported, false);
  assert.equal(r.app.start(), false);
  assert.equal(r.app.active, false);
  assert.equal(r.errors.length, 1);
  r.draw();
  r.app.stop();
  r.app.discard();
  assert.equal(r.captures.length, 0);
});

test('silent 720p30 MP4 starts once and includes the final data event before releasing', async (t) => {
  const r = await rig(t);
  assert.equal(r.app.supported, true);
  assert.equal(r.captures.length, 0);
  assert.equal(r.app.start(), true);
  assert.equal(r.app.active, true);
  assert.equal(r.app.start(), false);
  assert.equal(r.captures.length, 1);
  assert.equal(r.codec.mimeType, MP4);
  assert.deepEqual(
    r.codec.stream.getTracks().map((track) => track.kind),
    ['video']
  );
  assert.deepEqual([r.film.width, r.film.height, r.film.rate], [1280, 720, 30]);
  assert.deepEqual(r.film.context, { type: '2d', settings: { alpha: false } });
  r.draw({}, 500);
  r.codec.data('first');
  r.advance(1000);
  r.app.stop();
  r.app.stop();
  assert.equal(r.codec.stops, 1);
  assert.equal(r.app.active, false);
  assert.equal(r.app.start(), false);
  assert.equal(r.clips.length, 0);
  r.advance(730);
  r.codec.data('-last');
  r.codec.finish();
  assert.equal(r.film.track.stops, 1);
  assert.equal(r.timers.size, 0);
  assert.equal(r.clips.length, 1);
  const [clip] = r.clips;
  assert.deepEqual(Object.keys(clip).sort(), ['blob', 'bookmarks', 'extension', 'seconds', 'sound']);
  assert.equal(clip.sound, false);
  assert.equal(clip.extension, 'mp4');
  assert.equal(clip.blob.type, 'video/mp4');
  assert.equal(clip.seconds, 1.5);
  assert.equal(await clip.blob.text(), 'first-last');
  assert.deepEqual(r.errors, []);
});

test('sound availability is passive and silent or muted takes never open an audio output', async (t) => {
  const r = await rig(t);
  assert.equal(r.music.canRecord, false);
  r.music.unlock();
  assert.equal(r.music.canRecord, true);
  r.music.ctx.state = 'suspended';
  assert.equal(r.music.canRecord, false);
  r.music.ctx.state = 'running';
  assert.ok(r.app.start(r.source, live, null));
  assert.equal(r.codec.stream.getAudioTracks().length, 0);
  assert.equal(r.codec.audioBitsPerSecond, undefined);
  r.app.discard();
  r.music.toggle();
  assert.equal(r.music.canRecord, false);
  assert.ok(r.app.start(r.source, live, r.music));
  assert.equal(r.codec.stream.getAudioTracks().length, 0);
  assert.equal(r.destinations.length, 0);
  r.app.stop();
  r.codec.data('silent');
  r.codec.finish();
  assert.equal(r.clips[0].sound, false);
});

test('an arbitrary stream or a fake music object cannot supply any audio', async (t) => {
  const r = await rig(t);
  r.music.unlock();
  let touched = false;
  const fake = {
    get canRecord() {
      touched = true;
      return true;
    },
    clipAudio() {
      touched = true;
    },
    getAudioTracks() {
      touched = true;
      return [{ kind: 'audio' }];
    },
  };
  assert.ok(r.app.start(r.source, live, fake));
  assert.equal(touched, false);
  assert.equal(r.codec.stream.getAudioTracks().length, 0);
  assert.equal(r.destinations.length, 0);
});

test('opt-in uses one private game output alongside the video and keeps playback connected', async (t) => {
  const r = await rig(t);
  r.music.unlock();
  assert.equal(r.destinations.length, 0);
  assert.ok(r.app.start(r.source, live, r.music));
  assert.equal(r.destinations.length, 1);
  const [dest] = r.destinations;
  assert.equal(r.codec.mimeType, MP4_SOUND);
  assert.equal(r.codec.audioBitsPerSecond, 160000);
  assert.deepEqual(r.codec.stream.getTracks(), [r.film.track, dest.track]);
  assert.equal(r.connections.size, 2);
  assert.ok(r.connections.has(dest));
  assert.ok(r.connections.has(r.music.ctx.destination));
  r.codec.data('before');
  r.draw({}, 1450);
  r.app.stop();
  r.codec.data('after');
  r.codec.finish();
  const [clip] = r.clips;
  assert.equal(clip.extension, 'mp4');
  assert.equal(clip.sound, true);
  assert.equal(clip.seconds, 1.45);
  assert.equal(await clip.blob.text(), 'beforeafter');
  assert.equal(dest.track.stops, 1);
  assert.equal(r.film.track.stops, 1);
  assert.deepEqual([...r.connections], [r.music.ctx.destination]);
  assert.equal(r.music.ctx.state, 'running');
  assert.equal(r.music.canRecord, true);
  assert.ok(r.app.start(r.source, live));
  assert.equal(r.codec.stream.getAudioTracks().length, 0);
  assert.equal(r.destinations.length, 1);
});

test('AAC startup failure tries Opus on the same game output before silent video', async (t) => {
  const r = await rig(t, { formats: [MP4, MP4_SOUND, WEBM_SOUND], failStart: MP4_SOUND });
  r.music.unlock();
  assert.ok(r.app.start(r.source, live, r.music));
  assert.deepEqual(
    r.codecs.map((c) => c.mimeType),
    [MP4_SOUND, WEBM_SOUND]
  );
  assert.equal(r.destinations.length, 1);
  assert.equal(r.codec.stream.getAudioTracks()[0], r.destinations[0].track);
  r.app.stop();
  r.codec.data('sound');
  r.codec.finish();
  assert.equal(r.clips[0].sound, true);
  assert.equal(r.clips[0].extension, 'webm');
  assert.equal(r.destinations[0].track.stops, 1);
});

test('an asynchronous initialization failure can fall back without mixing encoders or extending time', async (t) => {
  const r = await rig(t, { formats: [MP4, MP4_SOUND] });
  r.music.unlock();
  assert.ok(r.app.start(r.source, live, r.music));
  const first = r.codec;
  const send = first.ondataavailable,
    finish = first.onstop;
  r.advance(160);
  first.onerror({ message: forbidden });
  assert.deepEqual(
    r.codecs.map((c) => c.mimeType),
    [MP4_SOUND, MP4]
  );
  assert.equal(r.codec.stream.getAudioTracks().length, 0);
  assert.equal(r.destinations[0].track.stops, 1);
  assert.equal(r.film.track.stops, 0);
  send({ data: new Blob([forbidden]) });
  finish();
  r.advance(89840);
  assert.equal(r.app.active, false);
  r.codec.data('video');
  r.codec.finish();
  assert.equal(await r.clips[0].blob.text(), 'video');
  assert.equal(r.clips[0].sound, false);
  assert.equal(r.clips[0].seconds, 90);
  assert.equal(r.errors.length, 0);
  assert.equal(r.destinations[0].track.stops, 1);
});

for (const mode of [
  'noDestination',
  'destinationFailure',
  'connectFailure',
  'deadAudio',
  'badCombination',
  'rejectAudio',
]) {
  test('unavailable game audio gracefully falls back to video only · ' + mode, async (t) => {
    const r = await rig(t, { [mode]: true });
    r.music.unlock();
    if (mode === 'noDestination') assert.equal(r.music.canRecord, false);
    assert.ok(r.app.start(r.source, live, r.music));
    assert.equal(r.codec.stream.getAudioTracks().length, 0);
    assert.deepEqual([...r.connections], [r.music.ctx.destination]);
    r.app.stop();
    r.codec.data('only video');
    r.codec.finish();
    assert.equal(r.clips[0].sound, false);
    assert.equal(r.film.track.stops, 1);
    assert.equal(r.errors.length, 0);
    assert.ok(r.destinations.every((dest) => dest.track.stops === 1));
  });
}

test('discard and all terminal error paths release game audio, including a stalled encoder', async (t) => {
  const r = await rig(t);
  r.music.unlock();
  for (const failure of ['discard', 'bad frame', 'empty', 'late error', 'timeout']) {
    assert.ok(r.app.start(r.source, live, r.music));
    const dest = r.destinations.at(-1);
    if (failure === 'discard') r.app.discard();
    if (failure === 'bad frame') r.app.draw({}, live);
    if (failure === 'empty') {
      r.app.stop();
      r.codec.finish();
    }
    if (failure === 'late error') {
      r.codec.data('already encoding');
      r.codec.onerror({ message: forbidden });
    }
    if (failure === 'timeout') {
      r.app.stop();
      r.advance(10010);
    }
    assert.equal(r.app.active, false);
    assert.equal(dest.track.stops, 1);
    assert.equal(r.film.track.stops, 1);
    assert.deepEqual([...r.connections], [r.music.ctx.destination]);
    assert.equal(r.timers.size, 0);
  }
  assert.equal(r.clips.length, 0);
  assert.equal(r.errors.length, 4);
  assert.ok(!r.errors.join('').includes(forbidden));
});

test('the greeting labels a real salute only in its own phase and preserves the fold and replay captions', async (t) => {
  const r = await rig(t);
  assert.ok(r.app.start(r.source, { ...live, phase: 'greet' }));
  assert.ok(r.film.first.text.includes('MEET PIP'));
  assert.ok(r.film.first.text.includes('Head-controlled view'));
  assert.ok(!r.film.first.text.includes('Blink to join'));
  r.draw({ phase: 'greet', blinks: 4, message: 'Move to align' });
  assert.ok(!r.film.text.includes('Pip blinked back'));
  r.draw({ phase: 'greet', blinks: 4, message: 'Pip blinked back' });
  assert.ok(r.film.text.includes('Pip blinked back'));
  r.draw({ phase: 'align', message: 'Pip blinked back' });
  assert.ok(!r.film.text.includes('Pip blinked back'));
  r.draw({ phase: 'fold', message: 'Key joined rail' });
  assert.ok(r.film.text.includes('LOCKED IN'));
  r.draw({ phase: 'replay', message: 'Key joined rail' });
  assert.ok(r.film.text.includes('REPLAY'));
  assert.ok(r.film.text.includes('Inspecting the fold'));
  assert.ok(!r.film.text.includes('Key joined rail'));
});

test('WebM is selected when MP4 support is advertised but the encoder declines startup', async (t) => {
  const r = await rig(t, { formats: [MP4, WEBM], failStart: MP4 });
  assert.ok(r.app.start());
  assert.deepEqual(
    r.codecs.map((c) => c.mimeType),
    [MP4, WEBM]
  );
  r.draw();
  r.app.stop();
  r.codec.data('encoded');
  r.codec.finish();
  assert.equal(r.clips[0].extension, 'webm');
  assert.equal(r.clips[0].blob.type, 'video/webm');
  assert.equal(r.film.track.stops, 1);
});

test('no available container leaves the stream closed and reports one clear error', async (t) => {
  const r = await rig(t, { formats: [] });
  assert.equal(r.app.supported, false);
  assert.equal(r.app.start(), false);
  assert.equal(r.errors.length, 1);
  assert.equal(r.captures.length, 0);
});

test('the real container wins and an unspecified chunk type uses the encoder type', async (t) => {
  const r = await rig(t);
  for (const [type, extension] of [
    ['video/WebM ;codecs=vp8', 'webm'],
    ['', 'mp4'],
  ]) {
    assert.ok(r.app.start());
    r.draw();
    r.app.stop();
    r.codec.data('clip', type);
    r.codec.finish();
    const clip = r.clips.at(-1);
    assert.equal(clip.extension, extension);
    assert.equal(clip.blob.type, 'video/' + extension);
  }
});

test('the whole game fits in view without stretching, independent of device aspect ratio', async (t) => {
  const r = await rig(t);
  r.app.start();
  for (const [sw, sh] of [
    [1680, 720],
    [1366, 768],
    [844, 390],
    [390, 844],
    [1200, 1200],
  ]) {
    r.source.width = sw;
    r.source.height = sh;
    r.draw();
    const [source, x, y, w, h] = r.film.draws.at(-1);
    assert.equal(source, r.source);
    assert.ok(x >= 12 && x + w <= 1268 && y >= 12 && y + h < 626);
    assert.ok(Math.abs(w / h - sw / sh) < 0.006);
  }
});

test('the very first captured frame includes the fresh game, markers and live ticket', async (t) => {
  const r = await rig(t);
  assert.ok(r.app.start(r.source, { ...live, station: 'Bramble Mill', aligned: false, sights }));
  assert.equal(r.film.first.drawn, 1);
  assert.equal(r.film.first.marks, 4);
  assert.ok(r.film.first.text.includes('Bramble Mill'));
  assert.ok(r.film.first.text.includes('Live head position'));
  assert.ok(r.film.first.text.includes('ALIGNING'));
  assert.equal(r.film.draws[0][0], r.source);
  assert.equal(
    r.film.circles.some((c) => c.radius === 28),
    false
  );
  r.app.stop();
  r.codec.data('initial frame');
  r.codec.finish();
  assert.equal(r.clips.length, 1);
});

test('invalid primer sources and unavailable tracking are rejected before capture', async (t) => {
  const r = await rig(t);
  for (const args of [
    [{ tagName: 'VIDEO' }, live],
    [r.source],
    [undefined, live],
    [r.source, { ...live, state: 'lost' }],
    [r.source, { ...live, state: 'manual' }],
  ]) {
    assert.equal(r.app.start(...args), false);
    assert.equal(r.app.active, false);
  }
  r.source.width = 0;
  assert.equal(r.app.start(r.source, live), false);
  assert.equal(r.captures.length, 0);
  assert.equal(r.errors.length, 6);
});

test('rings, dashes and star halves track the fitted image at different device resolutions', async (t) => {
  const r = await rig(t);
  r.app.start();
  for (const ratio of [1, 2, 0.5]) {
    r.source.width = 1920 * ratio;
    r.source.height = 1080 * ratio;
    const pairs = sights.pairs.map((pair) => pair.map((point) => point.map((n) => n * ratio)));
    r.draw({ sights: { ...sights, pairs }, aligned: false, message: 'Move to align' });
    const [, x, y, w, h] = r.film.draws.at(-1);
    assert.deepEqual(r.film.rects, [[x, y, w, h]]);
    assert.equal(r.film.clips, 1);
    assert.deepEqual(r.film.translations, [
      [x + w / 4, y + h / 4],
      [x + w / 2, y + h / 4],
      [x + w * 0.625, y + h / 2],
      [x + w * 0.75, y + h * 0.75],
    ]);
    const [a, b, starA, starB] = r.film.scales;
    assert.ok(a[0] > starA[0] && starA[0] > 0);
    assert.equal(a[0], -b[0]);
    assert.equal(starA[0], -starB[0]);
    assert.equal(r.film.strokes.filter((s) => s === '#ffda80').length, 1);
    assert.equal(r.film.fills.filter((s) => s === '#ffbc36').length, 2);
    assert.equal(r.film.draws.at(-1)[0], r.source);
  }
});

test('matched rails and bonus stars get distinct checks and prompts, including dwell and key actions', async (t) => {
  const r = await rig(t);
  r.app.start();
  const pairs = [
    [
      [480, 270],
      [482, 270],
    ],
    [
      [1200, 540],
      [1204, 540],
    ],
  ];
  r.draw({ sights: { ...sights, pairs, match: 0 } });
  assert.equal(r.film.translations.length, 5);
  assert.ok(!r.film.strokes.includes('#ffda80'));
  assert.ok(r.film.strokes.includes('#15b68c'));
  assert.ok(r.film.strokes.includes('#ffffff'));
  assert.ok(r.film.text.includes('ALIGNED'));
  assert.ok(r.film.text.includes('Blink to join'));
  const star = { ...sights, pairs, match: 1, open: [false, true] };
  r.draw({ sights: star }, 1);
  const [, x, y, w, h] = r.film.draws.at(-1);
  assert.equal(r.film.translations.length, 3);
  const [cx, cy] = r.film.translations[2];
  assert.ok(Math.abs(cx - x - (1202 * w) / 1920) < 0.001);
  assert.equal(cy, y + h / 2);
  assert.ok(r.film.strokes.includes('#ffed9c'));
  assert.ok(!r.film.strokes.includes('#ffab23'));
  assert.ok(r.film.text.includes('STAR ALIGNED'));
  assert.ok(r.film.text.includes('Blink to catch star'));
  r.draw({ sights: star, message: 'Hold to join' });
  assert.ok(r.film.text.includes('Hold to catch star'));
  r.draw({ sights: { ...sights, open: [true, false] }, aligned: false, message: 'Key caught star' });
  assert.equal(r.film.translations.length, 2);
  assert.ok(!r.film.fills.includes('#ffbc36'));
  assert.ok(r.film.text.includes('STAR CAUGHT'));
  assert.ok(r.film.text.includes('Key caught star'));
  assert.ok(!r.film.text.includes('Blink caught star'));
  r.draw({ sights: { ...sights, match: 0 } });
  assert.ok(r.film.text.includes('Blink to join'));
  assert.ok(!r.film.text.includes('Key caught star'));
  r.draw({ sights, phase: 'fold', message: 'Key joined rail' });
  assert.ok(r.film.text.includes('Key joined rail'));
  assert.ok(!r.film.text.includes('Blink joined rail'));
});

test('malformed or hidden sights are ignored and no overlay escapes alignment or tracking', async (t) => {
  const r = await rig(t);
  r.app.start();
  for (const patch of [
    { phase: 'fold' },
    { phase: 'cross' },
    { phase: 'paused' },
    { phase: 'arrived' },
    { state: 'lost' },
    { state: 'calibrating' },
    { sights: undefined },
    { sights: { ...sights, match: 2 } },
    { sights: { ...sights, match: 0.5 } },
    { sights: { ...sights, open: [false, true], match: 0 } },
    { sights: { ...sights, open: [false, false] } },
    { sights: { ...sights, open: [1, true] } },
    { sights: { ...sights, open: [true] } },
    { sights: { ...sights, pairs: [sights.pairs[0], undefined] } },
    {
      sights: {
        ...sights,
        pairs: [
          sights.pairs[0],
          [
            [NaN, 1],
            [3, 5],
          ],
        ],
      },
    },
    {
      sights: {
        ...sights,
        pairs: [
          sights.pairs[0],
          [
            [forbidden, 1],
            [3, 5],
          ],
        ],
      },
    },
    {
      sights: {
        ...sights,
        pairs: [
          sights.pairs[0],
          [
            [1e50, 1],
            [3, 5],
          ],
        ],
      },
    },
  ]) {
    r.draw({ sights, ...patch });
    assert.equal(r.film.translations.length, 0);
    assert.equal(r.film.draws.at(-1)[0], r.source);
    assert.ok(!r.film.text.join('').includes(forbidden));
  }
  assert.equal(r.app.active, true);
  assert.deepEqual(r.errors, []);
});

test('the crosshair moves right and up, loss removes the dot, and recovery has a visible cue', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw();
  const dot = () => r.film.circles.find((c) => c.radius === 6);
  const before = dot();
  assert.ok(r.film.text.includes('Live head position'));
  assert.ok(r.film.text.includes('Northlight Beacon'));
  assert.ok(r.film.text.includes('ALIGNED'));
  assert.ok(r.film.text.includes('Blink to join'));
  r.draw({ x: 1, y: 1 });
  assert.ok(dot().x > before.x && dot().y < before.y);
  r.draw({ state: 'lost' }, 1);
  assert.equal(dot(), undefined);
  assert.ok(r.film.text.includes('Tracking interrupted'));
  assert.ok(!r.film.text.includes('ALIGNED'));
  r.draw({ state: 'calibrating' });
  assert.ok(r.film.text.includes('Calibrating'));
  r.draw();
  assert.ok(r.film.text.includes('Tracking resumed'));
  r.draw({}, 950);
  assert.ok(r.film.text.includes('Live head position'));
  r.draw({ x: NaN });
  assert.equal(dot(), undefined);
  assert.ok(r.film.text.includes('Tracking interrupted'));
});

test('the blink flash follows a count increase and never invents a fold cause', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw();
  const flash = () => r.film.circles.some((c) => c.radius === 28);
  assert.equal(flash(), false);
  r.draw({ blinks: 4, blinkSource: 'eyes', phase: 'fold', message: 'Dwell joined rail' });
  assert.ok(flash());
  assert.ok(r.film.text.includes('4 BLINKS'));
  assert.ok(r.film.text.includes('Lid movement'));
  assert.ok(r.film.text.includes('Dwell joined rail'));
  assert.ok(!r.film.text.includes('Blink joined rail'));
  r.draw({ blinks: 4, phase: 'cross', message: '' }, 600);
  assert.ok(!flash());
  assert.ok(r.film.text.includes('Dwell joined rail'));
  r.draw({ blinks: 4, phase: 'arrived', message: '' }, 600);
  assert.ok(r.film.text.includes('ARRIVED'));
  assert.ok(!r.film.text.includes('Dwell joined rail'));
  r.draw({ blinks: 5, phase: 'fold', message: 'Blink joined rail' });
  assert.ok(r.film.text.includes('Blink joined rail'));
  r.draw({ blinks: 5, phase: 'align', message: 'Key caught star' });
  assert.ok(r.film.text.includes('Key caught star'));
});

test('routine frames are limited while changes and short events render immediately', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw();
  r.draw({ x: 0.6 }, 1);
  assert.equal(r.film.draws.length, 1);
  r.draw({ message: 'Blink caught star' }, 1);
  assert.ok(r.film.text.includes('Blink caught star'));
  r.draw({ phase: 'paused', message: 'Blink caught star' }, 1);
  assert.ok(r.film.text.includes('Game on hold'));
  assert.ok(!r.film.text.includes('Blink caught star'));
  r.draw({ phase: 'align', aligned: false, message: 'Move to align' }, 1);
  assert.ok(r.film.text.includes('Move to align'));
  assert.equal(r.film.draws.length, 4);
});

test('arbitrary labels, keys and non-canvas sources cannot appear in the recording', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw({
    station: forbidden,
    phase: forbidden,
    blinkSource: forbidden,
    message: forbidden,
    apiKey: forbidden,
    extra: { key: forbidden },
    url: 'https://example.invalid/',
  });
  assert.ok(!r.film.text.join(' ').includes(forbidden));
  assert.ok(!r.film.text.join(' ').includes('example.invalid'));
  r.app.draw({ width: 1920, height: 1080, tagName: 'VIDEO' }, live);
  assert.equal(r.film.draws.length, 1);
  assert.equal(r.film.track.stops, 1);
  assert.ok(!r.app.active);
  assert.equal(r.errors.length, 1);
  assert.equal(r.clips.length, 0);
});

test('discard suppresses queued callbacks even if another clip starts immediately', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw();
  const first = r.codec,
    film = r.film;
  const send = first.ondataavailable,
    finish = first.onstop,
    fail = first.onerror;
  first.data('discard');
  r.app.stop();
  r.app.discard();
  assert.equal(film.track.stops, 1);
  assert.equal(r.timers.size, 0);
  assert.ok(r.app.start());
  send({ data: new Blob(['late']) });
  fail();
  finish();
  assert.equal(r.clips.length, 0);
  assert.equal(r.errors.length, 0);
  assert.equal(r.app.active, true);
  r.draw();
  r.app.stop();
  r.codec.data('new');
  r.codec.finish();
  assert.equal(await r.clips[0].blob.text(), 'new');
  assert.equal(r.clips.length, 1);
});

test('90-second cutoff works on the timer and on a delayed animation frame', async (t) => {
  const r = await rig(t);
  for (const timer of [true, false]) {
    r.app.start();
    r.draw({}, 1000);
    r.advance(89000, timer);
    if (!timer) r.app.draw(r.source, live);
    assert.equal(r.app.active, false);
    assert.equal(r.codec.stops, 1);
    r.codec.data('clip');
    r.codec.finish();
    assert.equal(r.clips.at(-1).seconds, 90);
  }
});

test('ending the sensor finalizes only the preceding gameplay', async (t) => {
  const r = await rig(t);
  for (const state of ['stopped', 'manual', 'unknown']) {
    r.app.start();
    r.draw();
    r.draw({ state });
    assert.equal(r.film.draws.length, 1);
    assert.equal(r.app.active, false);
    r.codec.data('clip');
    r.codec.finish();
  }
  assert.equal(r.clips.length, 3);
});

test('missing final data, codec error and stalled finalization each free the capture', async (t) => {
  const r = await rig(t);
  for (const action of ['empty', 'error', 'stalled']) {
    r.app.start();
    r.draw();
    if (action === 'error') r.codec.onerror({ message: forbidden });
    else {
      r.app.stop();
      if (action === 'empty') r.codec.finish();
      else r.advance(10001);
    }
    assert.equal(r.film.track.stops, 1);
    assert.equal(r.timers.size, 0);
  }
  assert.equal(r.errors.length, 3);
  assert.ok(!r.errors.join(' ').includes(forbidden));
  assert.equal(r.clips.length, 0);
});

for (const mode of ['noEncoder', 'badStream', 'badDraw', 'badStop']) {
  test('capture errors remain private and release resources · ' + mode, async (t) => {
    const r = await rig(t, { [mode]: true });
    r.app.start();
    r.draw();
    r.app.stop();
    assert.equal(r.app.active, false);
    assert.equal(r.errors.length, 1);
    assert.ok(!r.errors[0].includes(forbidden));
    assert.equal(r.film.track.stops, mode === 'badStream' ? 0 : 1);
    assert.equal(r.timers.size, 0);
  });
}

test('the engineering scale is recorded only when inspecting real geometry', async (t) => {
  const r = await rig(t);
  const gauge = {
    a: [0.21, 0.51],
    b: [0.83, 0.51],
    marks: [
      [0.42, 0.51],
      [0.59, 0.51],
    ],
    alpha: 1,
    length: 3.749,
  };
  r.app.start();
  r.draw({ phase: 'side', gauge });
  assert.ok(r.film.text.includes('SIDE VIEW'));
  assert.ok(r.film.text.includes('3.7 train lengths'));
  r.draw({ phase: 'replay', gauge });
  assert.ok(r.film.text.includes('REPLAY'));
  assert.ok(r.film.text.includes('3.7 train lengths'));
  for (const snapshot of [
    { phase: 'align', gauge },
    { phase: 'replay', state: 'lost', gauge },
    { phase: 'side', gauge: { ...gauge, marks: [[NaN, 3]] } },
    { phase: 'replay', gauge: { ...gauge, length: forbidden } },
  ]) {
    r.draw(snapshot);
    assert.ok(!r.film.text.join(' ').includes('train lengths'));
    assert.ok(!r.film.text.join(' ').includes(forbidden));
  }
  assert.deepEqual(r.errors, []);
});

test('a folded gap is annotated with a bounded measurement only when live and visible', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw({ phase: 'fold', span: 3.702, message: 'Blink joined rail' });
  assert.ok(r.film.text.includes('3.7 TRAIN LENGTHS'));
  assert.ok(r.film.text.includes('Blink joined rail'));
  for (const n of ['oopsy', Number.POSITIVE_INFINITY, NaN, -6, 43, 0, null, {}]) {
    r.draw({ phase: 'fold', span: n, message: '' });
    assert.ok(r.film.text.includes('LOCKED IN'));
    assert.ok(!r.film.text.some((x) => x.includes('TRAIN LENGTHS')));
  }
  r.draw({ phase: 'fold', span: 3.702, state: 'lost' });
  assert.ok(r.film.text.includes('INPUT PAUSED'));
  assert.ok(!r.film.text.includes('3.7 TRAIN LENGTHS'));
  r.draw({ phase: 'cross', leaning: true }, 1800);
  assert.ok(r.film.text.includes('Head-controlled view'));
});
test('an unspent blink stays distinct from a measured join', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw({ blinks: 1, blinkSource: 'blink', phase: 'align', aligned: false, message: 'Blink off target' });
  assert.ok(r.film.text.includes('Blink off target'));
  r.draw({
    blinks: 1,
    blinkSource: 'blink',
    phase: 'align',
    aligned: true,
    message: 'Hold to join',
    holding: 0.7,
  });
  assert.ok(r.film.text.includes('Hold to join'));
  assert.ok(!r.film.text.includes('Blink joined rail'));
  r.draw({ blinks: 1, phase: 'align', aligned: true, message: 'Hold to join', holding: 'not a number' });
  assert.ok(r.film.text.includes('Hold to join'));
});

test('the chapter rail contains bounded game milestones and no raw sensor data', async (t) => {
  const r = await rig(t);
  r.app.start();
  const phase = (phase, message, delay = 100) => r.draw({ phase, message }, delay);
  phase('greet', 'Pip blinked back');
  phase('greet', 'Pip blinked back', 10);
  r.draw({ phase: 'align', message: 'Blink off target', aligned: false, apiKey: forbidden }, 120);
  phase('align', 'Blink to join');
  phase('fold', 'Blink joined rail', 150);
  phase('fold', 'Blink joined rail', 140);
  phase('cross', '', 1200);
  phase('arrived', '', 820);
  phase('replay', '', 920);
  phase('paused', 'Dwell joined rail');
  r.draw({ phase: 'fold', state: 'lost', message: 'Dwell joined rail' });
  phase('photo', forbidden);
  r.app.stop();
  r.codec.data('game');
  r.codec.finish();
  const [{ bookmarks, seconds }] = r.clips;
  assert.deepEqual(
    bookmarks.map((m) => m.kind),
    ['wave', 'aligned', 'blink', 'cross', 'arrived', 'inspect']
  );
  for (const [i, b] of bookmarks.entries()) {
    assert.deepEqual(Object.keys(b).sort(), ['kind', 'time']);
    assert.ok(b.time >= 0 && b.time <= seconds && (!i || b.time >= bookmarks[i - 1].time));
  }
});
test('small video captions keep manual, held and blink events distinct', async (t) => {
  const r = await rig(t);
  r.app.start();
  for (const [method, caption] of [
    ['Key', 'Manual join'],
    ['Dwell', 'Steady hold accepted'],
    ['Blink', 'Blink accepted'],
  ]) {
    r.draw({ phase: 'fold', message: method + ' joined rail' });
    assert.ok(r.film.text.includes(caption));
    r.draw({ phase: 'fold', message: method + ' joined rail', span: 3.699 });
    assert.ok(r.film.text.includes('Original gap  ·  3.7 train lengths'));
    r.draw({ phase: 'paused', message: method + ' joined rail' });
    assert.ok(!r.film.text.includes(caption));
  }
  r.advance(250);
  r.app.stop();
  r.codec.data('clip');
  r.codec.finish();
  assert.deepEqual(
    r.clips[0].bookmarks.map((b) => b.kind),
    ['key', 'hold', 'blink']
  );
});

test('a clip begun mid-gesture never claims a blink, manual join, wave or hold before the take', async (t) => {
  const r = await rig(t);
  for (const [phase, message, kind] of [
    ['greet', 'Pip blinked back', 'wave'],
    ['align', 'Blink caught star', 'star'],
    ['fold', 'Dwell joined rail', 'hold'],
    ['fold', 'Blink joined rail', 'blink'],
    ['fold', 'Key joined rail', 'key'],
  ]) {
    const start = { ...live, phase, message, aligned: false };
    assert.ok(r.app.start(r.source, start));
    for (let i = 0; i < 3; i++) {
      r.draw(start, 100);
      assert.ok(!r.film.text.includes(message), message);
    }
    r.draw({ phase: 'align', message: 'Move to align', aligned: false }, 100);
    r.draw({ ...start, blinks: start.blinks + 1 }, 100);
    assert.ok(r.film.text.includes(message), message);
    r.advance(250);
    r.app.stop();
    r.codec.data('clip');
    r.codec.finish();
    const { bookmarks } = r.clips.at(-1);
    assert.deepEqual(
      bookmarks.map((m) => m.kind),
      [kind]
    );
    assert.ok(bookmarks[0].time >= 0.49);
  }
});

test('the action column keeps its accepted source when an opposite-source blink follows', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw({ blinks: 0, blinkSource: '' });
  for (const [source, other, credit, wrong] of [
    ['blink', 'eyes', 'SDK BLINK', 'Lid movement'],
    ['eyes', 'blink', 'LID MOVEMENT', 'SDK blink'],
  ]) {
    const common = { phase: 'fold', aligned: false, message: 'Blink joined rail', actionSource: source };
    r.draw({ ...common, blinks: 1, blinkSource: source });
    assert.ok(r.film.text.includes(credit));
    r.draw({ ...common, blinks: 2, blinkSource: other, span: 3.699 }, 400);
    assert.ok(r.film.text.includes('2 BLINKS'));
    assert.ok(r.film.text.includes('Blink joined rail'));
    assert.ok(r.film.text.includes(credit));
    assert.ok(r.film.text.includes('Original gap  ·  3.7 train lengths'));
    assert.ok(!r.film.text.includes(wrong));
    r.draw({ blinks: 2, phase: 'fold', message: '', blinkSource: other }, 450);
    assert.ok(r.film.text.includes(credit));
    r.draw({ blinks: 2, phase: 'cross', message: '', blinkSource: other }, 550);
    assert.ok(r.film.text.includes(wrong));
    assert.ok(!r.film.text.includes(credit));
    r.draw({ phase: 'align', message: 'Move to align', blinks: 0, aligned: false }, 280);
  }
  r.draw({ actionSource: forbidden, phase: 'fold', message: 'Blink joined rail' });
  assert.ok(!r.film.text.join(' ').includes(forbidden));
  assert.ok(r.film.text.includes('LOCKED IN'));
});
test('manual and held actions never inherit a blink credit', async (t) => {
  const r = await rig(t);
  r.app.start();
  for (const event of ['Dwell joined rail', 'Key joined rail', 'Key caught star']) {
    r.draw({
      message: event,
      phase: event.includes('star') ? 'align' : 'fold',
      actionSource: 'eyes',
      blinkSource: 'blink',
    });
    assert.ok(r.film.text.includes(event));
    assert.ok(!r.film.text.includes('LID MOVEMENT'));
    assert.ok(r.film.text.includes('SDK blink'));
  }
});
test('the one-switch ticket distinguishes automatic steering and a player blink', async (t) => {
  const r = await rig(t);
  r.app.start();
  r.draw({ scanning: true, phase: 'align', message: 'Waiting for a match', aligned: false });
  assert.ok(r.film.text.includes('SCANNING'));
  assert.ok(r.film.text.includes('One switch  ·  Pip steers'));
  assert.ok(r.film.text.includes('One switch · blinks'));
  assert.ok(!r.film.text.includes('Live head position'));
  r.draw({ scanning: true, phase: 'align', aligned: true, message: 'Blink to join', scanLeft: 0.71 });
  assert.ok(r.film.text.includes('Blink to join'));
  r.draw({
    scanning: true,
    phase: 'fold',
    blinks: 1,
    blinkSource: 'blink',
    actionSource: 'blink',
    message: 'Blink joined rail',
  });
  assert.ok(r.film.text.includes('Blink joined rail'));
  assert.ok(r.film.text.includes('SDK BLINK'));
  assert.ok(!r.film.text.includes('Dwell joined rail'));
});
