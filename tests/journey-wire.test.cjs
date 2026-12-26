'use strict';

// A repeatable, camera-free integration check. Replace the capture device
// with 30 Hz synthetic packets, but use Presage's real message encoder and
// decoder and the production sensor and game. Never call Journey.act here.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Metrics, decodeMetrics } = require('@smartspectra/node-sdk/messages');
const { createSensor } = require('../server/sensor.cjs');

const epoch = 1_798_000_000_000_000;
const validation = { kOk: 0, kNoFaceFound: 1 };
const processing = { kRunning: 3, kIdle: 1, kStopping: 4, kError: 5 };
const shifted = (v) => v * 0.985 + Math.sign(v) * 0.015;

function facePacket(timestamp, x, y, kind) {
  // Only the eye corners and lids are meaningful. The 466 fillers keep
  // the real FaceLandmarks shape without relying on anyone's face data.
  const value = Array(478).fill({ x: 0, y: 0 });
  const put = (i, u, v) => {
    value[i] = { x: 640 + u * 100 - shifted(x) * 63, y: 360 + v * 100 - shifted(y) * 47 };
  };
  put(33, -0.72, 0);
  put(133, -0.28, 0);
  put(362, 0.28, 0);
  put(263, 0.72, 0);
  const gap = kind === 'eyes' ? 0.004 : 0.062;
  for (const [a, b, u] of [
    [159, 145, -0.5],
    [158, 153, -0.43],
    [386, 374, 0.5],
    [385, 380, 0.43],
  ]) {
    put(a, u, -gap);
    put(b, u, gap);
  }
  return Metrics.encode({
    face: {
      landmarks: [{ timestamp, value, stable: true }],
      blinking: [{ timestamp, detected: kind === 'blink', stable: true }],
    },
  }).finish();
}

async function run(t, sideways, scanning = false) {
  const { Journey } = await import('../src/journey.js');
  const { stations } = await import('../src/geometry.js');
  let ms = 0,
    channel;
  const counts = { joins: 0, stars: 0, greetings: 0, arrivals: 0, transitions: 0 };
  const actions = [],
    sources = [];
  const game = new Journey((type, payload) => {
    if (type === 'board') game.open(0);
    if (type === 'next') {
      counts.transitions++;
      game.open(game.index + 1);
    }
    if (type === 'hello') counts.greetings++;
    if (type === 'arrival') counts.arrivals++;
    if (type === 'join') {
      counts.joins++;
      actions.push(payload.method);
    }
    if (type === 'collect') {
      counts.stars++;
      actions.push(payload);
    }
  });
  t.mock.method(performance, 'now', () => ms);
  const sensor = createSensor(
    {
      apiKey: 'synthetic-test-fixture',
      onPose: (p) => game.setPose(p.x, p.y, ms),
      onStatus: (s) => game.setStatus(s.state, true),
      onBlink: (b) => {
        sources.push(b.source);
        game.blink(b, ms);
      },
    },
    () => ({
      decodeMetrics,
      ProcessingStatus: processing,
      ValidationCode: validation,
      SmartSpectraErrorCode: {},
      CameraSelection: { default: 0 },
      SmartSpectraLogLevel: { kNone: 4 },
      MetricType: { FACE_LANDMARKS: 11, BLINKING: 12 },
      SmartSpectraSDK: class extends EventEmitter {
        useCamera() {
          channel = this;
        }
        start() {
          this.emit('processingStatus', processing.kRunning);
          this.emit('validationStatus', validation.kOk, epoch);
        }
        async stopAsync() {}
        async destroy() {}
      },
    })
  );
  t.after(() => sensor.stop());
  game.options.dwell = sideways;
  game.setSideways(sideways);
  if (scanning) game.setScan(2);
  game.setMode(true);
  game.meet();
  if (sideways) game.fit();
  await sensor.start();

  const timestamp = () => epoch + Math.round(ms * 1000);
  function update(x = 0, y = 0, kind = '') {
    ms += 1000 / 30;
    const at = timestamp();
    channel.emit('metrics', facePacket(at, x, y, kind), at);
    game.step(1 / 30, ms);
  }
  const neutral = (n) => {
    for (let i = 0; i < n; i++) update();
  };
  function until(predicate, max, step = update) {
    for (let i = 0; i < max && !predicate(); i++) step();
    assert.ok(
      predicate(),
      'timed out at ' + stations[game.index].name + ' in ' + game.phase + ' (' + game.status + ')'
    );
  }
  neutral(24);
  assert.equal(game.status, 'ready');
  if (sideways) {
    until(
      () => !game.lesson,
      190,
      () => update(game.lesson.step.side < 0 ? -0.35 : 0.55)
    );
    assert.ok(game.profile.left > 2 && game.profile.right > 1.4);
    neutral(18);
  }
  update(0, 0, 'blink');
  assert.equal(counts.greetings, 1);
  until(() => game.phase === 'align', 180);
  neutral(15);
  update(0, 0, 'blink'); // Off target. The game hears the blink but cannot spend it later.
  assert.equal(game.blinks, 2);
  assert.equal(actions.length, 0);
  neutral(14);

  for (let stop = 0; stop < stations.length; stop++) {
    assert.equal(game.index, stop);
    const leg = game.leg;
    // Reverse every second set of cuts to exercise multiple solve orders.
    const cuts = !scanning && stop % 2 ? leg.cuts.slice().reverse() : leg.cuts;
    for (const target of [leg.bonus, ...cuts]) {
      const before = actions.length;
      const aim = (kind = '') => {
        if (scanning) return update(0, 0, kind);
        const factor = sideways ? (target.x < 0 ? game.profile.left : game.profile.right) : 1;
        const noise = Math.sin(ms * 0.019) * 0.008;
        update(target.x / factor + noise, sideways ? 0 : target.y - noise, kind);
      };
      until(() => game.found && game.hover > 0.38, scanning ? 95 : 45, aim);
      if (scanning) {
        assert.equal(game.isStar ? leg.bonus : leg.cuts[game.match], target);
        assert.ok(Math.hypot(game.control.x, game.control.y) < 0.001, 'no steering during scanning');
      }
      if (stop === 0 && target === leg.bonus) {
        channel.emit('validationStatus', validation.kNoFaceFound, timestamp());
        assert.ok(game.unavailable && !game.found);
        const paused = game.clock;
        for (let i = 0; i < 10; i++) aim('blink');
        assert.equal(game.clock, paused);
        assert.equal(actions.length, before);
        channel.emit('validationStatus', validation.kOk, timestamp());
        neutral(30);
        assert.ok(!game.found);
        until(() => game.found && game.hover > 0.38, scanning ? 95 : 45, aim);
      }
      if (sideways) {
        aim('blink');
        assert.equal(actions.length, before, 'a blink must not shorten a dwell');
        until(() => actions.length > before, 35, aim);
      } else {
        const source = before % 2 ? 'blink' : 'eyes';
        aim(source);
        aim(source);
        aim();
        assert.equal(sources.at(-1), source);
      }
      assert.equal(actions.length, before + 1);
      assert.equal(actions.at(-1), sideways ? 'Dwell' : 'Blink');
      if (target !== leg.bonus) {
        assert.equal(game.phase, 'fold');
        until(() => game.phase !== 'fold', 85);
      } else assert.ok(game.wonStar);
    }
    assert.equal(game.phase, 'cross');
    until(() => game.phase === 'arrived', 310);
    if (!game.last) until(() => game.phase === 'align', 220);
  }
  assert.deepEqual(counts, { joins: 10, stars: 6, greetings: 1, arrivals: 6, transitions: 5 });
  assert.ok(game.perfect && game.gala);
  t.diagnostic(
    counts.joins + ' rail joins, 6 stars, 5 hands-free departures, Night Mail unlocked. Synthetic input.'
  );
}

test('SmartSpectra wire → both blink signals → six stations', (t) => run(t, false));
test('SmartSpectra wire → asymmetric reach setup → sideways dwell → six stations', (t) => run(t, true));
test('SmartSpectra wire → one switch → six stops with blinks at neutral', (t) => run(t, false, true));
