// What a match is fought with. Every piece is one of the game's own items, for its name and its look; what it
// does in the arena is worked out here, from its kind and tier alone, so that nobody brings anything in.
import type { GameData } from '@hollowmere/game-data';
import type { CrucibleConsumable } from '@hollowmere/shared';
import type { CrucibleContainer } from '@hollowmere/world';

export type ArenaKind = 'blade' | 'dagger' | 'shortsword' | 'longsword' | 'mace' | 'battleaxe' | 'twohander' | 'whip' | 'relic' | 'knife' | 'dart' | 'shortbow' | 'longbow' | 'crossbow' | 'staff';
interface KindStats { hit: number; speed: number; range: number; two?: boolean; ranged?: boolean; ammo?: number; energy?: 'pin' | 'drain' | 'root' | 'heavy' }
export const KINDS: Record<ArenaKind, KindStats> = {
  blade: { hit: 9, speed: 4, range: 1 },
  dagger: { hit: 8, speed: 3, range: 1 },
  shortsword: { hit: 12, speed: 4, range: 1 },
  longsword: { hit: 15, speed: 5, range: 1 },
  mace: { hit: 16, speed: 5, range: 1 },
  battleaxe: { hit: 20, speed: 6, range: 1, two: true },
  twohander: { hit: 20, speed: 6, range: 1, two: true },
  whip: { hit: 13, speed: 4, range: 2, energy: 'pin' },
  relic: { hit: 21, speed: 6, range: 1, two: true, energy: 'drain' },
  knife: { hit: 7, speed: 3, range: 5, ranged: true, ammo: 30 },
  dart: { hit: 5, speed: 2, range: 4, ranged: true, ammo: 45 },
  shortbow: { hit: 10, speed: 4, range: 7, two: true, ranged: true, ammo: 30, energy: 'root' },
  longbow: { hit: 13, speed: 5, range: 9, two: true, ranged: true, ammo: 24, energy: 'root' },
  crossbow: { hit: 14, speed: 6, range: 7, ranged: true, ammo: 20, energy: 'root' },
  staff: { hit: 13, speed: 5, range: 8, two: true, ammo: 24 },
};
export const tierPower = (tier: number) => Math.pow(1.1, Math.max(1, tier) - 1);

export interface Weapon { key: string; kind: ArenaKind; tier: number; ammo: number | null }
export const starter = (): Weapon => ({ key: 'tin_dagger', kind: 'blade', tier: 1, ammo: null });
export const weaponHit = (w: Weapon) => KINDS[w.kind].hit * tierPower(w.tier);
/** For choosing between two: harm a tick. */
export const weaponScore = (w: Weapon) => weaponHit(w) / KINDS[w.kind].speed;

export type Loot = { t: 'weapon'; w: Weapon } | { t: 'armour'; key: string } | { t: 'con'; k: CrucibleConsumable; n: number };

export const ARMOUR_SLOTS = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back', 'neck', 'ring'] as const;

export function lootTables(game: GameData, rand: () => number) {
  const pick = <T>(a: readonly T[]) => a[Math.min(a.length - 1, Math.floor(rand() * a.length))]!;
  const has = (k: string) => game.itemMap.has(k);
  const tierOf = (key: string) => game.itemMap.get(key)?.look?.tier ?? 1;
  const METALS = ['tin', 'bronze', 'iron', 'blacksteel', 'cobalt', 'goldplate', 'gloomstone', 'voidalloy'];
  const WOODS = ['ash', 'oak', 'yew', 'ironwood', 'silverbark', 'ghostwood', 'starwood', 'celestial'];
  const BOWS = ['shortbow', 'longbow', 'crossbow'] as const;
  const armourBySlot = new Map<string, { key: string; tier: number }[]>();
  for (const i of game.items) {
    const slot = i.equip?.slot;
    if (!slot || slot === 'weapon' || i.tradeable === false || !i.look) continue;
    if (!['metal', 'hide', 'fabric', 'misc'].includes(i.look.family)) continue;
    if (slot === 'offhand' && 'effect' in i && i.effect) continue; // a gathering tool is no arena find
    armourBySlot.set(slot, [...(armourBySlot.get(slot) ?? []), { key: i.key, tier: i.look.tier }]);
  }
  const weapon = (key: string, kind: ArenaKind): Loot => ({ t: 'weapon', w: { key, kind, tier: tierOf(key), ammo: KINDS[kind].ammo ?? null } });
  function arms(lo: number, hi: number): Loot | null {
    const tier = lo + Math.floor(rand() * (hi - lo + 1)), m = METALS[tier - 1]!, wood = WOODS[tier - 1]!;
    const r = rand();
    if (r < 0.45) {
      const kind = pick(['dagger', 'shortsword', 'longsword', 'mace', 'battleaxe', 'twohander'] as const);
      return has(`${m}_${kind}`) ? weapon(`${m}_${kind}`, kind) : has(`${m}_shortsword`) ? weapon(`${m}_shortsword`, 'shortsword') : null;
    }
    if (r < 0.65) {
      const kind = pick(['knife', 'dart'] as const), key = `${m}_${kind === 'knife' ? 'knives' : 'darts'}`;
      return has(key) ? weapon(key, kind) : null;
    }
    if (r < 0.85) {
      const kind = pick(BOWS), key = `${wood}_${kind}`;
      return has(key) ? weapon(key, kind) : has(`${wood}_shortbow`) ? weapon(`${wood}_shortbow`, 'shortbow') : null;
    }
    const staff = `${wood}_staff_${pick(['fire', 'water', 'air', 'earth'])}`;
    return has(staff) ? weapon(staff, 'staff') : null;
  }
  function armour(lo: number, hi: number): Loot | null {
    const slot = pick(ARMOUR_SLOTS), all = armourBySlot.get(slot) ?? [];
    const fit = all.filter((a) => a.tier >= lo && a.tier <= hi);
    const from = fit.length ? fit : all;
    return from.length ? { t: 'armour', key: pick(from).key } : null;
  }
  const con = (): Loot => {
    const r = rand();
    return { t: 'con', k: r < 0.34 ? 'vial' : r < 0.66 ? 'bread' : r < 0.86 ? 'wick' : 'dip', n: 1 };
  };
  const rare = (): Loot | null => {
    const all: [string, ArenaKind][] = [['bonespine_whip', 'whip'], ['blightthorn_whip', 'whip'], ['riftfang_whip', 'whip'], ['sun_relicblade', 'relic'], ['shadow_relicblade', 'relic'], ['storm_relicblade', 'relic'], ['gale_string_longbow', 'longbow'], ['cinder_coil_crossbow', 'crossbow'], ['aether_vane_arbalest', 'crossbow']];
    const [key, kind] = pick(all.filter(([k]) => has(k)));
    return weapon(key, kind);
  };
  /** What one container holds. */
  return (kind: CrucibleContainer): Loot[] => {
    const out: (Loot | null)[] = kind === 'crate'
      ? [rand() < 0.6 ? arms(1, 4) : armour(1, 4), rand() < 0.5 ? armour(1, 4) : con()]
      : kind === 'crypt'
        ? [arms(3, 7), armour(3, 7), con()]
        : [rand() < 0.55 ? rare() : arms(6, 8), armour(5, 8), con()];
    return out.filter((x): x is Loot => !!x);
  };
}
