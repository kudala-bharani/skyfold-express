'use strict';

// All camera inputs below are synthetic. No SDK session, API key or recorded
// face is required, including for the optional real protobuf wire test.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSensor } = require('../server/sensor.cjs');
const us = (ms) => 1_798_000_000_000_000 + Math.round(ms * 1000);
const processing = { kRunning: 3, kIdle: 1, kStopping: 4, kError: 5 };
const validation = {
  kOk: 0,
  kNoFaceFound: 1,
  kMultipleFacesFound: 2,
  kFaceNotCentered: 3,
  kTooDark: 5,
  kTooBright: 6,
  kCameraTuning: 10,
  kFrameRateTooLow: 11,
  kExcessiveMotion: 12,
};
const secret = 'TEST_ONLY_DO_NOT_RELAY';

function mesh(ms, options = {}) {
  const { span = 100, x = 0, y = 0, left = 1, right = 1, reset = false, stable = true } = options;
  const points = Array(478).fill({ x: 0, y: 0 });
  // x and y in units of eye separation. Positive is player's right and up.
  const place = (i, u, v) => {
    points[i] = { x: 640 + (u - x) * span, y: 360 + (v - y) * span };
  };
  place(33, -0.72, 0);
  place(133, -0.28, 0);
  place(362, 0.28, 0);
  place(263, 0.72, 0);
  for (const [top, bottom, u, aperture] of [
    [159, 145, -0.5, left],
    [158, 153, -0.43, left],
    [386, 374, 0.5, right],
    [385, 380, 0.43, right],
  ]) {
    place(top, u, -0.062 * aperture);
    place(bottom, u, 0.062 * aperture);
  }
  if (options.noLids) for (const i of [159, 145, 386, 374]) points[i] = { x: 0, y: 0 };
  if (options.corrupt) points[33] = { x: NaN, y: Infinity };
  return { timestamp: us(ms), value: points, stable, reset };
}

const flag = (ms, detected = false, stable = true) => ({ timestamp: us(ms), detected, stable });

function harness(
  t,
  { apiKey = secret, cameraId, codec = null, startError, startupMs = 0, failDestroy = false } = {}
) {
  const callbacks = {},
    states = [],
    poses = [],
    blinks = [];
  const calls = { loads: 0, starts: 0, stops: 0, destroyed: 0 };
  let ms = 0,
    monitor;
  t.mock.method(performance, 'now', () => ms);
  t.mock.method(globalThis, 'setInterval', (callback) => {
    monitor = callback;
    return { unref() {} };
  });
  const sdk = {
    ProcessingStatus: processing,
    ValidationCode: validation,
    SmartSpectraErrorCode: {
      kInputUnavailable: 7,
      kAuthenticationFailed: 2,
      kCreditExhausted: 4,
      kMetricNotAuthorized: 13,
    },
    MetricType: { FACE_LANDMARKS: 11, BLINKING: 12 },
    SmartSpectraLogLevel: { kNone: 4 },
    CameraSelection: { default: { kind: 'default' }, byId: (id) => ({ kind: 'byId', id }) },
    decodeMetrics: codec?.decodeMetrics || ((v) => v),
    SmartSpectraSDK: class {
      constructor(opts) {
        calls.options = opts;
      }
      useCamera(...args) {
        calls.camera = args;
      }
      on(name, fn) {
        callbacks[name] = fn;
      }
      start() {
        calls.starts++;
        ms += startupMs;
        if (startError) throw startError;
      }
      async stopAsync() {
        calls.stops++;
        if (startError) throw startError;
      }
      async destroy() {
        calls.destroyed++;
        if (failDestroy) throw Error(secret);
      }
    },
  };
  const sensor = createSensor(
    {
      apiKey,
      cameraId,
      onStatus: (s) => states.push(s),
      onPose: (p) => poses.push(p),
      onBlink: (b) => blinks.push(b),
    },
    () => {
      calls.loads++;
      return sdk;
    }
  );
  t.after(() => sensor.stop());
  const validate = (code, at = ms) => callbacks.validationStatus(code, us(at), secret);
  function packet(landmarks, blinking, timestamp = ms) {
    const sample = { face: { landmarks, blinking } };
    callbacks.metrics(codec ? codec.Metrics.encode(sample).finish() : sample, us(timestamp));
  }
  function frame(o = {}) {
    ms += o.dt ?? 33;
    packet(o.noPose ? [] : [mesh(ms, o)], o.noFlag ? [] : [flag(ms, o.closed, o.validFlag)]);
  }
  function many(n, o = {}) {
    for (let i = 0; i < n; i++) frame(o);
  }
  async function boot() {
    await sensor.start();
    callbacks.processingStatus(processing.kRunning);
    validate(validation.kOk);
  }
  async function ready(o) {
    await boot();
    many(24, o);
    assert.equal(states.at(-1).state, 'ready');
  }
  return {
    sensor,
    callbacks,
    states,
    poses,
    blinks,
    calls,
    boot,
    ready,
    frame,
    many,
    packet,
    validate,
    advance(delta) {
      ms += delta;
    },
    tick(delta) {
      ms += delta;
      monitor();
    },
    get now() {
      return ms;
    },
    get state() {
      return states.at(-1)?.state;
    },
  };
}

test('lazy start requests only landmarks and blinking, emits only public values and drains once', async (t) => {
  const r = harness(t);
  assert.equal(r.calls.loads, 0);
  assert.equal(r.sensor.recenter(), false);
  await r.ready();
  await r.sensor.start();
  assert.equal(r.calls.starts, 1);
  assert.deepEqual(r.calls.options, {
    apiKey: secret,
    requestedMetrics: [11, 12],
    enableTelemetry: false,
    enableAccumulatedOutput: false,
    logLevel: 4,
  });
  assert.deepEqual(r.calls.camera, [{ kind: 'default' }, { fps: 30 }]);
  assert.deepEqual(Object.keys(r.callbacks).sort(), [
    'error',
    'metrics',
    'processingStatus',
    'validationStatus',
  ]);
  assert.deepEqual(
    r.states.map((s) => s.state),
    ['starting', 'calibrating', 'ready']
  );
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
  r.frame({ closed: true });
  r.validate(validation.kTooDark);
  r.validate(validation.kTooDark);
  r.validate(validation.kTooBright);
  assert.equal(r.states.length, 5);
  assert.notEqual(r.states.at(-1).message, r.states.at(-2).message);
  const n = r.poses.length;
  const stopping = r.sensor.stop();
  r.validate(validation.kOk);
  r.many(30);
  r.callbacks.error(2, secret);
  await Promise.all([stopping, r.sensor.stop()]);
  assert.equal(r.poses.length, n);
  assert.deepEqual(r.blinks, [{ source: 'blink', ageMs: 0 }]);
  assert.equal(r.state, 'stopped');
  assert.equal(r.calls.stops, 1);
  assert.equal(r.calls.destroyed, 1);
  assert.ok(r.states.every((s) => Object.keys(s).sort().join() === 'message,state'));
  assert.ok(!JSON.stringify([r.states, r.poses, r.blinks]).includes(secret));
});

test('an explicit camera ID is kept intact, never exposed and never replaced with the default', async (t) => {
  const cameraId = '  TEST_ONLY/USB Camera:2  ';
  const r = harness(t, { cameraId });
  await r.ready();
  r.callbacks.error(7, cameraId, false);
  await r.sensor.stop();
  assert.deepEqual(r.calls.camera, [{ kind: 'byId', id: cameraId }, { fps: 30 }]);
  assert.equal(r.calls.starts, 1);
  assert.equal(r.calls.destroyed, 1);
  assert.equal(r.state, 'error');
  assert.match(r.states.at(-1).message, /Selected camera unavailable/);
  assert.ok(!JSON.stringify(r.states).includes(cameraId.trim()));
});

test('malformed explicit camera requests fail before loading the SDK', async () => {
  for (const cameraId of [null, 0, {}, '', '  ', 'camera\0extra']) {
    const states = [];
    let loads = 0;
    const sensor = createSensor(
      {
        apiKey: secret,
        cameraId,
        onStatus: (s) => states.push(s),
      },
      () => {
        loads++;
      }
    );
    await sensor.start();
    assert.equal(loads, 0);
    assert.equal(states.length, 1);
    assert.equal(states[0].state, 'error');
    assert.match(states[0].message, /Selected camera unavailable/);
  }
});

test('no readiness before running, validation OK and a quiet half second', async (t) => {
  const r = harness(t);
  await r.sensor.start();
  r.many(24);
  r.callbacks.processingStatus(processing.kRunning);
  r.many(24);
  assert.equal(r.state, 'starting');
  r.validate(validation.kOk);
  for (let i = 0; i < 36; i++) r.frame({ x: i % 2 ? 0.14 : -0.14 });
  assert.equal(r.state, 'calibrating');
  assert.equal(r.poses.length, 0);
  r.many(25, { x: 0.1 });
  assert.equal(r.state, 'ready');
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
});

test('slow camera startup leaves the full tracking timeout after start returns', async (t) => {
  const r = harness(t, { startupMs: 29_900 });
  await r.boot();
  r.tick(100);
  r.many(18);
  assert.equal(r.state, 'ready');
  r.tick(29_999);
  assert.equal(r.state, 'lost');
  r.tick(1);
  await r.sensor.stop();
  assert.equal(r.state, 'error');
  assert.match(r.states.at(-1).message, /No reliable tracking/);
});

test('one lighting warning pauses calibration without losing the preceding good samples', async (t) => {
  const r = harness(t);
  await r.boot();
  r.many(14);
  r.validate(validation.kTooDark);
  r.frame({ closed: true, x: 1 });
  assert.equal(r.state, 'lost');
  r.validate(validation.kOk);
  r.many(2, { closed: true });
  assert.equal(r.state, 'calibrating');
  assert.equal(r.poses.length, 0);
  r.frame({ closed: true });
  assert.equal(r.state, 'ready');
  assert.deepEqual(r.poses, [{ x: 0, y: 0 }]);
  assert.deepEqual(r.blinks, []);
  r.many(2);
  r.frame({ closed: true });
  assert.equal(r.blinks.length, 1);
});

test('a tracker reset during a lighting warning discards partial calibration', async (t) => {
  const r = harness(t);
  await r.boot();
  r.many(14);
  r.validate(validation.kTooDark);
  r.frame({ reset: true });
  r.validate(validation.kOk);
  r.many(6);
  assert.equal(r.state, 'calibrating');
  assert.equal(r.poses.length, 0);
  r.many(12);
  assert.equal(r.state, 'ready');
});

for (const [description, code, frames] of [
  ['a 165 ms gap between good samples', validation.kTooBright, 4],
  ['a second brief warning', validation.kFaceNotCentered, 1],
  ['a missing face', validation.kNoFaceFound, 1],
  ['multiple faces', validation.kMultipleFacesFound, 1],
  ['excessive motion', validation.kExcessiveMotion, 1],
]) {
  test('partial calibration is discarded after ' + description, async (t) => {
    const r = harness(t);
    await r.boot();
    r.many(13);
    if (code === validation.kFaceNotCentered) {
      r.validate(validation.kTooDark);
      r.frame();
      r.validate(validation.kOk);
      r.frame();
    }
    r.validate(code);
    r.many(frames, { closed: true });
    r.validate(validation.kOk);
    r.many(6);
    assert.equal(r.state, 'calibrating');
    assert.equal(r.poses.length, 0);
    r.many(12);
    assert.equal(r.state, 'ready');
    assert.equal(r.blinks.length, 0);
  });
}

test('lower-rate landmark packets can still calibrate and a large scale change resets the reference', async (t) => {
  const r = harness(t);
  await r.ready({ dt: 80 });
  r.frame({ span: 175 });
  assert.equal(r.state, 'calibrating');
  r.many(10, { span: 175, dt: 80 });
  assert.equal(r.state, 'ready');
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
});

for (const span of [48, 156]) {
  test('mirrored movement, range, response and stable neutral at ' + span + ' pixels', async (t) => {
    const r = harness(t);
    await r.ready({ span });
    // Repeatable, alternating ~1% positional noise stays inside the dead zone.
    for (let i = 0; i < 50; i++) r.frame({ span, x: (i % 2 ? 1 : -1) * 0.01, y: 0.005 });
    assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
    r.frame({ span, x: 0.63, y: 0.47 });
    assert.ok(r.poses.at(-1).x > 0.7 && r.poses.at(-1).y > 0.7);
    r.many(8, { span, x: 0.63, y: 0.47 });
    assert.ok(r.poses.at(-1).x > 0.98 && r.poses.at(-1).y > 0.98);
    r.many(12, { span, x: -1.3, y: -1.1 });
    assert.ok(r.poses.at(-1).x < -0.98 && r.poses.at(-1).y < -0.98);
    r.many(24, { span, x: 0.315, y: -0.235 });
    assert.ok(Math.abs(r.poses.at(-1).x - 0.5) < 0.025);
    assert.ok(Math.abs(r.poses.at(-1).y + 0.5) < 0.025);
    assert.ok(r.poses.every((p) => Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1));
  });
}

test('recenter recalibrates, a detector reset or a different face discards the previous center', async (t) => {
  const r = harness(t);
  await r.ready();
  const shift = { x: 0.35, y: 0.2 };
  r.many(8, shift);
  assert.equal(r.sensor.recenter(), true);
  assert.equal(r.state, 'calibrating');
  assert.equal(r.sensor.recenter(), false);
  r.frame({ ...shift, closed: true });
  assert.equal(r.blinks.length, 0);
  r.many(20, shift);
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
  r.frame({ reset: true });
  assert.equal(r.state, 'lost');
  r.many(3);
  assert.equal(r.state, 'calibrating');
  r.many(18);
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
  r.validate(validation.kMultipleFacesFound);
  r.many(4, { closed: true });
  assert.equal(r.state, 'lost');
  r.validate(validation.kOk);
  r.many(4, shift);
  assert.equal(r.state, 'calibrating');
  r.many(24, shift);
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
});

test('a warning disarms immediately, old statuses and delayed samples cannot smuggle in a blink', async (t) => {
  const r = harness(t);
  await r.ready();
  const end = r.now,
    count = r.poses.length;
  r.advance(33);
  r.validate(validation.kTooDark);
  r.validate(validation.kOk, end);
  r.many(3);
  assert.equal(r.state, 'lost');
  r.validate(validation.kOk);
  r.packet([mesh(end + 35), mesh(end + 66)], [flag(end + 35), flag(end + 66), flag(end + 99, true)]);
  r.packet([mesh(r.now + 1)], [flag(r.now + 1, true)], end);
  assert.equal(r.poses.length, count);
  r.frame({ closed: true });
  assert.equal(r.state, 'ready');
  assert.equal(r.blinks.length, 0);
  r.many(3);
  r.frame({ closed: true });
  assert.equal(r.blinks.length, 1);
});

test('ordered and overlapping sample batches emit the latest pose and one time-aligned native event', async (t) => {
  const r = harness(t);
  await r.ready();
  const prev = r.now,
    count = r.poses.length;
  r.advance(165);
  const samples = [33, 66, 99, 132, 165].map((d) => mesh(prev + d));
  const flags = [flag(prev + 66, true), flag(prev + 33), flag(prev + 99, true), flag(prev + 132)];
  r.packet(samples.reverse(), flags);
  r.packet(samples, flags);
  assert.deepEqual(r.blinks, [{ source: 'blink', ageMs: 99 }]);
  assert.equal(r.poses.length, count + 1);
  r.many(3);
  r.frame({ closed: true });
  assert.equal(r.blinks.length, 1);
  r.many(10);
  r.frame({ closed: true });
  r.many(24, { closed: true });
  assert.equal(r.blinks.length, 2);
});

test('bilateral closure and reopening works without a binary edge and never double counts it', async (t) => {
  const r = harness(t);
  await r.ready({ noFlag: true });
  const shut = { left: 0.16, right: 0.21, noFlag: true };
  r.many(2, shut);
  assert.equal(r.blinks.length, 0);
  r.frame({ noFlag: true });
  assert.deepEqual(r.blinks, [{ source: 'eyes', ageMs: 66 }]);
  r.many(14);
  r.frame({ ...shut, noFlag: false, closed: true });
  r.frame(shut);
  r.frame();
  r.many(2);
  assert.deepEqual(r.blinks[1], { source: 'blink', ageMs: 0 });
  assert.equal(r.blinks.length, 2);
});

test('the binary flag still works when lid measurements are unavailable', async (t) => {
  const r = harness(t);
  await r.ready({ noLids: true });
  r.frame({ noLids: true, closed: true });
  r.many(20, { noLids: true, closed: true });
  assert.deepEqual(r.blinks, [{ source: 'blink', ageMs: 0 }]);
});

test('simultaneous SDK cues choose the native edge, with one event per closure', async (t) => {
  const r = harness(t);
  await r.ready();
  const onsets = [];
  for (let i = 0; i < 20; i++) {
    r.many(15);
    const start = r.now;
    r.advance(99);
    const closed = { left: 0.05, right: 0.1 };
    const frames = [mesh(start + 33, closed), mesh(start + 66, closed), mesh(start + 99)];
    const flags = [flag(start + 33, true), flag(start + 66, true), flag(start + 99)];
    r.packet(frames, flags);
    r.packet(frames, flags);
    onsets.push({ source: 'blink', ageMs: 66 });
  }
  assert.deepEqual(r.blinks, onsets);
});

test('no event for one eye, absent lid points, long closure, unstable detection or lost framing', async (t) => {
  const r = harness(t);
  await r.ready();
  for (const o of [{ left: 0.1 }, { noLids: true }, { closed: true, validFlag: false }]) {
    r.frame(o);
    r.many(15);
  }
  r.many(14, { left: 0.1, right: 0.1 });
  r.many(14);
  r.frame({ left: 0.1, right: 0.1 });
  r.frame({ stable: false, closed: true });
  assert.equal(r.state, 'lost');
  r.frame({ corrupt: true });
  r.many(6);
  assert.equal(r.blinks.length, 0);
  r.many(15);
  r.validate(validation.kNoFaceFound);
  r.many(10, { closed: true });
  assert.equal(r.state, 'lost');
  assert.equal(r.blinks.length, 0);
});

test('stale input does not score, signal loss pauses output and a stall releases the SDK', async (t) => {
  const r = harness(t);
  await r.ready();
  r.advance(320);
  r.packet([], [flag(r.now - 282, true)]);
  assert.equal(r.blinks.length, 0);
  r.tick(240);
  assert.equal(r.state, 'lost');
  const n = r.poses.length;
  r.packet([mesh(r.now - 510)], [flag(r.now - 510, true)]);
  assert.equal(r.poses.length, n);
  r.tick(30_000);
  await r.sensor.stop();
  assert.equal(r.state, 'error');
  assert.equal(r.calls.destroyed, 1);
});

test('a fresh binary sample never turns an old pose into a current position', async (t) => {
  const r = harness(t);
  await r.ready();
  const start = r.now,
    before = r.poses.length;
  // Simulate asynchronous SDK series where the blink stream keeps up but the
  // latest landmark in each packet is more than half a second old.
  r.advance(620);
  for (let i = 1; i <= 4; i++) {
    r.packet([mesh(start + 33 * i, { x: 0.6 })], [flag(r.now, i === 4)]);
    r.advance(33);
  }
  assert.equal(r.state, 'lost');
  assert.equal(r.poses.length, before);
  assert.equal(r.blinks.length, 0);
  r.frame();
  assert.equal(r.state, 'ready');
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
});

test('late batches cannot count stale actions and a long interruption needs a new neutral pose', async (t) => {
  const r = harness(t);
  await r.ready();
  const start = r.now;
  r.advance(396);
  const times = Array.from({ length: 12 }, (_, i) => start + (i + 1) * 33);
  r.packet(
    times.map((ms) => mesh(ms)),
    times.map((ms, i) => flag(ms, i === 0))
  );
  assert.equal(r.blinks.length, 0);
  r.tick(1400);
  assert.equal(r.state, 'lost');
  const newPosition = { x: -0.37, y: 0.26 };
  r.many(4, newPosition);
  assert.equal(r.state, 'calibrating');
  r.many(18, newPosition);
  assert.deepEqual(r.poses.at(-1), { x: 0, y: 0 });
});

test('blank key never loads the SDK and start errors never expose native details', async (t) => {
  const missing = createSensor(
    {
      apiKey: ' ',
      onStatus: (status) => {
        assert.equal(status.state, 'error');
      },
    },
    () => assert.fail('SDK should not load')
  );
  await missing.start();
  const r = harness(t, { startError: Object.assign(Error(secret), { code: 7 }) });
  await r.sensor.start();
  assert.equal(r.state, 'error');
  assert.match(r.states.at(-1).message, /camera permission/i);
  assert.equal(r.states.at(-1).cleanupFailed, false);
  assert.ok(!JSON.stringify(r.states).includes(secret));
  assert.equal(r.calls.destroyed, 1);
});

test('specific error during native drain supersedes a generic end-of-stream status', async (t) => {
  const r = harness(t);
  await r.boot();
  r.callbacks.processingStatus(processing.kError);
  await Promise.resolve();
  r.callbacks.error(13, secret, false);
  await r.sensor.stop();
  assert.deepEqual(r.states.at(-1), {
    state: 'error',
    cleanupFailed: false,
    message: 'Check your key’s access to face landmarks and blinking.',
  });
  assert.equal(r.states.filter((s) => s.state === 'error').length, 1);
  assert.equal(r.calls.destroyed, 1);
});

test('native errors and cleanup failures are terminal and sanitize the output', async (t) => {
  const r = harness(t, { failDestroy: true });
  await r.ready();
  r.callbacks.error(4, secret, false);
  r.callbacks.processingStatus(processing.kError);
  await r.sensor.stop();
  assert.equal(r.state, 'error');
  assert.equal(r.states.at(-1).cleanupFailed, true);
  assert.match(r.states.at(-1).message, /Quit the local game server/);
  assert.ok(!JSON.stringify(r.states).includes(secret));
  assert.equal(r.calls.destroyed, 1);
});

test('failed destruction is explicit even during an ordinary player stop', async (t) => {
  const r = harness(t, { failDestroy: true });
  await r.ready();
  await Promise.all([r.sensor.stop(), r.sensor.stop()]);
  assert.deepEqual(r.states.at(-1), {
    state: 'error',
    cleanupFailed: true,
    message: 'Could not confirm camera shutdown. Quit the local game server.',
  });
  assert.equal(
    r.states.some(({ state }) => state === 'stopped'),
    false
  );
  assert.equal(r.calls.destroyed, 1);
});

let codec;
try {
  codec = require('@smartspectra/node-sdk/messages');
} catch (e) {
  if (
    e.code !== 'MODULE_NOT_FOUND' ||
    !e.message.includes("Cannot find module '@smartspectra/node-sdk/messages'")
  )
    throw e;
}
test(
  'actual Presage protobuf, synthetic landmarks and binary blink, corrupt frames fail closed',
  {
    skip: !codec && 'Run npm ci to test the Presage wire format',
  },
  async (t) => {
    const r = harness(t, { codec });
    await r.ready();
    r.many(5, { x: 0.315 });
    assert.ok(r.poses.at(-1).x > 0.45);
    r.frame({ closed: true });
    assert.deepEqual(r.blinks, [{ source: 'blink', ageMs: 0 }]);
    r.callbacks.metrics(Buffer.from([0x12, 0xff]), us(r.now + 33));
    assert.equal(r.state, 'lost');
  }
);

test(
  '14,400 moving synthetic frames, 4,800 replays and 150 alternating blink events',
  {
    skip: !codec && 'Run npm ci for the extended Presage packet test',
  },
  async (t) => {
    const r = harness(t, { codec });
    await r.boot();
    let seed = 28191,
      expected = 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i = 0; i < 14_400; i++) {
      r.advance(30 + 7 * random());
      const phase = i % 96,
        useNative = i % 192 >= 96;
      const eye = phase >= 23 && phase < 26 ? 0.1 : 0.95 + 0.12 * random();
      const m = mesh(r.now, {
        x: 0.43 * Math.sin(Math.max(0, i - 60) / 53),
        y: 0.29 * Math.sin(Math.max(0, i - 60) / 27),
        span: 92 + 3 * Math.sin(i / 120),
        left: eye + 0.1 * random(),
        right: eye,
      });
      for (const k of [33, 133, 263, 362, 158, 159, 153, 145, 385, 386, 374, 380]) {
        m.value[k].x += 2 * random() - 1;
        m.value[k].y += 2 * random() - 1;
      }
      const flags = [flag(r.now, useNative && eye < 0.4)];
      r.packet([m], flags);
      if (i % 3 === 0) r.packet([m], flags);
      // Each detected edge or reopening must arrive on its expected frame.
      if (phase === (useNative ? 23 : 26)) {
        expected++;
        assert.equal(r.blinks.at(-1)?.source, useNative ? 'blink' : 'eyes');
      }
      assert.equal(r.blinks.length, expected);
    }
    assert.equal(expected, 150);
    assert.ok(r.poses.length > 14_360 && r.poses.length < 14_400);
    assert.ok(r.poses.every((p) => Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1));
    assert.deepEqual(
      r.states.map((s) => s.state),
      ['starting', 'calibrating', 'ready']
    );
  }
);
