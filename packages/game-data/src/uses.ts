/**
 * Jewellery with a limited number of uses. A use is counted by the server only when the piece's effect really happens.
 *
 * The count travels in the item's own key: a full piece is `key`, a part-used one `key~37` (37 left), a dull one
 * `key~0`. So the pack, bank, trades, drops and the saved world carry it with no table of their own, and two pieces
 * with different counts never share a stack. Cheap pieces break at zero. The others go dull: the effect stops, the
 * plain bonuses stay, and they are recharged at a furnace.
 */
type Inputs = [string, number][];
export interface JewelUses { uses: number; /** Absent: it breaks. */ recharge?: { level: number; from: Inputs } }

const breaks = (uses: number): JewelUses => ({ uses });
const dulls = (uses: number, level: number, from: Inputs): JewelUses => ({ uses, recharge: { level, from } });

export const JEWEL_USES: Record<string, JewelUses> = {
  copper_coin_band: breaks(200),
  tin_cord_pendulum: breaks(25),
  iron_reclaim_band: breaks(100),
  cobalt_thornback_ring: breaks(100),
  anvil_band: breaks(60),
  black_steel_torc: dulls(150, 30, [['blacksteel_bar', 1]]),
  butchers_tooth_chain: dulls(200, 38, [['cobalt_bar', 1], ['monster_trophy', 1]]),
  fletchers_eye: dulls(200, 42, [['drowned_pearl', 1]]),
  cobalt_leyline_pendant: dulls(200, 45, [['astral_shard', 20]]),
  goldplate_waystone_ring: dulls(40, 50, [['goldplate_bar', 1], ['astral_shard', 10]]),
  gravestone_gorget: dulls(150, 52, [['grave_salt', 4]]),
  apothecary_band: dulls(60, 55, [['tallow', 4], ['rough_gem', 1]]),
  hangmans_knot: dulls(250, 58, [['gloomstone_bar', 1], ['waxed_cord', 4]]),
  warding_knuckle: dulls(100, 62, [['marrowstone', 1]]),
  pallbearers_band: dulls(75, 70, [['grave_salt', 6], ['ember_garnet', 1]]),
  voidalloy_sovereign_collar: dulls(100, 80, [['voidalloy_bar', 1], ['gale_shard', 20]]),
};

/**
 * Wear on a great weapon or tool (wear.ts) travels in the key the same way: `key~w35` is 35% worn, in steps of
 * WEAR_STEP. Each piece keeps its own, through the pack, bank, trades and drops.
 */
export const WEAR_STEP = 5;
/** How worn this very piece is, 0 to 100. */
export const wornPct = (key: string) => { const m = /~w([1-9]\d*)$/.exec(key); return m ? Number(m[1]) : 0; };
export const keyWithWear = (key: string, pct: number) => (pct > 0 ? `${baseKey(key)}~w${Math.min(100, pct)}` : baseKey(key));
/** The key without a mark of wear; a count of uses stays. */
export const unworn = (key: string) => (wornPct(key) ? baseKey(key) : key);

/** The plain item key, without any count or wear. */
export const baseKey = (key: string) => { const i = key.indexOf('~'); return i < 0 ? key : key.slice(0, i); };
export const partUsed = (key: string) => key.includes('~');
/** Uses left on a limited piece, or null for anything else. */
export function usesLeft(key: string): number | null {
  const u = JEWEL_USES[baseKey(key)];
  if (!u) return null;
  return partUsed(key) ? Number(key.slice(key.indexOf('~') + 1)) : u.uses;
}
export const keyWithUses = (base: string, left: number) => (left >= JEWEL_USES[base]!.uses ? base : `${base}~${left}`);
/** Whether `key` names a count that can exist: below full, and zero only for a piece that goes dull. */
export function validUses(key: string) {
  const u = JEWEL_USES[baseKey(key)], n = key.slice(key.indexOf('~') + 1);
  return !!u && /^(0|[1-9]\d*)$/.test(n) && Number(n) < u.uses && (Number(n) > 0 || !!u.recharge);
}
/** "Good for 200 uses, then breaks." */
export function usesText(key: string) {
  const u = JEWEL_USES[baseKey(key)];
  return u ? `Good for ${u.uses} uses, then ${u.recharge ? 'goes dull until recharged at a furnace' : 'breaks'}.` : '';
}
