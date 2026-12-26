import { stations, TAU } from './geometry.js';

const width = 2400,
  height = 1680,
  PI = Math.PI;
const milk = '#fff8df',
  paper = '#ffedc4',
  brass = '#ffcf69',
  gilt = '#c88e3b';
const number = (n) => String(n).padStart(2, '0');

// A single print made from the six arrival photographs. Nothing is fetched
// or read back from the images, and the original canvases stay in My Route.
export function makePass({ pictures, stars = [], variant = 0, gala = false }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d', { alpha: false });
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';

  const ink = gala ? '#251e47' : '#103644',
    deep = gala ? '#181035' : '#092b38';
  const accent = gala ? '#783269' : '#bd392b',
    shadow = gala ? '#41153f' : '#771f22';
  const sky = gala ? '#42316d' : '#17636c',
    mist = gala ? '#8376b2' : '#53b3ad';
  const trip = number(Number.isSafeInteger(variant) && variant >= 0 ? variant + 1 : 1);
  const count = stations.reduce((n, _, i) => n + Number(!!stars[i]), 0);
  let seed = 347291;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function local(x, y, s, rotate, draw) {
    c.save();
    c.translate(x, y);
    c.rotate(rotate);
    c.scale(s, s);
    draw();
    c.restore();
  }
  function pair(draw) {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      draw(side);
      c.restore();
    }
  }
  function gradient(x, y, u, v, stops) {
    const g = c.createLinearGradient(x, y, u, v);
    stops.forEach(([f, color]) => g.addColorStop(f, color));
    return g;
  }
  function fillPath(d, fill, stroke, line = 1) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke(p);
    }
  }
  function rule(x, y, u, v, color, line = 1) {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function rect(x, y, w, h, fill, stroke, line = 1) {
    if (fill) {
      c.fillStyle = fill;
      c.fillRect(x, y, w, h);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.strokeRect(x, y, w, h);
    }
  }
  function ellipse(x, y, w, h, fill, stroke, line = 1) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, TAU);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  const circle = (x, y, r, ...style) => ellipse(x, y, r, r, ...style);
  function clipCircle(x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
  }
  function spark(x, y, r, color) {
    local(x, y, r / 10, 0, () => fillPath('M0 -11Q1 -1 9 0Q1 1 0 11Q-1 1 -9 0Q-1 -1 0 -11Z', color));
  }
  function star(x, y, r, fill, stroke, line = 2) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10,
        d = i % 2 ? r * 0.493 : r;
      const u = x + d * Math.sin(a),
        v = y - d * Math.cos(a);
      if (i === 0) c.moveTo(u, v);
      else c.lineTo(u, v);
    }
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  function type(text, family, size, weight, x, y, color, maxWidth, tracking = 0, outline = null, line = 1) {
    c.save();
    const fallback = family === 'Barlow' ? 'sans-serif' : 'serif';
    c.font = weight + ' ' + size + 'px ' + family + ', ' + fallback;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const tokens = tracking ? [...text] : [text];
    const widths = tokens.map((t) => c.measureText(t).width);
    const span = widths.reduce((n, w) => n + w, 0) + tracking * (tokens.length - 1);
    const scale = Math.min(1, maxWidth / span);
    c.translate(x, y);
    c.scale(scale, scale);
    c.fillStyle = color;
    if (outline) {
      c.strokeStyle = outline;
      c.lineWidth = line;
    }
    let dx = -span / 2;
    tokens.forEach((t, i) => {
      if (outline) c.strokeText(t, dx, 0);
      c.fillText(t, dx, 0);
      dx += widths[i] + tracking;
    });
    c.restore();
  }
  const caption = (text, x, y, size, w, color = milk, gap = 4) =>
    type(text, 'Barlow', size, 700, x, y, color, w, gap);

  // Warm paper, a milled double rule and small punched brass corners.
  function stock() {
    const glow = c.createRadialGradient(1200, 785, 338, 1200, 785, 1468);
    glow.addColorStop(0, milk);
    glow.addColorStop(0.76, '#fff0ce');
    glow.addColorStop(1, '#e4c18c');
    rect(0, 0, width, height, deep);
    rect(12, 12, width - 24, height - 24, glow, gilt, 4);
    rect(25, 25, width - 50, height - 50, null, ink, 4);
    rect(37, 37, width - 74, height - 74, null, '#ab7939', 2);
    for (const [x, y, a] of [
      [26, 26, 0],
      [width - 26, 26, 1],
      [width - 26, height - 26, 2],
      [26, height - 26, 3],
    ]) {
      local(x, y, 1, (a * TAU) / 4, () => {
        fillPath('M-3 -3H73L48 4L4 48L-3 73Z', ink);
        fillPath('M3 3H51L3 51Z', gilt);
        fillPath('M6 6H43L6 43Z', deep);
        spark(16, 16, 10, brass);
      });
    }
    for (const x of [824, 1576]) {
      for (const a of [435, 955]) {
        for (let y = 0; y < 507; y += 14) circle(x, a + y, 1.7, '#bd904b');
      }
    }
    for (const x of [58, 2342]) {
      rule(x, 414, x, 1458, gilt, 2);
      for (let i = 0; i < 29; i++) {
        const y = 422 + i * 36.7;
        local(x, y, 1, 0, () => {
          fillPath('M0 -16Q-12 0 0 16Q12 0 0 -16Z', null, '#b68440', 1.7);
          if (i % 4 === 2) spark(0, 0, 7, accent);
        });
      }
    }
  }

  // The conductor's portrait is drawn as a small enamel brooch.
  function conductor() {
    const fur = '#e75725',
      rust = '#a93820',
      cream = '#fff3d3',
      sable = '#582829',
      dark = '#301e26';
    const coat = gala ? '#413174' : '#205591',
      cap = gala ? '#6650a2' : '#3278bb';
    circle(0, 0, 158, deep, brass, 3);
    circle(0, 0, 149, gilt, '#995521', 3);
    circle(0, 0, 145, paper, brass, 3);
    circle(0, 0, 137, accent, ink, 5);
    c.save();
    clipCircle(0, 0, 135);
    for (let j = 0; j < 32; j++) {
      local(0, 0, 1, (j * TAU) / 32, () => fillPath('M0 0L-9 -141H9Z', gala ? '#9f5274' : '#e55b2d'));
    }
    // Uniform, scarf and the loose end of the knot.
    fillPath('M-96 142Q-86 84 -37 67H42Q92 79 99 142Z', ink, dark, 5);
    fillPath('M-87 143Q-84 92 -43 79L-5 105L42 75Q81 96 85 143Z', coat);
    fillPath('M-53 68L-41 93L-14 87L0 102L19 86L39 94L51 65Z', brass);
    for (const x of [-23, 23]) circle(x, 112, 7, brass, dark, 2.5);
    fillPath('M-26 78Q-61 123 -116 95L-88 85L-96 71Q-58 89 -29 60Z', '#db2e1c', sable, 4);
    fillPath('M-57 57Q-76 79 -42 86Q-2 100 42 84Q65 79 55 58Z', '#e63d20', sable, 4);
    fillPath('M-48 78Q1 96 44 76', null, '#ffb134', 4);
    pair(() => {
      fillPath('M51 -68Q88 -112 103 -79Q114 -40 83 -18L43 -36Z', cream, dark, 5);
      fillPath('M60 -64Q89 -94 94 -76Q101 -45 81 -33L51 -49Z', rust);
      fillPath('M67 -64Q87 -83 88 -67L81 -44Z', '#ef956a');
    });
    fillPath(
      'M-94 -3Q-95 -74 -25 -77Q26 -84 65 -61Q96 -42 94 -4L105 23L89 48Q51 80 0 74Q-69 83 -98 36Z',
      fur,
      dark,
      5
    );
    pair(() => {
      // Cheek tufts, eyebrow flashes and the dark tear patches.
      fillPath('M92 -11L107 8L101 12L114 26L99 33L104 44Q65 63 27 58L47 24Z', cream, dark, 3.4);
      fillPath('M16 -7Q50 -36 64 -9Q73 1 80 21L58 37L20 22Z', rust);
      fillPath('M19 -7Q47 -26 62 -5Q66 4 71 22L51 24L36 15L23 9Z', sable);
      fillPath('M23 -24Q49 -48 66 -25Q47 -31 25 -16Z', cream);
      fillPath('M47 8Q75 -1 93 19L85 22L96 29Q68 49 41 55Z', cream);
      ellipse(75, 25, 12, 6, '#f39a79');
      ellipse(40, 1, 15, 19, dark);
      ellipse(39, 0, 11, 15, '#1b1825');
      circle(36, -7, 5.7, milk);
      circle(46, 4, 2.6, milk);
    });
    fillPath('M-65 42Q-59 6 -17 17Q0 9 19 17Q61 10 66 43Q59 72 15 73Q-42 79 -65 42Z', cream);
    fillPath('M-17 25Q-13 15 0 17Q23 15 15 29Q8 38 0 38Q-12 36 -17 25Z', dark);
    ellipse(-5, 22, 5, 2.6, cream);
    fillPath('M0 35V43Q-13 56 -23 42M0 43Q13 56 23 42', null, dark, 4.5);
    pair(() => {
      circle(34, 33, 2.5, rust);
      circle(44, 38, 2.3, rust);
      circle(35, 44, 2, rust);
    });
    local(-3, -69, 1, -0.074, () => {
      fillPath('M-67 13Q-97 -30 -50 -42Q-6 -52 45 -42Q96 -33 66 14L0 26Z', coat, dark, 5);
      fillPath('M-66 -17Q-35 -49 21 -41Q64 -38 71 -13Q7 -21 -66 -7Z', cap);
      fillPath('M-70 -2Q1 -16 71 -2L66 17H-66Z', ink, dark, 3);
      fillPath('M-68 7Q0 -5 68 7', null, brass, 4);
      fillPath('M-68 12Q0 2 68 12Q39 35 -9 30Q-55 31 -68 12Z', ink, dark, 4);
      fillPath('M-59 17Q0 37 59 17', null, brass, 3.2);
      circle(0, -9, 18, gilt, dark, 3.5);
      circle(0, -9, 13, ink);
      star(0, -9, 11, brass);
    });
    // A little raised paw, with visible pads.
    local(76, 68, 1, -0.3, () => {
      fillPath('M-27 51V8H24V51Z', coat, dark, 4);
      fillPath('M-26 19H24V32H-26Z', brass, dark, 3);
      ellipse(0, -6, 27, 28, sable, dark, 4);
      for (let i = -1; i <= 1; i++) {
        const y = -30 + 6 * Math.abs(i);
        ellipse(i * 17, y, 11, 14, sable, dark, 3.6);
        ellipse(i * 17, y, 5.7, 7.3, '#f79482');
      }
      ellipse(1, -2, 13.2, 10.7, '#f38b76');
    });
    c.restore();
    circle(0, 0, 136, null, ink, 5);
    for (let i = 0; i < 32; i++)
      circle(Math.sin((i * TAU) / 32) * 151, Math.cos((i * TAU) / 32) * 151, 2.9, brass);
  }

  // Fine belly pleats and the constellations on the backs echo the two
  // sky whales waiting at the end of the line.
  function whale() {
    fillPath(
      'M4 99C-3 70 32 47 76 42C146 33 218 84 283 54Q300 48 310 37Q297 10 317 2Q321 20 341 30Q364 9 384 19Q351 37 354 54Q346 74 318 59C294 70 276 119 199 134Q108 159 39 133Q9 120 4 99Z',
      '#1b637c',
      milk,
      4
    );
    fillPath('M8 94Q9 54 74 46Q111 41 171 61Q241 81 299 54Q253 100 176 81Q91 53 8 94Z', '#5fbfba');
    fillPath('M7 104Q39 126 96 112Q167 145 239 115Q139 170 36 130Q15 120 7 104Z', paper);
    fillPath(
      'M20 116Q70 132 96 113M31 126Q74 139 99 116M49 133Q73 141 103 118M67 138Q90 144 106 120',
      null,
      '#c1965b',
      2
    );
    fillPath('M100 114Q128 103 152 135L181 165Q127 169 100 114Z', '#2d90a0', milk, 3.4);
    fillPath('M106 119Q123 125 140 148', null, '#7ecbad', 2);
    fillPath('M151 73L183 94L218 85L235 101L273 81', null, brass, 2);
    for (const [x, y, r] of [
      [151, 73, 7],
      [183, 94, 11],
      [218, 85, 6],
      [235, 101, 9],
      [273, 81, 7],
    ])
      spark(x, y, r, brass);
    circle(79, 101, 9, deep, brass, 2.4);
    circle(76, 98, 3, milk);
    fillPath('M12 107Q26 113 53 104', null, deep, 3.2);
  }
  function skyPanel() {
    const field = gradient(0, 65, 0, 375, [
      [0, deep],
      [0.66, ink],
      [1, sky],
    ]);
    rect(53, 53, 2294, 330, field, ink, 3);
    c.save();
    c.beginPath();
    c.rect(55, 55, 2290, 326);
    c.clip();
    // Subtle engraved rays and three layers of clouds.
    local(1200, 355, 1, 0, () => {
      c.globalAlpha = 0.095;
      for (let i = 0; i < 94; i++) {
        local(0, 0, 1, ((i + 0.13) * TAU) / 94, () => fillPath('M0 0L-16 -1550H16Z', mist));
      }
    });
    for (let i = 0; i < 133; i++) {
      const x = 60 + random() * 2280,
        y = 65 + random() * 298;
      if (x > 423 && x < 1970 && y > 134 && y < 296) continue;
      const radius = random() * 1.91 + 0.87;
      circle(x, y, radius, i % 3 ? mist : brass);
    }
    for (const [x, y, r] of [
      [110, 109, 13],
      [420, 123, 14],
      [497, 85, 9],
      [659, 123, 8],
      [1792, 87, 11],
      [1953, 143, 18],
      [2032, 100, 8],
      [2176, 108, 13],
      [2283, 244, 17],
      [1853, 329, 11],
    ]) {
      spark(x, y, r, brass);
    }
    for (const [x, y, s] of [
      [76, 356, 0.81],
      [466, 376, 0.77],
      [919, 393, 0.76],
      [1552, 401, 0.92],
      [2114, 373, 0.83],
    ]) {
      local(x, y, s, 0, () => {
        c.globalAlpha = 0.48;
        fillPath(
          'M-323 20L-306 -27Q-279 -64 -218 -47Q-173 -98 -110 -74Q-45 -120 24 -73Q98 -83 126 -37Q208 -66 243 -29Q275 -47 327 -14L329 47Z',
          sky,
          mist,
          3
        );
        fillPath(
          'M-273 -10Q-192 -38 -101 -24Q-31 -41 32 -16M-90 -52Q-36 -62 15 -46M50 -4Q134 -20 213 -4',
          null,
          mist,
          2.5
        );
      });
    }
    c.restore();
    rect(62, 62, 2276, 312, null, gilt, 2.7);
    rect(70, 70, 2260, 296, null, '#cf9c5a', 1.4);
    local(253, 217, 0.966, 0, conductor);
    local(1939, 105, 0.98, -0.033, whale);
    local(2113, 244, 0.49, -0.154, whale);

    local(1200, 103, 1, 0, () =>
      pair(() => {
        rule(264, 0, 532, 0, gilt, 3);
        rule(274, 9, 491, 9, gilt, 1.7);
        spark(548, 0, 16, brass);
        spark(248, 0, 10, brass);
      })
    );
    caption('NORTHLIGHT LINE', 1200, 118, 44, 449, brass, 8.5);
    const face = gradient(0, -117, 0, 10, [
      [0, '#ffffed'],
      [0.62, '#fff3c8'],
      [1, '#ffd078'],
    ]);
    type('Skyfold Express', 'Alfa', 151, 400, 1200, 266, deep, 1438, 0, deep, 11);
    type('Skyfold Express', 'Alfa', 151, 400, 1200, 260, '#ae5e20', 1438, 0, gilt, 3.6);
    type('Skyfold Express', 'Alfa', 151, 400, 1200, 252, face, 1438);

    // Folded ends tuck behind the gold-ruled ticket ribbon.
    local(1200, 357, 1, 0, () => {
      const w = gala ? 435 : 296;
      pair(() => {
        local(w, 0, 1, 0, () => {
          fillPath('M-41 -26L138 -35L105 8L145 44L-29 54Z', accent, deep, 5);
          fillPath('M-40 8L0 34L-29 54Z', shadow, deep, 4);
          fillPath('M11 -16L111 -23L87 9L119 33L-4 39', null, brass, 2.2);
          star(50, 9, 18, brass);
        });
      });
      rect(-w, -45, 2 * w, 84, accent, deep, 5);
      rect(9 - w, -36, 2 * w - 18, 66, null, brass, 2.4);
      caption(gala ? 'NIGHT MAIL  •  TRAVEL PASS' : 'TRAVEL PASS', 0, 14, 51, 2 * w - 71, milk, 7.7);
    });
  }

  function stationStar(x, y, earned) {
    local(x, y, 1, 0, () => {
      const empty = '#967855';
      circle(0, 0, 33, earned ? ink : paper, earned ? gilt : empty, 3.5);
      if (earned) {
        circle(0, 0, 27, null, brass, 1.8);
        star(0, 0, 22.5, brass);
        for (let i = 0; i < 5; i++) {
          local(0, 0, 1, (i * TAU) / 5, () => fillPath('M0 -22L6.4 -8.8L0 0Z', '#ffeca1'));
        }
      } else {
        star(0, 0, 20, null, empty, 3.8);
      }
    });
  }
  function photograph(i) {
    const x = 96 + (i % 3) * 752,
      y = i < 3 ? 446 : 966,
      w = 704,
      h = 407;
    const image = pictures[i];
    // 704 × 407 has exactly the same aspect ratio as the 768 × 444
    // travel snapshots. Preserve the entire photograph on every device.
    rect(x - 11, y - 11, w + 22, h + 22, '#fff7dc', gilt, 2);
    rect(x - 4, y - 4, w + 8, h + 8, ink);
    if (image) c.drawImage(image, x, y, w, h);
    else {
      // The delivery counts even if this device could not allocate a
      // thumbnail. Print a souvenir station stamp in that window.
      rect(x, y, w, h, sky);
      local(x + w * 0.5, y + h * 0.46, 2.1, 0, miniatureEngine);
      caption('STAMPED', x + w * 0.5, y + h * 0.82, 37, w - 88, paper, 4);
    }
    rect(x + 5, y + 5, w - 10, h - 10, null, '#fff8df88', 2);
    for (const [a, b, r] of [
      [x - 6, y - 6, 0],
      [x + w + 6, y - 6, 1],
      [x + w + 6, y + h + 6, 2],
      [x - 6, y + h + 6, 3],
    ]) {
      local(a, b, 1, (r * PI) / 2, () => {
        fillPath('M-6 -6H43L28 1L1 28L-6 43Z', ink);
        fillPath('M-2 -2H30L-2 30Z', gilt);
        rule(-2, 31, 31, -2, brass, 2.8);
        circle(7, 7, 4.2, ink);
        circle(7, 7, 2.1, brass);
      });
    }
    const cy = y + 462;
    circle(x + 34, cy, 31, accent, ink, 2.6);
    circle(x + 34, cy, 25, null, '#f5bd71', 1.7);
    caption(number(i + 1), x + 34, cy + 11.8, 34, 42, milk, 1);
    type(stations[i].name, 'Fraunces', 53, 850, x + w * 0.5, cy + 16, ink, w - 163);
    stationStar(x + w - 34, cy, !!stars[i]);
  }

  function miniatureEngine() {
    const body = gala ? '#a67bbb' : '#e95c35';
    fillPath('M-86 -34H-18V19H-86Z', body, brass, 3);
    fillPath('M-93 -35Q-52 -47 -11 -35V-30H-93Z', brass);
    fillPath('M-74 -21H-33V5H-74Z', ink, brass, 2);
    star(-53, -8, 11, brass);
    fillPath('M-18 -14H60Q77 3 60 22H-18Z', sky, brass, 3);
    fillPath('M30 -14V-27L23 -44H58L51 -27V-14ZM-8 -15V-23Q7 -38 17 -23V-15Z', body, brass, 3);
    rule(-90, 21, 79, 21, brass, 6);
    rule(67, 22, 82, 40, brass, 6);
    for (const x of [-69, -29, 11, 49]) {
      const r = x > 30 ? 12 : 16;
      circle(x, 31, r, ink, brass, 3.5);
      circle(x, 31, 4.5, brass);
    }
    rule(-69, 31, 11, 31, brass, 3.6);
    rule(-98, 50, 97, 50, gilt, 3);
    for (const x of [9, 31]) rule(x, -12, x, 18, brass, 3);
    spark(83, 0, 14, brass);
  }

  function footer() {
    const dark = gradient(0, 1483, 0, 1627, [
      [0, sky],
      [0.35, ink],
      [1, deep],
    ]);
    rect(53, 1483, 2294, 144, dark, ink, 3);
    rect(63, 1493, 2274, 124, null, brass, 2.2);
    local(226, 1553, 0.913, 0, miniatureEngine);
    caption('TRIP ' + trip, 453, 1574, 54, 251, brass, 5.8);
    for (const side of [-1, 1]) {
      const x = 1200 + side * 553;
      rule(x, 1515, x, 1538, gilt, 3);
      spark(x, 1555, 15, brass);
      rule(x, 1571, x, 1594, gilt, 3);
      rule(1200 + side * 516, 1551, 1200 + side * 427, 1551, gilt, 2.3);
      rule(1200 + side * 486, 1560, 1200 + side * 427, 1560, gilt, 1.9);
    }
    type('The sky whales are home.', 'Fraunces', 58, 800, 1200, 1574, milk, 798);
    star(1869, 1555, 35, brass);
    caption(count + ' OF 6 STARS', 2100, 1574, 51, 348, milk, 4.6);
  }

  function grain() {
    const tile = document.createElement('canvas');
    tile.width = 241;
    tile.height = 227;
    const ctx = tile.getContext('2d'),
      noise = ctx.createImageData(tile.width, tile.height);
    for (let i = 0; i < noise.data.length; i += 4) {
      const light = random() > 0.49;
      noise.data[i] = light ? 255 : 56;
      noise.data[i + 1] = light ? 247 : 32;
      noise.data[i + 2] = light ? 206 : 25;
      noise.data[i + 3] = random() * 14;
    }
    ctx.putImageData(noise, 0, 0);
    rect(0, 0, width, height, c.createPattern(tile, 'repeat'));
  }

  stock();
  skyPanel();
  stations.forEach((_, i) => photograph(i));
  footer();
  grain();
  return canvas;
}
