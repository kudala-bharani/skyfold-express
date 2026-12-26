// Private, same-origin control channel for the desktop game. Camera permission
// belongs to the native SDK. Opening the page never starts a sensor.
const WAIT_MS = 6000;
const POSE_WAIT_MS = 650;
const UNAVAILABLE = 'Could not connect. Check the local server and close any other camera tab.';
const RELEASE = 'Could not confirm camera shutdown. Quit the local game server.';
const KEY = 'Check your Presage key.';

export function localApp(location = globalThis.location) {
  return location?.protocol === 'http:' && location.hostname === '127.0.0.1';
}

// The only command carrying a key is a JSON POST to the local start endpoint.
// Bound the whole exchange, including decoding the response body. Caller
// cancellation also settles the wait if a fetch implementation stalls.
async function request(path, body, owner, keepalive = false) {
  if (!localApp() || owner?.aborted || typeof globalThis.AbortController !== 'function') return null;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  owner?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, WAIT_MS);
  try {
    const options = {
      signal: controller.signal,
      mode: 'same-origin',
      cache: 'no-store',
      // Keep the origin required by server.cjs without a page path or query.
      // https://fetch.spec.whatwg.org/#append-a-request-origin-header
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'strict-origin',
    };
    if (body !== undefined)
      Object.assign(options, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Skyfold': '1' },
        body: JSON.stringify(body),
        keepalive,
      });
    const cancelled = new Promise((resolve) => {
      controller.signal.addEventListener('abort', () => resolve(null), { once: true });
    });
    const response = fetch(path, options).then(async (res) => {
      if (res.ok) return { ok: true, status: res.status, data: await res.json() };
      // Only the explicit teardown flag is meaningful on an error response.
      let cleanupFailed = false;
      if (res.status === 503) {
        try {
          cleanupFailed = (await res.json())?.cleanupFailed === true;
        } catch {
          /* An unreadable error page carries no trusted status. */
        }
      }
      return { ok: false, status: res.status, cleanupFailed };
    });
    return await Promise.race([response, cancelled]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    owner?.removeEventListener('abort', cancel);
  }
}

export async function checkServer() {
  const result = await request('/api/status');
  const data = result?.data;
  if (typeof data?.sdkInstalled !== 'boolean' || typeof data.hasKey !== 'boolean') return null;
  if (data.cleanupFailed === true) {
    return {
      sdkInstalled: data.sdkInstalled,
      hasKey: data.hasKey,
      available: false,
      cleanupFailed: true,
      reason: RELEASE,
    };
  }
  return data;
}

// A user-initiated device check never includes the key or opens a stream.
export async function checkCamera(signal) {
  const reply = await request('/api/camera-check', {}, signal);
  if (reply?.status === 409) return 'busy';
  if (!reply?.ok) return 'unknown';
  const { result, mac } = reply.data || {};
  if (result === 'missing' && mac === true) return 'missing-mac';
  return ['missing', 'unplugged', 'iphone', 'multiple-iphone', 'multiple', 'detected'].includes(result)
    ? result
    : 'unknown';
}

// Server notices are fixed player-facing strings. Never display network
// exceptions, arbitrary response bodies, SDK diagnostics or untrusted text.
const DEFAULTS = new Map([
  ['starting', 'Starting SmartSpectra…'],
  ['calibrating', 'Face forward and settle into a comfortable position.'],
  ['ready', 'Head tracking ready. Blink naturally.'],
  ['lost', 'Tracking paused. Face the camera in even light.'],
  ['stopped', 'Camera off.'],
  ['error', 'Camera unavailable. Check access and the SDK.'],
]);
const NOTICES = new Set([
  'Settle into a comfortable position.',
  'More than one face. Please play alone in frame.',
  'Move into view and face the camera.',
  'Move back a little.',
  'Move closer to the camera.',
  'Move down slightly or tilt the camera upward.',
  'Move up slightly or tilt the camera downward.',
  'Add light in front of you.',
  'Reduce glare or backlighting.',
  'Look straight ahead, keeping your face toward the camera.',
  'Camera adjusting. Hold still for a moment.',
  'Camera running slowly. Add light or close other apps.',
  'Move more gently and keep the camera still.',
  'Center your face in the camera.',
  'Camera signal interrupted. Hold steady for a moment.',
  'Tracking paused. Waiting for a clean camera frame.',
  'Tracking delayed. Hold steady for a moment.',
  'Could not start SmartSpectra. Check the local SDK installation.',
  'Check your Presage API key.',
  'Presage credits exhausted. Manual play is available.',
  'Check your key’s access to face landmarks and blinking.',
  'Check camera permission and close other camera apps.',
  'Selected camera unavailable. Check the camera choice and permissions.',
  'Check your internet connection to Presage.',
  'Camera too slow. Add light or close other apps.',
  'SmartSpectra stopped. Check camera access and your connection.',
  'Could not recenter. Restart the camera.',
  'Camera stream ended. Check access and try again.',
  'Camera off. Eight-minute limit reached.',
  'No reliable tracking. Camera stopped.',
]);

export class LiveSession {
  #current = null;
  #closing = null;
  #cleanupFailed = false;
  #status;
  #pose;
  #blink;

  constructor({ onStatus = () => {}, onPose = () => {}, onBlink = () => {} } = {}) {
    this.#status = onStatus;
    this.#pose = onPose;
    this.#blink = onBlink;
  }

  get active() {
    return this.#current !== null;
  }

  async start({ consent, apiKey = '' } = {}) {
    if (this.active || this.#closing) return false;
    if (this.#cleanupFailed) {
      this.#status({ state: 'error', message: RELEASE, cleanupFailed: true });
      return false;
    }
    const reject = (message) => {
      this.#status({ state: 'error', message });
      return false;
    };
    if (consent !== true) return reject('Review the camera notice and agree before starting.');
    if (!localApp()) return reject('Open the game with the desktop launcher to use the camera.');
    if (
      typeof globalThis.EventSource !== 'function' ||
      typeof globalThis.fetch !== 'function' ||
      typeof globalThis.AbortController !== 'function'
    ) {
      return reject('Camera controls need a current desktop browser.');
    }
    if (typeof apiKey !== 'string') return reject(KEY);
    apiKey = apiKey.trim();
    // Reject embedded control codes, including DEL, even after trimming.
    // eslint-disable-next-line no-control-regex
    if (apiKey.length > 2048 || /[\s\x00-\x1f\x7f]/.test(apiKey)) return reject(KEY);
    const run = (this.#current = { lifetime: new AbortController(), state: 'starting' });
    try {
      const stream = (run.stream = new EventSource('/api/events'));
      const opened = new Promise((resolve) => {
        run.open = resolve;
        run.timer = setTimeout(() => resolve(false), WAIT_MS);
        stream.onopen = () => resolve(true);
      });
      stream.onmessage = (event) => this.#receive(run, event);
      // EventSource normally reconnects after failure. Close it immediately
      // instead. Each new attempt needs another deliberate start.
      stream.onerror = () => {
        if (this.#current === run) void this.#end(run, 'error', UNAVAILABLE, run.sent);
      };
      this.#status({ state: 'starting', message: 'Connecting to the local camera server…' });
      const connected = await opened;
      clearTimeout(run.timer);
      run.open = null;
      if (this.#current !== run) return false;
      if (!connected) {
        await this.#end(run, 'error', UNAVAILABLE);
        return false;
      }
      // Do not send a start command until this tab owns the event stream.
      run.sent = true;
      const pending = request('/api/start', { consent: true, apiKey }, run.lifetime.signal);
      apiKey = '';
      const result = await pending;
      if (this.#current !== run) return false;
      if (result?.data?.ok === true) return true;
      if (result?.cleanupFailed) this.#cleanupFailed = true;
      const message =
        result?.status === 400
          ? KEY
          : result?.status === 503
            ? 'Check the SmartSpectra installation and restart the local server.'
            : UNAVAILABLE;
      await this.#end(run, 'error', message, !result || result.ok);
    } catch {
      if (this.#current === run) await this.#end(run, 'error', UNAVAILABLE, run.sent);
    }
    return false;
  }

  // The sensor has its own watchdog. Also protect the browser from a stalled
  // connection, where its last delivered position could keep earning dwell.
  #watch(run) {
    clearTimeout(run.watch);
    run.until = performance.now() + POSE_WAIT_MS;
    run.watch = setTimeout(() => this.#interrupt(run), POSE_WAIT_MS);
  }

  #interrupt(run) {
    if (this.#current !== run || run.state !== 'ready' || run.stale) return;
    run.stale = true;
    this.#status({ state: 'lost', message: 'Camera signal interrupted. Hold steady for a moment.' });
  }

  #receive(run, event) {
    if (this.#current !== run || !run.sent || !localApp()) return;
    if (event.origin && event.origin !== globalThis.location.origin) return;
    if (typeof event.data !== 'string' || event.data.length > 1024) return;
    let packet;
    try {
      packet = JSON.parse(event.data);
    } catch {
      return;
    }
    if (packet?.type === 'status') {
      const { state } = packet;
      if (!DEFAULTS.has(state)) return;
      const message = NOTICES.has(packet.message) ? packet.message : DEFAULTS.get(state);
      if (state === 'error' || state === 'stopped') {
        // The server publishes terminal events after releasing the sensor.
        if (packet.cleanupFailed === true) this.#cleanupFailed = true;
        void this.#end(run, state, message);
      } else {
        run.state = state;
        run.stale = false;
        if (state === 'ready') this.#watch(run);
        else clearTimeout(run.watch);
        this.#status({ state, message });
      }
    } else if (run.state === 'ready') {
      if (performance.now() >= run.until) this.#interrupt(run);
      if (this.#current !== run) return;
      if (packet?.type === 'pose') {
        const { x, y } = packet;
        if (Number.isFinite(x) && Math.abs(x) <= 1 && Number.isFinite(y) && Math.abs(y) <= 1) {
          this.#watch(run);
          if (run.stale) {
            run.stale = false;
            this.#status({ state: 'ready', message: DEFAULTS.get('ready') });
          }
          if (this.#current === run) this.#pose({ x, y });
        }
      } else if (!run.stale && packet?.type === 'blink') {
        const { source, ageMs } = packet;
        if (
          (source === 'blink' || source === 'eyes') &&
          Number.isFinite(ageMs) &&
          ageMs >= 0 &&
          ageMs <= 300
        ) {
          this.#blink({ source, ageMs });
        }
      }
    }
  }

  async recenter() {
    const run = this.#current;
    if (run?.state !== 'ready' || run.stale || run.centering) return false;
    run.centering = true;
    try {
      const result = await request('/api/recenter', {}, run.lifetime.signal);
      if (this.#current === run && result?.cleanupFailed) {
        this.#cleanupFailed = true;
        await this.#end(run, 'error', RELEASE);
      }
      return this.#current === run && result?.data?.ok === true;
    } finally {
      run.centering = false;
    }
  }

  async stop() {
    const run = this.#current;
    if (!run) return this.#closing ?? !this.#cleanupFailed;
    return this.#end(run, 'stopped', 'Camera off.', run.sent);
  }

  #end(run, state, message, notify = false) {
    this.#current = null;
    clearTimeout(run.timer);
    clearTimeout(run.watch);
    run.open?.(false);
    run.lifetime.abort();
    // Dispatch synchronously for pagehide. Closing the stream independently
    // tells the server to release its owner even if the POST cannot complete.
    const pending = notify ? request('/api/stop', {}, null, true) : null;
    if (run.stream) {
      run.stream.onopen = run.stream.onerror = run.stream.onmessage = null;
      try {
        run.stream.close();
      } catch {
        /* Still check server-side teardown below. */
      }
    }
    this.#closing = Promise.resolve(pending).then((result) => {
      this.#closing = null;
      const confirmed = !this.#cleanupFailed && (!notify || result?.data?.ok === true);
      if (!confirmed) this.#cleanupFailed = true;
      this.#status(
        confirmed ? { state, message } : { state: 'error', message: RELEASE, cleanupFailed: true }
      );
      return confirmed;
    });
    return this.#closing;
  }
}
