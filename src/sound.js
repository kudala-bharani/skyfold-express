// The clock starts inside a real gesture. Even the music is packaged in the
// local game build. Importing the recorder alone never loads these buffers.
const tracks = {
  score: () => import('../assets/sounds/express.mp3'),
  nocturne: () => import('../assets/sounds/aurora.mp3'),
  depart: () => import('../assets/sounds/depart.mp3'),
  silk: () => import('../assets/sounds/ribbon.mp3'),
  track: () => import('../assets/sounds/wheels.mp3'),
  paper: () => import('../assets/sounds/turn.mp3'),
  seal: () => import('../assets/sounds/stamp.mp3'),
  latch: () => import('../assets/sounds/lock.mp3'),
  star: () => import('../assets/sounds/star.mp3'),
  whale: () => import('../assets/sounds/whale.mp3'),
};
const cues = {
  turn: ['paper', 0.28, 0, 0.83],
  ready: ['latch', 0.32, 0.03, 1.7, 1.15],
  join: ['depart', 0.48, 5.72, 1.07, 1.06],
  star: ['star', 0.34, 0, 2.7],
  starlight: ['star', 0.281, 0, 2.64, 0.88],
  clock: ['latch', 0.5, 0.02, 2.57, 0.77],
  song: ['whale', 0.172, 0.66, 4.47, 1.12],
  depart: ['depart', 0.45, 0.26, 5.16],
  short: ['depart', 0.365, 0.56, 1.02],
  seal: ['seal', 0.57, 0.028, 0.87],
  whale: ['whale', 0.45, 0, 8.9],
};
export class Music {
  #mix;
  constructor() {
    this.buffers = {};
    this.enabled = true;
    this.wanted = 'score';
    this.recent = {};
  }
  get canRecord() {
    const c = this.#mix?.context;
    return Boolean(
      this.enabled && c?.state === 'running' && typeof c.createMediaStreamDestination === 'function'
    );
  }
  // Only our own post-volume output can feed the recorder. Never accept
  // another stream or any device as an input. No output is created on probe.
  static clipAudio(music) {
    if (!(music instanceof Music) || !(#mix in music) || !music.canRecord) return null;
    const mix = music.#mix;
    let sink;
    const release = () => {
      if (!sink) return;
      try {
        mix.disconnect(sink);
      } catch {
        /* Nothing connected. Still close the temporary audio track. */
      }
      for (const track of sink.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          /* Already stopped. */
        }
      }
      sink = null;
    };
    try {
      sink = mix.context.createMediaStreamDestination();
      const [track] = sink.stream.getAudioTracks();
      if (track?.kind === 'audio' && track.readyState === 'live') {
        mix.connect(sink);
        return { track, release };
      }
    } catch {
      /* The recorder can still offer a silent clip. */
    }
    release();
    return null;
  }
  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      try {
        const c = (this.ctx = new AudioContext());
        this.#mix = c.createGain();
        this.#mix.connect(c.destination);
        for (const [name, load] of Object.entries(tracks)) {
          load()
            .then(({ default: url }) => fetch(url))
            .then((r) => r.arrayBuffer())
            .then((b) => c.decodeAudioData(b))
            .then((buf) => {
              this.buffers[name] = buf;
              if (name === this.wanted) this.playScore();
            })
            .catch(() => {});
        }
      } catch {
        return;
      }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  score(night) {
    this.wanted = night ? 'nocturne' : 'score';
    this.playScore();
  }
  playScore() {
    const c = this.ctx,
      k = this.wanted;
    if (!c || this.now === k || !this.buffers[k]) return;
    const t = c.currentTime;
    if (this.song) {
      this.volume.gain.cancelScheduledValues(t);
      this.volume.gain.setTargetAtTime(0, t, 0.4);
      this.song.stop(t + 1.85);
    }
    this.now = k;
    this.song = c.createBufferSource();
    this.song.buffer = this.buffers[k];
    this.song.loop = true;
    this.volume = c.createGain();
    this.volume.gain.value = 0;
    this.volume.gain.linearRampToValueAtTime(k === 'score' ? 0.245 : 0.28, t + 1.68);
    this.song.connect(this.volume);
    this.volume.connect(this.#mix);
    this.song.start(t);
  }
  // Tie the rumble to actual axle velocity. Muting, a lost reading or a
  // paused game fades a moving source before it can finish off-screen.
  releaseRide() {
    const r = this.ride;
    if (!r) return;
    this.ride = null;
    const t = this.ctx.currentTime;
    r.gain.gain.cancelScheduledValues(t);
    r.gain.gain.setTargetAtTime(0, t, 0.024);
    r.node.stop(t + 0.15);
  }
  movement(game, blocked = false) {
    const c = this.ctx;
    const active = c && this.enabled && !blocked && !game.paused && !game.unavailable;
    const rolling = active && game.phase === 'cross' && game.velocity > 0.019;
    const folding =
      active && game.motion && game.phase === 'fold' && game.folding?.p >= 0.19 && game.folding.p < 0.85;
    if (!rolling && !folding) {
      this.releaseRide();
      return;
    }
    const key = rolling ? 'track' : 'silk',
      buffer = this.buffers[key];
    if (!buffer) return;
    if (this.ride?.key !== key) {
      this.releaseRide();
      const gain = c.createGain(),
        node = c.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      gain.connect(this.#mix);
      gain.gain.value = 0;
      const time = c.currentTime;
      if (rolling) {
        node.loop = true;
        // Loop points delimit full pairs of wheels.
        node.loopStart = 0.284;
        node.loopEnd = 5.51;
        node.start(time);
      } else {
        // The latch in the recording lands at 1.057 s. Align it with the
        // mechanical closure at p=.806 at either fold speed.
        const rate = 1.057 / (0.806 - 0.19) / game.times.fold;
        const offset = (game.folding.p - 0.19) * game.times.fold * rate;
        node.playbackRate.value = rate;
        node.start(time, Math.max(0, offset));
      }
      this.ride = { key, node, gain };
    }
    const { gain, node } = this.ride;
    const drive = Math.min(1, Math.max(0, game.velocity / 1.96));
    if (rolling) node.playbackRate.setTargetAtTime(0.55 + 0.57 * drive, c.currentTime, 0.067);
    const volume = rolling ? 0.37 * Math.sqrt(drive) : 0.43;
    gain.gain.setTargetAtTime(volume, c.currentTime, 0.045);
  }
  fx(id) {
    const c = this.ctx;
    if (!c || !this.enabled || !cues[id]) return;
    const [k, g, offset, duration, rate = 1] = cues[id];
    const now = c.currentTime;
    if (!this.buffers[k] || now - this.recent[id] < (id === 'ready' ? 0.57 : 0.14)) return;
    this.recent[id] = now;
    const node = c.createBufferSource();
    node.buffer = this.buffers[k];
    node.playbackRate.value = rate;
    const volume = c.createGain();
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(g, now + 0.006);
    volume.gain.setValueAtTime(g, now + duration / rate - 0.15);
    volume.gain.linearRampToValueAtTime(0, now + duration / rate);
    node.connect(volume);
    volume.connect(this.#mix);
    node.start(now, offset, duration);
  }
  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    this.adjust();
  }
  adjust(quiet = false, silent = false) {
    if (!this.#mix) return;
    this.#mix.gain.setTargetAtTime(
      !this.enabled || silent ? 0 : quiet ? 0.35 : 1,
      this.ctx.currentTime,
      0.042
    );
  }
  hidden(value) {
    if (value) this.ctx?.suspend().catch(() => {});
    else if (this.enabled && this.ctx) this.ctx.resume().catch(() => {});
  }
}
