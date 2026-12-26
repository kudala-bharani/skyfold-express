// A little moving paper theatre in the conductor's handbook. It never has a
// reference to the player's journey, the sensor or the recording canvas.
import { clamp, ease, mix } from './geometry.js';
import { DWELL } from './journey.js';
import { icon } from './ink.js';

const reach = 78;
const crossing = 1.96;
const pressing = 1.59;

// The demonstration and the player's attempt share every drawing and timing
// cue. An input takes over the model exactly where its moving parts are.
export class Practice {
  constructor({ reduced = false, dwell = false } = {}) {
    this.reduced = reduced;
    this.dwell = dwell;
    this.clock = 0;
    this.reset(!reduced);
  }
  reset(auto = false) {
    this.auto = auto && !this.reduced;
    this.revealing = this.phase === 'curtain';
    this.progress = 0;
    this.enter('align');
  }
  enter(phase) {
    this.phase = phase;
    this.age = 0;
  }
  get train() {
    if (this.phase === 'arrived' || this.phase === 'curtain') return 1;
    if (this.phase !== 'cross') return 0;
    return ease((this.age - 0.16) / (crossing - 0.16));
  }
  control() {
    if (this.phase === 'curtain') this.reset();
    this.auto = false;
  }
  align(progress) {
    if (!['align', 'ready'].includes(this.phase)) return;
    const close = progress >= (this.phase === 'ready' ? 0.77 : 0.92);
    this.progress = close ? 1 : clamp(progress);
    const phase = close ? 'ready' : 'align';
    if (this.phase !== phase) this.enter(phase);
  }
  tap() {
    this.control();
    if (this.phase === 'arrived') this.reset();
    else if (this.phase === 'align') this.align(1);
    else if (this.phase === 'ready' && !this.dwell) this.launch();
  }
  launch() {
    this.enter(this.reduced ? 'arrived' : 'cross');
  }
  step(dt) {
    this.clock += dt;
    this.age += dt;
    if (this.phase === 'align' && this.auto) {
      this.align(ease((this.age - 1.04) / 1.78));
    } else if (this.phase === 'ready' && (this.auto || this.dwell)) {
      if (this.age >= (this.dwell ? DWELL : pressing)) this.launch();
    } else if (this.phase === 'cross' && this.age >= crossing) {
      this.enter('arrived');
    } else if (this.phase === 'arrived' && this.auto && this.age >= 1.05) {
      this.enter('curtain');
    } else if (this.phase === 'curtain' && this.age >= 0.44) {
      this.reset(true);
    }
  }
}

const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const use = (name, x, y, size = 1) =>
  `<use href="#wk-${name}" transform="translate(${x} ${y}) scale(${size})"/>`;
const at = (name, body) => `<g data-wk="${name}">${body}</g>`;
const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const star = 'M0 -8L2.3 -2.5 8 -2.5 3.5 1.4 5 7.2 0 4 -5 7.2 -3.5 1.4 -8 -2.5 -2.3 -2.5Z';

const scenery = `
  <defs>
    <linearGradient id="wk-sky" x2="0" y1="20%" y2="73%">
      <stop stop-color="#4cc6dc"/><stop offset=".42" stop-color="#a5f0e3"/>
      <stop offset=".66" stop-color="#fff1ce"/><stop offset="1" stop-color="#a2bdd8"/>
    </linearGradient>
    <linearGradient id="wk-fluff" x2="0" y2="1">
      <stop stop-color="#ffffe8"/><stop offset=".47" stop-color="#ffeed7"/><stop offset="1" stop-color="#d2dcef"/>
    </linearGradient>
    <linearGradient id="wk-copper" x2="0" y2="1">
      <stop stop-color="#fff9af"/><stop offset=".43" stop-color="#ffcb5b"/><stop offset="1" stop-color="#c07926"/>
    </linearGradient>
    <linearGradient id="wk-blue" x2="0" y2="1">
      <stop stop-color="#205f7c"/><stop offset=".27" stop-color="#388ba0"/><stop offset=".5" stop-color="#1b5c74"/><stop offset="1" stop-color="#102f47"/>
    </linearGradient>
    <radialGradient id="wk-glow">
      <stop stop-color="#fffdeb"/><stop offset=".34" stop-color="#ffefaa" stop-opacity=".9"/>
      <stop offset="1" stop-color="#fff2aa" stop-opacity="0"/>
    </radialGradient>
    <g id="wk-cloud">
      <path d="M-85 24Q-84 0 -57 3Q-57 -16 -36 -13C-36 -55 26 -61 30 -19Q62 -29 64 1Q86 1 86 24Z" fill="url(#wk-fluff)"/>
      <path d="M-73 23Q-73 6 -45 10Q-43 -5 -26 1Q-16 -27 15 -11Q34 -11 41 7Q58 5 64 23Z" fill="#fff3d9" opacity=".56"/>
    </g>
    <g id="wk-pine">
      <rect x="-3.5" y="-35" width="7" height="36" fill="#783e34"/>
      <path d="M0 -83L-15 -48 -9 -47 -20 -28 -14 -26 -24 -12Q-8 -4 22 -12L12 -29 18 -30 7 -47 14 -49Z" fill="#126258"/>
      <path d="M0 -83L4 -50 0 -48 4 -30 -3 -28 1 -9Q-12 -8 -24 -12L-14 -26 -20 -28 -9 -47 -15 -48Z" fill="#269578"/>
      <path d="M0 -83L-6 -53 -13 -51Z M-10 -45L-7 -44 -11 -32 -19 -29Z" fill="#8ecf6d"/>
    </g>
    <g id="wk-crown">
      <path d="M-2 -31L-4 -1H4L2 -31Z" fill="#884734"/>
      <path d="M-2 -62C23 -56 24 -25 9 -21Q-25 -13 -19 -43Q-16 -58 -2 -62" fill="#c65536"/>
      <path d="M-3 -63C15 -61 17 -30 -2 -28Q-20 -25 -19 -44Q-16 -57 -3 -63" fill="#f98b55"/>
      <path d="M-8 -57Q4 -63 6 -48L-12 -39Q-17 -48 -8 -57" fill="#ffb564"/>
    </g>
    <g id="wk-flower">
      <path d="M0 8V-1M0 6L-5 2M0 4L4 0" stroke="#216c54" stroke-width="2.5"/>
      <path d="M0 -1Q-6 -5 0 -7Q6 -6 2 -2Q9 -5 7 1Q4 4 1 1Q4 7 -1 6Q-5 5 -2 1Q-9 4 -8 -1Q-6 -4 0 -1" fill="#fff9d5"/>
      ${dot(0, 0, 2.5, '#ec972e')}
    </g>
    <g id="wk-twinkle">
      <path d="M0 -11Q1 -1 9 0Q1 1 0 11Q-1 1 -9 0Q-1 -1 0 -11" fill="#ffbd39" stroke="#fffed1" stroke-width="1.8"/>
    </g>
    <g id="wk-blade">
      <path d="M-3 1V-43H10V-13H2V1" fill="#fff1cf" stroke="#643e3b" stroke-width="2"/>
      <path d="M-2 -43H10V-38H-2ZM-2 -33H10V-28H-2ZM-2 -23H10V-18H-2Z" fill="#e76a3b"/>
      <path d="M-2 -44V0" stroke="#274758" stroke-width="3"/>
    </g>
    <g id="wk-wheel">
      ${dot(0, 0, 13, '#102637')}${dot(0, 0, 10.8, '#f6bf6c')}${dot(0, 0, 9.2, '#791f25')}
      <path stroke="#fa6b41" stroke-width="2.6" d="M-10 0H10 M0 -10V10 M-7 -7L7 7 M7 -7L-7 7"/>
      ${dot(0, 0, 4.8, '#d89350')}${dot(0, 0, 2.7, '#fff2ad')}
    </g>
    <g id="wk-smoke">${dot(0, 0, 6, '#fff9e6')}${dot(-3, -3, 4, '#fffee7')}${dot(4, -1, 4, '#fff9e6')}</g>
    <g id="wk-half">
      <path d="M0 -18A18 18 0 1 0 0 18" stroke="#153344" stroke-width="13"/>
      <path d="M0 -18A18 18 0 1 0 0 18" stroke="#fff0b7" stroke-width="7"/>
      <path d="M0 -18A18 18 0 1 0 0 18" stroke="currentColor" stroke-width="4"/>
      <path d="M-18 -5L-13 0 -18 5 -23 0Z" stroke="#163849" stroke-width="2" fill="#fffbdc"/>
    </g>
  </defs>
  <rect x="-10" y="-160" width="580" height="520" fill="url(#wk-sky)"/>
  ${dot(239, 27, 90, 'url(#wk-glow)')}${dot(239, 27, 18, '#ffffde')}
  <path d="M-24 95L20 24 85 79 145 59 191 93 233 54 251 69 318 40 419 100 443 57 505 92 580 37V211H-24" fill="#96ced3"/>
  <path d="M225 92L261 68 269 74 318 40 385 117M15 24L34 97 85 79" fill="#78b6cb"/>
  <path d="M281 66L318 40 343 68 316 58 309 63 306 57Z M15 24L39 44 19 38 10 47 -3 51Z" fill="#fff3d7"/>
  ${at('clouds', use('cloud', 10, 97, 1.4) + use('cloud', 161, 86, 0.77) + use('cloud', 441, 83, 1.2) + use('cloud', 600, 98, 1.3))}
  <rect x="-5" y="110" width="570" height="250" fill="#bed9e3"/>
  ${use('cloud', 92, 156, 1.6)}${use('cloud', 278, 179, 1.67)}${use('cloud', 464, 156, 1.6)}
  ${use('cloud', 273, 264, 2.2)}${use('cloud', 144, 221, 1.36)}${use('cloud', 384, 230, 1.47)}
  ${at(
    'balloon',
    `
    <path d="M-6 12L-3 21H3L6 12" stroke="#855446" fill="none"/>
    <path d="M-4 20H4V25H-4Z" fill="#894232"/>
    <path d="M-5 14C-34 -22 34 -22 5 14Z" fill="#fff1cd"/>
    <path d="M-5 14C-24 -9 -4 -13 0 -13Q-13 -10 -3 14ZM5 14C24 -9 4 -13 0 -13Q13 -10 3 14ZM-1 14Q-6 -7 0 -13Q6 -7 1 14Z" fill="#eb5333"/>
    <path d="M-5 14H5" stroke="#ffcd5c" stroke-width="3"/>`
  )}
  <path d="M181 31Q185 28 188 34Q190 28 195 30M202 21Q205 19 207 23Q209 19 212 20" fill="none" stroke="#467982" stroke-width="2"/>
`;

// Paint the same cut-paper island from each end so that its toothed brass
// truss, wood ties and both rail caps meet at exactly x = 280.
const island = (x, direction) => `
  <g transform="translate(${x} 132) scale(${direction} 1)">
    <path d="M43 -1L311 -9V84L228 106 171 92 118 119 109 82 64 65Z" fill="#805044"/>
    <path d="M44 3L164 6 147 55 109 82 62 64Z" fill="#ab735a"/>
    <path d="M150 30L150 68 108 82 147 55Z M228 3L237 64 187 53 164 6Z" fill="#c58564"/>
    <path d="M119 12L138 63 107 82 97 44Z M181 61L228 104 200 39Z" fill="#96594c"/>
    <path d="M33 4L69 -9 140 -14 239 -22 320 -20V34L191 49 100 43 55 33Z" fill="#225f4c"/>
    <path d="M31 1L69 -10 140 -18 239 -22 320 -20V21Q182 41 110 26L52 20Z" fill="#92c45b"/>
    <path d="M51 11L72 28 97 30 85 16M179 17L208 32 261 20" fill="#518947"/>
    ${repeat(6, (i) => `<path transform="translate(${66 + i * 30} ${23 + (i % 3) * 5}) scale(${0.72 + 0.17 * (i % 3)})" d="M0 -4Q7 -12 11 2L8 33 2 44 -1 18 -4 28 -9 11 -8 2Z" fill="${i % 2 ? '#2e8463' : '#3b9862'}"/>`)}
    <path d="M-0.1 4L62 5V10L40 24H0Z" fill="#274455"/>
    <path d="M0 6L15 19 33 6 48 17 59 6M0 21H47" stroke="#3f8174" stroke-width="4" fill="none"/>
    ${dot(4, 19, 3, '#fac65b')}${dot(16, 19, 2, '#ffcf76')}${dot(34, 19, 2, '#ffcf76')}
    <path d="M0 0H310V9H0" fill="#ae5e33"/>
    <path d="M0 4H310" stroke-linecap="butt" stroke="#ffbd67" stroke-width="8" stroke-dasharray="11 3"/>
    <path d="M0 -1H310" stroke-linecap="butt" stroke="#293545" stroke-width="6"/>
    <path d="M0 -3H310" stroke-linecap="butt" stroke="#ffe8b6" stroke-width="2.5"/>
    ${repeat(10, (i) => use('flower', 59 + i * 18, 13 + (i % 2) * 3, 0.6 + (i % 3) * 0.16))}
    ${repeat(10, (i) => dot(65 + i * 18, 13 + (i % 3) * 2, 4, i % 2 ? '#ffb238' : '#ef6133'))}
  </g>`;

const mill = `
  <g transform="translate(506 63)">
    <path d="M-17 -10H18L31 65H-31Z" fill="#e09f61" stroke="#934c32" stroke-width="3"/>
    <path d="M-17 -10H5L9 65H-27Z" fill="#ffedb2"/>
    <path d="M-7 65V53Q0 43 8 53V65M-13 31V21Q-8 12 -3 21V31M4 31V21Q9 12 14 21V31" fill="#296276" stroke="#834c3c" stroke-width="2"/>
    <path d="M-28 -8Q-10 -17 0 -41Q11 -17 28 -8V-3H-28" fill="#b73026" stroke="#88432c" stroke-width="2"/>
    <path d="M-28 -8Q-10 -17 0 -41L10 -8Z" fill="#f55932"/>
    <path d="M-28 -6H28M-30 36H30" stroke="#fbbc5d" stroke-width="4"/>
    <path d="M-36 39H36" stroke="#17394a" stroke-width="3.8"/>
    <path d="M-34 35V29H34V37M-25 29V36M25 29V36" fill="none" stroke="#a54f26" stroke-width="2"/>
    ${at(
      'sails',
      repeat(4, (i) => `<use href="#wk-blade" transform="rotate(${i * 90})"/>`)
    )}
    ${dot(0, 0, 9, '#85352a')}${dot(0, 0, 7.2, 'url(#wk-copper)')}${dot(0, 0, 4, '#dc6330')}
  </g>`;
const banks =
  at(
    'west',
    use('pine', -34, 127, 1.36) +
      use('crown', 6, 127, 1.33) +
      use('pine', 24, 127, 0.91) +
      use('crown', 127, 126, 0.63) +
      island(202, -1)
  ) +
  at(
    'east',
    use('pine', 410, 127, 0.64) +
      use('crown', 439, 121, 0.93) +
      use('pine', 455, 118, 0.63) +
      use('pine', 560, 121, 1.11) +
      use('pine', 589, 126, 0.84) +
      use('crown', 605, 120, 1.27) +
      mill +
      island(358, 1)
  );

const pip = `
  <g transform="translate(24 76)">
    <path d="M-13 -3Q-19 -20 -6 -13H6Q19 -20 13 -3Z" fill="#952f23" stroke="#fff2cc" stroke-width="2.3"/>
    <ellipse rx="14.4" ry="11.6" fill="#f47b34"/>
    <ellipse cy="3" rx="14.5" ry="8.8" fill="#fff1cf"/>
    <path d="M-13 2Q-7 -11 0 -2Q7 -11 13 2L7 9 1 3 -7 9Z" fill="#87352d"/>
    ${at('eyes', dot(-6, -0.8, 2.6, '#221a27') + dot(6, -0.8, 2.6, '#221a27') + dot(-6.6, -1.9, 0.85, 'white') + dot(5.4, -1.9, 0.85, 'white'))}
    <ellipse cy="5" rx="7.2" ry="4.4" fill="#fff8e9"/>
    <path d="M-2 3Q0 1 2 3L0 5Z" fill="#211627"/>
    <path d="M-3 6Q-1 8 0 6Q1 8 3 6" fill="none" stroke="#401b20" stroke-width="1.2"/>
    <path d="M-10 -8Q-16 -17 0 -17T10 -8Z" fill="#214c84" stroke="#122537" stroke-width="1.5"/>
    <path d="M-10 -8H10" stroke="#ffcf71" stroke-width="2"/>
    <path d="${star}" fill="#fff3b5" transform="translate(0 -13) scale(.42)"/>
    ${dot(-11, 12, 3.9, '#762c22')}${dot(11, 12, 3.9, '#762c22')}
  </g>`;

const engine = at(
  'engine',
  `
  <path d="M-6 119H111L120 127H127L119 108H-5Z" fill="#8c2625" stroke="#1c2936" stroke-width="2.6"/>
  <path d="M112 110L120 126M119 111L125 126" stroke="#ff8b51" stroke-width="2"/>
  <path d="M-7 107H125" stroke="#eac07b" stroke-width="5.6"/>
  <path d="M-7 110H125" stroke="#243044" stroke-width="3"/>
  ${repeat(4, (i) => `<g transform="translate(${12 + i * 27} 115)">${at('wheel' + i, use('wheel', 0, 0))}</g>`)}
  ${at('rod', `<path d="M12 115H93" stroke="#342a31" stroke-width="5"/><path d="M12 115H93" stroke="#ffd18d" stroke-width="3"/>${repeat(4, (i) => dot(12 + i * 27, 115, 2.5, '#ffedb2'))}`)}
  ${at(
    'body',
    `
    <path d="M52 69V58Q54 49 67 55L70 69" stroke="#772e23" stroke-width="2" fill="#c43527"/>
    <rect x="51" y="56" width="18" height="4" rx="2" fill="url(#wk-copper)"/>
    <path d="M86 71V58L79 43H107L100 58V70Z" fill="url(#wk-blue)" stroke="#192c41" stroke-width="3"/>
    <rect x="77" y="41" width="32" height="6" rx="3" fill="url(#wk-copper)"/>
    <path d="M86 58H100M87 64H99" stroke="#e9a140" stroke-width="3"/>
    <rect x="37" y="69" width="76" height="34" rx="9" fill="url(#wk-blue)" stroke="#1a3547" stroke-width="3"/>
    <path d="M62 70V102M99 70V102M47 82H109" fill="none" stroke="#f7bc5d" stroke-width="2.6"/>
    <path d="M48 96H104V91" fill="none" stroke="#e27d2e" stroke-width="3.4"/>
    <rect x="106" y="68" width="10" height="35" rx="4" fill="#18283a" stroke="#ffc65e" stroke-width="2.5"/>
    ${dot(114, 66, 7, '#b3432c')}${dot(118, 66, 4.6, '#fff9bb')}${dot(118, 66, 18, 'url(#wk-glow)')}
    <rect y="46" width="48" height="59" rx="4" fill="#c72a23" stroke="#782d27" stroke-width="3.2"/>
    <rect x="4" y="49" width="40" height="39" rx="7.5" fill="#392430" stroke="#ffc76e" stroke-width="2.6"/>
    <path d="M-6 50Q-5 42 0 42H48Q51 42 54 50Z" fill="#f35530" stroke="#84372c" stroke-width="3"/>
    <path d="M-5 49H53M4 89H45M2 103H47" stroke="#ffcf68" stroke-width="2.8"/>
    <path d="M9 96H40M13 99H35" stroke="#ffd475" stroke-width="2.4"/>
    ${dot(24, 96, 7.2, '#1b5265')}
    <path d="${star}" transform="translate(24 96) scale(.77)" fill="#ffe585"/>
    ${pip}`
  )}
  ${repeat(5, (i) => at('puff' + i, use('smoke', 0, 0)))}
`
);

const brass = `
  <g stroke-linecap="round" stroke-linejoin="round" fill="none">
    ${at(
      'arrow',
      `<path d="M42 0H-38M-25 -13L-40 0 -25 13" stroke="#153346" stroke-width="12"/>
      <path d="M42 0H-38M-25 -13L-40 0 -25 13" stroke="#fff3bf" stroke-width="6"/>`
    )}
    <g data-wk="dash">
      <path d="M202 105H358" stroke="#694331" stroke-dasharray="4 8" stroke-width="5"/>
      <path d="M202 105H358" stroke="#ffdf79" stroke-dasharray="4 8" stroke-width="3"/>
    </g>
    ${at('rings', at('left', use('half', 0, 0)) + at('right', '<use href="#wk-half" transform="scale(-1 1)"/>'))}
    ${at(
      'check',
      `
      ${dot(0, 0, 24.5, '#153344')}${dot(0, 0, 21.5, '#fff0b7')}${dot(0, 0, 20, '#13bf8f')}${dot(0, 0, 16, '#fff0b7')}${dot(0, 0, 15, '#09625a')}
      <path d="M-18 -5L-13 0 -18 5 -23 0Z M18 -5L13 0 18 5 23 0Z" stroke="#163849" stroke-width="2" fill="#fffbdc"/>
      <path d="M-8 0L-2 6 8 -6" stroke="#fffdf0" stroke-width="4.5"/>
      <circle data-wk="hold" r="27" stroke="#fcffbc" stroke-width="4" transform="rotate(-90)" pathLength="1"/>
      <circle data-wk="pulse" r="27" stroke="#edffc4" stroke-width="3.5"/>`
    )}
    ${at(
      'hand',
      `
      ${dot(0, 0, 9, '#ffffff77')}
      <path d="M11 38Q3 38 -3 30L-13 17Q-16 12 -10 11Q-7 10 -2 16L-4 1Q-5 -4 -1 -5Q4 -6 5 -1L7 11Q11 7 15 12Q20 9 22 15Q29 13 28 21L27 29Q25 39 18 39Z"
        fill="#fffceb" stroke="#193449" stroke-width="3.5"/>
      <path d="M7 11L8 16M15 12L16 17M22 15L22.5 19" stroke="#193449" stroke-width="2.4"/>
      <path d="M7 34H26V44H7Z" fill="#e7432b" stroke="#193449" stroke-width="3"/>
      <path d="M9 37H24" stroke="#ffcd68" stroke-width="2.2"/>`
    )}
    ${repeat(8, (i) => at('star' + i, use('twinkle', 0, 0)))}
  </g>`;

export const workshopHTML = `
  <button class="wk-play" aria-label="Practice. Drag left or press to line up the rings." type="button">
    <svg class="wk-window" aria-hidden="true" focusable="false" viewBox="0 -80 560 350" preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="round">
      ${scenery}
      ${banks}
      ${engine}
      ${brass}
      <g data-wk="veil">
        <path d="M-30 -55Q0 -111 90 -82Q161 -167 230 -87Q290 -139 355 -83Q424 -137 513 -83Q575 -122 594 -66V280Q474 347 408 280Q342 319 270 273Q179 356 129 287Q24 338 -30 283Z" fill="url(#wk-fluff)"/>
        <path d="M-20 35Q34 -10 78 16Q111 -26 171 10Q217 -17 230 43Q151 83 85 60Q0 120 -20 35 M311 40Q323 -31 380 5Q422 -32 463 0Q553 -31 585 54Q488 91 426 56Q336 86 311 40" fill="url(#wk-fluff)" opacity=".62"/>
        <path d="M-16 208Q-45 116 55 149Q96 72 161 119Q228 75 265 164Q207 228 132 187Q60 218 -16 208 M319 194Q333 99 385 140Q417 63 485 125Q565 88 591 180Q539 231 482 199Q406 243 319 194" fill="url(#wk-fluff)" opacity=".72"/>
        <g transform="translate(280 95) rotate(-6)">
          <rect x="-32" y="-20" width="64" height="42" rx="4" fill="#ffe9a8" stroke="#8c4d29" stroke-width="3"/>
          <path d="M-30 20L0 -4 30 20M-31 -18L0 6 31 -18" stroke="#b36b35" stroke-width="3" fill="none"/>
          ${dot(0, 3, 11, '#bf3625')}
          <path d="${star}" transform="translate(0 3)" fill="#ffde82"/>
          ${use('twinkle', 48, -13)}${use('twinkle', -51, 12, 0.7)}
        </g>
      </g>
    </svg>
    <span class="wk-strip" aria-hidden="true">
      <span class="wk-drag"><i>1</i>Drag left</span>
      <span class="wk-join"><i>2</i><span data-wk="verb">Tap</span>${icon('tick')}</span>
      <span class="wk-finish">${icon('twinkle')}<span data-wk="finish">All aboard!</span>${icon('twinkle')}</span>
    </span>
  </button>
  <button class="wk-auto" type="button" aria-label="Pause example">
    ${icon('pause')}${icon('play')}<span data-wk="switch">Pause</span>
  </button>
  <span class="wk-read" role="status"></span>`;

const place = (node, x, y, size = 1) =>
  node.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size.toFixed(3)})`);
const fade = (node, alpha) => node.setAttribute('opacity', clamp(alpha).toFixed(3));

// Wheel angle follows actual distance travelled, keeping both the crank
// and side rod on the same pin as the locomotive accelerates and brakes.
function paint(model, n) {
  const { phase, age, progress, reduced, auto, train, dwell } = model;
  const clock = reduced ? 0 : model.clock;
  const aligning = phase === 'align';
  const ready = phase === 'ready';
  const cross = phase === 'cross';
  const veil = phase === 'curtain';
  const gap = progress * reach;
  const distance = train * 172;
  const wheelAngle = distance / 13;
  const speed = Math.sin(train * Math.PI);
  place(n.west, gap, 0);
  place(n.east, -gap, 0);
  place(n.engine, 36 + gap + distance, 0);
  place(n.body, 0, reduced ? 0 : 0.51 * Math.sin(clock * 3.2) + speed * 0.74 * Math.sin(wheelAngle * 2));
  place(n.clouds, (progress - 0.5) * 16 + Math.sin(clock * 0.23) * 9, 0);
  place(
    n.balloon,
    329 + Math.cos(clock * 0.25) * 8 - progress * 45,
    20 + Math.sin(clock * 1.1) * 4 - train * 6
  );
  n.sails.setAttribute('transform', `rotate(${18 + clock * 28})`);
  const eye = reduced ? 1 : 1 - 0.9 * ease(1 - Math.abs(((clock + 1.8) % 3.9) - 2.7) / 0.093);
  n.eyes.setAttribute('transform', `scale(1 ${eye})`);
  for (let i = 0; i < 4; i++)
    n['wheel' + i].setAttribute('transform', `rotate(${(wheelAngle * 180) / Math.PI})`);
  place(n.rod, 7.3 * Math.cos(wheelAngle + 0.67), 7.3 * Math.sin(wheelAngle + 0.67));
  for (let i = 0; i < 5; i++) {
    const p = (clock * 0.44 + i / 5 + 0.1) % 1;
    const puff = n['puff' + i];
    place(puff, 93 - p * (38 + 46 * speed) + 4 * Math.sin(p * 5), 41 - 57 * p, 0.4 + 1.54 * p);
    fade(puff, 0.94 * (1 - ease((p - 0.34) / 0.52)));
  }

  const hidden = !aligning && !ready;
  const shrink = hidden && !reduced && cross ? ease(age / 0.21) : +hidden;
  const contact = auto && ready && !dwell ? ease((age - pressing + 0.19) / 0.15) : 0;
  place(n.arrow, 276 + (reduced ? 0 : Math.sin(clock * 3.6) * 7), 69, 0.84);
  fade(n.arrow, aligning ? 1 - ease((progress - 0.37) / 0.56) : 0);
  n.dash.setAttribute('transform', `translate(${280 * progress} 0) scale(${1 - progress} 1)`);
  fade(n.dash, 1 - ease((progress - 0.68) / 0.22));
  place(n.left, 202 + gap, 105);
  place(n.right, 358 - gap, 105);
  fade(n.rings, +aligning);
  place(n.check, 280, 105, (1 - shrink) * (1 - 0.1 * contact));
  fade(n.check, +!aligning);
  n.hold.setAttribute('stroke-dasharray', `${dwell && ready ? clamp(age / DWELL) : 0} 2`);
  fade(n.hold, +(ready && dwell));
  const ping = ease(age / 0.66);
  n.pulse.setAttribute('r', 22 + 27 * ping);
  fade(n.pulse, reduced || !ready ? 0 : 1 - ping);

  const fingertip = 358 - gap;
  const tapping = ready ? ease((age - 0.58) / 0.85) : 0;
  place(
    n.hand,
    fingertip + 16 * tapping * (1 - contact),
    ready ? 130 - 23 * contact + 6 * tapping * (1 - contact) : 137 - 10 * ease(age / 0.88),
    1.04 - 0.08 * contact
  );
  fade(
    n.hand,
    !auto || hidden || (dwell && ready)
      ? 0
      : aligning
        ? ease(age / 0.62)
        : 1 - ease(age / 0.27) * (1 - tapping)
  );
  const finish = !cross;
  const glow = reduced ? 0.5 : clamp((age - 0.02) / 0.89);
  for (let i = 0; i < 8; i++) {
    const spark = n['star' + i];
    const angle = i * 0.71 - 3.64;
    const spread = (finish ? 62 : 29) + (1 - (1 - glow) ** 2) * (i % 2 ? 42 : 58);
    place(
      spark,
      (finish ? 370 : 280) + Math.cos(angle) * spread,
      (finish ? 90 : 112) + Math.sin(angle) * spread * 0.65 + glow * glow * 18,
      i % 2 ? 0.68 : 1.22
    );
    fade(spark, cross || phase === 'arrived' ? Math.sin(glow * Math.PI) : 0);
  }
  const revealing = model.revealing && auto && aligning && age < 0.47;
  fade(n.veil, +(revealing || veil));
  if (revealing || veil) place(n.veil, 0, veil ? mix(420, 0, ease(age / 0.44)) : -430 * ease(age / 0.47));
}

export function mountWorkshop(host, { reduced = false, live = false, dwell = false } = {}) {
  const model = new Practice({ reduced, dwell });
  const n = Object.fromEntries(
    Array.from(host.querySelectorAll('[data-wk]'), (node) => [node.dataset.wk, node])
  );
  const play = host.querySelector('.wk-play');
  const watch = host.querySelector('.wk-auto');
  const read = host.querySelector('.wk-read');
  const scope = new AbortController();
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: scope.signal });
  let paused = false,
    last = '',
    drag = null,
    ignoreClick = false;
  let frame = 0,
    previous = 0;
  watch.hidden = reduced;
  host.classList.toggle('wk-still', reduced);
  n.verb.textContent = dwell ? 'Hold still' : 'Tap';
  n.rings.setAttribute('color', '#ffab23');
  function paintLabels() {
    const key = model.phase + '/' + model.auto + '/' + paused;
    if (last === key) return;
    last = key;
    const { phase, auto } = model;
    host.dataset.phase = phase;
    const watching = auto && !paused;
    host.classList.toggle('wk-watching', watching);
    n.switch.textContent = watching ? 'Pause' : 'Watch';
    watch.setAttribute('aria-label', watching ? 'Pause demonstration' : 'Watch demonstration');
    const again = phase === 'arrived' && !auto;
    n.finish.textContent = again ? 'Try again' : 'All aboard!';
    const ready = phase === 'ready';
    const message = {
      align: 'Drag left, use the left arrow or tap once to line up the rings.',
      ready: dwell
        ? 'Ring complete. Hold still to join.'
        : 'Ring complete. Tap the check or press Space to send the train.',
      cross: 'Pip is on the way.',
      arrived: 'Pip made it across. Tap to try again.',
      curtain: 'Try it yourself.',
    }[phase];
    const lesson = dwell
      ? 'Drag left, then hold still on the green check.'
      : 'Drag left, then tap the green check.';
    const label = auto ? lesson : message;
    play.setAttribute('aria-label', (live ? 'Practice by hand. ' : 'Practice. ') + label);
    read.textContent = !auto && (again || ready) && !paused ? message : '';
  }

  function draw() {
    paintLabels();
    paint(model, n);
    if (paused || frame) return;
    if (!reduced || (dwell && model.phase === 'ready')) frame = requestAnimationFrame(tick);
    else previous = 0;
  }
  function tick(ms) {
    frame = 0;
    if (scope.signal.aborted || !host.isConnected || paused) return;
    const dt = previous ? clamp((ms - previous) * 0.001, 0, 0.08) : 0;
    previous = ms;
    model.step(dt);
    draw();
  }
  function takeOver() {
    if (paused) previous = 0;
    paused = false;
    model.control();
  }
  on(watch, 'click', () => {
    if (drag || reduced) return;
    if (model.auto) paused = !paused;
    else model.reset(true);
    previous = 0;
    draw();
  });
  on(play, 'focus', () => {
    if (play.matches(':focus-visible') && model.auto) {
      takeOver();
      draw();
    }
  });
  on(play, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (!['arrowleft', 'arrowright', 'a', 'd', ' ', 'enter'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    takeOver();
    if (key === 'arrowleft' || key === 'a') model.align(1);
    else if (key === 'arrowright' || key === 'd') model.align(0);
    else model.tap();
    draw();
  });
  on(play, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    takeOver();
    const r = play.getBoundingClientRect();
    ignoreClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance: Math.max(24, (r.width * reach) / 560),
      start: model.progress,
      phase: model.phase,
      left: event.clientX - r.left < r.width * 0.5,
    };
    play.setPointerCapture(event.pointerId);
    draw();
  });
  on(play, 'pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    const dy = drag.y - event.clientY;
    if (!ignoreClick && Math.hypot(dx, dy) < 5) return;
    ignoreClick = true;
    // Either brass half can be grabbed. Away from the seam the entire
    // theatre moves left just as the sky does in the full game.
    if (!drag.sign && Math.abs(dx) > 3) drag.sign = drag.left && dx < 0 && drag.phase === 'align' ? -1 : 1;
    if (!drag.sign) return;
    model.align(drag.start + (drag.sign * dx) / drag.distance);
    draw();
  });
  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (event.type === 'pointercancel' || model.phase !== drag.phase) ignoreClick = true;
    drag = null;
  }
  on(play, 'pointerup', release);
  on(play, 'pointercancel', release);
  on(play, 'lostpointercapture', release);
  on(play, 'click', (event) => {
    if (event.detail && ignoreClick) {
      ignoreClick = false;
      return;
    }
    takeOver();
    model.tap();
    draw();
  });
  draw();
  return () => {
    scope.abort();
    if (frame) cancelAnimationFrame(frame);
    if (drag && play.hasPointerCapture(drag.id)) play.releasePointerCapture(drag.id);
    drag = null;
  };
}
