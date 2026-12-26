'use strict';

// The only page this loopback server exposes is the self-contained game build.
// The native SDK loads after opt-in. Its key and camera never enter the bundle.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');

const HOST = '127.0.0.1';
const INDEX = path.join(__dirname, 'dist', 'index.html');
const MAX_SESSION_MS = 8 * 60 * 1000;
const RELEASE = 'Could not confirm camera shutdown. Quit the local game server.';
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' blob: data:",
  "style-src 'self' 'unsafe-inline' data: blob:",
  "worker-src 'self' blob:",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function installed() {
  try {
    const entry = require.resolve('@smartspectra/node-sdk');
    if (!process.env.SMARTSPECTRA_CAPI_PATH) {
      const native = '@smartspectra/node-sdk-' + process.platform + '-' + process.arch;
      require.resolve(native + '/package.json', { paths: [path.dirname(entry)] });
    }
    return true;
  } catch {
    return false;
  }
}

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function game(req, res) {
  let file;
  try {
    if ((await fs.realpath(INDEX)) !== INDEX) return res.writeHead(404).end();
    file = await fs.open(INDEX, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const stat = await file.stat();
    if (!stat.isFile()) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': stat.size,
    });
    if (req.method === 'HEAD') return res.end();
    await pipeline(file.createReadStream(), res);
  } catch {
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Skyfold Express needs its game build. Run npm run build in the project folder, then reload.');
    } else res.destroy();
  } finally {
    await file?.close();
  }
}

async function readJSON(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4096) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function createGameServer({
  createSensor = (options) => require('./server/sensor.cjs').createSensor(options),
  listCameras,
  sdkInstalled = installed(),
  envKey = process.env.PRESAGE_API_KEY?.trim() || '',
  limitMs = MAX_SESSION_MS,
  cameraId,
} = {}) {
  const hasKey = Boolean(envKey);
  const reason = !sdkInstalled
    ? 'Install the SmartSpectra SDK to enable the camera.'
    : !hasKey
      ? 'Enter a Presage key for this session.'
      : 'SmartSpectra and a key are available.';
  let stream, session, shutdown;
  // The SDK is process-global. After failed destruction a second controller
  // may overlap native workers. Only a fresh server can lift this lock.
  let cleanupFailed = false;
  let stopGeneration = 0;

  function send(run, event) {
    if (!stream || run !== session || run.owner !== stream || stream.destroyed || stream.writableEnded)
      return;
    // Skip old positions rather than letting a suspended tab build a stale queue.
    if (stream.writableNeedDrain && event.type === 'pose') return;
    if (stream.writableLength > 128 * 1024) return stream.destroy();
    stream.write('data: ' + JSON.stringify(event) + '\n\n');
  }

  // Closing a native camera is asynchronous. Never overlap two controllers,
  // and never deliver late callbacks from a previous session.
  function stop(message = 'Camera off.', state = 'stopped') {
    const run = session;
    if (!run || run.closing) return run?.closing;
    clearTimeout(run.timer);
    run.closing = Promise.resolve()
      .then(() => run.sensor?.stop())
      .catch(() => {
        cleanupFailed = true;
      })
      .finally(() => {
        send(
          run,
          cleanupFailed
            ? { type: 'status', state: 'error', message: RELEASE, cleanupFailed: true }
            : { type: 'status', state, message }
        );
        session = null;
      });
    return run.closing;
  }

  function start(key) {
    const run = (session = { owner: stream });
    const active = () => run === session && !run.closing;
    const fail = () => {
      if (active()) void stop('Camera unavailable. Check access and the SDK.', 'error');
    };
    run.timer = setTimeout(() => void stop('Camera off. Eight-minute limit reached.'), limitMs);
    run.timer.unref();
    try {
      run.sensor = createSensor({
        apiKey: key,
        cameraId,
        onStatus({ state, message, cleanupFailed: failed } = {}) {
          if (run !== session) return;
          // Native errors can initiate teardown before a stop command. A
          // warning during stop is also fatal unless release was confirmed.
          if (state === 'error' && (failed === true || (run.closing && failed !== false))) {
            cleanupFailed = true;
            void stop();
            return;
          }
          if (run.closing) return;
          // The adapter emits short UI copy. Never forward SDK packets or exceptions.
          if (
            typeof message !== 'string' ||
            message.length > 300 ||
            /[\r\n]/.test(message) ||
            message === key ||
            (key.length >= 6 && message.includes(key))
          )
            return fail();
          if (state === 'error' || state === 'stopped') void stop(message, state);
          else if (['starting', 'calibrating', 'ready', 'lost'].includes(state)) {
            send(run, { type: 'status', state, message });
          }
        },
        onPose({ x, y } = {}) {
          if (active() && Number.isFinite(x) && Math.abs(x) <= 1 && Number.isFinite(y) && Math.abs(y) <= 1) {
            send(run, { type: 'pose', x, y });
          }
        },
        onBlink({ source, ageMs } = {}) {
          if (active() && (source === 'blink' || source === 'eyes') && Number.isFinite(ageMs) && ageMs >= 0) {
            send(run, { type: 'blink', source, ageMs });
          }
        },
      });
      if (active()) Promise.resolve(run.sensor.start()).catch(fail);
    } catch {
      fail();
    }
  }

  async function request(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', POLICY);
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const host = HOST + (req.socket.localPort === 80 ? '' : ':' + req.socket.localPort);
    const origin = 'http://' + host;
    const headers = req.headers;
    const site = headers['sec-fetch-site'];
    const reject = (code, error) => json(res, code, { ok: false, error });
    if (shutdown) return reject(503, 'Server stopping.');
    if (
      headers.host !== host ||
      (headers.origin !== undefined && headers.origin !== origin) ||
      (site && site !== 'same-origin' && site !== 'none')
    )
      return reject(403, 'Local requests only.');

    const route = req.url.split('?')[0];
    if (route === '/' || route === '/index.html') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return reject(405, 'Read only.');
      return game(req, res);
    }
    if (route === '/api/status' && req.method === 'GET') {
      return json(res, 200, {
        sdkInstalled,
        hasKey,
        cleanupFailed,
        ...(cameraId === undefined ? {} : { cameraSelected: true }),
        available: sdkInstalled && hasKey && !cleanupFailed,
        reason: cleanupFailed ? RELEASE : reason,
      });
    }
    if (route === '/api/events' && req.method === 'GET') {
      if (stream) return reject(409, 'Close the other camera session first.');
      stream = res;
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      res.write(': connected\n\n');
      const keepAlive = setInterval(() => {
        if (!res.destroyed && !res.writableEnded && !res.writableNeedDrain) res.write(': keepalive\n\n');
      }, 15000);
      keepAlive.unref();
      res.once('close', () => {
        clearInterval(keepAlive);
        if (stream === res) stream = null;
        if (session?.owner === res) void stop();
      });
      return;
    }
    if (!['/api/start', '/api/stop', '/api/recenter', '/api/camera-check'].includes(route))
      return reject(404, 'Unknown route.');
    if (req.method !== 'POST') return reject(405, 'POST required.');
    if (headers.origin !== origin || headers['x-skyfold'] !== '1') return reject(403, 'Invalid request.');
    if (headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return reject(415, 'Expected JSON.');
    }
    const owner = stream;
    const target = session;
    const generation = stopGeneration;
    const body = await readJSON(req);
    if (!body) return reject(400, 'Expected a small JSON object.');
    const failedRelease = () => json(res, 503, { ok: false, cleanupFailed: true, error: RELEASE });
    // The EventSource may have closed and finished teardown before the
    // keepalive stop POST arrived. Never acknowledge a failed release as off.
    if (cleanupFailed) return failedRelease();
    if (route === '/api/camera-check') {
      if (Object.keys(body).length) return reject(400, 'Expected an empty object.');
      if (target || session || stream) return reject(409, 'A camera session is in progress.');
      if (!sdkInstalled) return reject(503, 'SmartSpectra unavailable.');
      const result = require('./server/cameras.cjs').cameraCheck(cameraId, listCameras);
      return json(res, 200, { result, mac: process.platform === 'darwin' });
    }
    if (route === '/api/stop') {
      // Stop and start can arrive over different connections. Cancel a start
      // still reading its body, or drain it if it started while we read ours.
      // A duplicate stop from an earlier generation must spare the next run.
      const current = owner && stream === owner && generation === stopGeneration;
      if (current && (!target || target === session)) stopGeneration++;
      const sameOwner = owner && session?.owner === owner;
      if (target ? target === session : sameOwner && (current || session.closing)) await stop();
      if (cleanupFailed) return failedRelease();
      return json(res, 200, { ok: true });
    }
    if (!owner || stream !== owner || owner.destroyed || shutdown)
      return reject(409, 'Open the event stream first.');
    if (route === '/api/recenter') {
      if (!target || target !== session || target.closing || target.owner !== owner) {
        return reject(409, 'Start a camera session first.');
      }
      try {
        if ((await target.sensor.recenter()) === false)
          return reject(409, 'Camera is not ready to recenter.');
        return json(res, 200, { ok: true });
      } catch {
        if (target === session) await stop('Could not recenter. Restart the camera.', 'error');
        if (cleanupFailed) return failedRelease();
        return reject(503, 'Could not recenter.');
      }
    }
    if (body.consent !== true) return reject(400, 'Camera consent required.');
    if (generation !== stopGeneration) return reject(409, 'Start cancelled by a stop request.');
    if (target || session) return reject(409, 'Camera session already running.');
    if (!sdkInstalled) return reject(503, reason);
    const key = envKey || (typeof body.apiKey === 'string' && body.apiKey.trim());
    // Reject control codes before the key crosses the native boundary.
    // eslint-disable-next-line no-control-regex
    if (!key || key.length > 2048 || /[\s\x00-\x1f\x7f]/.test(key))
      return reject(400, 'Check the Presage key.');
    json(res, 202, { ok: true });
    start(key);
  }

  const server = http.createServer({ requestTimeout: 10000, headersTimeout: 10000 }, (req, res) => {
    request(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { ok: false, error: 'Request failed.' });
      else res.destroy();
    });
  });
  return {
    listen(port = 4549) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, HOST, () => {
          server.off('error', reject);
          resolve('http://' + HOST + ':' + server.address().port);
        });
      });
    },
    shutdown() {
      if (!shutdown) {
        const closed = new Promise((resolve) => {
          server.close(resolve);
        });
        stream?.end();
        stream = null;
        server.closeAllConnections();
        shutdown = Promise.all([closed, stop()]).then(() => undefined);
      }
      return shutdown;
    },
  };
}

module.exports = { createGameServer };

if (require.main === module) {
  const selecting = process.argv.includes('--choose-camera');
  const choice = selecting ? require('./server/cameras.cjs').chooseCamera() : Promise.resolve();
  choice
    .then((cameraId) => {
      const app = createGameServer({ cameraId });
      return app.listen(Number(process.env.PORT || 4549)).then((url) => {
        console.log('Skyfold Express  ·  ' + url);
        if (process.env.SKYFOLD_OPEN === '1' && process.platform === 'darwin') {
          const env = { ...process.env };
          delete env.PRESAGE_API_KEY;
          const browser = env.SKYFOLD_BROWSER === 'chrome' ? 'Google Chrome' : 'Safari';
          require('node:child_process').execFile('/usr/bin/open', ['-a', browser, url], { env }, (error) => {
            if (error) console.log('Please open ' + url + ' in your browser.');
          });
        }
        for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => void app.shutdown());
      });
    })
    .catch(() => {
      console.error(
        selecting
          ? 'Check the camera selection, local SDK and port, then try again.'
          : 'Could not start Skyfold Express. Check PORT and try again.'
      );
      process.exitCode = 1;
    });
}
