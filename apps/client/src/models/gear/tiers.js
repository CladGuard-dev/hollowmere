// The eight metals as they are smithed: each has its own colours here and its own shapes in metal.js (armour
// and shields) and melee.js (weapons). Game data keeps the names and stats; this is only how they look.
// Base tones are lifted well above the material swatch, so plates, edges and straps separate even for the dark ones.

export const METAL_LOOK = [
  null,
  // 1 tin: dull, dented, rust-patched scrap
  { plate: 0x626459, edge: 0x84867a, deep: 0x3c3a30, patch: 0x624636, under: 0x494235, cloth: 0x433c30, strap: 0x302218, accent: 0x5c3a26 },
  // 2 bronze: antique lamellar, brown, dull verdigris in the recesses
  { plate: 0x5e462e, edge: 0x91724a, deep: 0x2e3a32, patch: 0x45402c, under: 0x3a2c24, cloth: 0x3c221c, strap: 0x302018, accent: 0x44594c },
  // 3 iron: plain soldier's kit
  { plate: 0x4a4d52, edge: 0x777b7e, deep: 0x2c2d30, patch: 0x3c3d40, under: 0x3a3c40, cloth: 0x343226, strap: 0x302218, accent: 0x606264 },
  // 4 black steel: blackened and angular, worn edges, heavy pale rivets
  { plate: 0x34353b, edge: 0x666872, deep: 0x1c1d21, patch: 0x404148, under: 0x35282a, cloth: 0x34191a, strap: 0x211a16, accent: 0x807e78 },
  // 5 cobalt: knightly, fluted; a grey steel-blue bound in old brass
  { plate: 0x364658, edge: 0x66798c, deep: 0x1d2632, patch: 0x2b394a, under: 0x3e4249, cloth: 0x1b222f, strap: 0x261c14, accent: 0x6e5c38 },
  // 6 gold-plate: old gold worn thin, brown-black in the recesses, dark iron beneath
  { plate: 0x67512a, edge: 0x947a42, deep: 0x261c10, patch: 0x3a352b, under: 0x38332b, cloth: 0x2e1218, strap: 0x211610, accent: 0x826a34 },
  // 7 gloomstone: cut stone, a grey violet, faceted and lopsided
  { plate: 0x3d3b4a, edge: 0x656276, deep: 0x222129, patch: 0x302e3b, under: 0x2c2a34, cloth: 0x1c1a24, strap: 0x1d1a1f, accent: 0x4a4560 },
  // 8 voidalloy: split plates with a thin seam of light between them
  { plate: 0x343945, edge: 0x5d667a, deep: 0x1b1d25, patch: 0x292e39, under: 0x2a2f3c, cloth: 0x14161f, strap: 0x1a1920, accent: 0x454d60, glow: 0x25a6a6 },
];
export const metalOf = (tier) => METAL_LOOK[Math.max(1, Math.min(8, tier || 1))];
