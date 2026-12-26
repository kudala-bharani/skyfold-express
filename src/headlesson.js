// A paper illustration of the first camera puzzle. This strip has no access
// to a camera, key, player state or recording. Its only input is a CSS class.
const dies = `
  <defs>
    <linearGradient id="hl-day" x2="0" y2="1">
      <stop stop-color="#53c5d7"/><stop offset=".31" stop-color="#adebdf"/>
      <stop offset=".51" stop-color="#fff3cc"/><stop offset=".73" stop-color="#bed3e5"/>
      <stop offset="1" stop-color="#84aec8"/>
    </linearGradient>
    <linearGradient id="hl-ivory" x2=".06" y2="1">
      <stop stop-color="#ffffed"/><stop offset=".47" stop-color="#ffedd2"/>
      <stop offset="1" stop-color="#c7d9eb"/>
    </linearGradient>
    <linearGradient id="hl-brass" x2=".15" y2="1">
      <stop stop-color="#fff3ac"/><stop offset=".30" stop-color="#ffcf55"/>
      <stop offset=".68" stop-color="#eba444"/><stop offset="1" stop-color="#b25c30"/>
    </linearGradient>
    <linearGradient id="hl-strip" x2="0" y2="1">
      <stop stop-color="#173d58"/><stop offset=".35" stop-color="#37849b"/>
      <stop offset=".58" stop-color="#23526a"/><stop offset="1" stop-color="#0b263c"/>
    </linearGradient>
    <linearGradient id="hl-tomato" x2=".4" y2=".98">
      <stop stop-color="#ff9b53"/><stop offset=".4" stop-color="#f95735"/>
      <stop offset="1" stop-color="#a72928"/>
    </linearGradient>
    <linearGradient id="hl-teal" x1=".15" x2=".85" y1="0" y2="1">
      <stop stop-color="#264e66"/><stop offset=".5" stop-color="#0c394c"/>
      <stop offset="1" stop-color="#0c2338"/>
    </linearGradient>
    <linearGradient id="hl-skin" x1=".1" x2=".65" y1="0" y2="1">
      <stop stop-color="#ffc780"/><stop offset=".6" stop-color="#e79058"/>
      <stop offset="1" stop-color="#bd5b40"/>
    </linearGradient>
    <linearGradient id="hl-hair" x1=".5" y1="0" x2=".7" y2=".8">
      <stop stop-color="#5f3943"/><stop offset=".32" stop-color="#432938"/>
      <stop offset="1" stop-color="#231f33"/>
    </linearGradient>
    <radialGradient id="hl-light">
      <stop stop-color="#fffff0"/><stop offset=".36" stop-color="#fff1a0" stop-opacity=".92"/>
      <stop offset="1" stop-color="#ffe991" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="hl-rim">
      <stop offset=".69" stop-color="#ffe9a0"/><stop offset=".79" stop-color="#ffc35a"/>
      <stop offset=".92" stop-color="#e49237"/><stop offset="1" stop-color="#8e4533"/>
    </radialGradient>
    <clipPath id="hl-frame"><circle cx="143" cy="151" r="111"/></clipPath>
    <g id="hl-cloud">
      <path d="M-107 36Q-103 9 -76 15Q-77 -11 -46 -13C-33 -62 19 -52 32 -26Q64 -28 67 2Q93 1 107 36Z" fill="url(#hl-ivory)"/>
      <path d="M-84 35Q-83 13 -55 20Q-53 3 -29 0Q-4 -28 18 -8Q45 -8 51 19Q76 13 86 35Z" fill="#fff5d6" opacity=".5"/>
      <path d="M-45 -12Q-33 -45 -3 -39" fill="none" stroke="#fffde8" stroke-width="4"/>
    </g>
    <g id="hl-spark">
      <path d="M0 -12Q1 -2 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -2 0 -12Z" fill="#ffee94" stroke="#fffdeb" stroke-width="2.5"/>
    </g>
    <g id="hl-pine" fill="#166353">
      <path d="M-3 -2V-37H4V-2Z" fill="#784233"/>
      <path d="M0 -79L-14 -51 -10 -52 -21 -31 -16 -32 -26 -12Q0 -5 26 -12L17 -32 21 -31 11 -51 15 -51Z" stroke="#144954" stroke-width="2"/>
      <path d="M0 -79L-14 -51 -10 -52 -21 -31 -16 -32 -26 -12L-7 -23 -12 -25 -2 -38 -8 -38 -2 -55 -5 -54Z" fill="#a2cf68"/>
      <path d="M0 -79L9 -52 3 -54 14 -35 6 -37 19 -12 26 -12 17 -32 21 -31 11 -51 15 -51Z" fill="#164957"/>
    </g>
    <g id="hl-bank">
      <path d="M58 9L306 -6V111L212 96 180 74 122 103 103 76 77 68Z" fill="#71444d"/>
      <path d="M59 10L161 11 143 46 102 76 77 68Z" fill="#b77855"/>
      <path d="M141 46L158 72 122 103 102 76Z" fill="#955643"/>
      <path d="M182 5L208 33 179 75 156 41Z" fill="#b7704c"/>
      <path d="M63 10L80 40 143 52 212 46 270 56 290 8 241 -14 150 -23Z" fill="#2b7764"/>
      <path d="M44 4L78 -13 137 -17Q185 -30 255 -16L313 -7V19L231 24 127 31 79 24Z" fill="#8dbc5c"/>
      <path d="M47 4L75 -13 137 -17 163 -24 173 -12 219 -20 244 -10 282 -12 321 1Z" fill="#cde177"/>
      <path d="M88 25L98 12 108 14 101 43 98 55 91 31 82 37Z M170 15L182 13 178 46 173 63 169 39 159 41Z M218 12L238 10 231 29 225 41Z" fill="#38795c"/>
      <path d="M0 3H77L55 35H0Z" fill="#154359"/>
      <path d="M3 8L20 27 39 8 50 24 65 8M0 32H55" stroke="#499880" stroke-width="5" fill="none"/>
      <path d="M0 26H58" stroke="#c07a42" stroke-width="3" fill="none"/>
      <circle cx="7" cy="25" r="3.5" fill="#ffe188"/><circle cx="43" cy="25" r="3.5" fill="#ffe188"/>
      <path d="M0 -2H319V11H0" fill="#945131"/>
      <path d="M0 4H319" stroke="#eaa459" stroke-width="8.5" stroke-dasharray="13 4" stroke-linecap="butt"/>
      <path d="M0 -2H319" stroke="#163446" stroke-width="8" stroke-linecap="butt"/>
      <path d="M0 -4H319" stroke="#fff2c7" stroke-width="3" stroke-linecap="butt"/>
      <path d="M58 16h0m26 1h0m15 4h0m44 -3h0m46 -2h0m-71 -1h0m117 4h0" fill="none" stroke="#ffe67b" stroke-width="8"/>
      <path d="M69 18h0m39 -1h0m-14 10h0m32 -4h0m33 -5h0m33 8h0m21 -10h0" fill="none" stroke="#ee6342" stroke-width="7"/>
    </g>
    <g id="hl-arc" fill="none">
      <path d="M0 -27A27 27 0 1 0 0 27" stroke="#14394c" stroke-width="19"/>
      <path d="M0 -27A27 27 0 1 0 0 27" stroke="#fff6c5" stroke-width="12"/>
      <path d="M0 -27A27 27 0 1 0 0 27" stroke="#ffae2b" stroke-width="7.2"/>
      <path d="M-27 -8L-35 0 -27 8 -19 0Z" fill="#fffee6" stroke="#18364a" stroke-width="3"/>
    </g>
    <g id="hl-tire">
      <circle r="17" fill="#112333"/>
      <circle r="14.6" fill="#7e2a30" stroke="#ffcc72" stroke-width="2"/>
      <path d="M0 -12V12M-12 0H12M-8 -9L8 9M-8 9L8 -9" stroke="#e85a34" stroke-width="3"/>
      <circle r="6" fill="#f6a447" stroke="#392332" stroke-width="2.5"/>
      <circle r="2.8" fill="#fff5b5"/>
    </g>
  </defs>`;

const valley = `
  <rect width="780" height="312" fill="url(#hl-day)"/>
  <circle cx="598" cy="79" r="139" fill="url(#hl-light)" opacity=".82"/>
  <circle cx="598" cy="79" r="37" fill="#fffedb"/>
  <path d="M186 127L237 70 274 92 314 67 361 116 430 93 466 110 552 77 602 114 652 91 673 99 725 49 783 95V232H186" fill="#8ac6cc"/>
  <path d="M313 68L309 127 272 92M552 77L526 131 470 109M725 49L701 136 793 95" fill="#69a3bb" opacity=".63"/>
  <path d="M283 89L314 67 337 89 310 82 305 90 302 85ZM511 93L552 77 579 98 553 87 540 93 537 88ZM683 88L725 49 762 79 729 69 714 81 711 74Z" fill="#fff9da"/>
  <g class="hl-cloudbank">
    <use href="#hl-cloud" transform="translate(248 112) scale(1.33)"/>
    <use href="#hl-cloud" transform="translate(425 142) scale(1.31)"/>
    <use href="#hl-cloud" transform="translate(600 126) scale(.91)"/>
    <use href="#hl-cloud" transform="translate(773 110) scale(1.49)"/>
  </g>
  <path d="M154 135Q330 115 471 167Q530 199 606 136Q721 86 791 111L802 300H176" fill="#9bbcd6"/>
  <use href="#hl-cloud" transform="translate(330 191) scale(1.73)"/>
  <use href="#hl-cloud" transform="translate(497 196) scale(1.19)"/>
  <use href="#hl-cloud" transform="translate(689 152) scale(1.9)"/>
  <use href="#hl-cloud" transform="translate(558 272) scale(1.83)"/>
  <path d="M233 297Q351 185 435 265Q555 325 698 177Q794 162 798 184V322H212Z" fill="#91afd0" opacity=".64"/>
  <use href="#hl-cloud" transform="translate(399 314) scale(1.32)"/>
  <use href="#hl-cloud" transform="translate(658 309) scale(1.24)"/>
  <g fill="none" stroke="#357084" stroke-width="3.1">
    <path d="M351 51Q360 46 366 55Q369 45 380 45M389 66Q397 61 401 69Q405 61 412 62"/>
  </g>
  <g transform="translate(470 48)">
    <g class="hl-balloon">
      <path d="M-8 11L-4 29H4L8 11" fill="none" stroke="#613b33" stroke-width="1.8"/>
      <path d="M-6 27H6L5 34H-5Z" fill="#9a4229" stroke="#5c3738" stroke-width="1.6"/>
      <path d="M-8 16C-55 -40 55 -40 8 16Z" fill="#fff4dc" stroke="#bd5139" stroke-width="1.6"/>
      <path d="M-7 15C-42 -26 -11 -24 0 -26Q-17 -21 -4 15ZM7 15C42 -26 11 -24 0 -26Q17 -21 4 15ZM-2 15Q-9 -17 0 -26Q9 -17 2 15Z" fill="#ed5839"/>
      <path d="M-8 15H8" stroke="#f1be56" stroke-width="4"/>
      <path d="M-17 -9Q-17 -17 -10 -20" stroke="#fffdeb" stroke-width="2.5" fill="none"/>
    </g>
  </g>`;

const landing = `
  <g transform="translate(594 211)">
    <use href="#hl-pine" transform="translate(76 -6) scale(.79)"/>
    <use href="#hl-pine" transform="translate(106 -6) scale(1.09)"/>
    <use href="#hl-pine" transform="translate(132 -7) scale(.69)"/>
    <use href="#hl-pine" transform="translate(241 -3) scale(1.07)"/>
    <g transform="translate(185 -91)">
      <path d="M-21 -7H20L33 74H-35Z" fill="#f4b667" stroke="#793530" stroke-width="3"/>
      <path d="M-21 -6H8L16 73H-32Z" fill="#fff2bf"/>
      <path d="M-24 -3H23V5H-24ZM-30 47H29V54H-30Z" fill="#d74e2e"/>
      <path d="M-23 -7Q-22 -19 0 -36Q21 -19 24 -7Z" fill="url(#hl-tomato)" stroke="#90362c" stroke-width="3"/>
      <path d="M-16 31V21A6 6 0 0 1 -4 21V31ZM5 31V21A6 6 0 0 1 17 21V31Z" fill="#246274" stroke="#853b2a" stroke-width="2.8"/>
      <path d="M-36 48H35M-35 43V36H33V43M-20 36V48M-7 36V48M7 36V48M20 36V48" stroke="#723530" stroke-width="3.8" fill="none"/>
      <path d="M-22 -7H22" stroke="#fbd07b" stroke-width="5"/>
      <g class="hl-mill">
        <path d="M0 0V-58H13V-21H0M0 0H58V13H21V0M0 0V58H-13V21H0M0 0H-58V-13H-21V0" fill="#fff0c7" stroke="#512b31" stroke-width="3"/>
        <path d="M2 -53H11M2 -44H11M53 2V11M44 2V11M-2 53H-11M-2 44H-11M-53 -2V-11M-44 -2V-11" stroke="#e95735" stroke-width="5" stroke-linecap="butt"/>
      </g>
      <circle r="10" fill="#ad3226" stroke="#712932" stroke-width="3"/>
      <circle r="5.5" fill="url(#hl-brass)"/>
    </g>
    <use href="#hl-bank"/>
  </g>`;

const cab = `
  <g transform="translate(30 -58)">
    <path d="M-17 -3Q-26 -24 -8 -17L7 -17Q26 -25 17 -3Z" fill="#ac3221" stroke="#ffe1a8" stroke-width="3"/>
    <ellipse rx="18" ry="14.5" fill="#f47a31"/>
    <path d="M-18 0Q-4 -1 0 -8Q3 0 18 0C20 20 -20 20 -18 0" fill="#fff5da"/>
    <path d="M-17 1Q-10 -12 0 -4Q9 -12 17 1L11 12 2 4 -10 10Z" fill="#823630"/>
    <ellipse cy="6" rx="10" ry="6" fill="#fff6df"/>
    <circle cx="-7.7" cy="-.9" r="3.5" fill="#171724"/><circle cx="8.2" cy="-.9" r="3.5" fill="#171724"/>
    <circle cx="-8.6" cy="-1.9" r="1.15" fill="white"/><circle cx="7.6" cy="-1.9" r="1.15" fill="white"/>
    <path d="M-3.6 4Q0 0 3.6 4L0 7Z" fill="#231828"/>
    <path d="M-4 8Q0 12 4 8" stroke="#421a2b" stroke-width="1.8" fill="none"/>
    <path d="M-13 -12Q-18 -24 -1 -24Q16 -24 13 -13Z" fill="#225474" stroke="#14273e" stroke-width="2.4"/>
    <path d="M-13 -12H13" stroke="#ffcb6b" stroke-width="3"/>
    <use href="#hl-spark" transform="translate(0 -18) scale(.41)"/>
    <circle cx="-14" cy="15" r="5" fill="#81392a"/><circle cx="14" cy="15" r="5" fill="#81392a"/>
  </g>`;

const train = `
  <g transform="translate(266 205)">
    <g class="hl-engine">
      <g transform="translate(108 -101)" fill="#fff9e9">
        <circle class="hl-puff-a" r="10"/><circle class="hl-puff-b" r="12"/>
        <circle class="hl-puff-c" r="11"/>
      </g>
      <path d="M-4 -35H142L155 -5H145L133 -18H-3Z" fill="#aa2f2e" stroke="#2a2937" stroke-width="3"/>
      <path d="M139 -28L147 -8M134 -28L139 -16M-6 -31H139" fill="none" stroke="#ff9251" stroke-width="3.5"/>
      <g transform="translate(15 -17)"><use class="hl-wheel" href="#hl-tire"/></g>
      <g transform="translate(50 -17)"><use class="hl-wheel" href="#hl-tire"/></g>
      <g transform="translate(85 -17)"><use class="hl-wheel" href="#hl-tire"/></g>
      <g transform="translate(120 -17)"><use class="hl-wheel" href="#hl-tire"/></g>
      <g transform="translate(15 -17)">
        <g class="hl-wheel"><g transform="translate(0 7)">
          <g class="hl-rod">
            <path d="M0 0H105" stroke="#3a2532" stroke-width="8"/>
            <path d="M0 0H105" stroke="#ffb858" stroke-width="4.5"/>
            <path d="M0 0h0M35 0h0M70 0h0M105 0h0" stroke="#fff3ac" stroke-width="7"/>
          </g>
        </g></g>
      </g>
      <g class="hl-boiler">
        <path d="M67 -73V-86Q78 -98 88 -86V-73Z" fill="url(#hl-tomato)" stroke="#87352c" stroke-width="3"/>
        <path d="M68 -84H87" stroke="#fbd17a" stroke-width="4"/>
        <path d="M99 -69V-85L91 -102H125L117 -85V-69Z" fill="url(#hl-strip)" stroke="#172539" stroke-width="3.5"/>
        <path d="M91 -102H125" stroke="#9d4a2d" stroke-width="9"/>
        <path d="M91 -103H125M101 -85H115" stroke="#ffcf6e" stroke-width="5"/>
        <rect x="45" y="-73" width="85" height="36" rx="9" fill="url(#hl-strip)" stroke="#17273a" stroke-width="3.5"/>
        <path d="M62 -71V-39M88 -71V-39M111 -71V-39" stroke="#ffcb67" stroke-width="3"/>
        <path d="M53 -65H114" stroke="#bff2e6" stroke-width="3" opacity=".78"/>
        <path d="M53 -45H115V-52" fill="none" stroke="#df773b" stroke-width="4"/>
        <rect x="120" y="-73" width="13" height="36" rx="5" fill="#17263b" stroke="#ffc971" stroke-width="3"/>
        <circle cx="131" cy="-77" r="9.5" fill="#c05030" stroke="#7c3325" stroke-width="3"/>
        <circle cx="136" cy="-77" r="6.3" fill="#fff9ad"/>
        <circle class="hl-lamp" cx="137" cy="-77" r="19" fill="url(#hl-light)"/>
        <rect width="51" height="53" x="3" y="-89" rx="4" fill="url(#hl-tomato)" stroke="#73282c" stroke-width="3.5"/>
        <rect x="8" y="-83" width="42" height="40" rx="8" fill="#2c2739" stroke="#fff094" stroke-width="3"/>
        <path d="M-3 -87Q-2 -98 18 -99H41Q56 -98 59 -87Z" fill="url(#hl-tomato)" stroke="#7b2928" stroke-width="3"/>
        <path d="M-3 -87H59M-5 -35H142" stroke="#ffcf71" stroke-width="5"/>
        <path d="M-4 -32H142" stroke="#391e2f" stroke-width="3"/>
        ${cab}
      </g>
    </g>
  </g>`;

const face = `
  <g transform="translate(143 155)" stroke="#482737" stroke-width="3.6">
    <g class="hl-body">
      <path d="M-95 145Q-94 88 -53 75L-28 63H28L53 75Q94 88 95 145Z" fill="url(#hl-strip)"/>
      <path d="M-85 108Q-79 78 -34 72L-23 89Q-62 92 -85 108Z" fill="#64c3b4" stroke="none"/>
      <path d="M-50 75L-29 59H29L50 75L0 117Z" fill="#ffdb92"/>
      <path d="M-29 42V68Q-23 98 0 93Q23 98 29 68V42" fill="url(#hl-skin)"/>
      <path d="M-27 61Q-3 78 27 60V73Q5 90 -25 78Z" fill="#9a483c" stroke="none"/>
      <path d="M-34 60Q-12 84 27 87L44 75Q-12 74 -28 53Z" fill="#ffd779"/>
      <path d="M-40 58Q-19 82 28 86Q15 107 -26 92Q-45 84 -40 58Z" fill="url(#hl-tomato)"/>
      <path d="M-35 72Q-17 90 18 91" fill="none" stroke="#ffbe68"/>
      <path d="M37 74Q57 71 69 88L50 90 47 101 27 85Z" fill="#d8432b"/>
      <path d="M19 78Q27 70 39 76L41 89Q30 97 20 87Z" fill="#ff8151"/>
    </g>
    <g class="hl-face">
      <path d="M-61 7Q-83 3 -77 -30Q-82 -49 -62 -61Q-59 -85 -37 -82Q-22 -99 3 -87Q26 -96 42 -81Q66 -84 71 -60Q86 -50 80 -31Q87 -4 64 12L52 32H-51Z" fill="url(#hl-hair)"/>
      <path d="M-59 -54Q-73 -49 -71 -32M-42 -70Q-32 -85 -17 -79M16 -80Q36 -84 43 -67" fill="none" stroke="#a5634e" stroke-width="5"/>
      <path d="M-55 0Q-70 -14 -74 -1Q-80 20 -55 23ZM55 0Q70 -14 74 -1Q80 20 55 23Z" fill="url(#hl-skin)"/>
      <path d="M-68 5Q-62 4 -60 14M68 5Q62 4 60 14" stroke="#ad523b" stroke-width="4.5" fill="none"/>
      <path d="M-60 -33C-48 -70 47 -74 59 -35L58 -4C64 33 38 61 8 65Q0 67 -8 65C-38 61 -64 33 -58 -4Z" fill="url(#hl-skin)"/>
      <path d="M-55 -14Q-60 27 -39 41Q-49 23 -49 9L-49 -25Z" fill="#ffd68e" stroke="none"/>
      <path d="M53 -21Q55 13 48 26Q36 55 -10 61Q23 65 40 46Q60 26 55 -6Z" fill="#a34239" opacity=".45" stroke="none"/>
      <path d="M-26 -67Q-8 -77 19 -72C45 -72 75 -65 69 -38Q63 -28 58 -13Q46 -25 31 -47C20 -39 1 -28 -18 -30L-13 -40Q-36 -22 -52 -28L-59 -11Q-72 -28 -63 -51Q-51 -68 -26 -67Z" fill="url(#hl-hair)" stroke="#2c1f31"/>
      <path d="M-47 -41Q-22 -43 4 -65M0 -45Q23 -53 25 -64" stroke="#754240" stroke-width="6" fill="none"/>
      <path d="M-38 -46Q-20 -51 -12 -59M9 -52Q20 -57 20 -59" stroke="#b2674d" stroke-width="3" fill="none"/>
      <g class="hl-brows" fill="none" stroke="#432633" stroke-width="6">
        <path d="M-42 -13Q-32 -22 -19 -16M42 -13Q32 -22 19 -16"/>
      </g>
      <ellipse cx="-39" cy="24" rx="12.5" ry="7.2" fill="#de5644" opacity=".74" stroke="none"/>
      <ellipse cx="39" cy="24" rx="12.5" ry="7.2" fill="#de5644" opacity=".74" stroke="none"/>
      <path d="M-42 20h0m6 -1h0M42 20h0m-6 -1h0" stroke="#ffd288" stroke-width="4"/>
      <g transform="translate(0 4)">
        <g class="hl-eye-open">
          <ellipse cx="-28" rx="10.7" ry="13" fill="#251e31" stroke="#472632" stroke-width="2"/>
          <ellipse cx="28" rx="10.7" ry="13" fill="#251e31" stroke="#472632" stroke-width="2"/>
          <path d="M-34 5Q-28 14 -22 5M22 5Q28 14 34 5" stroke="#ad5945" stroke-width="3.8" fill="none"/>
          <path d="M-31 -4h0M25 -4h0" stroke="#fffeee" stroke-width="7.1"/>
          <path d="M-24 2h0M32 2h0" stroke="#e7f6ef" stroke-width="3"/>
        </g>
        <path class="hl-eye-shut" d="M-40 1Q-28 12 -16 1M16 1Q28 12 40 1" fill="none" stroke="#281e34" stroke-width="6.7"/>
      </g>
      <path d="M-2 5L-6 17Q-2 21 4 18" stroke="#a34c39" stroke-width="3.8" fill="none"/>
      <path d="M-15 32Q0 39 15 32Q1 55 -15 32Z" fill="#772b30" stroke-width="3.6"/>
      <path d="M-10 34Q-1 37 10 34Q2 43 -10 34Z" fill="#fff7d1" stroke="none"/>
      <path d="M-3 50H3" stroke="#ec9769" stroke-width="3"/>
      <path d="M-64 20h0M64 20h0" stroke="#fff092" stroke-width="7.8"/>
    </g>
  </g>`;

const medallion = `
  <path d="M0 0H232Q251 66 251 151T232 312H0Z" fill="url(#hl-teal)"/>
  <path d="M230 0Q249 66 249 151T230 312" stroke="#f7c968" stroke-width="3" fill="none"/>
  <path d="M0 0H118L53 73 0 101ZM0 301L87 255 120 312H0Z" fill="#3b877c" opacity=".24"/>
  <circle cx="143" cy="155" r="124" fill="#122839"/>
  <circle cx="143" cy="151" r="123" fill="url(#hl-brass)" stroke="#182b3b" stroke-width="5"/>
  <circle cx="143" cy="151" r="117" fill="#16374a" stroke="#fff0ac" stroke-width="3"/>
  <g clip-path="url(#hl-frame)">
    <circle cx="143" cy="151" r="111" fill="url(#hl-rim)"/>
    <path d="M23 41L158 199 57 28M89 12L170 201 129 0M193 6L141 179 236 15M279 77L144 173 261 26M273 174L123 180 269 124M20 100L142 192 10 143" opacity=".33" fill="#fff9c9"/>
    <path d="M143 36V88M143 199V264" stroke="#b86732" stroke-width="2.9" stroke-dasharray="4 8"/>
    ${face}
    <use href="#hl-spark" transform="translate(226 205) scale(.79)"/>
    <use href="#hl-spark" transform="translate(217 220) scale(.31)"/>
    <use href="#hl-spark" transform="translate(52 111) scale(.52)"/>
  </g>
  <circle cx="143" cy="151" r="110.6" fill="none" stroke="#fff0ae" stroke-width="2.6"/>
  <path d="M30 110Q46 61 98 40" fill="none" stroke="#fffeed" stroke-width="4"/>
  <path d="M21 151h0M265 151h0M143 30h0" stroke="#142e39" stroke-width="11"/>
  <path d="M21 151h0M265 151h0M143 30h0" stroke="#ffda73" stroke-width="6.8"/>
  <g transform="translate(143 259)">
    <rect x="-68" y="-23" width="136" height="50" rx="25" fill="#11283b" stroke="#172e40" stroke-width="5"/>
    <rect x="-67" y="-26" width="134" height="50" rx="25" fill="url(#hl-teal)" stroke="#ffcd66" stroke-width="4"/>
    <g class="hl-arrow">
      <path d="M13 -1H-29M-16 -13L-30 -1 -16 11" fill="none" stroke="#ffda72" stroke-width="8"/>
      <path d="M28 -1h0M40 -1h0" stroke="#fff3ba" stroke-width="6"/>
    </g>
    <g class="hl-gesture">
      <g class="hl-blink-symbol">
        <g class="hl-eye-open">
          <path d="M-29 -1Q0 -30 29 -1Q0 28 -29 -1Z" fill="#fff6cb" stroke="#fff6cb" stroke-width="4"/>
          <circle cy="-1" r="12.4" fill="#1b5464"/><circle cy="-1" r="7.4" fill="#15263a"/><circle cx="-3" cy="-5.8" r="3.4" fill="#fff"/>
        </g>
        <path class="hl-eye-shut" d="M-28 -6Q0 15 28 -6M-17 2L-21 9M0 5V13M17 2L21 9" fill="none" stroke="#fff6cb" stroke-width="5"/>
      </g>
      <g class="hl-timer" fill="none" stroke="#ffdf87" stroke-width="4.5">
        <circle cy="-1" r="15.4"/><path d="M0 -10V-1L8 4"/>
      </g>
    </g>
    <g class="hl-yes">
      <path d="M-16 -2L-6 8 14 -12" fill="none" stroke="#91ffcd" stroke-width="7.8"/>
      <use href="#hl-spark" transform="translate(-37 -4) scale(.61)"/>
      <use href="#hl-spark" transform="translate(37 -4) scale(.61)"/>
    </g>
  </g>`;

const signal = `
  <g transform="translate(524 157)">
    <g class="hl-dashes" fill="none" stroke-dasharray="3 11">
      <path d="M-72 0H72" stroke="#735139" stroke-width="6"/>
      <path d="M-72 0H72" stroke="#fff0a9" stroke-width="3.5"/>
    </g>
    <g class="hl-halves">
      <g class="hl-west"><use href="#hl-arc" x="-70"/></g>
      <g class="hl-east"><use href="#hl-arc" transform="translate(70) scale(-1 1)"/></g>
    </g>
    <g class="hl-ring">
      <circle r="53" fill="url(#hl-light)"/>
      <circle class="hl-pulse" r="40" fill="none" stroke="#fff9be" stroke-width="4"/>
      <circle r="35.5" fill="#0d3044"/><circle r="31.9" fill="#fff5bf"/>
      <circle r="29" fill="#12b48d"/><circle r="23" fill="#005c53" stroke="#9cf7c2" stroke-width="3"/>
      <path d="M-28 -7L-35 0 -28 7 -21 0ZM28 -7L35 0 28 7 21 0Z" fill="#fffef1" stroke="#18364a" stroke-width="2.8"/>
      <path d="M-12 -1L-3 9 13 -10" fill="none" stroke="#f5ffdc" stroke-width="7.2"/>
      <g class="hl-timer" transform="rotate(-90)">
        <circle r="42" fill="none" stroke="#0e3c43" stroke-width="8"/>
        <circle class="hl-fill" r="42" pathLength="1" fill="none" stroke="#fff083" stroke-width="6"/>
      </g>
    </g>
    <g class="hl-stars">
      <use href="#hl-spark" transform="translate(0 -59) scale(.88)"/>
      <use href="#hl-spark" transform="translate(42 -40) scale(.66)"/>
      <use href="#hl-spark" transform="translate(-42 -40) scale(.66)"/>
      <use href="#hl-spark" transform="translate(58 5) scale(.42)"/>
      <use href="#hl-spark" transform="translate(-58 5) scale(.42)"/>
      <path d="M-21 -54L-25 -66M21 -54L25 -66M52 -19L67 -24M-52 -19L-67 -24" stroke="#ffe674" stroke-width="4"/>
    </g>
  </g>`;

// Roll a single cloud across the reset. The player's face remains in view.
const curtain = `
  <g class="hl-curtain">
    <path d="M235 50Q229 13 321 12Q380 -56 460 8Q498 -14 526 -8Q603 -84 673 -8Q742 -10 793 24V470H221Z" fill="url(#hl-ivory)"/>
    <use href="#hl-cloud" transform="translate(376 61) scale(1.77)"/>
    <use href="#hl-cloud" transform="translate(606 54) scale(1.78)"/>
    <use href="#hl-cloud" transform="translate(735 122) scale(1.92)"/>
    <use href="#hl-cloud" transform="translate(444 184) scale(2.34)"/>
    <use href="#hl-cloud" transform="translate(707 269) scale(3)"/>
  </g>`;

export const headLessonHTML = `
  <div class="head-lesson" aria-hidden="true">
    <svg xmlns="http://www.w3.org/2000/svg" focusable="false" viewBox="0 0 780 312" stroke-linejoin="round" stroke-linecap="round">
      ${dies}
      ${valley}
      <g class="hl-west">
        <use href="#hl-pine" transform="translate(239 206) scale(1.28)"/>
        <use href="#hl-pine" transform="translate(278 206) scale(.94)"/>
        <use href="#hl-bank" transform="translate(454 211) scale(-1 1)"/>
      </g>
      <g class="hl-east">${landing}</g>
      <g class="hl-west">${train}</g>
      ${signal}
      ${curtain}
      ${medallion}
      <rect x="4" y="4" width="772" height="304" rx="24" fill="none" stroke="#143547" stroke-width="8"/>
      <rect x="9" y="9" width="762" height="294" rx="20" fill="none" stroke="#ffd377" stroke-width="3"/>
    </svg>
  </div>`;
