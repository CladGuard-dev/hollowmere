/** Where each long quest's boss waits: near `home`, `dx` and `dy` tiles from its middle, on the first open ground there. */
export const LAIRS = [
  { kind: 'bell_widow', home: 'Pebblecross', dx: -48, dy: 30 },
  { kind: 'rift_maw', home: 'Thistlecombe', dx: 44, dy: -40 },
  { kind: 'vault_colossus', home: 'Stonereach', dx: 46, dy: 24 },
  { kind: 'high_chancellor', home: 'Varnholt', dx: -44, dy: 34 },
  { kind: 'slag_tyrant', home: 'Cinderlea', dx: 46, dy: -30 },
  { kind: 'drowned_miller', home: 'Reedholm', dx: -40, dy: -34 },
  { kind: 'rot_mother', home: 'Aldermere', dx: 48, dy: 32 },
  { kind: 'horned_famine', home: 'Gorsefield', dx: -36, dy: -38 },
  { kind: 'guild_knife', home: 'Fernwick', dx: 40, dy: 32 },
  { kind: 'loom_horror', home: 'Larkhollow', dx: -38, dy: 40 },
  { kind: 'siege_marshal', home: 'Kestrelgate', dx: 46, dy: -36 },
  { kind: 'spire_echo', home: 'Thistlecombe', dx: -46, dy: -36 },
  { kind: 'trench_regent', home: 'Duskwater', dx: -34, dy: 44 },
  // Over the line: Kestrelgate stands 184 tiles short of the Deepwild.
  { kind: 'gloom_matriarch', home: 'Kestrelgate', dx: -60, dy: -250 },
  { kind: 'riftfang_maw', home: 'Kestrelgate', dx: 80, dy: -300 },
  { kind: 'ancient_wyrm', home: 'Mossbank', dx: -40, dy: 36 },
] as const;
export type BossKind = (typeof LAIRS)[number]['kind'];
