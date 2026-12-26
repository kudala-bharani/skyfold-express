// Railway enamel signage and station icon set. Paths share a 24-unit grid.
const paths = {
  settings:
    '<g transform="translate(12 12)"><path d="M-2 -10H2L2.6 -7.4 5 -6.2 7.4 -7.4 10 -3.8 8.1 -1.8V1.5L10 3.7 7.7 7.3 5.1 6.2 2.6 7.5 2 10H-2L-2.7 7.4 -5.1 6.2 -7.6 7.3 -10 3.7 -8 1.5V-1.5L-10 -3.8 -7.5 -7.4 -5.1 -6.2 -2.8 -7.4Z"/><circle r="3.3"/></g>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8q3 4 0 8m3-11q5 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 9 6 6m-6 0 6-6"/>',
  play: '<path fill="currentColor" d="M6 4q0-1.5 1.5-.5l13 7.6q1.4.9 0 1.8l-13 7.6Q6 21.3 6 20Z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  pause: '<path stroke-width="4.8" d="M8 5v14m8-14v14"/>',
  camera:
    '<path d="M8 6l1.5-2h5L16 6h4a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2z"/><circle cx="12" cy="13" r="4"/><path d="M18.5 9h.2"/>',
  camoff:
    '<rect x="3" y="6" width="14" height="12" rx="3"/><path d="m17 10 5-3v10l-5-3M3 3l18 18" stroke-width="2.4"/><path d="M6 11h5v5H6z" fill="currentColor" stroke-width=".6"/>',
  eye: '<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
  shut: '<path d="M2.5 9.5c4.5 7.3 14.5 7.3 19 0M6.6 13L4 16m14-3 2.5 3M12 15v3"/>',
  booklet:
    '<path d="M12 7Q7 4 2 5v14q5-1 10 2 5-3 10-2V5q-5-1-10 2Zm0 0v14"/><path d="M5 9h3m-3 4h3m8-4h3m-3 4h3" stroke-width="1.4"/>',
  key: '<rect x="1" y="5" width="22" height="14" rx="2.5"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8"/>',
  left: '<path d="M21 12H4m7-7-7 7 7 7"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  close: '<path d="M5 5l14 14m0-14L5 19" stroke-width="2.8"/>',
  letter: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7M3 18l6-6m12 6-6-6"/>',
  card: '<rect x="2" y="4" width="20" height="16" rx="1"/><path d="M3 17l5-5 4 4 3-3 6 6m-4-11h1v1h-1z"/>',
  star: '<path fill="currentColor" d="M12 2l3.02 6.68L22 9.4l-5.2 4.84 1.45 7.1L12 17.75 5.76 21.3l1.38-7.06L2 9.4l6.96-.72Z"/>',
  twinkle: '<path fill="currentColor" d="M12 1Q13 11 23 12 13 13 12 23 11 13 1 12 11 11 12 1Z"/>',
  focus:
    '<path d="M8 3H4a1 1 0 00-1 1v4m13-5h4a1 1 0 011 1v4M3 16v4a1 1 0 001 1h4m8 0h4a1 1 0 001-1v-4"/><circle cx="12" cy="12" r="4"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="M7 17l3-7 7-3-3 7Z" fill="currentColor"/>',
  flip: '<path d="M3 10c0-3 4-6 9-6s9 3 9 6-4 6-9 6H5m4-4-4 4 4 4"/><path d="M12 8v4"/>',
  redo: '<path d="M4 10a8.5 8.5 0 1 1 2 8M4 4v6h6"/>',
  home: '<path d="M2 11 12 3 22 11M5 10v11h5v-6h4v6h5V10"/>',
  record: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="4.2" fill="currentColor"/>',
  save: '<path d="M12 2v13m-5-5 5 5 5-5M3 16v4q0 1 1 1h16q1 0 1-1v-4"/>',
  tick: '<path d="M3 12l6 6L21 6" stroke-width="3.3"/>',
  pointer:
    '<path d="M6 12V8a2 2 0 114 0v3-7a2 2 0 114 0v7-5a2 2 0 114 0v6-3a1.75 1.75 0 113.5 0v6Q21 22 15 22h-3c-3 0-5-1-10-8a2 2 0 012-3l2 2z"/>',
  map: '<path d="M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3V6Zm7-3v15m6-12v15"/>',
  light: '<path d="M9 17c0-3.1-4-4.6-4-9A7 7 0 0119 8c0 4.4-4 5.9-4 9zM10 21h4M12 17v-6M9 8l3 3 3-3"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.5 2.5m11 11L20 20M4 20l2.5-2.5m11-11L20 4"/>',
  moon: '<path d="M20 14A9 9 0 0110 3a9.5 9.5 0 1010 11Z"/><path d="M16 5h5m-2.5-2.5v5"/>',
  anchor: '<circle cx="12" cy="5" r="3"/><path d="M12 8v13M7 10h10M3 14q1 6 9 7 8-1 9-7m0 0-3 2M3 14l3 2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 5v7l5 3"/>',
  leaf: '<path d="M5 17C-2 6 16 5 20 3c0 17-9 19-15 14Zm-2 4 12-11"/>',
};
export const icon = (name) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round">' +
  (paths[name] || paths.star) +
  '</svg>';
export const round = (id, label, glyph, cls = '') =>
  '<button id="' +
  id +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '" class="round ' +
  cls +
  '">' +
  icon(glyph) +
  '</button>';

export function logo() {
  return `<h1 class="logotype"><span class="sr">Skyfold Express</span>
  <svg viewBox="0 0 660 345" aria-hidden="true" fill="none" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="milk" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#fffdf2"/><stop offset=".65" stop-color="#ffe9a2"/><stop offset="1" stop-color="#ffc46a"/></linearGradient>
      <linearGradient id="honey" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#fff1a8"/><stop offset=".6" stop-color="#ffc44a"/><stop offset="1" stop-color="#ed8e2b"/></linearGradient>
      <linearGradient id="verm" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#e6552e"/><stop offset=".78" stop-color="#be2f24"/><stop offset="1" stop-color="#9d1d21"/></linearGradient>
      <path id="wing" d="M0 0Q-39 3-117-18Q-112-1-92 4L-99 6Q-95 20-70 23L-77 26Q-72 38-39 38L0 39Z"/>
      <path id="spark" d="M0-24Q4-3 22 0 4 3 0 24 -3 4-23 0 -3-3 0-24Z"/>
      <text id="titleletters" font-family="Alfa, Georgia" font-weight="400" font-size="148" x="330" y="197" letter-spacing="4" textLength="596" lengthAdjust="spacingAndGlyphs" text-anchor="middle">Skyfold</text>
      <clipPath id="letter-sheen"><use href="#titleletters"/></clipPath>
      <path id="strip" d="M146 227Q327 238 514 227L524 305Q335 326 136 305Z"/>
    </defs>
    <g transform="translate(0 -5)">
      <g transform="translate(330 48)" fill="url(#honey)" stroke="#102d42" stroke-width="7">
        <use href="#wing"/><use href="#wing" transform="scale(-1 1)"/>
        <path d="M-99-2Q-56 12-21 12M-72 16Q-41 23-27 23M99-2Q56 12 21 12M72 16Q41 23 27 23" stroke-width="3.8"/>
        <circle r="38" cy="17" fill="#b53324"/><circle r="30" cy="17" stroke="#ffd374" fill="#143943" stroke-width="3.2"/>
        <path d="M0-6 7 10 25 12 11 24 15 41 0 31-15 41-11 24-25 12-7 10Z" stroke="none"/>
      </g>
      <g fill="#bd4224" stroke="#152d41" stroke-width="9">
        <path d="m148 243-85-15 26 41-32 35 96 10Z"/><path d="m512 243 85-15-26 41 32 35-96 10Z"/>
      </g>
      <use href="#titleletters" fill="#152e40" stroke="#152e40" stroke-width="27" y="11"/>
      <use href="#titleletters" fill="#152e40" stroke="#152e40" stroke-width="25"/>
      <use href="#titleletters" fill="#ae5e20" stroke="#faaa41" stroke-width="3.9" y="6"/>
      <use href="#titleletters" fill="url(#milk)" stroke="#fff4bf" stroke-width="1.8"/>
      <g clip-path="url(#letter-sheen)"><path class="sheen" fill="#fffef5" opacity="0" d="M-40 56H38L-42 213H-119Z M52 56H72L-8 213H-28Z"/></g>
      <use href="#strip" fill="url(#verm)" stroke-width="11" stroke="#182f3d"/>
      <path d="M155 239Q330 250 505 239M149 296Q332 311 514 296" stroke="#ffad52" stroke-width="3.8"/>
      <text x="334" y="289" text-anchor="middle" font-family="Barlow,Nunito" font-weight="700" fill="#fff6d6" letter-spacing="9" font-size="56">EXPRESS</text>
    </g>
    <g class="marquee-sparks" fill="#ffe87a" stroke="#163442" stroke-width="3.8">
      <use href="#spark" transform="translate(102 54) scale(.92)"/><use href="#spark" transform="translate(138 39) scale(.4)"/>
      <use href="#spark" transform="translate(580 51) scale(1.1)"/><use href="#spark" transform="translate(622 36) scale(.57)"/>
    </g>
  </svg></h1>`;
}

export function iris() {
  return `<div id="wipe" aria-hidden="true">
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">
      <defs>
        <mask id="iris-port" maskUnits="userSpaceOnUse" x="-1" y="-1" width="202" height="202">
          <rect x="-1" y="-1" width="202" height="202" fill="#fff"/>
          <circle cx="100" cy="100" r="145" class="aperture" fill="#000"/>
        </mask>
      </defs>
      <rect x="-1" y="-1" width="202" height="202" fill="#0c3040" mask="url(#iris-port)"/>
      <circle cx="100" cy="100" r="145" class="aperture" fill="none" stroke="#e1a143" stroke-width="9" vector-effect="non-scaling-stroke"/>
      <circle cx="100" cy="100" r="145" class="aperture" fill="none" stroke="#ffe499" stroke-width="4" vector-effect="non-scaling-stroke"/>
    </svg>
    <svg class="post-horn" viewBox="-122 -55 244 110" fill="#ffcd66" stroke="#fed37c">
      <g stroke-width="2.5">
        <path d="M-37 -9L-115 -20Q-111 -9-98 -7L-38 0Z M-39 6L-98 1Q-93 10-82 11L-37 14Z M-34 20L-77 19Q-74 28-58 28H-26Z"/>
        <path d="M37 -9L115 -20Q111 -9 98 -7L38 0Z M39 6L98 1Q93 10 82 11L37 14Z M34 20L77 19Q74 28 58 28H26Z"/>
        <circle r="42" fill="#123747"/><circle r="34" fill="#b1422e" stroke-width="5"/>
        <path fill="#ffe998" d="M0 -23L6 -8L23 -7L10 4L14 20L0 11L-14 20L-10 4L-23 -7L-6 -8Z"/>
      </g>
    </svg>
  </div>`;
}
