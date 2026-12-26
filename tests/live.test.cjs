'use strict';

// Simulated loopback responses. No browser, credentials, hardware or sockets.
const test = require('node:test');
const assert = require('node:assert/strict');
const local = new URL('http://127.0.0.1:4549/');
const secret = 'TEST_ONLY_DO_NOT_DISPLAY';
const consent = { consent: true };
const status = {
  hasKey: false,
  sdkInstalled: true,
  available: false,
  reason: 'Enter a Presage key for this session.',
};
const ready = { type: 'status', state: 'ready', message: 'Head tracking ready. Blink naturally.' };
const pose = { type: 'pose', x: 0.125, y: -0.75 };
const blink = { type: 'blink', source: 'eyes', ageMs: 133 };
const failure = {
  state: 'error',
  message: 'Could not confirm camera shutdown. Quit the local game server.',
  cleanupFailed: true,
};
const tick = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });
const answer = (data = { ok: true }, code = 200) => ({
  status: code,
  ok: code >= 200 && code < 300,
  json: async () => data,
});
function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function rig(t, settings = {}) {
  const { LiveSession, checkServer } = await import('../src/live.js');
  const previous = new Map();
  const streams = [],
    requests = [],
    statuses = [],
    poses = [],
    blinks = [],
    timers = new Set();
  function install(name, value) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  class Stream {
    constructor(url) {
      if (settings.failStream) throw Error(secret);
      this.url = url;
      this.closed = 0;
      streams.push(this);
    }
    open() {
      this.onopen?.();
    }
    emit(packet, origin = local.origin) {
      this.onmessage?.({ data: JSON.stringify(packet), origin });
    }
    fail() {
      this.onerror?.({ message: secret });
    }
    close() {
      this.closed++;
    }
  }
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const timer = { fn, ms };
    timers.add(timer);
    return timer;
  });
  t.mock.method(globalThis, 'clearTimeout', (timer) => timers.delete(timer));
  function expire() {
    for (const timer of [...timers]) {
      timers.delete(timer);
      assert.ok(timer.ms > 0 && timer.ms <= 10000);
      timer.fn();
    }
  }
  install('location', local);
  install('EventSource', settings.unsupported ? undefined : Stream);
  install('fetch', async (url, options) => {
    requests.push({ url, ...options });
    if (r.reply) return r.reply(url, options);
    return url === '/api/status' ? answer(status) : answer(undefined, url === '/api/start' ? 202 : 200);
  });
  const session = new LiveSession({
    onStatus: (event) => statuses.push(event),
    onPose: (event) => poses.push(event),
    onBlink: (event) => blinks.push(event),
  });
  const r = {
    session,
    checkServer,
    streams,
    requests,
    statuses,
    poses,
    blinks,
    timers,
    expire,
    get stream() {
      return streams.at(-1);
    },
    get last() {
      return statuses.at(-1);
    },
    get paths() {
      return requests.map((x) => x.url);
    },
    async begin(body = consent) {
      const started = session.start(body);
      assert.equal(session.active, true);
      r.stream.open();
      return started;
    },
  };
  t.after(async () => {
    r.reply = null;
    const done = session.stop();
    expire();
    await done;
    for (const [name, old] of previous) {
      if (old) Object.defineProperty(globalThis, name, old);
      else delete globalThis[name];
    }
  });
  return r;
}

test('localApp accepts only the HTTP loopback address, including launcher ports', async () => {
  const { localApp } = await import('../src/live.js');
  for (const url of ['http://127.0.0.1/', 'http://127.0.0.1:63182/index.html']) {
    assert.equal(localApp(new URL(url)), true);
  }
  for (const url of [
    'https://127.0.0.1/',
    'http://localhost/',
    'file:///tmp/index.html',
    'http://[::1]/',
    'http://127.0.0.1.example.org/',
    'http://127.0.0.1@example.org/',
  ]) {
    assert.equal(localApp(new URL(url)), false);
  }
  assert.equal(localApp(null), false);
});

test('status checks do not open a stream, follow redirects or start a sensor', async (t) => {
  const r = await rig(t);
  assert.equal(r.session.active, false);
  assert.equal(r.requests.length, 0);
  assert.deepEqual(await r.checkServer(), status);
  assert.equal(r.streams.length, 0);
  assert.deepEqual(r.paths, ['/api/status']);
  const req = r.requests[0];
  assert.equal(req.body, undefined);
  assert.equal(req.mode, 'same-origin');
  assert.equal(req.cache, 'no-store');
  assert.equal(req.redirect, 'error');
  assert.equal(req.credentials, 'omit');
  assert.equal(req.referrerPolicy, 'strict-origin');
  for (const reply of [
    () => answer({}, 503),
    () => answer({ hasKey: 'yes' }),
    () => {
      throw Error(secret);
    },
    () => answer(Promise.reject(Error(secret))),
  ]) {
    r.reply = reply;
    assert.equal(await r.checkServer(), null);
  }
  r.reply = () => answer(new Promise(() => {}));
  const waiting = r.checkServer();
  await tick();
  r.expire();
  assert.equal(await waiting, null);
  assert.equal(r.requests.at(-1).signal.aborted, true);
  assert.equal(r.timers.size, 0);
});

test('the camera check sends an empty local request and filters unexpected data', async (t) => {
  const r = await rig(t);
  const {checkCamera} = await import('../src/live.js');
  for (const [reply, expected] of [
    [answer({result:'missing',mac:true}),'missing-mac'],
    [answer({result:'missing',mac:false}),'missing'],
    [answer({result:'iphone'}),'iphone'],
    [answer({result:secret}),'unknown'],
    [answer({},409),'busy'],
    [answer({},503),'unknown'],
  ]) {
    r.reply = () => reply;
    assert.equal(await checkCamera(), expected);
    const req = r.requests.at(-1);
    assert.equal(req.url, '/api/camera-check');
    assert.equal(req.body, '{}');
    assert.equal(req.mode, 'same-origin');
  }
  const controller = new AbortController();
  controller.abort();
  assert.equal(await checkCamera(controller.signal),'unknown');
  assert.equal(r.requests.length, 6);
  assert.equal(r.streams.length, 0);
});

test('non-local pages and missing consent never contact the camera server', async (t) => {
  const r = await rig(t);
  for (const body of [
    undefined,
    {},
    { consent: false },
    { consent: 1 },
    { consent: 'yes' },
    { ...consent, apiKey: 12 },
    { ...consent, apiKey: 'ab cd' },
    { ...consent, apiKey: 'x'.repeat(2049) },
  ]) {
    assert.equal(await r.session.start(body), false);
    assert.equal(r.last.state, 'error');
    assert.equal(r.session.active, false);
  }
  globalThis.location = new URL('https://example.org');
  assert.equal(await r.checkServer(), null);
  assert.equal(await r.session.start({ ...consent, apiKey: secret }), false);
  assert.equal(await r.session.recenter(), false);
  await r.session.stop();
  assert.equal(r.streams.length, 0);
  assert.equal(r.requests.length, 0);
  assert.ok(!JSON.stringify(r.statuses).includes(secret));
});

test('stream ownership precedes start and a deliberate stop sends one keyless keepalive', async (t) => {
  const r = await rig(t);
  const started = r.session.start({ ...consent, apiKey: ' ' + secret + ' ', extra: 'ignore' });
  assert.equal(r.session.active, true);
  assert.equal(r.last.state, 'starting');
  assert.equal(r.stream.url, '/api/events');
  assert.deepEqual(r.paths, []);
  assert.equal(await r.session.start(consent), false);
  assert.equal(r.streams.length, 1);
  r.stream.emit(ready);
  assert.equal(r.last.state, 'starting');
  r.stream.open();
  assert.equal(await started, true);
  assert.equal(r.timers.size, 0);
  assert.deepEqual(r.paths, ['/api/start']);
  const start = r.requests[0];
  assert.equal(start.headers['X-Skyfold'], '1');
  assert.equal(start.headers['Content-Type'], 'application/json');
  assert.equal(start.method, 'POST');
  assert.equal(start.mode, 'same-origin');
  assert.equal(start.referrerPolicy, 'strict-origin');
  assert.equal(start.keepalive, false);
  assert.deepEqual(JSON.parse(start.body), { consent: true, apiKey: secret });
  const done = r.session.stop();
  const duplicate = r.session.stop();
  assert.equal(r.session.active, false);
  assert.equal(r.stream.closed, 1);
  assert.deepEqual(r.paths, ['/api/start', '/api/stop']);
  assert.equal(r.requests[1].keepalive, true);
  assert.equal(r.requests[1].body, '{}');
  assert.equal(r.requests[1].headers['X-Skyfold'], '1');
  assert.equal(await done, true);
  assert.equal(await duplicate, true);
  assert.equal(r.last.state, 'stopped');
  assert.ok(!JSON.stringify(r.statuses).includes(secret));
  assert.equal(await r.begin(), true);
  assert.equal(JSON.parse(r.requests.at(-1).body).apiKey, '');
});

test('only ready, valid, same-origin control values reach the game', async (t) => {
  const r = await rig(t);
  await r.begin();
  r.stream.emit({ type: 'status', state: 'calibrating' });
  r.stream.emit(pose);
  r.stream.emit(blink);
  assert.equal(await r.session.recenter(), false);
  r.stream.emit(ready);
  r.stream.emit({ ...pose, extra: secret });
  r.stream.emit({ ...blink, extra: secret });
  r.stream.emit({ type: 'blink', source: 'blink', ageMs: 300 });
  r.stream.emit(pose, 'https://example.org');
  for (const packet of [
    null,
    {},
    { ...pose, x: '0' },
    { ...pose, y: 1.1 },
    { ...pose, x: -2 },
    { ...blink, source: 'key' },
    { ...blink, ageMs: 301 },
    { ...blink, ageMs: -1 },
    { ...blink, ageMs: null },
    { type: 'status', state: 'unknown' },
  ]) {
    r.stream.emit(packet);
  }
  r.stream.onmessage({ data: 'not json' });
  r.stream.onmessage({ data: ' '.repeat(2000) + JSON.stringify(pose) });
  assert.equal(r.last.state, 'ready');
  r.stream.emit({ type: 'status', state: 'lost', message: 'Add light in front of you.' });
  assert.equal(r.last.message, 'Add light in front of you.');
  r.stream.emit(pose);
  r.stream.emit(blink);
  assert.equal(await r.session.recenter(), false);
  assert.deepEqual(r.poses, [{ x: pose.x, y: pose.y }]);
  assert.deepEqual(r.blinks, [
    { source: 'eyes', ageMs: 133 },
    { source: 'blink', ageMs: 300 },
  ]);
});

test('the ready event can arrive before the HTTP start acknowledgement', async (t) => {
  const r = await rig(t);
  const wait = deferred();
  r.reply = () => wait.promise;
  const started = r.begin();
  await tick();
  r.stream.emit(ready);
  r.stream.emit(blink);
  wait.resolve(answer());
  assert.equal(await started, true);
  assert.equal(r.last.state, 'ready');
  assert.equal(r.blinks.length, 1);
});

test('a stalled position stream freezes control even if the event connection stays open', async (t) => {
  const r = await rig(t);
  await r.begin();
  r.stream.emit(ready);
  r.stream.emit(pose);
  assert.equal(r.timers.size, 1);
  assert.equal([...r.timers][0].ms, 650);
  r.expire();
  assert.equal(r.last.state, 'lost');
  assert.equal(r.session.active, true);
  r.stream.emit(blink);
  r.stream.emit({ ...pose, x: 10 });
  assert.equal(r.blinks.length, 0);
  assert.equal(await r.session.recenter(), false);
  assert.equal(r.last.state, 'lost');
  r.stream.emit(pose);
  assert.equal(r.last.state, 'ready');
  assert.equal(r.poses.length, 2);
  r.stream.emit(blink);
  assert.equal(r.blinks.length, 1);
  r.stream.emit({ type: 'status', state: 'lost' });
  r.stream.emit(pose);
  assert.equal(r.last.state, 'lost');
  assert.equal(r.timers.size, 0);
  assert.deepEqual(r.paths, ['/api/start']);
});

test('a blink arriving ahead of a delayed watchdog cannot revive an expired head sample', async (t) => {
  let ms = 0;
  t.mock.method(performance, 'now', () => ms);
  const r = await rig(t);
  await r.begin();
  r.stream.emit(ready);
  r.stream.emit(pose);
  ms += 700;
  r.stream.emit(blink);
  assert.equal(r.last.state, 'lost');
  assert.equal(r.blinks.length, 0);
  r.stream.emit(pose);
  assert.equal(r.last.state, 'ready');
  await r.session.stop();
  assert.equal(r.timers.size, 0);
});

test('recenter requires ready, suppresses duplicates and survives a calibration event', async (t) => {
  const r = await rig(t);
  await r.begin();
  r.stream.emit(ready);
  const wait = deferred();
  r.reply = () => wait.promise;
  const centered = r.session.recenter();
  assert.equal(await r.session.recenter(), false);
  assert.deepEqual(r.paths, ['/api/start', '/api/recenter']);
  assert.equal(r.requests.at(-1).body, '{}');
  r.stream.emit({ type: 'status', state: 'calibrating' });
  wait.resolve(answer());
  assert.equal(await centered, true);
  assert.equal(r.last.state, 'calibrating');
  r.stream.emit(ready);
  r.reply = () => answer({ error: secret }, 409);
  assert.equal(await r.session.recenter(), false);
  assert.equal(r.session.active, true);
});

test('cancel before opening needs no POST and stale handlers cannot affect the next session', async (t) => {
  const r = await rig(t);
  const opening = r.session.start(consent);
  const { onopen, onerror, onmessage } = r.stream;
  await r.session.stop();
  assert.equal(await opening, false);
  assert.deepEqual(r.paths, []);
  assert.equal(r.stream.closed, 1);
  assert.equal(r.timers.size, 0);
  await r.begin();
  r.stream.emit(ready);
  onopen();
  onmessage({ data: JSON.stringify(pose) });
  onmessage({ data: JSON.stringify({ type: 'status', state: 'error' }) });
  onerror();
  assert.equal(r.stream.closed, 0);
  assert.equal(r.last.state, 'ready');
  assert.equal(r.poses.length, 0);
  assert.deepEqual(r.paths, ['/api/start']);
});

for (const action of ['start', 'recenter']) {
  test('stop supersedes an outstanding ' + action + ' even when fetch ignores cancellation', async (t) => {
    const r = await rig(t);
    const wait = deferred();
    r.reply = (url) => (url === '/api/' + action ? wait.promise : answer());
    let pending;
    if (action === 'start') pending = r.begin();
    else {
      await r.begin();
      r.stream.emit(ready);
      pending = r.session.recenter();
    }
    await tick();
    const command = r.requests.at(-1);
    assert.equal(await r.session.stop(), true);
    assert.equal(command.signal.aborted, true);
    assert.equal(await pending, false);
    assert.equal(r.last.state, 'stopped');
    assert.equal(r.stream.closed, 1);
    r.reply = null;
    assert.ok(await r.begin());
    r.stream.emit(ready);
    wait.resolve(answer());
    await tick();
    assert.equal(r.last.state, 'ready');
    assert.equal(r.session.active, true);
  });
}

test('a busy stream, timeout or missing stream never attempts to stop a different owner', async (t) => {
  const r = await rig(t);
  for (const fail of [() => r.stream.fail(), r.expire]) {
    const started = r.session.start(consent);
    fail();
    assert.equal(await started, false);
    assert.equal(r.stream.closed, 1);
    assert.equal(r.last.state, 'error');
    assert.equal(r.session.active, false);
  }
  assert.equal(r.timers.size, 0);
  assert.deepEqual(r.paths, []);
  globalThis.EventSource = undefined;
  assert.equal(await r.session.start(consent), false);
  assert.equal(r.streams.length, 2);
});

test('a synchronous stream construction failure is reported safely', async (t) => {
  const r = await rig(t, { failStream: true });
  assert.equal(await r.session.start(consent), false);
  assert.equal(r.session.active, false);
  assert.equal(r.last.state, 'error');
  assert.ok(!r.last.message.includes(secret));
  assert.deepEqual(r.paths, []);
});

test('a broken connection immediately closes EventSource and never reconnects', async (t) => {
  const r = await rig(t);
  await r.begin();
  r.stream.emit(ready);
  r.stream.fail();
  assert.equal(r.session.active, false);
  assert.equal(r.stream.closed, 1);
  assert.equal(r.stream.onerror, null);
  await tick();
  assert.equal(r.last.state, 'error');
  assert.ok(!r.last.message.includes(secret));
  assert.deepEqual(r.paths, ['/api/start', '/api/stop']);
  assert.equal(r.streams.length, 1);
  assert.equal(r.timers.size, 0);
});

test('terminal events finalize the session and preserve known player-facing notices', async (t) => {
  const r = await rig(t);
  for (const [state, message] of [
    ['error', 'Check your Presage API key.'],
    ['stopped', 'Camera off. Eight-minute limit reached.'],
    ['error', secret],
  ]) {
    assert.equal(await r.begin(), true);
    r.stream.emit({ type: 'status', state, message });
    assert.equal(r.session.active, false);
    await tick();
    assert.equal(r.last.state, state);
    if (message !== secret) assert.equal(r.last.message, message);
    assert.equal(r.stream.closed, 1);
  }
  assert.ok(!JSON.stringify(r.statuses).includes(secret));
  assert.deepEqual(r.paths, ['/api/start', '/api/start', '/api/start']);
});

test('explicit HTTP rejection cannot leak response text or disturb an existing session', async (t) => {
  const r = await rig(t);
  for (const code of [400, 409, 503]) {
    r.reply = () => answer({ error: secret }, code);
    assert.equal(await r.begin(), false);
    assert.equal(r.stream.closed, 1);
    assert.equal(r.last.state, 'error');
    assert.ok(!r.last.message.includes(secret));
  }
  assert.deepEqual(r.paths, ['/api/start', '/api/start', '/api/start']);
});

test('a stalled or unreadable start acknowledgement triggers a best-effort stop', async (t) => {
  const r = await rig(t);
  for (const fail of [
    () => new Promise(() => {}),
    () => {
      throw Error(secret);
    },
    () => answer({ ok: false }),
    () => answer(Promise.reject(Error(secret))),
  ]) {
    r.reply = (url) => (url === '/api/start' ? fail() : answer());
    const pending = r.begin();
    await tick();
    r.expire();
    assert.equal(await pending, false);
    assert.equal(r.session.active, false);
    assert.equal(r.last.state, 'error');
    assert.ok(!r.last.message.includes(secret));
    assert.deepEqual(r.paths.slice(-2), ['/api/start', '/api/stop']);
  }
});

test('a slow cleanup prevents overlapping sessions and a failed release warns the player', async (t) => {
  const r = await rig(t);
  await r.begin();
  r.reply = () => new Promise(() => {});
  const pending = r.session.stop();
  assert.equal(r.session.active, false);
  assert.equal(await r.session.start(consent), false);
  assert.equal(r.streams.length, 1);
  r.expire();
  assert.equal(await pending, false);
  assert.deepEqual(r.last, failure);
  assert.equal(await r.session.stop(), false);
  assert.equal(await r.session.start(consent), false);
  assert.equal(r.streams.length, 1);
  assert.deepEqual(r.last, failure);
  assert.equal(r.timers.size, 0);
});

test('a status preflight exposes only fixed shutdown guidance on a failed release', async (t) => {
  const r = await rig(t);
  r.reply = () => answer({ ...status, available: true, cleanupFailed: true, reason: secret });
  assert.deepEqual(await r.checkServer(), {
    ...status,
    cleanupFailed: true,
    available: false,
    reason: failure.message,
  });
  assert.equal(r.streams.length, 0);
});

for (const operation of ['event', 'start', 'recenter', 'stop']) {
  test('a failed release from ' + operation + ' stays terminal without leaking diagnostics', async (t) => {
    const r = await rig(t);
    r.reply = (url) =>
      url === '/api/' + operation ? answer({ ok: false, cleanupFailed: true, error: secret }, 503) : answer();
    const started = await r.begin();
    assert.equal(started, operation !== 'start');
    if (started) r.stream.emit(ready);
    if (operation === 'event') {
      r.stream.emit({ type: 'status', state: 'error', cleanupFailed: true, message: secret });
      await tick();
    } else if (operation === 'recenter') assert.equal(await r.session.recenter(), false);
    else if (operation === 'stop') assert.equal(await r.session.stop(), false);
    assert.equal(r.session.active, false);
    assert.equal(r.stream.closed, 1);
    assert.deepEqual(r.last, failure);
    assert.equal(await r.session.stop(), false);
    assert.equal(await r.session.start(consent), false);
    assert.equal(r.streams.length, 1);
    assert.deepEqual(r.last, failure);
    assert.equal(r.timers.size, 0);
    assert.ok(!JSON.stringify(r.statuses).includes(secret));
  });
}
