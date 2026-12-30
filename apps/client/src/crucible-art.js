/**
 * The Crucible's own pictures: the bronze Mark with its flaming chalice, one for each thing on Cael's
 * stall, and the scroll-and-sword seal on the match page. Each is a self-contained SVG image.
 */
const url = (box, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">${body}</svg>`)}`;
const grad = (id, stops, attrs = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${attrs}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const flame = (x, y, s, outer, inner) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-14C2-8 9-6 8 2C8 8 4 11 0 11S-8 8-8 2C-8-2-6-4-4-6C-4-3-3-2-1-1C-4-7 0-10 0-14Z" fill="${outer}"/><path d="M0-4C1 0 5 1 4 5C4 8 2 10 0 10S-4 8-4 5C-4 2-1 1 0-4Z" fill="${inner}"/></g>`;

export const MARK = url(48, `<defs>${grad('a', [[0, '#f4c58c'], [0.45, '#b06a2c'], [1, '#4c2408']], 'x1=".2" y1="0" x2=".8" y2="1"')}${grad('b', [[0, '#8a4a1c'], [1, '#c98a48']])}</defs>
<circle cx="24" cy="24" r="22.5" fill="url(#a)" stroke="#1c0c02" stroke-width="2"/>
<circle cx="24" cy="24" r="17.5" fill="url(#b)" stroke="#e9b77c" stroke-width="1"/>
<circle cx="24" cy="24" r="19.8" fill="none" stroke="#3a1a04" stroke-width="1.6" stroke-dasharray="1.6 3"/>
${flame(24, 19, 0.72, '#ffd27a', '#fff3cf')}
<path d="M14 26H34C33 32 29 34 26 34.6V38L30 40.5H18L22 38V34.6C19 34 15 32 14 26Z" fill="#2a1202" stroke="#f0c088" stroke-width="1.1" stroke-linejoin="round"/>`);

const cloak = (dark, mid, clasp) => url(48, `<defs>${grad('c', [[0, mid], [1, dark]])}</defs>
<path d="M17 8C19 4 29 4 31 8L35 14C38 24 40 34 43 42L36 39L32 44L24 40L16 44L12 39L5 42C8 34 10 24 13 14Z" fill="url(#c)" stroke="#0a0604" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M17 9C20 16 28 16 31 9C28 7 20 7 17 9Z" fill="#0c0806"/>
<path d="M19 17L16 39M29 17L32 39M24 18V38" stroke="#000" stroke-opacity=".4" stroke-width="1.6" fill="none"/>
<circle cx="17" cy="12" r="2.4" fill="${clasp}"/><circle cx="31" cy="12" r="2.4" fill="${clasp}"/><path d="M17 12Q24 17 31 12" stroke="${clasp}" stroke-width="1.3" fill="none"/>`);

const lantern = (outer, inner, halo) => url(48, `<circle cx="24" cy="27" r="19" fill="${halo}" opacity=".28"/>
<path d="M17 10C17 2 31 2 31 10" fill="none" stroke="#8a7458" stroke-width="2.4"/>
<path d="M14 14H34L30 9H18Z" fill="#4a3a28" stroke="#0a0604" stroke-width="1.2"/>
<path d="M15 14H33L35 37H13Z" fill="#140c08" stroke="#8a7458" stroke-width="2"/>
${flame(24, 27, 0.82, outer, inner)}
<path d="M19 14L18 37M29 14L30 37" stroke="#8a7458" stroke-width="1.6"/>
<path d="M11 37H37L34 43H14Z" fill="#4a3a28" stroke="#0a0604" stroke-width="1.2"/>`);

const salute = url(48, `<path d="M4 40Q14 34 24 40T44 40" fill="none" stroke="#5a7a8a" stroke-width="2.4"/>
<path d="M9 30H39C36 37 31 39 24 39S12 37 9 30Z" fill="#3a2a1c" stroke="#0a0604" stroke-width="1.4"/>
<circle cx="21" cy="12" r="5.4" fill="#c99a6a" stroke="#0a0604" stroke-width="1.2"/>
<path d="M14 30C14 22 17 18 21 18S28 22 28 30Z" fill="#5a4a38" stroke="#0a0604" stroke-width="1.4"/>
<path d="M26 22L34 15L28 9" fill="none" stroke="#c99a6a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);

const ash = url(48, `<path d="M6 38C10 30 15 30 18 33L27 24C29 22 33 24 31 27L24 36C20 41 12 43 6 38Z" fill="#c99a6a" stroke="#0a0604" stroke-width="1.5" stroke-linejoin="round"/>
${[[30, 17, 3], [36, 12, 2.4], [40, 21, 2], [33, 8, 1.6], [42, 8, 1.4], [26, 12, 1.8], [37, 29, 1.6], [43, 15, 1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b9b2aa"/>`).join('')}
<circle cx="35" cy="18" r="1.6" fill="#ff8a2a"/><circle cx="29" cy="7" r="1.1" fill="#ff8a2a"/>`);

const repair = url(48, `<defs>${grad('r', [[0, '#cfd3d8'], [1, '#575c64']])}</defs>
<path d="M14 3H34L45 14V34L34 45H14L3 34V14Z" fill="#3a2a18" stroke="#b08a52" stroke-width="2.4" stroke-linejoin="round"/>
<g transform="rotate(45 24 24)"><rect x="21.6" y="17" width="4.8" height="24" rx="2" fill="#8a5a30" stroke="#0a0604"/><path d="M13 9H31L35 13V19H13Z" fill="url(#r)" stroke="#0a0604" stroke-width="1.2" stroke-linejoin="round"/></g>`);

export const SHOP_ART = {
  ashen_cloak: cloak('#2c2a28', '#77726c', '#d8d0c4'),
  gloom_cloak: cloak('#180822', '#5c2a7c', '#c07aff'),
  ember_cloak: cloak('#3a0e06', '#a8381a', '#ffb454'),
  ashflame_lantern: lantern('#c9d2c4', '#ffffff', '#dfe8d8'),
  gloomfire_lantern: lantern('#9a3ce0', '#e8c4ff', '#b060ff'),
  ferry_salute: salute,
  ash_scatter: ash,
  repair_token: repair,
};

/** A rolled page with a sword laid through it. */
export const SEAL = url(96, `<defs>${grad('p', [[0, '#efe0b8'], [1, '#c2a470']])}${grad('s', [[0, '#eef1f4'], [1, '#6b727c']], 'x1="0" y1="0" x2="1" y2="0"')}</defs>
<path d="M22 24H74V72H22Z" fill="url(#p)" stroke="#3a2410" stroke-width="2"/>
<rect x="16" y="16" width="64" height="12" rx="6" fill="#b8975e" stroke="#3a2410" stroke-width="2"/><rect x="16" y="68" width="64" height="12" rx="6" fill="#b8975e" stroke="#3a2410" stroke-width="2"/>
<path d="M30 37H66M30 45H66M30 53H58M30 61H62" stroke="#6a4a24" stroke-width="2" stroke-linecap="round"/>
<g transform="rotate(42 48 48)"><path d="M48 2L53 12V62H43V12Z" fill="url(#s)" stroke="#1a140c" stroke-width="1.8" stroke-linejoin="round"/><path d="M48 8V60" stroke="#5a616b" stroke-width="1.4"/>
<path d="M32 62H64L61 68H35Z" fill="#8a6a2c" stroke="#1a140c" stroke-width="1.8" stroke-linejoin="round"/><rect x="44.5" y="68" width="7" height="17" fill="#4a2a14" stroke="#1a140c" stroke-width="1.6"/><circle cx="48" cy="89" r="5" fill="#8a6a2c" stroke="#1a140c" stroke-width="1.8"/></g>`);
