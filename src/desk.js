import { icon, round } from './ink.js';
import { stations } from './geometry.js';
import { localApp, checkServer } from './live.js';
import { mountCameraCheck } from './camera-check.js';
import { makePostcard, postcardNotes } from './postcard.js';
import { Album } from './album.js';
import { boardingHTML, connectGuide } from './boarding.js';
import { itineraryHTML } from './itinerary.js';
import { workshopHTML, mountWorkshop } from './workshop.js';
import { makePass } from './panorama.js';
import { mountScreening } from './screening.js';

const $ = (id) => document.getElementById(id);
const action = (id, label, glyph, cls = 'gold') =>
  '<button class="ticket ' + cls + '" id="' + id + '">' + icon(glyph) + label + '</button>';
const option = (id, label, glyph) =>
  '<button class="menu-option" id="' + id + '">' + icon(glyph) + label + '</button>';
const edit = (key, label, desc, value) =>
  '<label class="edit" for="cfg-' +
  key +
  '"><span><b>' +
  label +
  '</b><span>' +
  desc +
  '</span></span><input id="cfg-' +
  key +
  '" type="checkbox" ' +
  (value ? 'checked' : '') +
  '><i aria-hidden="true"></i></label>';
const link = (url, label) =>
  '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
// The recording preserves the entire viewport. Prompt before capture
// when a tall window would leave a large margin on either side.
const frameTip =
  '<p class="record-framing">For a larger view of the train in your video, widen the game window before you record.</p>';
const download = (url, filename) => {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

function savePrint(canvas, name) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    download(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'image/png');
}

// This choice is mutually exclusive with holding and steering. Keep the old
// preferences intact so a player can leave one-switch play at any stop.
function scanChoice() {
  return (
    '<div class="switch-choice"><label class="sensitivity" for="switch-speed">' +
    '<b>One switch</b><select id="switch-speed" aria-describedby="switch-help">' +
    '<option value="0">Off</option><option value="2">2 seconds</option>' +
    '<option value="4">4 seconds</option></select></label>' +
    '<p id="switch-help">Pip steers. On green, press Space, tap the sky or blink with a camera. ' +
    'An ordinary blink can make a selection.</p></div>'
  );
}
function connectScan(game, settings) {
  const speed = $('switch-speed');
  speed.value = String(game.options.scan);
  const apply = () => {
    const enabled = Number(speed.value) !== 0;
    const ids = settings
      ? ['cfg-dwell', 'cfg-horizontal', 'cfg-relaxed', 'cfg-mirror', 'reach']
      : ['wait-mode', 'side-mode', 'fit-mode'];
    for (const name of ids) {
      const input = $(name);
      if (!input) continue;
      input.disabled = enabled;
      input.closest('label').hidden = enabled;
    }
    if ($('fit-note')) $('fit-note').hidden = enabled || !$('fit-mode')?.checked;
    if (settings) game.setScan(Number(speed.value));
  };
  speed.addEventListener('change', apply);
  apply();
}
function instructions(game) {
  if (game.scanning)
    return (
      '<p class="tutorial-purpose">Pip steers. You choose when to join.</p>' +
      '<div id="workshop">' +
      workshopHTML +
      '</div><div class="how-body">' +
      '<p><b>Wait for the prompt to turn green.</b> Press Space or tap the sky. With SmartSpectra, you can also blink. Each choice lasts ' +
      game.options.scan +
      ' seconds and comes around again. Catch the optional star before the last rail.</p>' +
      '<p class="aside">This miniature shows the original drag puzzle. The full game scans for you. Change the timing or turn One switch off in Settings.</p></div>'
    );
  const move = game.live
    ? 'Lean gently to make one ring.'
    : 'Drag the sky or use the arrow keys to make one ring.';
  const join = game.options.dwell
    ? 'Hold still on the green check.'
    : game.live
      ? 'Blink when the check turns green.'
      : 'Tap the green check or press Space.';
  return `
    <p class="tutorial-purpose">Help Pip light the beacon so two sky whales can find each other.</p>
    <div id="workshop">${workshopHTML}</div>
    <div class="how-body">
      <p><b>${move}</b> ${join}</p>
      ${
        game.live
          ? '<p class="aside">Try the model by hand. Head controls resume in the game.</p>'
          : '<p class="aside">With a camera, lean to steer. ' +
            (game.options.dwell ? 'Hold still on a match.' : 'Blink to join a match.') +
            '</p>'
      }
      <details class="field-note"><summary>${icon('star')} What are the stars?</summary>
      <p>Line up the two halves of a star and collect it before the train leaves. Choose <b>Find star</b> for directions. Finish the route with six stars to unlock Pip’s Night Mail engine.</p>
      </details>
    </div>`;
}

export class Desk {
  constructor(controls) {
    Object.assign(this, controls);
    this.sheet = $('sheet');
    this.sheet.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });
    this.sheet.addEventListener('click', (e) => {
      if (e.target !== this.sheet) return;
      const r = this.sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
        this.close();
    });
    this.sheet.addEventListener('keydown', (e) => e.stopPropagation());
    this.epoch = 0;
    this.clip = null;
    this.pictures = [];
    this.album = new Album();
    this.frozen = null;
    this.fonts = Promise.allSettled(
      ['400 36px Alfa', '850 36px Fraunces', '700 36px Barlow', '750 24px Nunito'].map((s) =>
        document.fonts.load(s)
      )
    );
  }
  // Hiding a browser tab must clear credentials even if the same
  // dialog will be used again. Keep the workshop mounted until exit.
  cleanSheet() {
    this.unmountCameraCheck?.();
    this.unmountCameraCheck = null;
    this.cleanWorkshop?.();
    this.cleanWorkshop = null;
    this.clearField();
    this.removeVideo();
  }
  clearField() {
    if ($('access')) {
      $('access').value = '';
      if ($('enable-camera')) $('enable-camera').disabled = true;
    }
    if ($('agree')) {
      $('agree').checked = false;
      $('agree').onchange?.();
    }
    if ($('make-demo')) {
      $('make-demo').open = false;
    }
  }
  removeVideo() {
    this.cleanupScreening?.();
    this.cleanupScreening = null;
    const video = $('clip-video');
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    if (this.videoUrl) {
      URL.revokeObjectURL(this.videoUrl);
      this.videoUrl = null;
    }
  }
  close() {
    this.epoch++;
    this.cleanSheet();
    this.view = '';
    if (this.sheet.open) this.sheet.close();
    this.sheet.replaceChildren();
    this.game.pause(this.reviewing());
    this.release();
    this.music.adjust(false);
    if (this.game.live && this.game.phase === 'arrived') this.game.delay = 0;
    this.restore();
  }
  card(view, header, title, content, bodyClass = '') {
    this.epoch++;
    this.view = view;
    this.cleanSheet();
    this.release();
    this.game.pause(true);
    this.music.adjust(true, view === 'review');
    this.sheet.className = bodyClass;
    this.sheet.innerHTML = `
      <div class="paper">
        <header>
          <p class="kicker">${icon('twinkle')}${header}${icon('twinkle')}</p>
          <h2 id="sheet-title" tabindex="-1">${title}</h2>
          ${round('dismiss', 'Close', 'close')}
        </header>
        <div id="live-notice" ${this.game.live ? '' : 'hidden'}>
          <span id="camera-notice">${icon('camera')} Camera on${this.rec.active ? ' · Recording' : view === 'review' ? ' · Using credits' : ''}</span>
          <button id="cease">Stop camera</button>
        </div>
        <div class="paper-content">${content}</div>
      </div>`;
    if (!this.sheet.open) this.sheet.showModal();
    $('dismiss').onclick = () => this.close();
    $('cease').onclick = () => {
      if (this.view !== 'review') this.close();
      this.stop();
    };
    $('sheet-title').focus({ preventScroll: true });
    this.sheet.scrollTop = 0;
    return this.epoch;
  }
  basics() {
    const home = this.game.phase === 'home';
    this.card(
      'help',
      'Conductor’s handbook',
      'How to play',
      instructions(this.game) +
        '<div class="row buttons">' +
        action('go-play', home ? 'Play now' : 'Resume', 'play') +
        option('go-opts', 'Settings', 'settings') +
        '</div>'
    );
    this.cleanWorkshop = mountWorkshop($('workshop'), {
      reduced: this.game.options.reduced,
      live: this.game.live,
      dwell: this.game.usingHold,
    });
    $('go-play').onclick = () => {
      this.close();
      if (home) this.play();
    };
    $('go-opts').onclick = () => this.settings();
  }
  pauseMenu() {
    const g = this.game;
    if (g.phase === 'home') return;
    const item = g.index + 1;
    this.card(
      'pause',
      'Stop ' + String(item).padStart(2, '0') + ' of 06',
      'Train paused',
      '<p class="centered">' +
        g.leg.name +
        ' &nbsp; • &nbsp; ' +
        g.collected +
        ' of 6 stars</p>' +
        '<div class="buttons row">' +
        action('resume', 'Resume', 'play') +
        '</div>' +
        '<div class="two">' +
        option('explain', 'How to play', 'booklet') +
        option('opt', 'Settings', 'settings') +
        option('try', 'Retry stop', 'redo') +
        option('open-route', 'My route', 'map') +
        (g.live ? option('align-center', 'Recenter', 'focus') : option('get-camera', 'Camera', 'camera')) +
        option('exit', 'Title screen', 'home') +
        '</div>' +
        (this.rec.active
          ? '<div class="buttons row">' + option('end-take', 'Stop recording', 'record') + '</div>'
          : '') +
        (this.clip
          ? '<div class="buttons row">' + option('view-take', 'Review recording', 'save') + '</div>'
          : '')
    );
    $('resume').onclick = () => this.close();
    $('explain').onclick = () => this.basics();
    $('opt').onclick = () => this.settings();
    $('try').onclick = () => {
      this.close();
      this.travel(g.index);
    };
    $('open-route').onclick = () => this.route();
    if (g.live)
      $('align-center').onclick = () => {
        this.close();
        this.recenter();
      };
    else $('get-camera').onclick = () => this.camera();
    $('exit').onclick = () => {
      this.close();
      this.home();
    };
    if ($('end-take'))
      $('end-take').onclick = () => {
        this.close();
        this.record();
      };
    if ($('view-take')) $('view-take').onclick = () => this.review();
  }
  settings() {
    const opt = this.game.options;
    this.card(
      'settings',
      'Your carriage',
      'Settings',
      '<div class="settings">' +
        scanChoice() +
        edit(
          'dwell',
          'Hold to join',
          'Stay aligned for 1.15 seconds. Blinks won’t trigger a move.',
          opt.dwell
        ) +
        edit(
          'horizontal',
          'Sideways only',
          'Move left and right. The view follows the height of the rails.',
          opt.horizontal
        ) +
        edit('relaxed', 'Easy alignment', 'Still rails, wider targets and a direction guide.', opt.relaxed) +
        edit('reduced', 'Reduce motion', 'Skip the camera swing and slow the scenery.', opt.reduced) +
        edit(
          'mirror',
          'Reverse camera direction',
          'Use this if leaning left moves the view right.',
          opt.mirror
        ) +
        (this.game.receivedGala
          ? edit('gala', 'Night Mail engine', 'Six stars! Choose the indigo and gold finish.', this.game.gala)
          : '') +
        (this.game.profile
          ? '<div class="fitted"><strong>Pip’s personal fit is on</strong>' +
            option('reset-fit', 'Clear fit', 'redo') +
            '</div>'
          : '') +
        '<label for="reach" class="sensitivity"><b>Camera sensitivity</b><select id="reach"><option value="0.72">Low</option><option value="1">Standard</option><option value="1.55">High</option><option value="2.3">Very high</option></select></label></div>' +
        '<div class="buttons row">' +
        action('done', 'Done', 'tick') +
        option('credits', 'Credits & privacy', 'booklet') +
        '</div>'
    );
    if ($('reset-fit'))
      $('reset-fit').onclick = () => {
        this.game.profile = null;
        this.game.detach();
        this.settings();
      };
    connectScan(this.game, true);
    $('reach').value = String(opt.sensitivity);
    $('reach').onchange = () => {
      opt.sensitivity = Number($('reach').value);
    };
    if ($('cfg-gala'))
      $('cfg-gala').onchange = (e) => {
        this.game.gala = e.target.checked;
      };
    for (const k of ['dwell', 'horizontal', 'relaxed', 'reduced', 'mirror']) {
      $('cfg-' + k).onchange = (e) => {
        if (k === 'horizontal') this.game.setSideways(e.target.checked);
        else if (k === 'reduced') this.game.setReduced(e.target.checked);
        else opt[k] = e.target.checked;
        if (k === 'mirror' && this.game.profile) {
          const p = this.game.profile;
          [p.left, p.right] = [p.right, p.left];
        }
        if (k === 'reduced') document.body.classList.toggle('still', opt.reduced);
      };
    }
    $('done').onclick = () => this.close();
    $('credits').onclick = () => this.credits();
  }
  credits() {
    this.card(
      'credits',
      'Behind the curtain',
      'A railway in the clouds',
      `<div class="reading"><p>Skyfold Express is an original perspective puzzle. Each distant stretch of rail is built to the exact scale it needs to meet its neighbor from one point in the sky.</p>
        <p>Made with Three.js, Presage SmartSpectra and OpenAI tools. Codex assisted with game design, writing, code and models. Image generation created the sky paintings. Sound created the instrumental music and effects.</p>
        <p>Lettering uses Alfa Slab One, Fraunces, Barlow Condensed and Nunito. Licenses travel with the game.</p>
        <h3>What stays here</h3>
        <p>Manual play works offline. The game keeps progress and settings in this tab until reload. It has no analytics or ads. Postcards and the travel pass save only illustrated game views, stamps and stars.</p>
        <p>Camera control is optional. On the local server, SmartSpectra processes face landmarks and blinks. Presage handles key validation, usage and its own service records. Optional SDK telemetry is off. The game does not send frames to an AI service.</p>
        <p>For access or deletion requests about Presage’s own records, see its privacy policy or contact support@presagetech.com. Keep your API key private.</p>
        <p>Only a separate recording choice keeps a clip in this tab. It includes game signals. Discard it or reload to clear the in-memory copy. Delete any downloads or shared copies separately.</p>
        <p>${link('https://api.physiology.presagetech.com/privacypolicy', 'Presage privacy')} · ${link('https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy', 'SDK telemetry')}</p></div>
        <div class="buttons row">${option('go-back', 'Back to settings', 'left')}</div>`
    );
    $('go-back').onclick = () => this.settings();
  }
  async camera() {
    const home = this.game.phase === 'home' || this.game.phase === 'greet';
    const connected = localApp();
    const start = () => {
      if ($('play-switch'))
        $('play-switch').onclick = () => {
          this.game.setScan(this.game.options.scan || 2);
          this.close();
          if (home) this.play();
        };
      const manual = $('choose-manual');
      if (manual)
        manual.onclick = () => {
          this.close();
          if (home) this.play();
        };
    };
    const fallback = (text) => {
      this.card(
        'camera',
        'Optional controls',
        'Play with your head',
        boardingHTML() +
          '<div class="reading">' +
          '<div class="box-note">' +
          text +
          '</div><p>Try <b>One switch</b> without a camera. Pip steers. Press Space or tap the sky when the prompt turns green. Change the timing in Settings.</p></div>' +
          '<div class="buttons row">' +
          action('choose-manual', home ? 'Play now' : 'Resume', 'play') +
          (this.game.scanning ? '' : option('play-switch', 'Try one switch', 'key')) +
          '</div>',
        'sensor-guide'
      );
      connectGuide(this.sheet, this.game);
      start();
    };
    if (!connected)
      return fallback(
        '<b>Open the desktop game for camera play.</b> On Apple silicon, double-click <b>Play on Mac.command</b> in the project folder. On other supported computers follow <b>docs/DESKTOP.md</b>. You’ll need a Presage key.'
      );
    const epoch = this.card(
      'camera',
      'Optional controls',
      'Play with your head',
      '<p class="centered">Checking the local game server…</p>'
    );
    const server = await checkServer();
    if (this.epoch !== epoch) return;
    if (server?.cleanupFailed)
      return fallback(
        'Could not confirm camera shutdown. Quit the local game server and check the camera indicator before restarting.'
      );
    if (!server?.sdkInstalled)
      return fallback(
        'The local SmartSpectra bridge is unavailable. Start the game with <b>Play on Mac.command</b> or follow <b>docs/DESKTOP.md</b>.'
      );
    const hasKey = server.hasKey;
    this.card(
      'camera',
      'Presage SmartSpectra',
      'Play with your head',
      `<div class="boarding-grid">
        <div class="boarding-folio">${boardingHTML()}
          <p class="aside"><b>Stop camera</b> works anytime. Hiding the tab, finishing the route or reaching eight minutes also ends capture. Pausing keeps it on.</p>
        </div>
        <div class="reading boarding-options">
        <div class="camera-probe">
          <button type="button" id="check-camera">Check camera</button>
          <span id="device-status" role="status">Check for a camera without starting video or using credits.</span>
        </div>
        <p>SmartSpectra uses ${server.cameraSelected ? 'the camera you chose in Terminal' : 'your default camera'} to read eye landmarks and blinks locally. The game keeps recent signals in memory. It saves no camera footage or keys.</p>
        <p>Presage checks your key online and counts usage against your credits. Optional telemetry is off. ${link('https://api.physiology.presagetech.com/privacypolicy', 'Presage privacy')}</p>
        ${hasKey ? '<p><b>Using your local server key.</b></p>' : '<label class="field" for="access"><span>Presage API key &nbsp; ' + link('https://physiology.presagetech.com/', 'Get a key') + '</span><input id="access" type="password" maxlength="2048" spellcheck="false" autocomplete="off" placeholder="Used for this session only"></label>'}
        ${scanChoice()}
        <label for="wait-mode" class="choice"><input type="checkbox" id="wait-mode" ${this.game.options.dwell ? 'checked' : ''}>Hold to join instead of blinking</label>
        <label for="side-mode" class="choice"><input type="checkbox" id="side-mode" ${this.game.options.horizontal ? 'checked' : ''}>Sideways only for limited movement</label>
        ${home ? '<label for="fit-mode" class="choice"><input type="checkbox" id="fit-mode" autocomplete="off">Fit my reach with Pip</label><p id="fit-note" class="aside" hidden>Move only as far as feels comfortable. Pip learns each direction separately. If height is difficult to detect, the game switches to Sideways only. Skip anytime.</p>' : ''}
        ${
          this.rec.supported && !this.clip
            ? '<details class="record-choice" id="make-demo"><summary>Record a crossing from the start</summary>' +
              '<p>Save up to 90 seconds of the game with a movement dot, blink count and action labels. Your face, key and microphone stay out. The clip stays in this tab until you discard it or reload. Saving downloads a copy.</p>' +
              frameTip +
              '<label class="choice" for="early-take"><input id="early-take" type="checkbox" autocomplete="off">Start recording after setup, as soon as Pip is ready</label>' +
              (this.game.canRetake
                ? '<label class="choice" for="early-first" id="early-first-label" hidden><input id="early-first" type="checkbox" autocomplete="off"><span>Retake Bramble Mill<small>Keep your stamps and stars. Arriving updates this stop’s photo.</small></span></label>'
                : '') +
              (this.music.enabled
                ? '<label class="choice" for="early-sound" id="early-sound-label" hidden><input id="early-sound" type="checkbox" autocomplete="off">Include game music and effects if supported</label>'
                : '') +
              '</details>'
            : ''
        }
        </div></div>
        <div class="camera-agreement">
        <label for="agree" class="choice agree"><input type="checkbox" id="agree" autocomplete="off">I’m 18 or older and agree to use my camera and these signals for this game.</label>
        <p id="key-note" role="alert" hidden></p>
      </div><div class="row buttons">${action('enable-camera', 'Start camera', 'camera')}${option('choose-manual', 'Play manually', 'key')}</div>`,
      'sensor-sheet'
    );
    connectScan(this.game, false);
    connectGuide(this.sheet, this.game);
    start();
    this.unmountCameraCheck = mountCameraCheck($('check-camera'), $('device-status'));
    const requested = () => !!($('make-demo')?.open && $('early-take')?.checked);
    const validate = () => {
      if (!this.sheet.open || this.view !== 'camera' || !$('enable-camera')) return;
      const button = $('enable-camera');
      button.disabled = !$('agree').checked || (!hasKey && !$('access').value.trim());
      button.lastChild.textContent = requested() ? 'Start camera & record' : 'Start camera';
      for (const id of ['early-first', 'early-sound']) {
        if (!$(id)) continue;
        if (!requested()) $(id).checked = false;
        $(id + '-label').hidden = !requested();
      }
    };
    if ($('fit-mode'))
      $('fit-mode').onchange = (e) => {
        $('fit-note').hidden = !e.target.checked;
      };
    if ($('early-take')) {
      $('early-take').onchange = validate;
      const details = $('make-demo');
      details.ontoggle = () => {
        if (this.epoch !== formEpoch) return;
        if (!details.open) $('early-take').checked = false;
        validate();
      };
    }
    const formEpoch = this.epoch;
    $('agree').onchange = validate;
    if (!hasKey) $('access').oninput = validate;
    validate();
    $('enable-camera').onclick = () => {
      if (!$('agree').checked || document.hidden) return;
      const key = $('access')?.value.trim() ?? '';
      if (!hasKey && (!key || /\s/.test(key))) {
        const note = $('key-note');
        note.hidden = false;
        note.textContent = 'Check your Presage key for spaces.';
        return;
      }
      this.game.setScan(Number($('switch-speed').value));
      this.game.options.dwell = $('wait-mode').checked;
      if (this.game.options.horizontal !== $('side-mode').checked)
        this.game.setSideways($('side-mode').checked);
      const choice = requested()
        ? { sound: !!$('early-sound')?.checked, retake: !!$('early-first')?.checked }
        : null;
      const fit = !this.game.scanning && !!$('fit-mode')?.checked;
      this.close();
      this.startCamera(key, choice, fit);
    };
  }
  error(message, cleanupFailed = false) {
    this.card(
      'error',
      'Manual play is available',
      cleanupFailed ? 'Check your camera' : 'Camera stopped',
      '<p class="centered" id="reason"></p><div class="row buttons">' +
        action('choose-manual', 'Play manually', 'key') +
        (cleanupFailed ? '' : option('retry-camera', 'Camera settings', 'camera')) +
        '</div>'
    );
    $('reason').textContent = message;
    $('choose-manual').onclick = () => {
      this.close();
      if (this.game.phase === 'home' || this.game.phase === 'greet') this.play();
    };
    if ($('retry-camera')) $('retry-camera').onclick = () => this.camera();
  }
  offerClip() {
    if (this.clip) {
      this.review();
      return;
    }
    if (!this.rec.supported) {
      this.ui.alert('This browser can’t record the game. Try a current desktop browser.');
      return;
    }
    const sound = this.music.canRecord;
    this.card(
      'record',
      'Optional video',
      'Record a crossing?',
      '<div class="reading"><p>Record up to 90 seconds of the railway with a strip showing your head movement, blink count and actions.</p>' +
        '<p>Your face, API key, microphone and other windows are excluded. Only Save creates a file. The red square stops recording. Stop camera ends both.</p>' +
        frameTip +
        (sound
          ? '<label class="choice" for="record-sound"><input type="checkbox" id="record-sound" autocomplete="off">Include game music and sound effects</label>' +
            '<p class="aside">If audio recording is unavailable, the video will be silent.</p>'
          : '<p class="aside">This video will be silent.</p>') +
        '</div>' +
        '<div class="row buttons">' +
        action('begin-take', 'Start recording', 'record') +
        option('cancel-take', 'Cancel', 'close') +
        '</div>'
    );
    $('begin-take').onclick = () => {
      if (this.game.unavailable || !this.game.live) {
        this.close();
        this.ui.alert('Wait for live controls, then try again.');
        return;
      }
      const requestSound = !!$('record-sound')?.checked;
      this.close();
      if (this.take(requestSound)) this.ui.record(true);
    };
    $('cancel-take').onclick = () => this.close();
  }
  refreshTake() {
    if (!this.sheet.open) return;
    const status = $('camera-notice');
    if (status) status.innerHTML = icon('camera') + ' Camera on' + (this.rec.active ? ' · Recording' : '');
    if (!this.rec.active && $('end-take')) {
      const row = $('end-take').parentElement;
      if (this.clip) {
        row.innerHTML = option('view-take', 'Review recording', 'save');
        $('view-take').onclick = () => this.review();
      } else row.remove();
    }
  }
  finish(clip) {
    this.clip = clip;
    this.ui.record(false);
    this.refreshTake();
    $('savedClip').hidden = false;
    // Finishing a full take is automatic. Don't stop a hands-free player
    // at a dialog while their camera and credits are still in use.
    if (clip.seconds >= 90 && this.game.live) {
      this.ui.alert('Recording ready in this tab. Your camera is still on.', 4400);
      return;
    }
    if (!document.hidden && !this.sheet.open) this.review();
    else this.ui.alert('Recording ready. Use the download button to review.');
  }
  review() {
    const clip = this.clip;
    if (!clip) return;
    this.card(
      'review',
      'Stored in this tab',
      'Review your crossing',
      '<video id="clip-video" controls playsinline aria-label="Game recording"></video><div id="screening"></div><p class="aside centered"><b>' +
        (clip.sound ? 'Game audio included.' : 'Silent video.') +
        '</b> The clip includes movements and blinks. Save to keep a copy.</p>' +
        '<div class="row buttons">' +
        action('save-take', 'Save ' + clip.extension.toUpperCase(), 'save') +
        option('discard', 'Discard clip', 'close') +
        '</div>',
      'viewer'
    );
    this.videoUrl = URL.createObjectURL(clip.blob);
    $('clip-video').src = this.videoUrl;
    this.cleanupScreening = mountScreening($('clip-video'), $('screening'), clip);
    $('save-take').onclick = () => download(this.videoUrl, 'Skyfold-Express-Crossing.' + clip.extension);
    $('discard').onclick = () => {
      this.clip = null;
      $('savedClip').hidden = true;
      this.close();
      this.ui.alert('In-memory recording cleared.');
    };
  }
  remember(high = false) {
    // The optional print must never interrupt an arrival, including
    // the camera shutoff at the final station. Commit both sizes together.
    let snap;
    try {
      snap = this.world.printPhoto(this.game, high);
      if (!snap?.width || !snap.height) return false;
      const card = document.createElement('canvas');
      card.width = 768;
      card.height = 444;
      const ctx = card.getContext('2d');
      const scale = Math.max(card.width / snap.width, card.height / snap.height);
      const w = snap.width * scale,
        h = snap.height * scale;
      ctx.drawImage(snap, (card.width - w) * 0.5, (card.height - h) * 0.5, w, h);
      this.album.file(this.game, snap, card);
      this.pictures[this.game.index] = card;
      this.frozen = snap;
      return true;
    } catch {
      return false;
    }
  }
  printError() {
    this.card(
      'paper-error',
      'Air mail',
      'The printer needs a moment',
      '<p class="story">Your deliveries and stars are safe. Try the postcard again, or keep playing.</p>' +
        '<div class="row buttons">' +
        action('leave-printer', 'Back to the train', 'left') +
        '</div>'
    );
    $('leave-printer').onclick = () => this.close();
  }
  async postcard() {
    const g = this.game;
    if (g.phase !== 'arrived') return;
    if (!this.frozen && !this.remember()) return this.printError();
    const scene = this.frozen;
    const epoch = this.card(
      'postcard',
      'Air mail • ' + g.leg.name,
      'Your postcard',
      '<div id="print"></div><div class="row buttons">' +
        action('save-card', 'Save PNG', 'save') +
        option('take-photo', 'Frame a postcard', 'focus') +
        '</div>',
      'viewer'
    );
    $('save-card').disabled = true;
    await this.fonts;
    if (this.epoch !== epoch) return;
    let print;
    try {
      print = makePostcard({
        scene,
        index: g.index,
        stamps: g.stamps,
        stars: g.stars,
        variant: g.variant,
      });
    } catch {
      return this.printError();
    }
    print.setAttribute('role', 'img');
    print.setAttribute(
      'aria-label',
      'Souvenir of the train at ' +
        g.leg.name +
        ' with ' +
        g.completed +
        ' stamp' +
        (g.completed === 1 ? '' : 's') +
        ' and ' +
        g.collected +
        ' star' +
        (g.collected === 1 ? '' : 's') +
        '.'
    );
    $('print').replaceChildren(print);
    $('save-card').disabled = false;
    $('save-card').onclick = () => {
      const name = 'Skyfold-' + g.leg.name.replaceAll(' ', '-') + '.png';
      savePrint(print, name);
    };
    $('take-photo').onclick = () => {
      this.close();
      this.framePhoto();
    };
  }
  async pass() {
    const g = this.game;
    if (g.completed !== stations.length) return;
    const epoch = this.card(
      'pass',
      g.perfect ? 'Night Mail' : 'Northlight Line',
      'Your travel pass',
      '<div id="print"></div><div class="row buttons">' +
        action('save-pass', 'Save PNG', 'save') +
        option('to-route', 'Back to route', 'left') +
        '</div>',
      'viewer pass'
    );
    $('to-route').onclick = () => this.route();
    $('save-pass').disabled = true;
    await this.fonts;
    if (this.epoch !== epoch) return;
    let print;
    try {
      print = makePass({ pictures: this.pictures, stars: g.stars, variant: g.variant, gala: g.perfect });
    } catch {
      return this.printError();
    }
    print.setAttribute('role', 'img');
    print.setAttribute(
      'aria-label',
      'Travel pass for all six stations. ' +
        g.collected +
        ' of 6 stars.' +
        (g.perfect ? ' Night Mail edition.' : '')
    );
    $('print').replaceChildren(print);
    $('save-pass').disabled = false;
    $('save-pass').onclick = () =>
      savePrint(print, g.perfect ? 'Skyfold-Night-Mail.png' : 'Skyfold-Travel-Pass.png');
  }
  async albumPage(index) {
    if (!this.album.has(index)) return;
    const name = stations[index].name;
    const available = stations.flatMap((_, i) => (this.album.has(i) ? [i] : []));
    const current = available.indexOf(index);
    const epoch = this.card(
      'album',
      'Photo ' + (current + 1) + ' of ' + available.length,
      name,
      '<div id="print"></div><div class="row buttons">' +
        option('close-album', 'All photos', 'left') +
        action('save-card', 'Save PNG', 'save') +
        (available.length > 1 ? option('next-photo', 'Next photo', 'arrow') : '') +
        '</div>',
      'viewer'
    );
    $('close-album').onclick = () => this.route(true);
    if (available.length > 1)
      $('next-photo').onclick = () => this.albumPage(available[(current + 1) % available.length]);
    $('save-card').disabled = true;
    const mounted = () => this.epoch === epoch;
    await this.fonts;
    let print;
    try {
      print = await this.album.print(index, makePostcard, mounted);
    } catch {
      if (mounted()) this.printError();
      return;
    }
    if (!mounted() || !print) return;
    print.setAttribute('role', 'img');
    print.setAttribute('aria-label', 'Skyfold Express postcard from ' + name + '. ' + postcardNotes[index]);
    $('print').replaceChildren(print);
    $('save-card').disabled = false;
    $('save-card').onclick = () => savePrint(print, 'Skyfold-' + name.replaceAll(' ', '-') + '.png');
  }
  route(photos = false) {
    const g = this.game;
    const all = g.completed === stations.length;
    const canBrowse = this.pictures.some(Boolean);
    photos = photos && canBrowse;
    const tiles = stations
      .map((s, i) => {
        const has = this.album.has(i);
        return (
          '<button class="destination ' +
          (has ? 'visited' : '') +
          '" data-picture="' +
          i +
          '" ' +
          (has ? '' : 'disabled') +
          ' aria-label="' +
          (has ? 'Open postcard from ' : 'No photo yet from ') +
          s.name +
          '"><span class="destination-window" id="window-' +
          i +
          '">' +
          icon(s.sigil) +
          '</span><span class="destination-name">' +
          (i + 1) +
          ' · ' +
          s.name +
          '</span>' +
          (g.stars[i] ? '<i>' + icon('star') + '</i>' : '') +
          '</button>'
        );
      })
      .join('');
    const switcher = canBrowse
      ? '<div class="atlas-select" role="group" aria-label="Route view">' +
        '<button type="button" id="view-map" aria-controls="fold-out">' +
        icon('map') +
        'Map</button>' +
        '<button type="button" id="view-photos" aria-controls="travel-photos">' +
        icon('card') +
        'Photos</button></div>'
      : '';
    this.card(
      'route',
      g.variant ? 'Special service ' + g.variant : 'The Northlight Line',
      all ? 'All six stops delivered' : 'My route',
      '<div class="route-summary"><p>' +
        g.completed +
        ' of 6 stops &nbsp; · &nbsp; ' +
        g.collected +
        ' of 6 stars</p>' +
        switcher +
        '</div><div id="fold-out">' +
        itineraryHTML(g) +
        '</div>' +
        '<div class="stops" id="travel-photos" role="group" aria-label="Postcards from your trip" hidden>' +
        tiles +
        '</div>' +
        '<p id="route-note" class="aside centered"></p>' +
        '<div class="row buttons">' +
        (all
          ? action('print-pass', 'View travel pass', 'card') +
            option('shuffle', 'Shuffle the route', 'twinkle')
          : '') +
        option('continue', 'Back', 'left') +
        '</div>',
      'route'
    );
    function switchView(showPhotos) {
      $('fold-out').hidden = showPhotos;
      $('travel-photos').hidden = !showPhotos;
      if (canBrowse) {
        $('view-map').setAttribute('aria-pressed', String(!showPhotos));
        $('view-photos').setAttribute('aria-pressed', String(showPhotos));
      }
      $('route-note').textContent = showPhotos
        ? 'Open a photo to save your postcard. This album clears when you reload.'
        : (g.receivedGala
            ? 'Night Mail unlocked. Change engines in Settings.'
            : 'Collect six stars to unlock the Night Mail engine.') +
          ' ' +
          (all
            ? 'Shuffle changes the angles and keeps your stars.'
            : g.completed
              ? 'Choose a stop to play. Stamps last until you reload.'
              : 'Start at Bramble Mill. Each delivery opens another stop.');
    }
    switchView(photos);
    if (canBrowse) {
      $('view-map').onclick = () => switchView(false);
      $('view-photos').onclick = () => switchView(true);
      this.pictures.forEach((pic, i) => {
        if (pic && g.stamps[i]) $('window-' + i).replaceChildren(pic);
      });
      for (const tile of this.sheet.querySelectorAll('[data-picture]'))
        tile.onclick = () => this.albumPage(Number(tile.dataset.picture));
    }
    for (const tile of this.sheet.querySelectorAll('[data-stop]'))
      tile.onclick = () => {
        const i = Number(tile.dataset.stop);
        this.close();
        this.music.unlock();
        this.travel(i);
      };
    if (all) $('print-pass').onclick = () => this.pass();
    if (all)
      $('shuffle').onclick = () => {
        g.variant++;
        this.close();
        this.music.unlock();
        this.travel(0);
      };
    $('continue').onclick = () => this.close();
  }
}
