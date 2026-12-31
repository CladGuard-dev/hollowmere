/**
 * The Forge War's own pictures: the iron Forge Mark with its anvil, the two yard cloaks on Ulla's stall,
 * and the hammer-and-anvil seal on the race page. Each is a self-contained SVG image.
 */
const url = (box, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">${body}</svg>`)}`;
const grad = (id, stops, attrs = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${attrs}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const anvil = (fill, edge) => `<path d="M10 20H36C36 20 39 17 44 18C42 24 37 27 31 27V32C31 34 34 35 36 36V40H14V36C16 35 19 34 19 32V27C13 27 10 24 10 20Z" fill="${fill}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>`;

export const MARK = url(48, `<defs>${grad('a', [[0, '#c9ccd0'], [0.45, '#6a6e74'], [1, '#222428']], 'x1=".2" y1="0" x2=".8" y2="1"')}</defs>
<circle cx="24" cy="24" r="22.5" fill="url(#a)" stroke="#0c0a08" stroke-width="2"/>
<circle cx="24" cy="24" r="18" fill="#2a1a10" stroke="#e08a3a" stroke-width="1.2"/>
<g transform="translate(5.5 4) scale(.7)">${anvil('#f0a050', '#3a1400')}</g>`);

const cloak = (dark, mid, clasp) => url(48, `<defs>${grad('c', [[0, mid], [1, dark]])}</defs>
<path d="M17 8C19 4 29 4 31 8L35 14C38 24 40 34 43 42L36 39L32 44L24 40L16 44L12 39L5 42C8 34 10 24 13 14Z" fill="url(#c)" stroke="#0a0604" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M17 9C20 16 28 16 31 9C28 7 20 7 17 9Z" fill="#0c0806"/>
<path d="M19 17L16 39M29 17L32 39M24 18V38" stroke="#000" stroke-opacity=".4" stroke-width="1.6" fill="none"/>
<g transform="translate(13 17) scale(.46)">${anvil(clasp, '#0a0604')}</g>`);

export const SHOP_ART = {
  cinder_mantle: cloak('#2e0c04', '#8a2814', '#f08a30'),
  crow_mantle: cloak('#0c161e', '#2c4a60', '#b8ccd8'),
};

/** A struck anvil pressed into dark wax. */
export const SEAL = url(96, `<defs>${grad('w', [[0, '#a8301c'], [1, '#4a0c06']], 'x1="0" y1="0" x2="1" y2="1"')}</defs>
<path d="M48 4C58 3 62 11 72 13S88 24 87 34S94 50 89 58S86 77 76 80S60 93 49 91S28 92 21 83S4 70 8 60S2 42 9 34S14 15 26 14S38 5 48 4Z" fill="url(#w)" stroke="#2a0602" stroke-width="2"/>
<circle cx="48" cy="48" r="31" fill="#5a120a" stroke="#d0603a" stroke-width="1.6"/>
<g transform="translate(20 26)">${anvil('#e8b878', '#2a0a02')}</g>
<g transform="rotate(-38 48 36)"><rect x="46" y="30" width="5" height="30" rx="2" fill="#c89858" stroke="#2a0a02"/><rect x="37" y="22" width="23" height="11" rx="2" fill="#e8c898" stroke="#2a0a02" stroke-width="1.4"/></g>
<path d="M30 24L25 19M36 20L34 13M66 24L71 19" stroke="#ffc870" stroke-width="2" stroke-linecap="round"/>`);
