'use strict';

// Every camera below is an injected test double. No key or capture device needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { Readable } = require('node:stream');
const { createGameServer } = require('../server.cjs');

const consent = { apiKey: 'test-placeholder-never-expose', consent: true };
const budget = { timeout: 6000 };
const release = 'Could not confirm camera shutdown. Quit the local game server.';

async function setup(t, overrides = {}) {
  const devices = [];
  const app = createGameServer({
    envKey: '',
    sdkInstalled: true,
    createSensor(options) {
      const device = {
        ...options,
        stops: 0,
        resets: 0,
        async start() {
          this.onStatus({ state: 'starting', message: 'Starting.' });
        },
        async stop() {
          this.stops++;
          this.onStatus({ state: 'stopped', message: 'Camera off.' });
        },
        recenter() {
          this.resets++;
          this.onStatus({ state: 'calibrating', message: 'Hold still.' });
          return true;
        },
      };
      devices.push(device);
      return device;
    },
    ...overrides,
  });
  const url = await app.listen(0);
  t.after(() => app.shutdown());
  const get = (name, headers) => fetch(url + name, { headers });
  const post = (name, body = {}, headers = {}) =>
    fetch(url + '/api/' + name, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { Origin: url, 'Content-Type': 'application/json', 'X-Skyfold': '1', ...headers },
    });
  async function connect() {
    const response = await get('/api/events', { Accept: 'text/event-stream' });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/event-stream/);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    async function next() {
      while (true) {
        const end = buffer.indexOf('\n\n');
        if (end < 0) {
          const { value, done } = await reader.read();
          assert.equal(done, false, 'expected a sensor event');
          buffer += value;
          continue;
        }
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (line.startsWith('data: ')) return JSON.parse(line.slice(6));
      }
    }
    return { next, close: () => reader.cancel() };
  }
  return { app, devices, url, get, post, connect };
}

test('only the embedded build is readable, without exposing the rest of the folder', budget, async (t) => {
  const { url, get, devices } = await setup(t);
  const entry = path.resolve(__dirname, '../dist/index.html');
  // A virtual HTML fixture keeps this test independent of the bundler and art assets.
  const bytes = Buffer.from('<!doctype html><title>Test game</title>');
  const reads = [];
  t.mock.method(fs, 'realpath', async (file) => file);
  t.mock.method(fs, 'open', async (file) => {
    reads.push(file);
    return {
      stat: async () => ({ size: bytes.length, isFile: () => true }),
      createReadStream: () => Readable.from([bytes]),
      close: async () => {},
    };
  });
  for (const route of ['/', '/index.html', '/?play=1']) {
    const reply = await get(route);
    assert.equal(reply.status, 200, route);
    assert.equal(await reply.text(), bytes.toString());
    assert.match(reply.headers.get('content-type'), /text\/html/);
    assert.equal(reply.headers.get('cache-control'), 'no-store');
    assert.equal(reply.headers.get('access-control-allow-origin'), null);
    assert.match(reply.headers.get('permissions-policy'), /camera=\(\)/);
    const csp = reply.headers.get('content-security-policy');
    assert.match(csp, /script-src [^;]*'unsafe-inline'/);
    assert.match(csp, /style-src [^;]*'unsafe-inline'/);
    for (const target of ['connect', 'font', 'media', 'img']) {
      assert.ok(csp.includes(target + "-src 'self' data: blob:"));
    }
    assert.doesNotMatch(csp, /https?:|unsafe-eval/);
    assert.match(csp, /frame-ancestors 'none'/);
  }
  const head = await fetch(url + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal(Number(head.headers.get('content-length')), bytes.length);
  for (const route of [
    '/.env',
    '/dist/index.html',
    '/src/main.js',
    '/server.cjs',
    '/server/sensor.cjs',
    '/package.json',
    '/assets/map.png',
    '/node_modules/three/package.json',
    '/tests/server.test.cjs',
    '/index.html/other',
    '/%2e%2e%2fserver.cjs',
    '/api/unknown',
  ]) {
    assert.equal((await get(route)).status, 404, route);
  }
  assert.deepEqual(reads, Array(4).fill(entry));
  assert.equal(devices.length, 0);
});

test('a missing or symlinked build never falls through to other project files', budget, async (t) => {
  const { get } = await setup(t);
  const real = t.mock.method(fs, 'realpath', async () => {
    throw new Error(consent.apiKey);
  });
  const missing = await get('/');
  assert.equal(missing.status, 503);
  const text = await missing.text();
  assert.match(text, /npm run build/);
  assert.ok(!text.includes(consent.apiKey));
  real.mock.mockImplementation(async () => path.resolve(__dirname, '../server.cjs'));
  assert.equal((await get('/index.html')).status, 404);
});

test(
  'exclusive loopback host, same origin, explicit consent, small JSON and a connected stream',
  budget,
  async (t) => {
    const { devices, post, connect, get, url } = await setup(t);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const wrongHost = await new Promise((resolve, reject) => {
      http
        .get(url + '/api/status', { headers: { Host: 'unrelated.invalid' } }, (res) => {
          res.resume();
          resolve(res.statusCode);
        })
        .on('error', reject);
    });
    assert.equal(wrongHost, 403);
    assert.equal((await get('/api/events', { Origin: 'https://unrelated.invalid' })).status, 403);
    assert.equal((await post('start', consent)).status, 409);
    await connect();
    assert.equal((await get('/api/events')).status, 409);
    for (const action of ['start', 'recenter', 'stop']) {
      assert.equal((await get('/api/' + action)).status, 405);
      assert.equal((await post(action, consent, { Origin: 'null' })).status, 403);
      assert.equal((await post(action, consent, { 'X-Skyfold': '' })).status, 403);
      assert.equal((await post(action, consent, { 'Content-Type': 'text/plain' })).status, 415);
    }
    for (const body of [
      {},
      null,
      [],
      '{bad',
      { consent: true },
      { ...consent, consent: 'true' },
      { ...consent, apiKey: 'x'.repeat(5000) },
      { ...consent, apiKey: 'x'.repeat(2100) },
      { ...consent, apiKey: 'x\nother' },
      { ...consent, apiKey: ['x'] },
    ]) {
      assert.equal((await post('start', body)).status, 400);
    }
    assert.equal((await post('recenter')).status, 409);
    assert.equal(devices.length, 0);
  }
);

test('the event channel exposes only normalized controls and human-readable statuses', budget, async (t) => {
  const { devices, post, get, connect } = await setup(t);
  const events = await connect();
  assert.equal((await post('start', consent)).status, 202);
  assert.equal((await events.next()).state, 'starting');
  assert.equal((await post('start', consent)).status, 409);
  assert.equal(devices.length, 1);
  const sensor = devices[0];
  assert.equal(sensor.apiKey, consent.apiKey);
  sensor.onStatus({ state: 'irrelevant', message: 'ignore' });
  sensor.onStatus({ state: 'ready', message: 'Ready.', excluded: consent.apiKey });
  sensor.onPose({ x: 0, y: NaN });
  sensor.onPose({ x: Infinity, y: 0 });
  sensor.onPose({ x: '0', y: 0 });
  sensor.onPose({ x: 1.2, y: -3 });
  sensor.onPose({ x: -1, y: 0.75, image: 'pixels', extra: consent.apiKey });
  sensor.onBlink({ source: 'face', ageMs: 3 });
  sensor.onBlink({ source: 'eyes', ageMs: -4 });
  sensor.onBlink({ source: 'blink', ageMs: NaN });
  sensor.onBlink({ source: 'blink', ageMs: 0, landmarks: [1], extra: consent.apiKey });
  sensor.onBlink({ source: 'eyes', ageMs: 72.5 });
  sensor.onStatus({ state: 'lost', message: 'Try again.' });
  assert.deepEqual(await events.next(), { type: 'status', state: 'ready', message: 'Ready.' });
  assert.deepEqual(await events.next(), { type: 'pose', x: -1, y: 0.75 });
  assert.deepEqual(await events.next(), { type: 'blink', source: 'blink', ageMs: 0 });
  assert.deepEqual(await events.next(), { type: 'blink', source: 'eyes', ageMs: 72.5 });
  assert.equal((await events.next()).state, 'lost');
  assert.equal((await post('recenter')).status, 200);
  assert.equal((await events.next()).state, 'calibrating');
  assert.equal(sensor.resets, 1);
  sensor.recenter = () => false;
  assert.equal((await post('recenter')).status, 409);
  assert.equal((await post('stop')).status, 200);
  assert.equal((await events.next()).state, 'stopped');
  assert.equal((await post('stop')).status, 200);
  assert.equal(sensor.stops, 1);
  assert.equal((await post('recenter')).status, 409);
  assert.equal((await (await get('/api/status')).json()).hasKey, false);
  assert.equal((await post('start', { consent: true })).status, 400);
  assert.equal((await post('start', consent)).status, 202);
  assert.equal((await events.next()).state, 'starting');
  const disconnected = new Promise((resolve) => {
    devices[1].stop = () => {
      devices[1].stops++;
      resolve();
    };
  });
  await events.close();
  await disconnected;
  assert.equal(devices[1].stops, 1);
});

test(
  'a configured server key stays private, takes priority and cannot bypass the timer',
  budget,
  async (t) => {
    const key = 'test-environment-placeholder';
    const { devices, get, post, connect } = await setup(t, { envKey: key, limitMs: 60 });
    const status = await (await get('/api/status')).json();
    assert.ok(status.hasKey && status.sdkInstalled && status.available);
    assert.ok(!JSON.stringify(status).includes(key));
    const events = await connect();
    assert.equal((await post('start', { consent: false })).status, 400);
    assert.equal((await post('start', consent)).status, 202);
    assert.equal(devices[0].apiKey, key);
    assert.equal((await events.next()).state, 'starting');
    assert.equal((await events.next()).state, 'stopped');
    assert.equal(devices[0].stops, 1);
  }
);

test(
  'a closing device blocks a new start and late callbacks cannot affect the next run',
  budget,
  async (t) => {
    const { devices, post, connect } = await setup(t);
    const events = await connect();
    await post('start', consent);
    await events.next();
    const first = devices[0];
    let release;
    first.stop = () =>
      new Promise((resolve) => {
        first.stops++;
        release = resolve;
      });
    first.onStatus({ state: 'error', message: 'Device busy.' });
    assert.equal((await post('start', consent)).status, 409);
    assert.equal((await post('recenter')).status, 409);
    release();
    assert.deepEqual(await events.next(), { type: 'status', state: 'error', message: 'Device busy.' });
    assert.equal(first.stops, 1);
    await post('start', consent);
    await events.next();
    first.onBlink({ source: 'blink', ageMs: 10 });
    first.onPose({ x: 0, y: 0 });
    first.onStatus({ state: 'error', message: 'Old error.' });
    devices[1].onStatus({ state: 'ready', message: 'Ready.' });
    assert.equal((await events.next()).state, 'ready');
    await post('stop');
    assert.equal(devices[1].stops, 1);
  }
);

test('a quick stop supersedes an in-flight start whichever request body arrives first', budget, async (t) => {
  const { devices, url, post, connect } = await setup(t);
  const events = await connect();
  // 100 Continue gives a deterministic barrier after the headers reach
  // the local server, before the client sends the command body.
  async function delayed(action, data) {
    const payload = JSON.stringify(data);
    const request = http.request(url + '/api/' + action, {
      method: 'POST',
      headers: {
        Origin: url,
        'Content-Type': 'application/json',
        'X-Skyfold': '1',
        Expect: '100-continue',
        'Content-Length': Buffer.byteLength(payload),
      },
    });
    t.after(() => request.destroy());
    await once(request, 'continue');
    return async () => {
      const reply = once(request, 'response');
      request.end(payload);
      const [res] = await reply;
      res.resume();
      return res.statusCode;
    };
  }

  const finishStart = await delayed('start', consent);
  assert.equal((await post('stop')).status, 200);
  assert.equal(await finishStart(), 409);
  assert.equal(devices.length, 0);

  const finishStop = await delayed('stop', {});
  assert.equal((await post('start', consent)).status, 202);
  assert.equal((await events.next()).state, 'starting');
  assert.equal(await finishStop(), 200);
  assert.equal((await events.next()).state, 'stopped');
  assert.equal(devices[0].stops, 1);

  const finishDuplicate = await delayed('stop', {});
  assert.equal((await post('stop')).status, 200);
  assert.equal((await post('start', consent)).status, 202);
  assert.equal((await events.next()).state, 'starting');
  assert.equal(await finishDuplicate(), 200);
  assert.equal(devices[1].stops, 0);
});

test(
  'an unavailable SDK or a rejected startup cannot leak credentials or open another camera',
  budget,
  async (t) => {
    const absent = await setup(t, { sdkInstalled: false });
    await absent.connect();
    assert.equal((await absent.post('start', consent)).status, 503);
    assert.equal(absent.devices.length, 0);
    let stops = 0;
    const broken = await setup(t, {
      createSensor: ({ apiKey }) => ({
        async start() {
          throw new Error(apiKey);
        },
        async stop() {
          stops++;
        },
      }),
    });
    const events = await broken.connect();
    await broken.post('start', consent);
    const failure = await events.next();
    assert.equal(failure.state, 'error');
    assert.equal(stops, 1);
    assert.ok(!JSON.stringify(failure).includes(consent.apiKey));
  }
);

test('status, recenter and cleanup errors suppress sensitive details', budget, async (t) => {
  const { devices, post, connect } = await setup(t);
  const events = await connect();
  for (const op of ['status', 'recenter', 'stop']) {
    await post('start', consent);
    assert.equal((await events.next()).state, 'starting');
    const sensor = devices.at(-1);
    if (op === 'status') sensor.onStatus({ state: 'ready', message: 'Error ' + sensor.apiKey });
    else {
      sensor[op] = async () => {
        throw new Error(sensor.apiKey);
      };
      const reply = await post(op);
      assert.ok(!(await reply.text()).includes(consent.apiKey));
    }
    const failure = await events.next();
    assert.equal(failure.state, 'error');
    assert.ok(!JSON.stringify(failure).includes(consent.apiKey));
  }
});

test('a native cleanup warning remains visible even when the stop promise resolves', budget, async (t) => {
  const { devices, post, connect } = await setup(t);
  const events = await connect();
  await post('start', consent);
  await events.next();
  const sensor = devices[0];
  sensor.stop = async () => sensor.onStatus({ state: 'error', message: 'Sensitive ' + consent.apiKey });
  const reply = await post('stop');
  assert.equal(reply.status, 503);
  const failure = await events.next();
  assert.deepEqual(failure, { type: 'status', state: 'error', message: release, cleanupFailed: true });
  assert.ok(!JSON.stringify(failure).includes(consent.apiKey));
  assert.equal((await post('stop')).status, 503);
  assert.equal((await post('start', consent)).status, 503);
  assert.equal(devices.length, 1);
});

test(
  'a spontaneous destruction failure blocks new controllers even after the session is gone',
  budget,
  async (t) => {
    const { devices, post, get, connect } = await setup(t, { envKey: consent.apiKey });
    const events = await connect();
    await post('start', consent);
    await events.next();
    devices[0].onStatus({ state: 'error', cleanupFailed: true, message: consent.apiKey });
    assert.deepEqual(await events.next(), {
      type: 'status',
      state: 'error',
      cleanupFailed: true,
      message: release,
    });
    assert.deepEqual(await (await get('/api/status')).json(), {
      hasKey: true,
      sdkInstalled: true,
      available: false,
      cleanupFailed: true,
      reason: release,
    });
    for (const route of ['stop', 'start', 'recenter']) {
      const reply = await post(route, consent);
      assert.equal(reply.status, 503);
      assert.deepEqual(await reply.json(), { ok: false, cleanupFailed: true, error: release });
    }
    assert.equal(devices.length, 1);
    assert.equal(devices[0].stops, 1);
  }
);

test('an event disconnect followed by a late stop cannot mask a failed native drain', budget, async (t) => {
  const { devices, post, get, connect } = await setup(t);
  const events = await connect();
  await post('start', consent);
  await events.next();
  const disconnected = new Promise((resolve) => {
    devices[0].stop = async () => {
      resolve();
      throw Error(consent.apiKey);
    };
  });
  await events.close();
  await disconnected;
  assert.equal((await (await get('/api/status')).json()).cleanupFailed, true);
  assert.equal((await post('stop')).status, 503);
  const secondStream = await connect();
  assert.equal((await post('start', consent)).status, 503);
  assert.equal(devices.length, 1);
  await secondStream.close();
});

test('a device error racing a successful teardown is not a permanent release failure', budget, async (t) => {
  const { devices, post, connect, get } = await setup(t);
  const events = await connect();
  await post('start', consent);
  await events.next();
  devices[0].stop = async () =>
    devices[0].onStatus({
      state: 'error',
      cleanupFailed: false,
      message: 'Check camera permission and close other camera apps.',
    });
  assert.equal((await post('stop')).status, 200);
  assert.equal((await events.next()).state, 'stopped');
  assert.equal((await (await get('/api/status')).json()).cleanupFailed, false);
  assert.equal((await post('start', consent)).status, 202);
  assert.equal((await events.next()).state, 'starting');
  devices[0].onStatus({ state: 'error', cleanupFailed: true, message: consent.apiKey });
  assert.equal((await post('stop')).status, 200);
  assert.equal((await events.next()).state, 'stopped');
});

test('repeated shutdown releases a camera waiting for calibration exactly once', budget, async (t) => {
  const { app, post, connect, devices } = await setup(t);
  await connect();
  assert.equal((await post('start', consent)).status, 202);
  await Promise.all([app.shutdown(), app.shutdown()]);
  assert.equal(devices[0].stops, 1);
});

test('synthetic SDK protobuf → actual sensor adapter → loopback event stream', budget, async (t) => {
  let wire;
  try {
    wire = require('@smartspectra/node-sdk/messages');
  } catch (error) {
    if (
      error.code !== 'MODULE_NOT_FOUND' ||
      !error.message.includes("Cannot find module '@smartspectra/node-sdk/messages'")
    )
      throw error;
    return t.skip('Install the SmartSpectra package to exercise its protobuf codec.');
  }
  const { createSensor } = require('../server/sensor.cjs');
  const callbacks = {};
  let released = false;
  const startUs = 1_798_000_000_000_000;
  const fixture = {
    decodeMetrics: wire.decodeMetrics,
    MetricType: { FACE_LANDMARKS: 11, BLINKING: 12 },
    CameraSelection: { default: {} },
    SmartSpectraLogLevel: { kNone: 4 },
    ProcessingStatus: { kRunning: 3 },
    ValidationCode: { kOk: 0, kNoFaceFound: 1 },
    SmartSpectraSDK: class {
      useCamera() {} // No native bindings or physical device.
      on(event, fn) {
        callbacks[event] = fn;
      }
      start() {
        callbacks.processingStatus(3);
        callbacks.validationStatus(0, startUs);
      }
      async stopAsync() {}
      async destroy() {
        released = true;
      }
    },
  };
  const { post, connect } = await setup(t, {
    createSensor: (options) => createSensor(options, () => fixture),
  });
  const events = await connect();
  await post('start', consent);
  assert.equal((await events.next()).state, 'starting');
  // A steady center, then one move to the player's right and up with a blink.
  const face = { landmarks: [], blinking: [] };
  for (let i = 0; i < 25; i++) {
    const timestamp = startUs + i * 33000,
      moved = i === 24;
    const value = Array(478).fill({ x: 0, y: 0 });
    for (const [index, offset] of [
      [33, -72],
      [133, -28],
      [362, 28],
      [263, 72],
    ]) {
      value[index] = { x: (moved ? 580 : 640) + offset, y: moved ? 320 : 360 };
    }
    face.landmarks.push({ timestamp, value, stable: true });
    face.blinking.push({ timestamp, detected: moved, stable: true });
  }
  callbacks.metrics(wire.Metrics.encode({ face }).finish(), face.landmarks.at(-1).timestamp);
  assert.equal((await events.next()).state, 'calibrating');
  assert.equal((await events.next()).state, 'ready');
  const position = await events.next();
  assert.equal(position.type, 'pose');
  assert.ok(position.x > 0 && position.y > 0);
  assert.deepEqual(await events.next(), { type: 'blink', source: 'blink', ageMs: 0 });
  assert.equal((await post('recenter')).status, 200);
  assert.equal((await events.next()).state, 'calibrating');
  callbacks.validationStatus(1, startUs + 900000);
  assert.equal((await events.next()).state, 'lost');
  assert.equal((await post('stop')).status, 200);
  assert.equal((await events.next()).state, 'stopped');
  assert.equal(released, true);
});

test(
  'an explicitly selected device stays server-side even if the client requests a different one',
  budget,
  async (t) => {
    const cameraId = 'private-device-id';
    const { get, post, connect, devices } = await setup(t, { cameraId });
    const status = await (await get('/api/status')).json();
    assert.equal(status.cameraSelected, true);
    assert.ok(!JSON.stringify(status).includes(cameraId));
    const events = await connect();
    assert.equal((await post('start', { ...consent, cameraId: 'client-device' })).status, 202);
    assert.equal(devices[0].cameraId, cameraId);
    assert.ok(!JSON.stringify(await events.next()).includes(cameraId));
    assert.equal((await post('stop')).status, 200);
  }
);

test('choosing a camera is explicit, one-based and never uses the name as an identifier', () => {
  const { names, select } = require('../server/cameras.cjs');
  const list = names([
    { id: '' },
    { id: '\0' },
    { id: 'opaque-a', name: 'USB\r\nWebcam' },
    { id: 'opaque-b', name: null },
    { id: 'opaque-c', name: 'Integral opaque-c' },
    { id: 'opaque-d', name: 'USB Webcam' },
    null,
  ]);
  assert.deepEqual(
    list.map((o) => o.label),
    ['USB Webcam', 'Camera 2', 'Camera 3', 'USB Webcam']
  );
  assert.equal(select(list, '1'), 'opaque-a');
  assert.equal(select(list, ' 4 '), 'opaque-d');
  for (const input of ['0', '01', '-2', '1.5', '5', '', 'NaN', '3 2', undefined, {}, 42]) {
    assert.equal(select(list, input), undefined);
  }
});

test('checking detection needs neither credentials nor video and keeps device details in the server', budget, async (t) => {
  let cameras = [];
  let scans = 0;
  const { get, post, devices, connect } = await setup(t, {
    listCameras() {
      scans++;
      if (cameras === null) throw Error('sensitive-device-information');
      return cameras;
    },
  });
  assert.equal((await get('/api/camera-check')).status, 405);
  assert.equal((await post('camera-check', {}, {Origin:'https://unrelated.invalid'})).status, 403);
  assert.equal((await post('camera-check', {}, {'X-Skyfold':''})).status, 403);
  assert.equal((await post('camera-check', consent)).status, 400);
  assert.equal(scans, 0);
  async function check(result) {
    const response = await post('camera-check');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {result, mac: process.platform === 'darwin'});
  }
  await check('missing');
  cameras.push({ id: 'opaque-id-123', name: 'Private Name’s iPhone Camera' });
  await check('iphone');
  cameras.push({ id: 'opaque-id-321', name: 'USB camera' });
  await check('multiple-iphone');
  cameras.shift();
  await check('detected');
  cameras = null;
  await check('unknown');
  await connect();
  assert.equal((await post('camera-check')).status, 409);
  assert.equal(scans, 5);
  assert.equal(devices.length, 0);
});

test('device discovery respects the terminal choice when a different camera is present', () => {
  const { cameraCheck } = require('../server/cameras.cjs');
  const list = () => [{id:'iphone', name:'Continuity Camera'}, {id:'mac', name:'Studio Display'}];
  assert.equal(cameraCheck('missing',list), 'unplugged');
  assert.equal(cameraCheck('mac',list), 'detected');
  assert.equal(cameraCheck('iphone',list), 'iphone');
  assert.equal(cameraCheck(undefined,()=>[{id:'studio',name:'iPhone Desk View'}]),'detected');
});
