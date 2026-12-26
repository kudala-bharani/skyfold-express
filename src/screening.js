import { icon } from './ink.js';

// Only the clock and this small vocabulary belong in the player. The source
// URL, its lifetime and the decision to save the recording stay with Desk.
const LIMIT = 90;
const labels = new Map([
  ['wave', ['Hello', 'letter']],
  ['aligned', ['Aligned', 'focus']],
  ['blink', ['Blink join', 'shut']],
  ['hold', ['Hold join', 'clock']],
  ['key', ['Manual join', 'key']],
  ['star', ['Star', 'star']],
  ['cross', ['Crossing', 'arrow']],
  ['arrived', ['Arrival', 'tick']],
  ['inspect', ['Replay', 'flip']],
]);

function moments(bookmarks, duration) {
  if (!Array.isArray(bookmarks)) return [];
  const marks = bookmarks
    .slice(0, 256)
    .filter((m) => labels.has(m?.kind) && Number.isFinite(m.time) && m.time >= 0 && m.time <= duration)
    .map(({ kind, time }) => ({ kind, time }))
    .sort((a, b) => a.time - b.time);
  // Prefer a join and the resulting crossing. Shorter takes may have just
  // an alignment or a wave from Pip. Keep a jump inside even a brief cue.
  marks.forEach((mark, i) => {
    const next = marks[i + 1]?.time ?? duration;
    mark.jumpTo = mark.time + Math.min(0.08, (next - mark.time) / 2);
  });
  const first = (kind) => marks.find((m) => m.kind === kind);
  const cross = first('cross');
  const join = marks.findLast(
    (m) => ['blink', 'hold', 'key'].includes(m.kind) && (!cross || m.time <= cross.time)
  );
  const aligned = marks.findLast((m) => m.kind === 'aligned' && (!join || m.time < join.time));
  const arrival = marks.find((m) => m.kind === 'arrived' && (!cross || m.time > cross.time));
  return [join, cross, arrival, aligned, first('star'), first('inspect'), first('wave')]
    .filter(Boolean)
    .slice(0, 3)
    .sort((a, b) => a.time - b.time);
}

const bounded = (n) => (Number.isFinite(n) ? Math.min(LIMIT, Math.max(0, n)) : 0);
function stamp(seconds, precise) {
  const whole = Math.floor(seconds);
  const fraction = precise ? '.' + (Math.floor(seconds * 10) % 10) : '';
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0') + fraction;
}

// Unindexed WebM can play normally with an infinite duration and no usable
// time ranges. An estimate is enough for a clock, never for a seek.
function span(video, estimate) {
  const length = bounded(video.duration) || estimate;
  const ranges = video.seekable;
  if (length && ranges?.length === 1) {
    const start = ranges.start(0),
      end = ranges.end(0);
    if (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      start < end &&
      start < length &&
      end >= length - 0.1
    ) {
      return { length, start, end: Math.min(length, end) };
    }
  }
  return { length, start: 0, end: 0 };
}

export function mountScreening(video, holder, clip) {
  const scope = new AbortController();
  const on = (el, type, callback) => el.addEventListener(type, callback, { signal: scope.signal });
  const native = video.controls;
  function dispose() {
    if (scope.signal.aborted) return;
    scope.abort();
    holder.replaceChildren();
    video.controls = native;
  }

  try {
    const estimate = bounded(clip?.seconds);
    const sound = clip?.sound === true;
    const marks = moments(clip?.bookmarks, bounded(video.duration) || estimate || LIMIT);
    holder.innerHTML = `
      <div class="screen-bar" role="group" aria-label="Recording controls">
        <button type="button" class="screen-play" aria-controls="clip-video"></button>
        <input type="range" class="screen-position" aria-label="Recording position"
          aria-controls="clip-video" min="0" step="0.1" value="0" disabled>
        <span class="screen-time" aria-hidden="true"></span>
        ${sound ? '<button type="button" class="screen-sound" aria-controls="clip-video"></button>' : ''}
        <div class="screen-stops" role="group" aria-label="Pause at a moment" hidden></div>
      </div>
      <div class="screen-note" role="status"></div>`;
    const find = (name) => holder.querySelector('.screen-' + name);
    const play = find('play'),
      mute = find('sound'),
      slider = find('position');
    const clock = find('time'),
      stops = find('stops'),
      note = find('note');
    if (slider.type !== 'range' || typeof video.play !== 'function' || typeof video.pause !== 'function')
      throw new Error();
    let failedSeek = false,
      failedPlay = false;

    function button(el, label, glyph) {
      if (el.title === label) return;
      el.title = label;
      el.setAttribute('aria-label', label);
      el.innerHTML = icon(glyph);
    }
    const chapters = marks.map(({ kind, time, jumpTo }) => {
      const [label, glyph] = labels.get(kind);
      const jump = holder.ownerDocument.createElement('button');
      jump.type = 'button';
      jump.innerHTML = icon(glyph) + label;
      jump.title = 'Pause at ' + label + ' · ' + stamp(time, true);
      jump.setAttribute('aria-label', jump.title);
      jump.setAttribute('aria-controls', 'clip-video');
      on(jump, 'click', () => {
        video.pause();
        // Land just inside the event, after the encoder's frame boundary.
        seek(jumpTo);
      });
      stops.append(jump);
      return { jump, time };
    });

    function sync() {
      const { length, start, end } = span(video, estimate);
      const current = bounded(video.currentTime);
      const error = !!video.error;
      const seekable = !error && !failedSeek && end > start;
      const precise = length > 0 && length < 10;
      const elapsed = stamp(current, precise);
      const total = length ? stamp(length, precise) : '–:––';
      play.disabled = error;
      if (video.ended) button(play, 'Replay recording', 'redo');
      else if (video.paused) button(play, 'Play recording', 'play');
      else button(play, 'Pause recording', 'pause');
      if (mute) {
        mute.disabled = error;
        if (video.muted) button(mute, 'Unmute recording', 'mute');
        else button(mute, 'Mute recording', 'sound');
      }
      clock.textContent = elapsed + ' / ' + total;
      slider.disabled = !seekable;
      slider.min = String(start);
      slider.max = String(end || length || 1);
      slider.value = String(current);
      const position = stamp(current, true);
      slider.setAttribute('aria-valuetext', length ? position + ' of ' + total : position);
      let available = false;
      for (const [i, { jump, time }] of chapters.entries()) {
        jump.hidden = !seekable || time < start || time > end;
        if (!jump.hidden) available = true;
        const until = Math.min(time + 0.65, chapters[i + 1]?.time ?? Infinity);
        jump.setAttribute('aria-current', String(current >= time && current < until));
      }
      stops.hidden = !available;
      const status = error
        ? 'This browser can’t preview the recording. You can still save it.'
        : failedPlay
          ? 'Playback couldn’t start. Try Play again or save the recording.'
          : !seekable && (failedSeek || video.readyState >= 2)
            ? 'Seeking is unavailable for this recording.'
            : '';
      if (note.textContent !== status) note.textContent = status;
    }
    function seek(value) {
      if (slider.disabled || !Number.isFinite(value)) return;
      const { start, end } = span(video, estimate);
      if (end > start) {
        try {
          video.currentTime = Math.max(start, Math.min(end, value));
        } catch {
          failedSeek = true;
        }
      }
      sync();
    }
    async function toggle() {
      if (play.disabled) return;
      failedPlay = false;
      if (video.paused || video.ended) {
        try {
          await video.play();
        } catch (error) {
          if (scope.signal.aborted || error?.name === 'AbortError') return;
          failedPlay = true;
        }
      } else video.pause();
      if (!scope.signal.aborted) sync();
    }

    on(video, 'click', toggle);
    on(play, 'click', toggle);
    if (mute)
      on(mute, 'click', () => {
        video.muted = !video.muted;
      });
    on(slider, 'input', () => seek(Number(slider.value)));
    on(slider, 'keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) toggle();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const step = event.shiftKey || Number(slider.max) < 10 ? 0.1 : 1;
        seek(video.currentTime + (event.key === 'ArrowLeft' ? -step : step));
      }
    });
    for (const type of [
      'loadedmetadata',
      'loadeddata',
      'durationchange',
      'progress',
      'timeupdate',
      'seeked',
      'play',
      'pause',
      'ended',
      'volumechange',
      'error',
    ])
      on(video, type, sync);
    sync();
    video.controls = false;
  } catch {
    // The original controls remain usable if the enhanced player cannot mount.
    dispose();
  }
  return dispose;
}
