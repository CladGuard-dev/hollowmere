// The twenty skill emblems, drawn for Wyrdmere: flat-shaded on a 32×32 grid in steel, oak and brass.
const S = '#dfe3e6', S2 = '#9aa2a9', W = '#9a6a36', W2 = '#6e4722', G = '#f2c968', G2 = '#b98a35', R = '#d8503c', R2 = '#96291d', L = '#8fb45a', L2 = '#57783a', B = '#6fb6d8', B2 = '#2f6f95';
const p = (fill, d) => `<path fill="${fill}" d="${d}"/>`;

const ART = {
  attack: p(S, 'M25 3h4v4L14 22l-4-4Z') + p(S2, 'M29 3v4L14 22l-2-2Z') + p(G, 'M6 17l2-2 9 9-2 2Z') + p(W, 'M9 20l3 3-5 6-4-4Z') + p(G2, 'M3 27l2 2-1 1-2-2Z'),
  strength: p(S, 'M9 13V8q0-2 2-2t2 2v-2q0-2 2-2t2 2q0-2 2-2t2 2v3q0-1 2-1t2 2v8q0 5-4 8H12q-3-4-6-8-2-3 0-4t5 2Z') + p(S2, 'M13 8v7h1V8Zm4-2v9h1V6Zm4 2v7h1V8Z') + p(G, 'M11 25h13v5H11Z') + p(G2, 'M11 28h13v2H11Z'),
  defence: p(G, 'M16 2l12 4v9q0 10-12 15Q4 25 4 15V6Z') + p('#7a5228', 'M16 5l9 3v7q0 8-9 12-9-4-9-12V8Z') + p(S, 'M14.5 8h3v17h-3Z') + p(S, 'M9 12h14v3H9Z') + p(S2, 'M16 8h1.5v17H16Z'),
  hitpoints: p(R, 'M16 29C6 22 2 17 2 11q0-7 7-7 5 0 7 5 2-5 7-5 7 0 7 7 0 6-14 18Z') + p(R2, 'M16 29c10-7 14-12 14-18q0-4-3-6 2 10-11 21Z') + p('#ffb3a2', 'M6 10q1-4 5-3-3 1-3 6-2-1-2-3Z'),
  ranged: `<path fill="none" stroke="${W}" stroke-width="3" stroke-linecap="round" d="M7 3q20 5 22 22"/><path stroke="${S}" stroke-width="1" d="M7 3l22 22"/>` + p(W2, 'M4 27 21 10l1.5 1.5L5.5 28.5Z') + p(S, 'M20 6l8-3-3 8-2-3Z') + p(G, 'M3 22l4 2-1 2-4-1Zm5 5 2 3-4 1 0-3Z'),
  magic: p(W, 'M5 28 19 12l2.5 2L8 30Z') + p(W2, 'M7 29l14-16 .5 1L8 30Z') + p(B, 'M22 2l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z') + p('#dff6ff', 'M22 6l1.5 3.5L27 11l-3.5 1.5L22 16l-1.5-3.5L17 11l3.5-1.5Z') + p(G, 'M6 8l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z'),
  woodcutting: p(W2, 'M7 4.500 4.500 7 25 29l3-3Z') + p(S2, 'M3 13Q2 5 13 2l4 5q-6 1-9 7Z') + p(W, 'M25 4.500 27.500 7 7 29l-3-3Z') + p(S, 'M29 13q1-8-10-11l-4 5q6 1 9 7Z') + p(G, 'M14.500 15h3v3h-3Z'),
  mining: p(W, 'M17 9l3 3L7 29l-3-3Z') + p(S, 'M3 9Q15-1 29 10l1 9q-6-9-13-10-7-1-14 0Z') + p(S2, 'M29 10l1 9q-5-8-11-9.500 6-1 10 .5Z') + p(G, 'M15 7h6v6h-6Z'),
  fishing: p(B, 'M3 16q6-9 15-8 6 1 9 6l4-5v14l-4-5q-3 5-9 6-9 1-15-8Z') + p(B2, 'M3 16q6 6 15 6 6-1 9-4-3 5-9 6-9 1-15-8Z') + p('#0f2530', 'M8 13.500a1.700 1.700 0 1 0 .01 0Z') + p('#dff6ff', 'M13 11q4 1 4 5t-4 5q2-5 0-10Z'),
  cooking: p(S2, 'M4 13h24v2q0 13-12 13T4 15Z') + p(S, 'M4 13h24v3H4Z') + p(G, 'M2 12h4v4H2Zm24 0h4v4h-4Z') + p('#f4e6c4', 'M11 9q-2-2 0-4t0-3q4 2 2 4t0 3Zm7 1q-2-2 0-4t0-3q4 2 2 4t0 3Z'),
  firemaking: p(R, 'M16 2q2 7 6 10t4 8q0 8-10 9-10-1-10-9 0-5 4-8 0 3 2 4-1-8 4-14Z') + p('#f39b2c', 'M16 11q1 5 4 7t2 5q-1 5-6 5t-6-5q0-4 3-6 0 2 1.500 3-.5-5 1.500-9Z') + p('#ffe27a', 'M16 20q4 3 2.500 6T16 28q-2 0-3-2t3-6Z') + p(W2, 'M4 27h24v3H4Z'),
  smithing: p(S, 'M3 11h19v2h7q-1 5-8 6l-1 4h4v5H8v-5h4l-1-4q-6-1-8-6Z') + p(S2, 'M11 19h10l-1 4h-8Zm-3 7h16v2H8Z') + p(G, 'M17 2h9v5h-9Z') + p(W, 'M7 8l11-5 1 2.500L8 10Z'),
  fletching: p(W, 'M5 26 23 8l1.500 1.500-18 18Z') + p(S, 'M21 5l8-2-2 8-2-3Z') + p('#e8ded0', 'M5 19l6 2-2 4-7 1Zm8 8 1-6 4-2-1 7Z') + p(R, 'M8 16l5 3-2 2-5-2Zm8 8 0-6 3-2 1 5Z'),
  crafting: p(G, 'M9 4h11l5 7-11 14L3 11Z') + p('#ffe9a8', 'M9 4h11l-2 7h-8Z') + p(G2, 'M25 11 14 25l4-14Z') + `<path fill="none" stroke="${R}" stroke-width="1.800" d="M20 27q-6 3-13-1"/>` + p(S, 'M29 14l1.500 1-10 14-1.500 1 .5-2Z'),
  draughtcraft: p(S2, 'M4 17h24q-1 9-7 11h1v2H10v-2h1Q5 26 4 17Z') + p(S, 'M4 17h24v3H4Z') + p(L2, 'M15 17q0-8 2-13l2 1q-2 4-2 12Z') + p(L, 'M16 11Q9 12 7 4q9-1 9 7Zm2-2q1-7 9-6-2 8-9 6Z') + p(G, 'M20 13l7-8 3 2-6 9Z'),
  wardenry: p(G, 'M16 2l12 4v9q0 10-12 15Q4 25 4 15V6Z') + p('#2a1c12', 'M16 5l9 3v7q0 8-9 12-9-4-9-12V8Z') + p(S, 'M16 9q6 0 6 6 0 3-2 4v4h-8v-4q-2-1-2-4 0-6 6-6Z') + p('#2a1c12', 'M13.5 14a1.8 1.8 0 1 0 .01 0Zm5 0a1.8 1.8 0 1 0 .01 0ZM15 19h2v2h-2Z') + p(R, 'M6 3q1 6 6 7-5 0-7-6Zm20 0q-1 6-6 7 5 0 7-6Z'),
  taming: `<path fill="none" stroke="${W}" stroke-width="3" d="M16 13a9 7 0 1 0 .01 0Z"/><path fill="none" stroke="${G2}" stroke-width="1.600" d="M23 17q4-2 3-7"/>` + `<path fill="none" stroke="${G}" stroke-width="2.400" d="M26 3a4 4 0 1 0 .01 0Z"/>` + p(G, 'M10 6q2 0 2 3t-2 3-2-3 2-3Zm8-3q2 0 2 3t-2 3-2-3 2-3Z') + p(S, 'M11 19h10v3H11Z'),
  riding: p(S, 'M9 4h14l4 14-3 11h-5l1-7q1-7-4-7t-4 7l1 7H8L5 18Z') + p(S2, 'M9 4h14l1 4H8Z') + p('#2a1c12', 'M9 12h2.500v3H9Zm11.500 0H23v3h-2.500ZM9 22h2.500v3H9Zm11.500 0H23v3h-2.500Z'),
  companion: p(W, 'M16 15q6 0 9 7 2 6-4 6-3 0-5-1.500-2 1.500-5 1.500-6 0-4-6 3-7 9-7Z') + p(G, 'M7 9q3 0 3 4t-3 4-3-4 3-4Zm7-7q3 0 3 4.500T14 11t-3-4.500T14 2Zm9 3q3 0 2 5t-4 4-2-4.500T23 5Zm5 9q3 1 1 5t-4 2 0-5 3-2Z'),
  farming: p(W2, 'M3 25q13-6 26 0v4H3Z') + p(L2, 'M15 25h2V11h-2Z') + p(L, 'M16 15Q6 16 4 6q10-1 12 9Zm0-4q1-10 12-9-2 11-12 9Z') + p(G, 'M8 24h3v2H8Zm13 1h3v2h-3Z'),
};

export const emblemSVG = (skill, size = 32) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" focusable="false">${ART[skill] ?? ''}</svg>`;
