// The Spells tab's own icons, drawn here as SVG: one shape per spell, so each is told apart at a glance.
// Attack spells take the colour of the staff's element; the Wyrd book has its own colours.
const INK = '#140d07';
const svg = (body) => `<svg viewBox="0 0 32 32" aria-hidden="true" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const ELEMENT_COLOURS = {
  fire: ['#e8622c', '#ffd27a'], water: ['#3f8fd0', '#bfe6ff'], air: ['#a9bccb', '#f2f8ff'], earth: ['#8f9a45', '#dbe39a'], none: ['#b3a17c', '#eee2c2'],
};

/** A thick line with a dark edge. */
const line = (d, colour, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 2.4}"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="${w}"/>`;

// Staff strike, then tiers 1 to 8 in order.
const ATTACK = [
  (a, b) => `${line('M8 27 20 11', '#7a5230', 3)}<circle cx="22.5" cy="8.5" r="5" fill="${a}"/><circle cx="21" cy="7" r="1.6" fill="${b}" stroke="none"/>`,
  (a, b) => `<path d="M16 6 19 13 26 16 19 19 16 26 13 19 6 16 13 13Z" fill="${a}"/><circle cx="16" cy="16" r="2.6" fill="${b}" stroke="none"/>`,
  (a, b) => `${line('M5 25 12 18M5 18 9 14M13 27 17 23', b, 1.6)}<path d="M27 5 22 20 18 14 12 10Z" fill="${a}"/>`,
  (a, b) => `${line('M5 27 21 11', '#7a5230', 2.6)}<path d="M29 3 25 17 21.5 10.5 15 7Z" fill="${a}"/><path d="M27 5 22 10" stroke="${b}" fill="none"/>`,
  (a, b) => `${line('M6 27C4 16 12 13 17 18S28 20 26 11C25 6 19 5 16 9', a, 3.2)}<circle cx="16" cy="9" r="2.6" fill="${b}"/>`,
  (a, b) => `<path d="M16 2 19 10 27 5 23 13 30 16 23 19 27 27 19 22 16 30 13 22 5 27 9 19 2 16 9 13 5 5 13 10Z" fill="${a}"/><circle cx="16" cy="16" r="4.5" fill="${b}" stroke="none"/>`,
  (a, b) => `<path d="M3 12C8 4 15 6 17 11C19 7 26 6 29 11C24 10 22 13 23 16C18 14 14 17 15 20C11 15 7 13 3 12Z" fill="${a}"/>${line('M4 21C9 17 13 25 18 21S26 19 29 21', a, 2.6)}${line('M6 27C11 23 15 31 20 27S25 25 27 26', b, 2)}`,
  (a, b) => `<path d="M3 6H29L24 11H8Z" fill="${a}"/><path d="M8 13H24L20 18H12Z" fill="${a}"/><path d="M13 20H21L16 30 17 24 13 23Z" fill="${a}"/>${line('M8 8.5H20M12 15.5H18', b, 1.4)}`,
  (a, b) => `<path d="M4 3 17 9 13 11 22 14A8 8 0 1 1 11 23L9 14 8 18Z" fill="${a}"/><circle cx="18" cy="21" r="5" fill="${b}"/>${line('M16 19 19 21 17 24', a, 1.2)}`,
];

const coin = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e0aa3a"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="none" stroke="#fbe29a"/>`;

const WYRD = {
  homeward: `<path d="M4 16 16 5 28 16H25V28H7V16Z" fill="#8a62d8"/><path d="M13 28V21a3 3 0 0 1 6 0V28Z" fill="#f3d48a"/>`,
  lesser_gilding: `${coin(16, 17, 9)}<path d="M25 3 26.5 7.5 31 9 26.5 10.5 25 15 23.5 10.5 19 9 23.5 7.5Z" fill="#fff0b0"/>`,
  bind_roots: `${line('M16 3V14C16 19 10 19 8 29M16 14C16 20 22 19 25 29M16 17V29', '#8a6a3a', 2.8)}${line('M9 13C13 9 19 17 23 12', '#6f9a45', 2.6)}`,
  mend: `<path d="M16 29C6 22 3 17 3 11.5A6.5 6.5 0 0 1 16 8.5 6.5 6.5 0 0 1 29 11.5C29 17 26 22 16 29Z" fill="#b53a3a"/><path d="M13.5 10H18.5V14H22.5V19H18.5V23H13.5V19H9.5V14H13.5Z" fill="#f4e9d0"/>`,
  ward: `<path d="M16 3 28 7V15C28 23 22 27 16 30 10 27 4 23 4 15V7Z" fill="#4a6fb0"/><path d="M16 8 23 10.5V15C23 20 19.5 23 16 25 12.5 23 9 20 9 15V10.5Z" fill="#a8c4f0"/>`,
  greater_gilding: `${coin(10, 21, 7.5)}${coin(22, 21, 7.5)}${coin(16, 11, 8)}<path d="M27 2 28.2 5.8 32 7 28.2 8.2 27 12 25.8 8.2 22 7 25.8 5.8Z" fill="#fff0b0"/>`,
  timber_shift: `<path d="M3 20 19 4 27 12 11 28Z" fill="#8a5a30"/><circle cx="7" cy="24" r="5.6" fill="#d9b071"/><circle cx="7" cy="24" r="2.4" fill="none" stroke="#7a4a22"/>${line('M17 29 29 17', '#d9c79e', 1.8)}<path d="M31 15 26.5 16.5 29.5 19.5Z" fill="#cfd4da"/>`,
  recall: `<path d="M10 29V16C10 9 22 9 22 16V29Z" fill="#7d7788"/>${line('M16 16V23M13 19 19 20', '#b9a0f0', 1.6)}${line('M27 17C30 4 12 0 6 9', '#b9a0f0', 2.4)}<path d="M3 13 4 5 11 9Z" fill="#b9a0f0"/>`,
  soul_link: `${line('M14 11a7 7 0 1 0 0 10a7 7 0 0 0 0-10', '#b9a0f0', 3)}${line('M18 11a7 7 0 1 1 0 10a7 7 0 0 1 0-10', '#6fd0c0', 3)}<circle cx="16" cy="16" r="2.4" fill="#f4e9d0"/>`,
};

/** `tier` 0 is the plain staff strike. */
export const attackIcon = (tier, element) => svg(ATTACK[tier](...ELEMENT_COLOURS[element || 'none']));
export const wyrdIcon = (key) => svg(WYRD[key]);
