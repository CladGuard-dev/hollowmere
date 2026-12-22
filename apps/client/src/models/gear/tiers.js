// The eight metals as they are smithed: each has its own colours here and its own shapes in metal.js (armour
// and shields) and melee.js (weapons). Game data keeps the names and stats; this is only how they look.
// Base tones are lifted well above the material swatch, so plates, edges and straps separate even for the dark ones.

export const METAL_LOOK = [
  null,
  // 1 tin: dull, dented, patched scrap
  { plate: 0x858a86, edge: 0xc2c4ba, deep: 0x55564e, patch: 0x7a6450, under: 0x54462f, cloth: 0x5a4a32, strap: 0x46301e, accent: 0x8a5236 },
  // 2 bronze: antique lamellar, verdigris in the recesses, oxblood lacing
  { plate: 0x9c6c38, edge: 0xdcae68, deep: 0x4d5e48, patch: 0x7c5530, under: 0x4a3026, cloth: 0x62261c, strap: 0x5a2a1c, accent: 0x5f8272 },
  // 3 iron: plain soldier's kit
  { plate: 0x6c7074, edge: 0xb4b8b8, deep: 0x44474a, patch: 0x5a5c5e, under: 0x4a4c50, cloth: 0x4a4636, strap: 0x46301e, accent: 0x8c8e8a },
  // 4 black steel: blackened and angular, bright worn edges, heavy pale rivets
  { plate: 0x45474e, edge: 0x9a9ca6, deep: 0x26272c, patch: 0x56585f, under: 0x4c1e1e, cloth: 0x561c1e, strap: 0x2c201a, accent: 0xb4b2ac },
  // 5 cobalt: knightly, fluted, brass-bound
  { plate: 0x44689a, edge: 0x9cbade, deep: 0x243650, patch: 0x355480, under: 0x525a68, cloth: 0x1e2c4c, strap: 0x3a281a, accent: 0xb89650 },
  // 6 gold-plate: ceremonial and tarnished, dark iron beneath
  { plate: 0xaa8a38, edge: 0xecd47e, deep: 0x5e5430, patch: 0x66645a, under: 0x55524a, cloth: 0x52182a, strap: 0x3a241c, accent: 0xd8b858 },
  // 7 gloomstone: cut stone, faceted and lopsided
  { plate: 0x6c5c86, edge: 0xb29ed0, deep: 0x3c3252, patch: 0x57486e, under: 0x2e2838, cloth: 0x2a2036, strap: 0x2a2028, accent: 0x8a76ac },
  // 8 voidalloy: split plates with a thin seam of light between them
  { plate: 0x474d5e, edge: 0x939cb6, deep: 0x23252f, patch: 0x383c4a, under: 0x262a36, cloth: 0x1c1e2a, strap: 0x23222a, accent: 0x6c7690, glow: 0x2fbdbd },
];
export const metalOf = (tier) => METAL_LOOK[Math.max(1, Math.min(8, tier || 1))];
