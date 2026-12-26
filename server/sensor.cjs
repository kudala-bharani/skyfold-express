'use strict';

// Only create native bindings after explicit consent in the loopback server.
// The messages entry point always includes Presage's generated protobuf codec.
function loadSDK() {
  const sdk = require('@smartspectra/node-sdk');
  const { decodeMetrics } = require('@smartspectra/node-sdk/messages');
  return { ...sdk, decodeMetrics };
}

const STALE_MS = 450;
const BLINK_AGE_MS = 300;
const TIMEOUT_MS = 30_000;
const COOLDOWN_MS = 350;
const CENTER_US = 550_000;
const CALIBRATION_GAP_MS = 130;
const STREAM_ENDED = 'Camera stream ended. Check access and try again.';
const CAMERA_UNAVAILABLE = 'Selected camera unavailable. Check the camera choice and permissions.';
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const point = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const quantile = (arr, q) => arr.slice().sort((a, b) => a - b)[Math.floor((arr.length - 1) * q)];
const median = (arr) => quantile(arr, 0.5);
function stamp(n) {
  // Presage supplies int64 microseconds as a protobuf Long or a number.
  const t = Number(n);
  return Number.isSafeInteger(t) && t > 0 ? t : 0;
}

// Only a few numbers per frame are needed. Eyelids affect blink detection,
// never the window position. No mesh, thumbnail or video enters the transport.
function measure(sample) {
  if (sample.stable !== true || sample.reset || !Array.isArray(sample.value)) return null;
  const p = sample.value;
  const a = p[33],
    b = p[133],
    c = p[362],
    d = p[263];
  if (![a, b, c, d].every(point)) return null;
  const eye1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const eye2 = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
  const span = distance(eye1, eye2);
  const w1 = distance(a, b),
    w2 = distance(c, d);
  if (
    !(span > 0 && Number.isFinite(span)) ||
    Math.min(w1, w2) < 0.2 * span ||
    Math.max(w1, w2) > 0.8 * span ||
    Math.abs(eye1.y - eye2.y) > 0.55 * span
  )
    return null;
  // Two lid gaps per eye reduce sensitivity to a single noisy landmark.
  function gap(eye, width, upper, lower, upper2, lower2) {
    const near = (i) => point(p[i]) && distance(p[i], eye) < width * 0.65;
    // Missing or zero-padded points are dropouts, not closed eyelids.
    if (!(near(upper) && near(lower))) return NaN;
    const g1 = distance(p[upper], p[lower]);
    const g2 = near(upper2) && near(lower2) ? distance(p[upper2], p[lower2]) : g1;
    return (g1 + g2) / (2 * width);
  }
  return {
    x: (eye1.x + eye2.x) / 2,
    y: (eye1.y + eye2.y) / 2,
    span,
    left: gap(eye1, w1, 159, 145, 158, 153),
    right: gap(eye2, w2, 386, 374, 385, 380),
  };
}

function calibrate(frames) {
  const xs = frames.map((f) => f.x),
    ys = frames.map((f) => f.y),
    widths = frames.map((f) => f.span);
  const span = median(widths);
  const spread = (a) => quantile(a, 0.9) - quantile(a, 0.1);
  if (Math.max(spread(xs), spread(ys), spread(widths)) > 0.09 * span) return null;
  // A brief blink during calibration should not lower the open-eye reference.
  function reference(key) {
    const values = frames.map((f) => f[key]).filter(Number.isFinite);
    return values.length >= frames.length * 0.6 ? quantile(values, 0.7) : 0;
  }
  const left = reference('left'),
    right = reference('right');
  return { x: median(xs), y: median(ys), span, left, right };
}

function translate(center, f, previous, deltaMs) {
  // Camera coordinates run right/down. A person moving right appears farther
  // left in the unmirrored capture. Scale relative to the player's own face.
  const span = Math.sqrt(center.span * f.span);
  const x = clamp((center.x - f.x) / (span * 0.63), -1, 1);
  const y = clamp((center.y - f.y) / (span * 0.47), -1, 1);
  // Respond quickly to travel, gently to sub-pixel noise, independently of fps.
  const travel = Math.hypot(x - previous.x, y - previous.y);
  const tau = 85 - 63 * clamp((travel - 0.02) / 0.13, 0, 1);
  const blend = -Math.expm1(-clamp(deltaMs, 1, 90) / tau);
  return { x: previous.x + blend * (x - previous.x), y: previous.y + blend * (y - previous.y) };
}

function outputAxis(v) {
  // Continuous through the center dead zone, with the full range at the edges.
  return Math.sign(v) * clamp((Math.abs(v) - 0.015) / 0.985, 0, 1) || 0;
}

// Independent gates let a partially obscured eye disable only the geometric
// fallback. A shared cooldown downstream collapses duplicate reports.
function blinkDetector() {
  let negatives = 0,
    previousFlag = 0,
    open = 0,
    lastOpen = 0,
    closure = 0;
  function native(sample, t) {
    if (t - previousFlag > 220_000) negatives = 0;
    previousFlag = t;
    if (sample.stable !== true || typeof sample.detected !== 'boolean') {
      negatives = 0;
      return 0;
    }
    if (!sample.detected) {
      negatives = Math.min(2, negatives + 1);
      return 0;
    }
    const edge = negatives === 2;
    negatives = 0;
    return edge ? t : 0;
  }
  function eyes(f, center, t) {
    if (!(center.left >= 0.075 && center.left <= 0.65 && center.right >= 0.075 && center.right <= 0.65))
      return 0;
    const a = f.left / center.left,
      b = f.right / center.right;
    if (!Number.isFinite(a + b) || a > 2 || b > 2) {
      closure = open = lastOpen = 0;
      return 0;
    }
    if (closure && t - closure > 275_000) closure = open = 0;
    if (Math.min(a, b) >= 0.76) {
      const onset = closure;
      if (t - lastOpen > 130_000) open = 0;
      lastOpen = t;
      open = Math.min(3, open + 1);
      closure = 0;
      return onset && t - onset >= 14_000 ? onset : 0;
    }
    if (!closure && open >= 3 && t - lastOpen <= 130_000 && Math.max(a, b) < 0.53) {
      closure = t;
      open = 0;
    }
    return 0;
  }
  return { native, eyes };
}

function validationHint(code, c) {
  switch (code) {
    case c.kMultipleFacesFound:
      return 'More than one face. Please play alone in frame.';
    case c.kNoFaceFound:
      return 'Move into view and face the camera.';
    case c.kFaceTooClose:
      return 'Move back a little.';
    case c.kFaceTooFar:
      return 'Move closer to the camera.';
    case c.kFaceTooHigh:
      return 'Move down slightly or tilt the camera upward.';
    case c.kFaceTooLow:
      return 'Move up slightly or tilt the camera downward.';
    case c.kTooDark:
      return 'Add light in front of you.';
    case c.kTooBright:
      return 'Reduce glare or backlighting.';
    case c.kFaceNotForward:
      return 'Look straight ahead, keeping your face toward the camera.';
    case c.kCameraTuning:
      return 'Camera adjusting. Hold still for a moment.';
    case c.kFrameRateTooLow:
      return 'Camera running slowly. Add light or close other apps.';
    case c.kExcessiveMotion:
      return 'Move more gently and keep the camera still.';
    default:
      return 'Center your face in the camera.';
  }
}

function failure(code, c = {}, selected = false) {
  if (typeof code !== 'number') return 'Could not start SmartSpectra. Check the local SDK installation.';
  switch (code) {
    case c.kAuthenticationFailed:
      return 'Check your Presage API key.';
    case c.kCreditExhausted:
      return 'Presage credits exhausted. Manual play is available.';
    case c.kMetricNotAuthorized:
      return 'Check your key’s access to face landmarks and blinking.';
    case c.kInputUnavailable:
      return selected ? CAMERA_UNAVAILABLE : 'Check camera permission and close other camera apps.';
    case c.kNetworkError:
      return 'Check your internet connection to Presage.';
    case c.kSustainedLowFrameRate:
      return 'Camera too slow. Add light or close other apps.';
    default:
      return 'SmartSpectra stopped. Check camera access and your connection.';
  }
}

function createSensor({ apiKey, cameraId, onStatus, onPose, onBlink }, load = loadSDK) {
  const selected = cameraId !== undefined;
  let sdk, api, closing, terminalReason, timer, state, message;
  let running = false,
    valid = false,
    validationTime = 0,
    validSince = 0;
  let lastHead = 0,
    lastFlag = 0,
    lastPoseUs = 0,
    readySince = 0;
  let lastPoseMs = -Infinity,
    lastGoodMs = 0,
    minLag = Infinity;
  let lastBlinkUs = -Infinity,
    lastBlinkMs = -Infinity;
  let detector = blinkDetector(),
    center = null,
    history = [],
    pose = { x: 0, y: 0 };

  function status(next, text, cleanupFailed = false) {
    if (next === state && text === message) return;
    state = next;
    message = text;
    // A device or account error may race a manual stop. Distinguish it from
    // an actual teardown failure without parsing exception text in the server.
    onStatus(state === 'error' ? { state, message, cleanupFailed } : { state, message });
  }

  function clearTracking(forgetCenter, keepCalibration = false) {
    if (forgetCenter) center = null;
    if (forgetCenter || !keepCalibration) history = [];
    readySince = 0;
    detector = blinkDetector();
  }

  function finish(reason) {
    if (closing) {
      // A status change can arrive before the SDK's specific error callback.
      // Upgrade only that generic notice while the workers drain. A manual
      // stop stays a manual stop, and a failed release always takes priority.
      if (terminalReason === STREAM_ENDED && reason) terminalReason = reason;
      return closing;
    }
    terminalReason = reason;
    clearInterval(timer);
    running = valid = false;
    clearTracking(true);
    apiKey = '';
    // Do not destroy synchronously from a native callback. The SDK drains
    // workers asynchronously, including on partial startup and camera errors.
    closing = Promise.resolve().then(async () => {
      const releasing = sdk;
      sdk = null;
      try {
        await releasing?.stopAsync();
      } catch {
        /* Always attempt destruction. */
      }
      // destroy() performs a final drain even after a failed stopAsync().
      let cleanupFailed = false;
      try {
        await releasing?.destroy();
      } catch {
        cleanupFailed = true;
      }
      if (cleanupFailed)
        status('error', 'Could not confirm camera shutdown. Quit the local game server.', true);
      else if (terminalReason) status('error', terminalReason);
      else status('stopped', 'Camera off.');
    });
    return closing;
  }

  function lost(text, forget = false) {
    clearTracking(forget);
    status('lost', text);
  }

  function recenter() {
    if (closing || !running || !valid || state !== 'ready') return false;
    clearTracking(true);
    status('calibrating', 'Settle into a comfortable position.');
    return true;
  }

  function validation(code, ts) {
    if (closing) return;
    const us = stamp(ts);
    if (us && us < validationTime) return;
    if (us) validationTime = us;
    const codes = api.ValidationCode;
    if (code !== codes.kOk) {
      valid = false;
      const forget = code === codes.kNoFaceFound || code === codes.kMultipleFacesFound;
      // Borderline lighting or framing can flicker for one frame. Pause and
      // disarm immediately. Save only the preceding good neutral samples for
      // one short interruption within this calibration window.
      const keep =
        history.length > 0 &&
        Number.isInteger(code) &&
        [
          codes.kTooDark,
          codes.kTooBright,
          codes.kCameraTuning,
          codes.kFrameRateTooLow,
          codes.kFaceNotCentered,
          codes.kFaceTooHigh,
          codes.kFaceTooLow,
        ].includes(code) &&
        !history.some((f) => f.beforeWarning);
      if (keep) history.at(-1).beforeWarning = true;
      clearTracking(forget, keep);
      status('lost', validationHint(code, codes));
    } else if (!valid) {
      // Do not use buffered observations captured while tracking was invalid.
      valid = true;
      validSince = us || validationTime;
    }
  }

  function track(sample, t, now) {
    const f = measure(sample);
    if (!f) {
      lost('Tracking paused. Face the camera in even light.', !!sample.reset);
      return 0;
    }
    if ((lastPoseUs && t - lastPoseUs > STALE_MS * 1000) || now - lastPoseMs > STALE_MS) {
      clearTracking(now - lastPoseMs > 1000 || t - lastPoseUs > 1_000_000);
    }
    if (center && (f.span < center.span * 0.6 || f.span > center.span * 1.6)) clearTracking(true);
    if (!center) {
      const gapUs = t - lastPoseUs;
      if (
        gapUs > 180_000 ||
        (history.at(-1)?.beforeWarning &&
          (gapUs > CALIBRATION_GAP_MS * 1000 || now - lastPoseMs > CALIBRATION_GAP_MS))
      )
        history = [];
      history.push({ ...f, t });
      // Some cameras deliver fewer landmark packets than captured frames.
      while (history.length > 64 || (history.length > 10 && t - history[1].t >= CENTER_US)) history.shift();
      if (history.length >= 10 && t - history[0].t >= CENTER_US) center = calibrate(history);
      if (!center) {
        lastPoseUs = t;
        lastPoseMs = now;
        status('calibrating', 'Face forward and settle into a comfortable position.');
        return 0;
      }
      history = [];
      pose = { x: 0, y: 0 };
    }
    if (!readySince) {
      readySince = t;
      status('ready', 'Head tracking ready. Blink naturally.');
      // The host may call stop() or recenter() from its status callback.
      if (closing || !valid || !center || !readySince) return 0;
    }
    const dt = lastPoseUs ? (t - lastPoseUs) / 1000 : 33;
    pose = translate(center, f, pose, dt);
    lastPoseUs = t;
    lastPoseMs = lastGoodMs = now;
    return detector.eyes(f, center, t);
  }

  function metrics(buffer, timestampUs) {
    if (closing || !running) return;
    const packetUs = stamp(timestampUs);
    const ignore = !valid || (packetUs && packetUs < validSince);
    const resuming = history.at(-1)?.beforeWarning;
    if (ignore && !resuming) return;
    let face;
    try {
      face = api.decodeMetrics(buffer)?.face;
    } catch {
      if (ignore) return clearTracking(false);
      return lost('Tracking paused. Waiting for a clean camera frame.');
    }
    // A tracker reset can arrive inside the interrupted interval or in the
    // first batch after recovery. Never join calibration across a reset.
    if (
      resuming &&
      Array.isArray(face?.landmarks) &&
      face.landmarks.some((s) => s?.reset && stamp(s.timestamp) > lastHead)
    )
      clearTracking(true);
    if (ignore || !face) return;
    const now = performance.now();
    const frames = [];
    let newestHead = 0;
    // Merge the two asynchronous series in sample order. Only scale the
    // most recent pose to the display, even if the packet contains a backlog.
    for (const [samples, isHead, seen] of [
      [face.landmarks, true, lastHead],
      [face.blinking, false, lastFlag],
    ]) {
      if (!Array.isArray(samples)) continue;
      for (const sample of samples.slice(-64)) {
        const t = stamp(sample?.timestamp);
        if (t <= seen || t < validSince) continue;
        if (isHead) newestHead = Math.max(newestHead, t);
        frames.push({ t, isHead, sample });
      }
    }
    if (!frames.length) return;
    frames.sort((a, b) => a.t - b.t || Number(b.isHead) - Number(a.isHead));
    const newest = frames.at(-1).t;
    // Relative to the fastest packet observed, independent of wall clock offset.
    const lag = now - newest / 1000;
    minLag = Math.min(minLag, lag);
    const delay = lag - minLag;
    if (delay > STALE_MS) {
      if (now - lastPoseMs > STALE_MS) lost('Tracking delayed. Hold steady for a moment.');
      return;
    }
    // A current blink sample cannot refresh an old head position. When this
    // batch has a fresh head sample, keep its predecessors for calibration.
    const freshHead = newestHead && delay + (newest - newestHead) / 1000 <= STALE_MS;
    if (!freshHead && now - lastPoseMs > STALE_MS && (state === 'ready' || state === 'calibrating')) {
      lost('Camera signal interrupted. Hold steady for a moment.');
    }
    let candidate = null,
      changed = false;
    for (const { t, isHead, sample } of frames) {
      if (closing || !valid) return;
      if (newest - t > 1_000_000) continue;
      if (isHead) {
        if (t <= lastHead) continue;
        lastHead = t;
        if (!freshHead) continue;
        const onset = track(sample, t, now);
        if (onset && (!candidate || onset - candidate.t > COOLDOWN_MS * 1000)) {
          candidate = { t: onset, source: 'eyes' };
        }
        changed = true;
      } else {
        if (t <= lastFlag) continue;
        lastFlag = t;
        if (!readySince || t < readySince) continue;
        if (detector.native(sample, t)) candidate = { t, source: 'blink' };
      }
    }
    if (closing || !valid || !readySince || state !== 'ready') return;
    if (changed) onPose({ x: outputAxis(pose.x), y: outputAxis(pose.y) });
    if (!candidate || closing || !readySince || candidate.t < readySince) return;
    const age = Math.max(
      delay + (newest - candidate.t) / 1000,
      Math.max(0, (lastPoseUs - candidate.t) / 1000) + now - lastPoseMs
    );
    if (
      age > BLINK_AGE_MS ||
      candidate.t - lastPoseUs > BLINK_AGE_MS * 1000 ||
      candidate.t - lastBlinkUs < COOLDOWN_MS * 1000 ||
      now - lastBlinkMs < COOLDOWN_MS
    )
      return;
    lastBlinkUs = candidate.t;
    lastBlinkMs = now;
    onBlink({ source: candidate.source, ageMs: Math.round(age) });
  }

  async function start() {
    if (closing || state) return;
    if (typeof apiKey !== 'string' || !apiKey.trim()) return finish('A Presage key is required.');
    // Native IDs are opaque. Preserve the exact string and never substitute
    // a different device when the caller selected one explicitly.
    if (selected && (typeof cameraId !== 'string' || !cameraId.trim() || cameraId.includes('\0'))) {
      return finish(CAMERA_UNAVAILABLE);
    }
    status('starting', 'Starting SmartSpectra…');
    if (closing) return closing;
    try {
      api = load();
      sdk = new api.SmartSpectraSDK({
        apiKey: apiKey.trim(),
        requestedMetrics: [api.MetricType.FACE_LANDMARKS, api.MetricType.BLINKING],
        enableTelemetry: false,
        enableAccumulatedOutput: false,
        logLevel: api.SmartSpectraLogLevel.kNone,
      });
      apiKey = '';
      sdk.on('validationStatus', validation);
      sdk.on('processingStatus', (code) => {
        if (closing) return;
        const codes = api.ProcessingStatus;
        if (code === codes.kRunning) running = true;
        if (code === codes.kError || (running && [codes.kIdle, codes.kStopping].includes(code))) {
          void finish(STREAM_ENDED);
        }
      });
      sdk.on('error', (code) => {
        void finish(failure(code, api.SmartSpectraErrorCode, selected));
      });
      sdk.on('metrics', metrics);
      const camera = selected ? api.CameraSelection.byId(cameraId) : api.CameraSelection.default;
      if (selected && (camera?.kind !== 'byId' || camera.id !== cameraId)) return finish(CAMERA_UNAVAILABLE);
      sdk.useCamera(camera, { fps: 30 });
      sdk.start();
      if (closing) return closing;
      // The synchronous startup can spend time authenticating or waiting on
      // camera access. Give tracking its full timeout after startup returns.
      lastGoodMs = performance.now();
      timer = setInterval(() => {
        if (closing) return;
        const now = performance.now();
        if (now - lastGoodMs >= TIMEOUT_MS) void finish('No reliable tracking. Camera stopped.');
        else if (now - lastPoseMs >= STALE_MS && (state === 'ready' || state === 'calibrating')) {
          lost('Camera signal interrupted. Hold steady for a moment.');
        }
      }, 100);
      timer.unref();
    } catch (e) {
      return finish(failure(e?.code, api?.SmartSpectraErrorCode, selected));
    }
  }

  return { start, stop: () => finish(), recenter };
}

module.exports = { createSensor };
