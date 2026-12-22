// The eight metals as they are smithed: each has its own colours here and its own shapes in metal.js (armour
// and shields) and melee.js (weapons). Game data keeps the names and stats; this is only how they look.
// Base tones are lifted well above the material swatch, so plates, edges and straps separate even for the dark ones.

export const METAL_LOOK = [
  null,
  // 1 tin: dull, dented, rust-patched scrap
  { plate: 0x66695f, edge: 0x93958a, deep: 0x44443c, patch: 0x70503a, under: 0x473a28, cloth: 0x463a28, strap: 0x362418, accent: 0x704028 },
  // 2 bronze: antique lamellar, verdigris in the recesses, oxblood lacing
  { plate: 0x70492a, edge: 0xac7e46, deep: 0x34443a, patch: 0x57391f, under: 0x34221c, cloth: 0x441a14, strap: 0x3c1c12, accent: 0x476456 },
  // 3 iron: plain soldier's kit
  { plate: 0x4c5056, edge: 0x868a8e, deep: 0x303236, patch: 0x404246, under: 0x36383c, cloth: 0x343226, strap: 0x362418, accent: 0x66686a },
  // 4 black steel: blackened and angular, worn edges, heavy pale rivets
  { plate: 0x303138, edge: 0x6e707c, deep: 0x1c1d22, patch: 0x3c3e46, under: 0x321416, cloth: 0x3a1214, strap: 0x201612, accent: 0x8c8a84 },
  // 5 cobalt: knightly, fluted, brass-bound
  { plate: 0x2a466e, edge: 0x6286b0, deep: 0x182844, patch: 0x203a5c, under: 0x3a404a, cloth: 0x141e36, strap: 0x2a1c12, accent: 0x8a6e38 },
  // 6 gold-plate: ceremonial and tarnished, dark iron beneath
  { plate: 0x7a5e22, edge: 0xb8923e, deep: 0x3e3820, patch: 0x45443c, under: 0x3a3832, cloth: 0x3a0e1c, strap: 0x2a1812, accent: 0x9c7e34 },
  // 7 gloomstone: cut stone, faceted and lopsided
  { plate: 0x3c3a56, edge: 0x6a6a94, deep: 0x222234, patch: 0x302e48, under: 0x1e1c28, cloth: 0x181828, strap: 0x1c1a22, accent: 0x4c4a78 },
  // 8 voidalloy: split plates with a thin seam of light between them
  { plate: 0x30343f, edge: 0x646c84, deep: 0x181a22, patch: 0x262a36, under: 0x1a1e28, cloth: 0x12141e, strap: 0x18171e, accent: 0x464e64, glow: 0x25a6a6 },
];
export const metalOf = (tier) => METAL_LOOK[Math.max(1, Math.min(8, tier || 1))];
