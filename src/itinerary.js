// A fold-out for the Northlight Line. At a narrow fold the same six buttons
// are re-positioned over a different railway. Tab order always follows the train.
import { stations } from './geometry.js';
import { icon } from './ink.js';

const across = {
  width: 944,
  height: 472,
  stops: [
    [135, 153],
    [404, 133],
    [692, 146],
    [741, 360],
    [462, 380],
    [154, 371],
  ],
  bridges: [
    'H203 C261 153 271 133 336 133',
    'H472 C530 133 549 146 624 146',
    'H768 C906 146 914 360 809 360',
    'H673 C610 360 606 380 530 380',
    'H394 C316 380 295 371 222 371',
  ],
  folds: [270, 557],
};
const down = {
  width: 480,
  height: 720,
  stops: [
    [125, 149],
    [337, 141],
    [352, 383],
    [140, 377],
    [127, 603],
    [339, 611],
  ],
  bridges: [
    'H193 C223 149 236 141 269 141',
    'H405 C475 141 474 383 420 383',
    'H284 C250 383 244 377 208 377',
    'H72 C12 377 4 603 59 603',
    'H195 C231 603 237 611 271 611',
  ],
  folds: [237],
};
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const use = (id, x, y, s = 1) => `<use href="#atlas-${id}" transform="translate(${x} ${y}) scale(${s})"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const pinwheel = (n, body) => repeat(n, (i) => `<g transform="rotate(${(i * 360) / n})">${body}</g>`);
const star = 'M0 -9 2.7 -3 9 -2.4 4 2 5.6 8 0 4.7 -5.6 8 -4 2 -9 -2.4 -2.7 -3Z';
const ink = '#132e43';
const brass = 'url(#atlas-brass)';
const halo = 'url(#atlas-halo)';

// All print colours, engravings and stamps are local. Reuse the flat shapes
// across both scales, keeping animated joints in their own coordinate spaces.
const dies = `
  <defs>
    <linearGradient id="atlas-brass" x2="0" y2="1">
      <stop stop-color="#ffffb5"/><stop offset=".46" stop-color="#ffcb55"/>
      <stop offset="1" stop-color="#cd7131"/>
    </linearGradient>
    <linearGradient id="atlas-sea" x2="0" y2="1">
      <stop stop-color="#42adbf"/><stop offset=".47" stop-color="#1b6580"/>
      <stop offset="1" stop-color="#113450"/>
    </linearGradient>
    <linearGradient id="atlas-water" x2="0" y2="1">
      <stop stop-color="#c9fffe"/><stop offset=".38" stop-color="#41c3db"/>
      <stop offset="1" stop-color="#418dc3" stop-opacity=".15"/>
    </linearGradient>
    <radialGradient id="atlas-halo">
      <stop stop-color="#fffbe1"/><stop offset=".27" stop-color="#ffe577" stop-opacity=".72"/>
      <stop offset="1" stop-color="#ffda78" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="atlas-beam">
      <stop stop-color="#ffc768" stop-opacity="0"/><stop offset=".6" stop-color="#ffda77" stop-opacity=".43"/>
      <stop offset="1" stop-color="#fffabe"/>
    </linearGradient>
    <linearGradient id="atlas-crease">
      <stop stop-color="#25415a" stop-opacity="0"/><stop offset=".49" stop-color="#411d3f" stop-opacity=".105"/>
      <stop offset=".5" stop-color="#ffefb8" stop-opacity=".17"/><stop offset="1" stop-color="#ffe6ae" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="atlas-sky" x2="0" y2="1">
      <stop stop-color="#4abed2"/><stop offset=".25" stop-color="#91e4df"/>
      <stop offset=".4" stop-color="#ffe5b2"/><stop offset=".5" stop-color="#b890ab"/>
      <stop offset=".59" stop-color="#384279"/><stop offset=".79" stop-color="#195678"/>
      <stop offset="1" stop-color="#67b9bd"/>
    </linearGradient>
    <radialGradient id="atlas-evening" cx="88%" cy="21%" r="61%">
      <stop stop-color="#fff8be"/><stop offset=".18" stop-color="#ffd183"/>
      <stop offset=".43" stop-color="#f99370"/><stop offset=".76" stop-color="#ee8278" stop-opacity=".64"/>
      <stop offset="1" stop-color="#f7986a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="atlas-evening-tall" href="#atlas-evening" cx="85%" cy="40%" r="42%"/>
    <radialGradient id="atlas-polar" cx="12%" cy="77%" r="71%">
      <stop stop-color="#103e63"/><stop offset=".38" stop-color="#152f5d"/>
      <stop offset=".65" stop-color="#444577" stop-opacity=".85"/>
      <stop offset="1" stop-color="#744877" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="atlas-aurora" x2=".16" y2="1">
      <stop stop-color="#44e7bf" stop-opacity="0"/><stop offset=".7" stop-color="#63ffdb" stop-opacity=".33"/>
      <stop offset="1" stop-color="#58e6ce" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="atlas-cloud" x2="0" y2="1">
      <stop stop-color="#ffffed"/><stop offset=".48" stop-color="#ffedce"/>
      <stop offset="1" stop-color="#eeb5ac"/>
    </linearGradient>
    <linearGradient id="atlas-mist" x2="0" y2="1">
      <stop stop-color="#a2d7e5"/><stop offset=".58" stop-color="#7498bf"/>
      <stop offset="1" stop-color="#485d94"/>
    </linearGradient>
    <g id="atlas-cloudbank">
      <path d="M-94 16Q-89 -5 -63 0Q-58 -25 -31 -17C-22 -56 31 -50 34 -17Q59 -25 65 -3Q87 -5 94 16Q-1 29 -94 16Z"/>
      <path fill="#ffffe7" opacity=".29" d="M-69 11Q-55 -1 -36 6Q-32 -8 -16 -5Q-8 -22 16 -11Q36 -12 42 4Q56 0 71 11Q52 15 40 11L-13 15Z"/>
      <path fill="none" stroke="#fffce8" opacity=".58" stroke-width="2.5" d="M-60 -3Q-54 -21 -30 -16Q-19 -49 12 -40"/>
    </g>
    <g id="atlas-peak">
      <path d="M-108 55L-63 17 -50 18 -13 -31 0 -48 53 16 66 12 106 55Z" fill="currentColor"/>
      <path d="M0 -48L-12 9 -27 25 -36 55H78L43 18 30 6Z" fill="#293c6d" opacity=".39"/>
      <path d="M-39 4L-23 -19 0 -48 36 -5 16 -15 17 -4 3 -19 -6 -12 -11 -16 -20 -4 -22 -12Z" fill="#fff2d6"/>
      <path d="M0 -48L-6 -12 3 -19 17 -4 16 -15 36 -5Z" fill="#cad5e6"/>
      <path d="M-60 29L-43 18 -24 1 -49 35Z" fill="#ffdfc8" opacity=".43"/>
    </g>
    <g id="atlas-gull" stroke="currentColor" stroke-width="2.5" fill="none"><path d="M-11 -4Q-3 -5 0 1Q2 -5 11 -6"/></g>
    <g id="atlas-twinkle"><path d="M0 -9Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9Z" fill="#fff2ae"/></g>
    <g id="atlas-pine">
      <path d="M-3 0L-2 -28H2L3 0Z" fill="#793e33"/>
      <path d="M0 -65L-13 -39 -8 -39 -18 -24 -11 -25 -22 -9Q-1 -2 21 -9L11 -25 17 -24 7 -40 13 -38Z" fill="currentColor" stroke="#18394e" stroke-width="1.3"/>
      <path d="M0 -65L-2 -40 1 -39 -3 -23 1 -23 -3 -6Q-15 -6 -22 -9L-11 -25 -18 -24 -8 -39 -13 -39Z" fill="#d4ffac" opacity=".36"/>
    </g>
    <g id="atlas-fir">
      ${use('pine', 0, 0)}
      <path d="M0 -66L-13 -39 -8 -40 -6 -37 2 -42 11 -39Z M-9 -37L-18 -24 -10 -23 -6 -26 -4 -22 5 -26 13 -23 9 -31 -2 -28Z M-13 -22L-22 -9 -12 -13 -6 -11 -3 -16 9 -12 18 -12 13 -19 8 -17 -5 -19Z" fill="#e6ffff"/>
    </g>
    <g id="atlas-round">
      <path d="M-3 0L-2 -25H2L3 0M0 -5L-10 -15" fill="#67313a" stroke="#67313a" stroke-width="2"/>
      <path d="M-2 -51C11 -51 19 -26 11 -17Q0 -8 -13 -16C-26 -28 -12 -51 -2 -51Z" fill="currentColor"/>
      <path d="M-2 -51C-19 -48 -23 -18 -10 -18Q0 -19 4 -34Q7 -51 -2 -51Z" fill="#ffe881" opacity=".55"/>
      <path d="M-10 -37Q-8 -44 -4 -45" stroke="#fff1a9" stroke-width="3" fill="none"/>
    </g>
    <g id="atlas-lamp">
      <path d="M0 -9V-18" stroke="#633744" stroke-width="2"/>
      <path d="M-4 -9H4Q10 0 4 8H-4Q-10 0 -4 -9Z" fill="#fa6537" stroke="#7f2838" stroke-width="2"/>
      <path d="M-3 -7H2L2 6H-3Z" fill="#ffc955"/><path d="M-4 9H4M-4 -9H4" stroke="#ffda7a" stroke-width="2.8"/>
    </g>
    <g id="atlas-pane">
      <path d="M-5 0V-9A5 5 0 0 1 5 -9V0Z" fill="#ffdc76" stroke="#65313b" stroke-width="2"/>
      <path d="M-4 -6H4M0 -13V0" stroke="#b15736" stroke-width="1.6"/>
    </g>
    <g id="atlas-fin">
      <path d="M0 0V-18" stroke="#24394a" stroke-width="2.4"/>
      <path d="M1 -18Q10 -21 17 -15L11 -13 15 -10 1 -10Z" fill="#ed482d" stroke="#9c3734" stroke-width="1.5"/>
      ${circle(0, -18, 2.4, '#ffe691')}
    </g>
    <g id="atlas-balloon">
      <path d="M-8 11L-4 23H4L8 11" stroke="#693734" stroke-width="1.5" fill="none"/>
      <path d="M-6 20H6L4 28H-4Z" fill="#aa4829" stroke="#623a3b" stroke-width="1.8"/>
      <path d="M-6 14C-55 -36 55 -36 6 14Z" fill="#fff9d2" stroke="#943738" stroke-width="2"/>
      <path d="M-6 13C-40 -26 -5 -23 0 -23Q-17 -16 -5 13M6 13C40 -26 5 -23 0 -23Q17 -16 5 13M-1 13Q-8 -14 0 -23Q9 -13 1 13Z" fill="#f45434"/>
      <path d="M-6 14H6" stroke="#efa439" stroke-width="4"/>
    </g>
    <g id="atlas-whale">
      <path d="M-61 0C-56 -25 -21 -21 5 -13Q35 -2 44 -17Q34 -27 45 -33Q49 -24 55 -23Q66 -31 74 -27Q63 -22 62 -15Q57 -6 47 -10Q15 27 -37 15Q-66 10 -61 0Z" fill="#276e91" stroke="#b5f4e7" stroke-width="1.9"/>
      <path d="M-59 -3C-46 -24 -16 -16 1 -11Q29 -2 42 -14Q29 0 4 -6Q-31 -17 -59 -3Z" fill="#65ccbf"/>
      <path d="M-59 4Q-50 10 -32 6Q3 17 25 7Q-27 28 -59 4Z" fill="#fee6af"/>
      <path d="M-56 3Q-47 7 -41 3" fill="none" stroke="#142b4b" stroke-width="1.7"/>
      <path d="M-25 6Q-10 4 -4 24Q-19 22 -25 6Z" fill="#2f92ac" stroke="#99e9e6" stroke-width="1.5"/>
      <path d="M-18 -6L-6 0 7 -4 16 2 31 -4" stroke="#ffc560" stroke-width="1.1" fill="none"/>
      ${use('twinkle', -18, -6, 0.43)}${use('twinkle', -6, 0, 0.57)}${use('twinkle', 16, 2, 0.46)}
      ${circle(-35, 1, 3.5, '#ffe291')}${circle(-35, 1, 2.5, ink)}${circle(-36, 0, 1, '#fff')}
    </g>
  </defs>`;

// The two horizons overlap in the middle fold. Distant peaks turn from coral
// to blue. The last stamp brings the calf up alongside its mother.
function sky(layout, home) {
  const { width: w, height: h } = layout;
  const tall = layout === down;
  const dayClouds = tall
    ? [
        [5, 108, 1.2],
        [140, 118, 0.65],
        [465, 78, 1],
        [269, 100, 0.65],
        [15, 235, 0.97],
      ]
    : [
        [0, 112, 1.25],
        [236, 91, 0.69],
        [340, 110, 0.88],
        [555, 92, 0.88],
        [960, 68, 1.13],
        [817, 118, 0.75],
      ];
  const sunsetClouds = tall
    ? [
        [-5, 354, 0.94],
        [79, 381, 1.1],
        [225, 361, 0.74],
        [429, 348, 1],
      ]
    : [
        [0, 182, 1.25],
        [278, 165, 0.67],
        [553, 151, 0.73],
        [682, 186, 1],
        [940, 167, 1.37],
      ];
  const nightClouds = tall
    ? [
        [-17, 581, 1.19],
        [146, 585, 0.71],
        [249, 579, 0.79],
        [490, 550, 1.07],
      ]
    : [
        [0, 327, 1.16],
        [299, 352, 0.7],
        [397, 334, 0.86],
        [587, 335, 0.83],
        [952, 309, 1.29],
      ];
  const peaks = tall
    ? [
        [5, 155, 1.18],
        [111, 155, 0.81],
        [211, 137, 0.98],
        [406, 169, 1.5],
        [2, 338, 1.2],
        [218, 337, 1.31],
        [437, 324, 1.54],
      ]
    : [
        [-14, 160, 1.54],
        [204, 149, 0.71],
        [277, 136, 1],
        [506, 133, 0.87],
        [766, 166, 1.15],
        [926, 144, 1.51],
      ];
  const nightPeaks = tall
    ? [
        [-2, 588, 1.31],
        [250, 578, 0.69],
        [475, 571, 1.68],
      ]
    : [
        [16, 345, 1.31],
        [259, 353, 0.85],
        [523, 335, 1.26],
        [618, 343, 0.87],
        [951, 331, 1.53],
      ];
  const sun = tall ? [413, 276] : [820, 74];
  const moon = tall ? [66, 484] : [54, 252];
  const float = (marks) => marks.map((p) => use('cloudbank', ...p)).join('');
  const cutoff = tall ? 444 : 216;
  const aurora = tall
    ? 'M-20 390Q110 513 210 406T510 393V465Q374 418 258 492T-20 473Z'
    : 'M-24 168Q140 271 304 185T696 192L621 226Q423 166 310 256T-24 248Z';
  const whale = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
    <g class="it-swim">${use('whale', 0, 0)}</g></g>`;
  return `
    <rect width="${w}" height="${h}" fill="url(#atlas-sky)"/>
    <rect width="${w}" height="${h}" fill="url(#atlas-evening${tall ? '-tall' : ''})"/>
    <g transform="translate(${sun.join(' ')})">
      ${circle(0, 0, 96, halo)}${circle(0, 0, 29, '#fff9ba')}
      <path d="M-46 13H20M-10 22H59" stroke="#ffda98" stroke-width="4"/>
    </g>
    <g color="#578d97">
      ${use('gull', tall ? 205 : 230, 38, 0.92)}${use('gull', tall ? 230 : 261, 24, 0.7)}${use('gull', tall ? 226 : 248, 57, 0.54)}
    </g>
    <g opacity=".82" color="#70afbf">
      ${peaks.map((p, i) => `<g color="${i < 3 ? '#6bb2c2' : i % 2 ? '#b57283' : '#bc8b9c'}">${use('peak', ...p)}</g>`).join('')}
    </g>
    <g fill="url(#atlas-cloud)" opacity=".95">
      <g class="it-drift">${float(dayClouds)}</g>
      ${float(sunsetClouds)}
    </g>
    <rect y="${tall ? 286 : 91}" width="${w}" height="${h}" fill="url(#atlas-polar)"/>
    <path d="${aurora}" fill="url(#atlas-aurora)" class="it-curtain"/>
    <g transform="translate(${moon.join(' ')})">
      ${circle(0, 0, 34, '#c8f9fd19')}
      <path fill="#fff3bc" d="M6 -20A21 21 0 1 0 21 4Q-6 10 6 -20Z"/>
      ${use('twinkle', 14, -11, 0.55)}
    </g>
    <g fill="#fff6c5">
      ${repeat(tall ? 34 : 57, (i) => {
        const x = (i * 151 + 19) % w,
          y = cutoff + ((81 * i + i * i * 7) % 114);
        return i % 8 === 0
          ? use('twinkle', x, y, 0.47 + (i % 3) * 0.19)
          : circle(x, y, i % 2 ? 1 : 1.65, '#fff4ca');
      })}
    </g>
    <g color="#4e7aa3" opacity=".8">${nightPeaks.map((p) => use('peak', ...p)).join('')}</g>
    <g opacity=".8" fill="url(#atlas-mist)">
      ${float(nightClouds)}
      <g class="it-drift">${repeat(tall ? 4 : 7, (i) => use('cloudbank', i * 161 + 15, h - 52 + (i % 3) * 5, 1.35))}</g>
    </g>
    <path d="M0 ${h - 34} ${repeat(tall ? 4 : 7, () => 'q72 -32 144 0 ')}v50H0Z" fill="#344979" opacity=".51"/>
    ${
      tall
        ? whale(216, 489, 0.77) + whale(home ? 261 : 69, home ? 511 : 326, 0.36)
        : whale(288, 253, 0.97) + whale(home ? 337 : 592, home ? 281 : 257, 0.51)
    }
    ${layout.folds.map((x) => `<rect x="${x - 20}" width="40" height="${h}" fill="url(#atlas-crease)"/>`).join('')}`;
}

// Draw the platform and each bridge with the same gauge. A completed delivery
// turns the outgoing sleepers gold even when the player revisits an earlier stop.
function track(path, lit) {
  return `<g fill="none" stroke-linecap="butt">
    <path d="${path}" stroke="#0f2548" stroke-width="14" opacity=".35" transform="translate(0 4)"/>
    <path d="${path}" stroke="#132f42" stroke-width="14"/>
    <path d="${path}" stroke="${lit ? '#c96731' : '#385773'}" stroke-width="10"/>
    <path d="${path}" stroke="${lit ? '#ffe398' : '#d5e2df'}" stroke-width="9" stroke-dasharray="4 6"/>
    <path d="${path}" stroke="${lit ? '#ffcf57' : '#9eb8cc'}" transform="translate(0 -5)" stroke-width="2"/>
  </g>`;
}

function view(layout, stamps) {
  const { width, height, stops, bridges } = layout;
  const rails = bridges
    .map((path, i) => {
      const [x, y] = stops[i],
        next = stops[i + 1][0];
      return track(`M${x} ${y} ${path} H${next}`, stamps[i]);
    })
    .join('');
  return `<svg class="${layout === across ? 'it-across' : 'it-down'}" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${sky(layout, stamps.at(-1))}
    ${rails}
    <rect x="6" y="6" width="${width - 12}" height="${height - 12}" rx="12" fill="none" stroke="#fff0b3" stroke-width="1.6" opacity=".69"/>
    ${[13, width - 13].map((x) => [13, height - 13].map((y) => circle(x, y, 2.3, '#ffe4a0')).join('')).join('')}
  </svg>`;
}

function island(i) {
  const snow = i > 3,
    autumn = i === 2 || i === 3;
  const grass = snow ? '#e6ffff' : autumn ? '#e99149' : '#b6db69';
  const shadow = snow ? '#659dc0' : autumn ? '#b95038' : '#45935c';
  const rocks = snow
    ? ['#1b3b60', '#305b83', '#4a7ea1', '#8cbbcf']
    : autumn
      ? ['#582d48', '#92494b', '#c27251', '#e9a774']
      : ['#34465b', '#835047', '#b67456', '#e79d66'];
  return `
    <path d="M-75 -4L-64 29 -41 38 -30 55 -22 46 13 66 29 46 46 44 61 26 74 -6Z" fill="${rocks[0]}"/>
    <path d="M-73 0L-54 3 -40 31 -64 29Z M-31 0L-8 4 -15 44 -31 55Z M15 9L48 3 34 40 13 66Z" fill="${rocks[1]}"/>
    <path d="M-64 26L-50 33 -57 12 -73 0Z M-38 8L-24 11 -31 55Z M5 13L15 11 13 66 -6 45Z M46 1L72 1 47 44Z" fill="${rocks[2]}"/>
    <path d="M-59 17L-50 21 -49 38Z M45 12L51 15 46 37Z" fill="${rocks[3]}"/>
    <path d="M-81 -4L-63 -18 -18 -26 33 -26 71 -16 81 -3 65 15 30 19 -35 18 -63 13Z" fill="${shadow}" stroke="#263f49" stroke-width="2"/>
    <path d="M-80 -5L-61 -19 -20 -27 36 -25 72 -16 80 -4 52 6 -10 9 -61 5Z" fill="${grass}"/>
    ${repeat(8, (j) => `<path transform="translate(${-63 + 18 * j} ${5 + (j % 3) * 3})" fill="${j % 3 ? shadow : grass}" d="M-6 0H6L2 ${14 + (j % 4) * 3} -1 9 -5 16Z"/>`)}
    <ellipse cx="0" cy="-13" rx="53" ry="7" fill="#26465b" opacity=".35"/>`;
}

const trees = (season) => {
  const frost = season === 2;
  const crown = frost ? 'fir' : season === 1 ? 'round' : 'pine';
  const colours = frost ? ['#194762', '#2a687d'] : season ? ['#b53239', '#f16c38'] : ['#156256', '#238869'];
  return [
    [-61, -15, 0.99],
    [-77, -10, 0.66],
    [63, -15, 1.2],
    [76, -10, 0.76],
  ]
    .map(
      ([x, y, s], j) =>
        `<g color="${colours[j % 2]}">${use(crown, x, y, j === 0 && season === 1 ? 1.24 : s)}</g>`
    )
    .join('');
};

// The six station portraits use the same details as their full-size models.
const mill = `
  ${trees(0)}
  <g transform="translate(-10 -76)">
    ${use('fin', 0, -22, 0.96)}
    <path d="M-15 -2H15L26 62H-26Z" fill="#efa262" stroke="#853f30" stroke-width="2.6"/>
    <path d="M-14 0H4L6 61H-24Z" fill="#fff2be"/>
    <path d="M-10 55L-8 45Q0 39 8 45L10 62H-10Z" fill="#24647b" stroke="#702d27" stroke-width="2"/>
    <path d="M-23 60H23M-18 12H18" stroke="#dc4730" stroke-width="4"/>
    <path d="M-23 -5Q-17 -9 -12 -17Q0 -34 12 -17Q16 -10 23 -5V0H-23Z" fill="#cf3427" stroke="#702d27" stroke-width="2.5"/>
    <path d="M-22 -6Q-15 -10 -12 -17Q-6 -25 0 -25Q-5 -15 7 -6Z" fill="#ff6740"/>
    <path d="M-23 -3H23M-26 35H26" stroke="#ffbe40" stroke-width="3.5"/>
    <path d="M-27 36V27H27V36M-16 27V35M-5 27V35M6 27V35M17 27V35M-30 37H30" fill="none" stroke="#244559" stroke-width="2.5"/>
    ${repeat(8, (i) => circle(-25 + i * 7, 29 + (i % 2) * 2, 3.2, i % 2 ? '#ffdb37' : '#f64331'))}
    <g transform="rotate(-26)">
      <g class="it-sails">
        ${pinwheel(
          4,
          `<path d="M-2 -5V-44H10L5 -13H1V-5Z" fill="#fffad7" stroke="#643c33" stroke-width="2"/>
          <path d="M-1 -42H9L8 -35H-1ZM-1 -26H7L6 -21H-1Z" fill="#ed472e"/>
          <path d="M-2 0V-45" stroke="#233a49" stroke-width="2.8"/>`
        )}
      </g>
    </g>
    ${circle(0, 0, 8, ink)}${circle(0, 0, 6, brass)}${circle(0, 0, 2.8, '#db3c2b')}
  </g>
  ${repeat(10, (i) => circle((i < 5 ? -81 : -7) + i * 8, -12 - ((i * 7) % 11), 3.6, ['#ffe477', '#fff9db', '#eb5846'][i % 3]))}`;

const pier = `
  <g transform="translate(59 -88)"><g class="it-balloon">${use('balloon', 0, 0, 1.22)}</g></g>
  <g transform="translate(-11 -22)">
    <path d="M-58 1H58L49 10H-50Z" fill="#bf3233" stroke="#712d32" stroke-width="2"/>
    <path d="M-49 -6H49V1H-49Z" fill="${brass}" stroke="#985437" stroke-width="2"/>
    <path d="M-34 -46H34V-6H-34Z" fill="#722e41"/>
    <path d="M-23 -44H23V-7H-23Z" fill="#ec7141"/>
    <path d="M-1 -44V-8" stroke="#fcbd54" stroke-width="11"/>
    ${repeat(5, (i) => `<path d="M${i * 20 - 40} -47V-6" stroke="#ffe292" stroke-width="3"/>`)}
    ${repeat(
      3,
      (i) => `<g transform="translate(${i * 29 - 29} -22)">
      <g class="it-pony${i === 1 ? ' it-pony-off' : ''}">
        <path d="M-10 -3L-17 -6Q-14 0 -11 0L-12 8H-8L-4 2H3L6 7H10L7 0 9 -6 14 -4 13 -9 8 -13 5 -9 1 -5Z" fill="${i === 1 ? '#fbc556' : '#fff4d2'}" stroke="#7b3031" stroke-width="1.6"/>
        <path d="M-6 -5H2L-1 0H-5Z" fill="#167f89"/>
      </g>
    </g>`
    )}
    ${use('fin', 0, -74)}
    <path d="M-55 -44Q-16 -61 0 -79Q17 -60 55 -44V-36H-55Z" fill="#ce3031" stroke="#80313a" stroke-width="2.5"/>
    <path d="M-49 -44L0 -77Q-11 -58 -27 -44ZM-11 -44L0 -77 10 -44ZM26 -44Q11 -59 0 -77L49 -44Z" fill="#fff2ce"/>
    <path d="M-55 -45H55M-54 -37H54" stroke="#ffbe51" stroke-width="3"/>
    ${repeat(9, (i) => circle(i * 12 - 48, -41, 2.3, '#fff8a9'))}
    ${circle(0, -77, 4.3, brass)}
  </g>
  <path d="M-68 -24L-53 -17 56 -17 72 -24M-68 -29V-11M72 -29V-11" stroke="#753934" stroke-width="4" fill="none"/>
  <path d="M-74 -28H-62M66 -28H78" stroke="#ffd776" stroke-width="4"/>`;

const clock = `
  ${trees(1)}
  <g transform="translate(0 -75)">
    <path d="M-37 14H37V60H-37Z" fill="#a44431" stroke="#5b2e3d" stroke-width="3"/>
    <path d="M-40 58V21L-51 32H-59L-51 20 -39 8H38L55 27 39 25V58Z" fill="#da6341"/>
    <path d="M-57 29L-37 6H37L56 29Z" fill="url(#atlas-sea)" stroke="#23354a" stroke-width="2.7"/>
    <path d="M-58 29H58" stroke="#ffab44" stroke-width="3"/>
    ${use('pane', -32, 52, 1.22)}${use('pane', 32, 52, 1.22)}
    <path d="M-22 -19H22V61H-22Z" fill="#de7344" stroke="#633437" stroke-width="3"/>
    <path d="M-15 -20H15V61H-15Z" fill="#883335"/>
    <path d="M-11 60V22H11V60Z" fill="#273653" stroke="#ffb550" stroke-width="2.3"/>
    <g transform="translate(0 22)">
      <g class="it-pendulum">
        <path d="M0 0V25" stroke="#ef9b36" stroke-width="3"/>
        ${circle(0, 24, 6, brass)}
      </g>
    </g>
    <path d="M-29 -18Q-12 -24 -8 -33Q-4 -37 0 -41Q4 -37 8 -33Q12 -24 29 -18V-13H-29Z" fill="url(#atlas-sea)" stroke="#322f48" stroke-width="2.6"/>
    <path d="M0 -42Q-6 -24 -20 -19M0 -42Q6 -24 20 -19M0 -47V-35M-29 -15H29" stroke="#f6ae48" stroke-width="2.5" fill="none"/>
    ${circle(0, -47, 4, brass)}
    ${circle(0, 0, 26, ink)}${circle(0, 0, 23.4, brass)}${circle(0, 0, 20, ink)}${circle(0, 0, 18, '#fff2b9')}
    ${pinwheel(12, '<path d="M0 -14V-16" stroke="#7d3932" stroke-width="2.3"/>')}
    <path d="M0 -12V9" stroke="#17324a" stroke-width="3.8"/>
    <g class="it-second"><circle r="15" fill="none"/><path d="M0 4V-14" stroke="#ea4527" stroke-width="1.55"/></g>
    ${circle(0, 0, 3.1, '#e5522c')}
  </g>`;

const falls = `
  ${trees(1)}
  <g transform="translate(18 -21)">
    <path d="M-21 6V-34H-17V-70H17V-34H21V6Z" fill="#ffce7d" stroke="#71313c" stroke-width="3"/>
    <path d="M-16 4V-35H-12V-64H12V-35H16V4M-5 4V-30M6 4V-30M0 -37V-65" stroke="#bd392c" stroke-width="4" fill="none"/>
    <path d="M-8 0V-17Q0 -26 8 -17V0" fill="#733245"/>
    ${[0, -36]
      .map(
        (y, i) => `<g transform="translate(0 ${y}) scale(${i ? 0.88 : 1})">
      <path d="M-38 -33Q-15 -35 0 -54Q17 -34 38 -33L30 -28H-30Z" fill="url(#atlas-sea)" stroke="#1e3241" stroke-width="3"/>
      <path d="M-38 -33Q-12 -29 0 -30Q16 -29 38 -33M-12 -32Q-5 -43 0 -51L10 -32" stroke="#ffbb54" stroke-width="2" fill="none"/>
      ${use('lamp', -29, -15, 0.83)}${use('lamp', 29, -15, 0.83)}
    </g>`
      )
      .join('')}
    <path d="M0 -81V-98" stroke="#ffbe4f" stroke-width="3"/>
    ${circle(0, -95, 4.7, brass)}${circle(0, -86, 5.8, '#e06636')}
  </g>
  <g transform="translate(-33 -31)">
    <g class="it-wheel">
      <circle r="22" fill="#622d42" stroke="#ffbe57" stroke-width="4"/>
      ${pinwheel(10, '<path d="M0 -5V-23M-4 -24H4" stroke="#dc6930" stroke-width="4"/>')}
      <circle r="15" fill="none" stroke="#ffae46" stroke-width="2.7"/>
    </g>
    ${circle(0, 0, 7, ink)}${circle(0, 0, 4, brass)}
  </g>
  ${[
    [-55, -76],
    [-23, -63],
    [68, -89],
    [-38, -100],
    [54, -43],
  ]
    .map(
      ([x, y], i) =>
        `<g transform="translate(${x} ${y})"><g class="it-firefly" style="animation-delay:-${i * 0.7}s">
       ${circle(0, 0, 11, halo)}${circle(0, 0, 2.4, '#fff89e')}
    </g></g>`
    )
    .join('')}
  <path d="M-66 -18Q-89 -13 -88 14L-97 71H-68Q-64 44 -65 14Q-64 -8 -53 -12Z" fill="url(#atlas-water)"/>
  <path class="it-rush" d="M-58 -15Q-79 -10 -78 17L-84 68M-65 -13Q-85 -4 -85 19L-92 63M-55 -12Q-70 -7 -69 22L-74 58"
    fill="none" stroke="#d9ffff" stroke-width="3.5" stroke-dasharray="11 13"/>`;

const dome = `
  ${trees(2)}
  <g transform="translate(-6 -58)">
    <path d="M-34 0H34V42H-34Z" fill="#264675" stroke="#162646" stroke-width="3"/>
    <path d="M-26 5H-8V41H-26Z M10 5H21V41H10Z" fill="#3873a0"/>
    <path d="M-38 41H38M-34 6H34M-31 8V39M31 8V39" stroke="#e2a24e" stroke-width="3.5"/>
    ${use('pane', -20, 31, 1.31)}${use('pane', 20, 31, 1.31)}
    <path d="M-8 43V26A8 8 0 0 1 8 26V43Z" fill="#cc3d38" stroke="#ffc971" stroke-width="2"/>
    <path d="M-36 0C-36 -53 36 -53 36 0Z" stroke="#172c48" stroke-width="3.5" fill="url(#atlas-sea)"/>
    <path d="M-29 -6Q-28 -29 -9 -34Q-18 -20 -17 -6Z" fill="#6cb4c1"/>
    <path d="M-21 -4Q-21 -34 0 -39Q17 -34 21 -4M-35 -13H35" stroke="#ffc763" stroke-width="2.4" fill="none"/>
    <path d="M-41 -1H41" stroke="#143355" stroke-width="10"/>
    <path d="M-41 -5H41M-38 38H-16M16 38H38" stroke="#e8ffff" stroke-width="5"/>
    <g transform="translate(12 -25) rotate(-32)">
      <g class="it-scope">
        <path d="M-3 -7H47V7H-3Z" fill="#275278" stroke="#192e4e" stroke-width="3"/>
        <path d="M8 -3H39" stroke="#68bdcf" stroke-width="3"/>
        <path d="M6 -8V8M18 -8V8M37 -10V10" stroke="#ffbe55" stroke-width="4"/>
        <path d="M39 -11H54V11H39Z" fill="${brass}" stroke="#713b36" stroke-width="2"/>
        <ellipse cx="55" cy="0" rx="5" ry="11" fill="#6de8f1" stroke="#1a3047" stroke-width="2"/>
        ${use('twinkle', 56, -5, 0.71)}
      </g>
    </g>
    ${circle(11, -24, 11, ink)}${circle(11, -24, 7, brass)}${circle(11, -24, 3.8, '#346188')}
  </g>
  ${use('twinkle', -53, -103, 0.68)}${use('twinkle', -72, -82, 0.43)}`;

function beacon(lit) {
  return `
    ${trees(2)}
    <g transform="translate(4 -93)">
      <g class="it-light">
        ${lit ? '<path d="M0 -3L-152 -42V42L0 3Z" fill="url(#atlas-beam)"/>' : ''}
      </g>
      <path d="M-12 16H12L23 75H-23Z" fill="#fff7d7" stroke="#1a3048" stroke-width="3"/>
      <path d="M-15 34L13 23 16 34 -18 47Z M-20 59L18 47 21 59 -22 73Z" fill="#ee442f"/>
      <path d="M4 15H12L23 76H9Z" fill="#80344a" opacity=".28"/>
      <path d="M-7 76V64A7 7 0 0 1 7 64V76Z" fill="#224969" stroke="#492c39" stroke-width="2.6"/>
      ${circle(-3, 41, 4.8, ink)}${circle(-3, 41, 3, '#ffc96b')}
      <path d="M-28 77H28M-24 15H24" stroke="#102b46" stroke-width="9"/>
      <path d="M-29 73H-11M10 73H29M-24 12H24" stroke="#eaffff" stroke-width="4"/>
      <path d="M-24 11V5H24V11M-18 6V11M18 6V11" stroke="#f9b756" stroke-width="2" fill="none"/>
      <path d="M-13 8V-12H13V8Z" fill="${lit ? '#ffd262' : '#396583'}" stroke="#193048" stroke-width="3.5"/>
      <path d="M-19 -10Q-13 -22 0 -24Q14 -21 19 -10L17 -8H-17Z" fill="#e74b2d" stroke="#163148" stroke-width="3"/>
      <path d="M-14 -17Q-3 -27 9 -21L13 -16Q8 -18 4 -16Q-3 -13 -14 -17Z" fill="#fffce7"/>
      <path d="M-17 -10H17M0 -23V-29M-8 -8V7M8 -8V7" stroke="#ffc669" stroke-width="2.7"/>
      <path d="${star}" transform="translate(0 -30) scale(.72)" fill="#ffdf64" stroke="#fffac6" stroke-width="2"/>
      <g class="it-lens">${lit ? circle(0, 0, 41, halo) + circle(0, 0, 8, '#fffef1') : use('twinkle', 0, 0, 0.75)}</g>
    </g>`;
}

function engine(gala, left) {
  const red = gala ? '#7b3e86' : '#eb4531',
    blue = gala ? '#3f367b' : '#104768';
  return `
    <g class="it-engine" transform="scale(${left ? -1 : 1} 1)">
      <g transform="translate(19 -7) scale(.9)">
        <g class="it-arrival">
          <g transform="translate(22 -46)">
            ${repeat(
              3,
              (i) => `<g class="it-steam" style="animation-delay:-${0.2 + i * 0.85}s">
              ${circle(0, 0, 5, '#fffcec')}${circle(4, -2, 4, '#fffcec')}${circle(-4, -2, 4, '#fffcec')}
            </g>`
            )}
          </g>
          <path d="M-41 -18H37L46 -4H-40Z" fill="${red}" stroke="${ink}" stroke-width="3"/>
          <path d="M-41 -16H41" stroke="#ffe17e" stroke-width="3.6"/>
          ${[-30, -12, 6, 27]
            .map(
              (x, i) => `<g transform="translate(${x} ${i === 3 ? -6 : -9}) scale(${i === 3 ? 0.7 : 1})">
            ${circle(0, 0, 9.5, '#11283c')}${circle(0, 0, 7.3, red)}
            <g class="it-driver">
              <path d="M-6 0H6M0 -6V6M-4 -4L4 4M-4 4L4 -4" stroke="#ffc65a" stroke-width="1.9"/>
            </g>
            ${circle(0, 0, 3, brass)}
          </g>`
            )
            .join('')}
          <path d="M-31 -10H7L23 -13" stroke="#ffefba" stroke-width="2.5" fill="none"/>
          <g class="it-chug">
            <path d="M17 -29V-40L14 -48H30L27 -40V-29Z" fill="${blue}" stroke="${ink}" stroke-width="2.7"/>
            <path d="M14 -47H30M17 -38H27" stroke="#ffbc48" stroke-width="4"/>
            <path d="M-7 -29V-38Q1 -47 7 -38V-29Z" fill="${red}" stroke="#17354b" stroke-width="2.5"/>
            <path d="M-10 -38H10" stroke="#ffc862" stroke-width="2.6"/>
            <path d="M-20 -35H28Q39 -26 29 -17H-20Z" fill="${blue}" stroke="${ink}" stroke-width="3"/>
            <path d="M-10 -31H22" stroke="#71b4c1" stroke-width="2.8"/>
            <path d="M-8 -35V-18M8 -35V-18M25 -35V-18M-9 -25H24" stroke="#ffca60" stroke-width="2.6"/>
            <path d="M-41 -47H-14V-17H-41Z" fill="${red}" stroke="${ink}" stroke-width="3"/>
            <path d="M-37 -39Q-27 -46 -18 -39V-28H-37Z" fill="${blue}" stroke="#ffcd69" stroke-width="2"/>
            ${circle(-27, -33, 6, '#ff8b39')}${circle(-27, -31, 4, '#fff7d7')}
            <path d="M-33 -38H-21" stroke="#4483db" stroke-width="4"/>
            <path d="M-47 -46Q-44 -55 -9 -49L-8 -45H-46Z" fill="${red}" stroke="${ink}" stroke-width="2.9"/>
            <path d="M-45 -46H-10" stroke="#ffd35e" stroke-width="2.4"/>
            ${circle(35, -30, 15, halo)}${circle(35, -30, 6.5, ink)}${circle(35, -30, 4.4, '#fff7aa')}
          </g>
        </g>
      </g>
    </g>`;
}

const lock = `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-width="2.7" fill="none">
    <rect x="4.5" y="10" width="15" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>
  </svg>`;
const position = (map, i, key) => {
  const [x, y] = map.stops[i];
  return `--it-${key}x:${((x * 100) / map.width).toFixed(5)}%;--it-${key}y:${((y * 100) / map.height).toFixed(5)}%`;
};

function stop(game, i, next, current) {
  const { name, landmark } = stations[i];
  const delivered = game.stamps[i],
    open = delivered || i === next;
  const here = i === current,
    earned = game.stars[i];
  const state = !open ? 'locked' : delivered ? 'visited' : 'next';
  const progress = !open ? 'Locked' : delivered ? 'Delivered' : !here && 'Next stop';
  const description = [
    `${i + 1}. ${name}`,
    here && 'Current stop',
    progress,
    earned && 'Star collected',
    open && (delivered ? 'Play again' : 'Play'),
  ]
    .filter(Boolean)
    .join('. ');
  const sign = earned ? icon('star') : !open ? lock : icon(delivered ? 'tick' : 'arrow');
  const artwork = [mill, pier, clock, falls, dome, i === 5 ? beacon(delivered) : ''][i];
  return `
    <button type="button" class="it-stop" data-stop="${i}" data-status="${state}"
      style="${position(across, i, '')};${position(down, i, 'n')}"
      aria-label="${description}"${here ? ' aria-current="step"' : ''}${open ? '' : ' disabled'}>
      <svg aria-hidden="true" focusable="false" class="it-island" viewBox="-104 -132 208 198"
        stroke-linejoin="round" stroke-linecap="round">
        ${island(i)}
        <g data-landmark="${landmark}">${artwork}</g>
        ${track('M-68 0H68', delivered)}
        ${here ? engine(game.gala, i > 2) : ''}
      </svg>
      <span class="it-sign" aria-hidden="true">
        <span class="it-number">${i + 1}</span>
        <span class="it-name">${name}</span>
        <span class="${earned ? 'it-star' : 'it-status'}">${sign}</span>
      </span>
    </button>`;
}

export function itineraryHTML(game) {
  const next = game.stamps.indexOf(false);
  const current =
    game.stamps[game.index] || game.index === next ? game.index : next < 0 ? stations.length - 1 : next;
  return `
    <div class="itinerary${game.options?.reduced ? ' it-still' : ''}" role="group" aria-label="Choose a stop on the Northlight Line">
      <div class="it-chart">
        <svg class="it-sky" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">
          ${dies}
          ${view(across, game.stamps)}
          ${view(down, game.stamps)}
        </svg>
        ${stations.map((_, i) => stop(game, i, next, current)).join('')}
      </div>
    </div>`;
}
