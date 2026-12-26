/** Which gathering node a world object is, if it is one. Server gathering and the client's ground markers both ask here. */
const SPOT_NODE: Record<string, string> = { minnow: 'minnow_shoal', pike: 'pike_pool', tunny: 'tunny_run', voideel: 'void_eel_rift', gravecarp: 'gravecarp_pool', sturgeon: 'sturgeon_run', lantern: 'lantern_deep', pallid: 'pallid_spot' };

export function resourceNodeKey(o: { t: string; k?: string }): string | null {
  return o.t === 'tree' ? `${o.k}_tree` : o.t === 'rock' ? `${o.k}_rock` : o.t === 'spot' ? SPOT_NODE[o.k ?? ''] ?? null : o.t === 'flax' ? 'flax_patch' : o.t === 'herb' ? `${o.k}_herb` : null;
}
