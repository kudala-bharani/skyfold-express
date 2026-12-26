import { stations, clamp, TAU } from './geometry.js';

// Photo mat and printer share the very same cropping rules.
function layout(index, ratio) {
  if (ratio < (index === 5 ? 1.02 : 1.22)) return 'portrait';
  return index === 5 || ratio < 1.91 ? 'ticket' : 'panorama';
}
export function postcardRatio(index, ratio) {
  const format = layout(index, ratio);
  if (format === 'portrait') return Math.round(clamp(1056 * ratio, 664, 908)) / 1056;
  if (format === 'ticket') return Math.round(clamp(792 * ratio, 1140, 1308)) / 792;
  return 1656 / 792;
}

const W = 1800,
  H = 1200;
const ink = '#103644',
  jade = '#106665',
  vermilion = '#bc402f',
  gilt = '#d49b39';
const stock = '#fff1cf',
  ivory = '#fff8df',
  brass = '#ffce65',
  slate = '#6d6655';
const palettes = [
  ['#155178', '#64b7b2', '#e9ca7d', '#438b84'],
  ['#522e51', '#e66e46', '#ffc771', '#ac4d40'],
  ['#102843', '#235a83', '#66c0b8', '#164c62'],
];

export const postcardNotes = [
  'A letter from the beacon keeper came by the morning train.',
  'The balloonist packed the last of the sunlight in a jar.',
  'The clock chimed as we crossed the evening sky.',
  'A thousand tiny lanterns drifted down the falls beside us.',
  'Through the telescope I saw the whales waiting in the dark.',
  'We lit the beacon. The sky whales found their way home.',
];

// Only the supplied scene and the game’s six station records enter the print.
// Nothing is fetched, saved or read from the page here.
export function makePostcard({ scene, index, stamps = [], stars = [], variant = 0 }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false });
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const station = stations[index],
    ratio = scene.width / scene.height;
  const [zenith, horizon, glow, rock] = palettes[station.season];
  const num = (n) => String(n).padStart(2, '0');
  const trip = num(Number.isSafeInteger(variant) && variant >= 0 ? variant + 1 : 1);
  let seed = 7121 + index * 1723;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const block = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function render(p, fill, stroke, width = 1) {
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  const path = (d, ...style) => render(new Path2D(d), ...style);
  const rule = (x1, y1, x2, y2, color, width = 1) =>
    path('M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, null, color, width);
  function box(x, y, w, h, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.strokeRect(x, y, w, h);
  }
  function disc(x, y, r, ...style) {
    const p = new Path2D();
    p.arc(x, y, r, 0, TAU);
    render(p, ...style);
  }
  function local(x, y, scale, angle, draw) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    draw();
    c.restore();
  }
  function star(x, y, r, color, short = 0.27) {
    const p = new Path2D();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8,
        d = (i % 2 ? short : 1) * r;
      p.lineTo(Math.sin(a) * d, -Math.cos(a) * d);
    }
    p.closePath();
    local(x, y, 1, 0, () => render(p, color));
  }
  // Tracking is drawn explicitly for engines without Canvas letterSpacing.
  function type(s, family, size, weight, x, y, color, max = Infinity, gap = 0) {
    c.save();
    c.fillStyle = color;
    c.font =
      weight +
      ' ' +
      size +
      'px ' +
      family +
      ', ' +
      (family === 'Barlow' || family === 'Nunito' ? 'sans-serif' : 'serif');
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const glyphs = gap ? [...s] : [s],
      widths = glyphs.map((g) => c.measureText(g).width);
    const w = widths.reduce((a, b) => a + b, 0) + gap * (glyphs.length - 1);
    const scale = Math.min(1, max / w);
    c.translate(x, y);
    c.scale(scale, scale);
    let offset = -w / 2;
    glyphs.forEach((g, i) => {
      c.fillText(g, offset, 0);
      offset += widths[i] + gap;
    });
    c.restore();
  }
  const caption = (s, x, y, size, max, color = ink, gap = 3) =>
    type(s, 'Barlow', size, 700, x, y, color, max, gap);

  function paper() {
    const p = c.createRadialGradient(880, 490, 80, 900, 600, 1150);
    p.addColorStop(0, ivory);
    p.addColorStop(0.72, stock);
    p.addColorStop(1, '#ecd2a1');
    block(0, 0, W, H, p);
    // Alternating diagonal inking, mitred around the four edges.
    for (const [x, y, w, angle] of [
      [0, 0, W, 0],
      [W, 0, H, 1],
      [W, H, W, 2],
      [0, H, H, 3],
    ]) {
      local(x, y, 1, (angle * TAU) / 4, () => {
        const border = new Path2D();
        border.moveTo(17, 17);
        border.lineTo(w - 17, 17);
        border.lineTo(w - 36, 36);
        border.lineTo(36, 36);
        border.closePath();
        c.clip(border);
        for (let i = -1; i < w / 75; i++) {
          local(75 * i + 6, 17, 1, 0, () => path('M0 19L19 0H61L42 19Z', i % 2 ? vermilion : ink));
        }
      });
    }
    box(47, 47, W - 94, H - 94, ink, 3);
    box(54, 54, W - 108, H - 108, '#b88947', 1.5);
  }

  function photograph(x, y, w, h) {
    const scale = Math.max(w / scene.width, h / scene.height);
    const sw = w / scale,
      sh = h / scale;
    c.drawImage(scene, (scene.width - sw) / 2, (scene.height - sh) / 2, sw, sh, x, y, w, h);
    const fade = c.createLinearGradient(0, y, 0, y + h);
    fade.addColorStop(0, '#15303936');
    fade.addColorStop(0.26, '#15303900');
    fade.addColorStop(0.82, '#ff9e4b08');
    fade.addColorStop(1, '#5c2a122b');
    block(x, y, w, h, fade);
    box(x, y, w, h, ink, 5);
    box(x + 9, y + 9, w - 18, h - 18, '#fff0bdaf', 2.6);
  }

  function lanternMark() {
    disc(0, 0, 67, ivory, ink, 3);
    disc(0, 0, 59, ink);
    disc(0, 0, 52, null, brass, 2.5);
    path('M-10 -23V-29A10 10 0 0 1 10 -29V-23', null, brass, 4);
    path('M-24 -18L-13 -28H13L24 -18Z M-23 22H23L28 30H-28Z', brass);
    path('M-20 -13L-15 17H15L20 -13ZM-23 -13H23', null, ivory, 3);
    star(0, 1, 14, brass);
    for (const side of [-1, 1]) {
      const a = side * 33;
      rule(a, -8, a * 1.18, -12, brass, 3);
      rule(a, 0, a * 1.21, 0, brass, 3);
      rule(a, 8, a * 1.18, 12, brass, 3);
    }
  }

  // A lantern and pennant cut as a single enamel railway insignia.
  function nameplate(x, y, s) {
    local(x, y, s, -0.026, () => {
      const shape = 'M40 -53H484L459 0L484 53H40L0 0Z';
      c.shadowColor = '#08283366';
      c.shadowBlur = 6;
      c.shadowOffsetY = 5 * s;
      path(shape, ivory, ink, 3);
      c.shadowColor = 'transparent';
      path('M44 -45H471L449 0L471 45H44Z', vermilion);
      path('M56 -36H456L439 0L456 36H56', null, '#ffb96e', 2);
      type('Skyfold Express', 'Alfa', 41, 400, 259, 15, ivory, 350);
      lanternMark();
    });
  }

  function skyWhale() {
    path(
      'M39 122Q40 97 85 83C133 65 167 100 214 77Q212 53 250 43Q245 64 227 78Q242 80 260 93Q226 103 214 84C184 97 170 125 133 138Q70 157 39 122Z',
      '#184764',
      ivory,
      2.4
    );
    path(
      'M40 116Q47 85 108 80C147 78 174 98 214 77Q215 55 248 45Q233 64 223 76C194 90 174 99 143 94Q86 82 40 116Z',
      '#52b4b7'
    );
    path('M40 122Q65 133 88 120Q101 140 172 114Q134 146 99 144Q63 146 40 122Z', stock);
    path('M50 130Q74 138 87 125M59 136Q77 141 90 130M69 141Q83 143 94 134', null, '#cc9553', 1.5);
    path('M125 124Q156 123 179 151Q154 156 123 130', '#247887', ivory, 2);
    path('M121 94L135 105L151 99L165 109L182 98', null, brass, 1.3);
    for (const [x, y, r] of [
      [121, 94, 4],
      [135, 105, 7],
      [151, 99, 3],
      [165, 109, 4],
      [182, 98, 3],
    ])
      star(x, y, r, brass);
    disc(96, 116, 6.5, ink, brass, 1.4);
    disc(94, 114, 2, ivory);
  }

  // An individual engraving for each destination, cut into the same plate.
  function landmark() {
    const red = '#d64a32',
      light = '#ffe5a0';
    const shaft = () => {
      path('M-22 4L-13 -60H13L22 4Z', ivory, ink, 2);
      path('M-5 -58H13L22 4H6Z', '#d7a36b');
      block(-5, -18, 10, 22, ink);
    };
    switch (station.landmark) {
      case 'mill':
        shaft();
        path('M-18 -56L0 -75L18 -56Z', red, ink, 2);
        for (let j = 0; j < 4; j++)
          local(0, -52, 1, 0.64 + (j * TAU) / 4, () => {
            path('M0 0V-43H-11V-13H0', light, ink, 2.5);
            for (let n = 0; n < 3; n++) rule(-10, -21 - 7 * n, 0, -21 - 7 * n, ink, 1.2);
          });
        disc(0, -52, 4, red, ink, 2);
        break;
      case 'harbour':
        path('M-11 -23C-14 -33 -34 -49 -34 -68C-34 -105 34 -105 34 -68C34 -49 14 -33 11 -23Z', red, ink, 2.5);
        path(
          'M-9 -24C-19 -44 -42 -89 -2 -95Q-23 -77 -4 -24Z M9 -24C19 -44 42 -89 2 -95Q23 -77 4 -24Z',
          ivory
        );
        path('M-32 -63Q0 -50 32 -63M-16 -32Q0 -26 16 -32', null, brass, 3);
        path('M-12 -25L-7 -10H7L12 -25Z', null, light, 2);
        block(-11, -11, 22, 10, ink);
        block(-13, -14, 26, 4, brass);
        star(0, -64, 7, brass);
        break;
      case 'clock':
        block(-22, -66, 44, 69, red);
        block(-21, -66, 10, 69, '#fa9760');
        path('M-27 -65L0 -98L27 -65Z', ink, light, 2);
        disc(0, -47, 16, ivory, ink, 3);
        path('M-8 -52L0 -46V-58', null, ink, 3);
        for (let i = -1; i <= 1; i++) block(i * 12 - 3, -21, 6, 12, ink);
        break;
      case 'falls':
        path('M-42 5L-40 -33L-14 -29L10 -42L24 -34L35 6Z', rock, ink, 2);
        path('M-25 -30H1Q-4 -13 13 2H-30Q-17 -17 -25 -30Z', '#60c5c9');
        path('M-14 -29Q-7 -15 -20 1M-6 -29Q-8 -14 3 1', null, ivory, 2.5);
        block(-14, -70, 43, 34, red);
        for (let i = 0; i < 3; i++) block(-9 + 12 * i, -61, 8, 16, brass);
        path('M-31 -75Q-9 -67 7 -86Q22 -67 44 -75L35 -66H-22Z', ink, light, 2);
        disc(7, -87, 3.8, brass);
        for (let i = 0; i < 10; i++)
          star(-48 + random() * 34, -38 - random() * 32, 2.5 + random() * 2, brass);
        disc(39, -58, 5, brass, red, 1.7);
        disc(-24, -58, 5, brass, red, 1.7);
        break;
      case 'dome':
        path('M-35 0V-39H35V0Z', ivory, ink, 2.5);
        path('M-40 -40A40 40 0 0 1 40 -40Z', jade, ink, 2.5);
        path('M-14 -40Q-28 -63 0 -79Q28 -63 14 -40', null, brass, 2);
        local(1, -53, 1, -0.83, () => {
          block(0, -5, 56, 10, brass);
          block(49, -10, 7, 20, ink);
          block(57, -11, 4, 22, brass);
        });
        for (let i = -1; i <= 1; i++) block(i * 19 - 3, -26, 7, 22, ink);
        break;
      case 'beacon':
        path('M0 -80L-159 -53L-155 -18Z', '#fff6b994');
        path('M0 -80L57 -98L57 -73Z', '#fff6b994');
        shaft();
        path('M-16 -39L15 -48L17 -34L-17 -25ZM-19 -14L18 -24L20 -12L-21 -1Z', red);
        block(-12, -88, 24, 25, ink);
        block(-19, -64, 38, 6, ink);
        path('M-17 -86L0 -103L17 -86Z', red, ink, 2);
        star(0, -76, 14, brass);
        disc(0, -76, 5, ivory);
        break;
    }
  }

  function engine() {
    path('M-6 0H111L129 10H-6Z', ink, ivory, 2);
    block(0, -42, 42, 40, vermilion);
    block(-5, -48, 50, 8, ink);
    block(-3, -48, 48, 2, brass);
    block(5, -37, 12, 18, ivory);
    block(22, -37, 13, 18, ivory);
    block(41, -28, 65, 27, vermilion);
    block(40, -23, 65, 5, '#fa8052');
    block(43, -33, 63, 6, ink);
    path('M87 -31L82 -55H104L99 -31ZM55 -31V-41Q65 -52 74 -41V-31Z', ink, brass, 2);
    block(80, -58, 26, 6, ink);
    for (let i = 0; i < 3; i++) block(51 + 20 * i, -31, 4, 30, brass);
    block(100, -30, 9, 29, ink);
    disc(108, -24, 6, ivory, gilt, 2);
    for (const x of [15, 47, 79, 108]) {
      const r = x === 108 ? 7 : 12;
      disc(x, 7, r, ink, brass, 2.5);
      disc(x, 7, r * 0.35, vermilion);
    }
    rule(13, 10, 79, 10, stock, 3);
    star(20, -8, 7, brass);
  }

  function postage(x, y, s, angle) {
    local(x, y, s, angle, () => {
      c.translate(-150, -180);
      const edge = new Path2D();
      // True half-round perforations let the photograph show through the gaps.
      edge.moveTo(0, 0);
      for (let i = 10; i < 300; i += 20) edge.arc(i, 0, 4.6, Math.PI, 0, true);
      edge.lineTo(300, 0);
      for (let i = 10; i < 360; i += 20) edge.arc(300, i, 4.6, -TAU / 4, (-3 * TAU) / 4, true);
      edge.lineTo(300, 360);
      for (let i = 290; i > 0; i -= 20) edge.arc(i, 360, 4.6, 0, -Math.PI, true);
      edge.lineTo(0, 360);
      for (let i = 350; i > 0; i -= 20) edge.arc(0, i, 4.6, TAU / 4, -TAU / 4, true);
      edge.closePath();
      c.shadowColor = '#351e18a6';
      c.shadowOffsetX = 4 * s;
      c.shadowOffsetY = 7 * s;
      c.shadowBlur = 10 * s;
      render(edge, ivory);
      c.shadowColor = 'transparent';
      box(12, 12, 276, 336, ink, 2.5);
      const sky = c.createLinearGradient(0, 18, 0, 239);
      sky.addColorStop(0, zenith);
      sky.addColorStop(0.77, horizon);
      sky.addColorStop(1, glow);
      c.save();
      c.beginPath();
      c.rect(18, 18, 264, 278);
      c.clip();
      block(18, 18, 264, 278, sky);
      disc(90, 73, 44, '#ffe9a7');
      disc(90, 73, 50, null, '#ffe5a478', 1.6);
      for (let i = 0; i < 22; i++) {
        const px = 24 + 249 * random(),
          py = 24 + 134 * random();
        if (Math.hypot(px - 90, py - 73) > 49) star(px, py, 1.7 + random() * 3, ivory);
      }
      for (let i = 0; i < 15; i++) {
        const px = 14 + 259 * random(),
          py = 142 + 67 * random();
        rule(px - 15, py, px + 25, py, '#ffe4b482', 1.4);
      }
      skyWhale();
      path('M4 232L67 154L85 177L127 144L187 206L223 177L297 192V293H4Z', rock);
      path(
        'M48 178L67 154L82 173L67 166L62 176L59 170Z M95 170L127 144L154 171L129 159L121 169L116 160Z',
        ivory
      );
      path('M0 224L64 187L145 221L204 184L290 226V300H0Z', ink);
      local(222, 225, 0.91, 0, landmark);
      path('M103 249L163 232L207 222L290 227V298H103Z', rock);
      path('M136 248L175 229L225 221L289 226', null, brass, 3);
      for (let i = 0; i < 5; i++) {
        const x0 = 149 - i * 20;
        disc(x0, 195 - i * 7, 6 + 2.2 * i, ivory);
      }
      local(45, 250, 1, 0, engine);
      block(16, 269, 273, 28, ink);
      for (let i = 0; i < 5; i++) disc(44 + 53 * i, 299, 19, rock, brass, 2);
      block(16, 269, 273, 4, brass);
      c.restore();
      block(18, 296, 264, 46, ink);
      caption('SKY MAIL', 117, 329, 32, 145, ivory, 4);
      rule(205, 301, 205, 337, brass, 1.5);
      type(num(index + 1), 'Alfa', 30, 400, 244, 331, brass, 59);
      box(18, 18, 264, 324, ink, 2.5);
    });
  }

  function cancel(x, y, s, dark) {
    local(x, y, s, -0.17, () => {
      const color = dark ? '#112d37e0' : '#163d48c9';
      disc(0, 0, 78, dark ? '#ffefccc2' : '#faebc8cc', color, 5);
      disc(0, 0, 69, null, color, 2.6);
      rule(-62, -18, 62, -18, color, 3);
      rule(-62, 22, 62, 22, color, 3);
      caption('BY RAIL', 0, -29, 23, 98, color, 2.5);
      caption('TRIP ' + trip, 0, 13, 30, 111, color, 1.3);
      star(0, 44, 12, color);
      for (const side of [-1, 1]) rule(18 * side, 44, 33 * side, 44, color, 3);
      for (let i = -2; i <= 2; i++) {
        local(-78, 16 * i, 1, 0, () => {
          c.scale(0.81, 1);
          path('M0 0Q-21 -13 -42 0T-84 0T-126 0T-168 0', null, color, 3.9);
        });
      }
    });
  }

  function sigil(name, color) {
    const line = (d) => path(d, null, color, 3.3);
    switch (name) {
      case 'sun':
        disc(0, 0, 9, null, color, 3.5);
        for (let i = 0; i < 8; i++) local(0, 0, 1, (i * TAU) / 8, () => rule(0, -15, 0, -21, color, 3));
        break;
      case 'anchor':
        disc(0, -14, 5, null, color, 3.2);
        line('M0 -8V19M-9 -4H9M-18 3Q-15 16 0 19Q15 16 18 3M-21 10L-18 3L-11 7M21 10L18 3L11 7');
        break;
      case 'clock':
        disc(0, 0, 17, null, color, 3);
        line('M0 -11V0L8 5');
        break;
      case 'leaf':
        line('M-12 12Q-20 -9 15 -17Q20 17 -12 12ZM-17 18L8 -7M-2 3V-5M-7 8L4 7');
        break;
      case 'moon':
        path('M8 -18A19 19 0 1 0 19 9Q-6 15 8 -18Z', color);
        star(13, -8, 6, color);
        break;
      case 'star':
        star(0, 0, 23, color, 0.34);
        break;
    }
  }

  function collection(x, y, s) {
    local(x, y, s, 0, () => {
      const count = (a) => stations.reduce((n, _, i) => n + Number(!!a[i]), 0);
      const n = count(stamps),
        m = count(stars);
      const tally = n + ' STAMP' + (n === 1 ? '' : 'S') + '   /   ' + m + ' STAR' + (m === 1 ? '' : 'S');
      for (const side of [-1, 1]) {
        rule(159 * side, -76, 284 * side, -76, gilt, 2.4);
        rule(171 * side, -69, 264 * side, -69, gilt, 1.6);
        star(287 * side, -76, 7, gilt);
      }
      caption('NORTHLIGHT LINE', 0, -62, 32, 292, ink, 4);
      for (let i = 0; i < 5; i++) {
        const start = -247 + i * 99;
        rule(start, 4, start + 99, 4, gilt, 3);
        rule(start, 11, start + 99, 11, gilt, 3);
        for (let j = 0; j < 5; j++) rule(start + 30 + 10 * j, 0, start + 30 + 10 * j, 15, gilt, 2);
      }
      stations.forEach(({ sigil: name }, i) => {
        local(-247 + i * 99, 7, 1, 0, () => {
          const visited = stamps[i],
            current = index === i;
          const color = current ? vermilion : visited ? jade : '#a79372';
          disc(0, 0, 41, stock, color, current ? 4 : 2);
          disc(0, 0, 35, visited ? color : stock, visited ? null : color, 1.6);
          sigil(name, visited ? ivory : color);
          if (stars[i]) {
            disc(25, 28, 15, brass, ink, 2);
            star(25, 28, 12, ink, 0.36);
          }
        });
      });
      caption(tally, 0, 98, 27, 440, slate, 3.5);
    });
  }

  function captionPanel(x, y, w, top = 'GREETINGS FROM') {
    caption(top, x, y, 32, 354, vermilion, 5.5);
    for (const side of [-1, 1]) {
      rule(x + side * 188, y - 11, x + side * w * 0.422, y - 11, gilt, 2.4);
      star(x + side * w * 0.433, y - 11, 8, gilt);
    }
    type(station.name, 'Alfa', 90, 400, x + 3, y + 102, '#dfb568', w - 28);
    type(station.name, 'Alfa', 90, 400, x, y + 98, ink, w - 28);
    const note =
      index === 5 && !stamps[index]
        ? 'One last crossing and the sky whales will see our light.'
        : postcardNotes[index];
    type(note, 'Fraunces', 31, 650, x, y + 154, ink, w - 22);
  }

  // A separate ticket stub keeps stamps away from the actual viewfinder.
  // Even the details at the edges of the player's scene survive printing.
  function ticketPrint() {
    const w = Math.round(792 * postcardRatio(index, ratio));
    const x = 911 + w * 0.5;
    photograph(72, 72, w, 792);
    local(x, 161, 0.92, 0, () => {
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        path('M46 -22L159 -34L142 -17L49 -8Z M46 -2L135 -9L121 7L46 10Z M42 17L114 15L98 29H42Z', jade);
        star(88, -40, 11, gilt);
        c.restore();
      }
      lanternMark();
    });
    type('Skyfold', 'Alfa', 56, 400, x, 283, vermilion, 293);
    type('Express', 'Alfa', 56, 400, x, 337, vermilion, 293);
    postage(x, 527, 0.853, 0.062);
    cancel(x + 47, 765, 0.853, false);
    for (let y = 83; y < 858; y += 19) disc(94 + w, y, 2.15, '#a7704199');
  }

  function landscape() {
    if (layout(index, ratio) === 'ticket') {
      ticketPrint();
      captionPanel(578, 936, 984);
    } else {
      photograph(72, 72, 1656, 792);
      postage(187, 997, 0.58, -0.059);
      cancel(282, 1051, 0.54, true);
      captionPanel(710, 936, 708, 'SKYFOLD EXPRESS');
    }
    for (const side of [-1, 1]) {
      rule(1097, 1001 + side * 29, 1097, 1001 + side * 106, gilt, 2.5);
      disc(1097, 1001 + side * 106, 4, gilt);
    }
    star(1097, 1001, 21, vermilion);
    collection(1412, 999, 1);
  }

  function portrait() {
    // Preserve vertical playfields. The stamp becomes a second illustration
    // in the space that is sky in a wide photograph.
    const w = Math.round(1056 * postcardRatio(index, ratio));
    photograph(72, 72, w, 1056);
    const free = 1656 - w,
      x = 1728 - free / 2;
    local(x, 405, 1, 0, () => {
      for (let i = 0; i < 84; i++) {
        const a = (i * TAU) / 84,
          dx = Math.cos(a),
          dy = Math.min(0.72, 535 / free) * Math.sin(a);
        const len = free * (i % 3 ? 0.39 : 0.44);
        rule(142 * dx, 142 * dy, len * dx, len * dy, '#c199524f', i % 3 ? 1.6 : 3);
      }
      for (const side of [-1, 1]) {
        star(side * free * 0.34, -131, 22, gilt);
        star(side * free * 0.365, -104, 10, gilt);
        star(side * free * 0.308, side < 0 ? 19 : 143, 13, vermilion);
      }
    });
    nameplate(x - 183, 144, 0.89);
    postage(x + 47, 418, 1.07, 0.078);
    cancel(x - 161, 515, 0.85, false);
    captionPanel(x, 690, free - 52);
    rule(x - free * 0.407, 890, x + free * 0.407, 890, gilt, 2);
    collection(x, 1003, 1.015);
  }

  function grain() {
    // Repeating an uncorrelated tile keeps the operation independent of the
    // photograph. Its pixels never need to be read back.
    const tile = document.createElement('canvas');
    tile.width = 257;
    tile.height = 229;
    const ctx = tile.getContext('2d'),
      noise = ctx.createImageData(tile.width, tile.height);
    for (let i = 0; i < noise.data.length; i += 4) {
      const light = random() < 0.49;
      noise.data[i] = light ? 253 : 48;
      noise.data[i + 1] = light ? 239 : 32;
      noise.data[i + 2] = light ? 198 : 28;
      noise.data[i + 3] = random() * 16;
    }
    ctx.putImageData(noise, 0, 0);
    block(0, 0, W, H, c.createPattern(tile, 'repeat'));
  }

  paper();
  if (layout(index, ratio) === 'portrait') portrait();
  else landscape();
  grain();
  return canvas;
}
