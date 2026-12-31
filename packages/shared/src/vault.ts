// The Drowned Vault: a flooded tomb that is different every time. What the server and the client must agree on.
// What is found, how fast the water comes and who gets out are all decided on the server (apps/server/src/vault/).

export const VAULT_NPC = { key: 'vey', name: 'Tide-Reeve Vey', title: 'Master of the Drowned Stair', hub: 'Reedholm' } as const;
export const VAULT_PARTY = 4;
export const VAULT_COUNTDOWN_S = 15;
/** How long until the water meets the roof. */
export const VAULT_SECONDS = 240;
/** Seconds of air once the water is over your head. */
export const VAULT_BREATH_S = 10;

/* The water, in metres measured from the floor of the stair hall. Each hall further in lies a step lower. */
export const VAULT_WATER_START = -2.1;
export const VAULT_ROOF = 2.4;
export const VAULT_STEP = 0.45;

/** How deep the water stands in a hall `row` steps in (0 is the stair hall) when the flood is at `level`. */
export const waterDepth = (level: number, row: number) => Math.max(0, Math.min(VAULT_ROOF + row * VAULT_STEP, level + row * VAULT_STEP));

export type Wading = 'dry' | 'ankle' | 'knee' | 'waist' | 'chest' | 'under';
export function wading(depth: number): Wading {
  return depth <= 0.02 ? 'dry' : depth < 0.5 ? 'ankle' : depth < 1 ? 'knee' : depth < 1.35 ? 'waist' : depth < 1.7 ? 'chest' : 'under';
}

export type VaultFindKind = 'coins' | 'plate' | 'goblet' | 'censer' | 'chalice' | 'idol' | 'crown' | 'reliquary';
export const VAULT_FINDS: Record<VaultFindKind, { name: string; marks: number; weight: number; search: number }> = {
  coins: { name: 'Sodden coin purse', marks: 1, weight: 1, search: 2 },
  plate: { name: 'Black silver plate', marks: 2, weight: 2, search: 2 },
  goblet: { name: 'Mourner’s goblet', marks: 3, weight: 2, search: 3 },
  censer: { name: 'Bronze censer', marks: 4, weight: 3, search: 3 },
  chalice: { name: 'Drowned chalice', marks: 6, weight: 3, search: 4 },
  idol: { name: 'Barnacled idol', marks: 9, weight: 5, search: 5 },
  crown: { name: 'Crown of the Sunken King', marks: 14, weight: 5, search: 6 },
  reliquary: { name: 'Sealed reliquary', marks: 18, weight: 8, search: 7 },
};
/** What can lie in a hall, by how far in it is. The further in, the better. */
export const VAULT_DEPTH_FINDS: readonly (readonly VaultFindKind[])[] = [
  [],
  ['coins', 'coins', 'plate'],
  ['plate', 'goblet', 'censer'],
  ['censer', 'chalice', 'idol'],
  ['idol', 'crown', 'reliquary'],
];
/** Loaded past this you cannot run; past the second you wade everywhere; past the third you can take no more. */
export const VAULT_LOAD = { noRun: 10, slow: 18, max: 30 } as const;

export interface VaultShopEntry { id: string; name: string; marks: number; kind: 'cloak' | 'lantern'; line: string }
export const VAULT_SHOP: readonly VaultShopEntry[] = [
  { id: 'drowned_shroud', name: 'Drowned Shroud', marks: 150, kind: 'cloak', line: 'A cloak of black weed and rotten linen. No defence.' },
  { id: 'sunken_mantle', name: 'Mantle of the Sunken King', marks: 320, kind: 'cloak', line: 'A sea-rotted royal cloak. No defence.' },
  { id: 'drowners_lantern', name: 'Drowner’s Lantern', marks: 110, kind: 'lantern', line: 'A lantern burning cold sea-green.' },
];
