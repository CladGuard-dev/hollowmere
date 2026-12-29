/**
 * The numbers behind skilling and combat, written once: the server plays by them and the client's
 * skill guide quotes them, so what a player is told is what the dice really do.
 */
/** Ticks between attempts at a resource, by skill. */
export const GATHER_TICKS = { woodcutting: 4, mining: 4, fishing: 5, crafting: 4, draughtcraft: 4 } as const;
/** Ticks between items at a furnace or a cooking fire, and between tries at lighting logs. */
export const STATION_TICKS = 4;
export const LIGHT_TICKS = 3;

/** Chance per gathering attempt. Each tool tier above the first gathers 10% faster. */
export function gatherChance(level: number, req: number, tier: number) {
  return Math.min(0.95, (0.3 + (level - req) * 0.03) * Math.pow(1.1, Math.max(0, tier - 1)));
}
/** Chance that one try lights the logs. */
export function lightChance(level: number, req: number) {
  return Math.min(0.95, 0.45 + (level - req) * 0.04);
}
/** Chance of burning a dish; none at or above the level where it stops. An open fire burns more than a range. */
export function burnChance(level: number, req: number, stop: number, openFire: boolean) {
  return level < stop ? ((stop - level) / (stop - req + 1)) * (openFire ? 0.55 : 0.45) : 0;
}

/** Gear stats carry two decimals. Sums of them are rounded back to two, so no floating-point dust is shown or floored away. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** How a gear stat is shown to players: one decimal at most. Combat keeps the exact figure. */
export const showStat = (n: number) => Math.round(n * 10) / 10;

export const hitChance = (accuracy: number, defence: number) => (accuracy + 10) / (accuracy + defence + 20);
export const maxHit = (level: number, bonus: number) => 1 + Math.floor((level + bonus) / 4);
/** A player's defence against an attack style: magic leans on Magic and magical armour. */
export function defenceRoll(defence: number, magic: number, armour: number, magicArmour: number, style: 'melee' | 'ranged' | 'magic') {
  return style === 'magic' ? Math.floor(defence * 0.3 + magic * 0.7) + magicArmour : defence + armour;
}
/** XP for damage dealt: to the skill in use, and to Hitpoints. */
export const combatXp = (damage: number) => damage * 4;
export const hitpointsXp = (damage: number) => Math.ceil(damage * 1.4);

/** Casting a teleport pays this much Magic XP, at most once in this many milliseconds. */
export const teleportXp = (spellLevel: number) => 12 + spellLevel;
export const TELEPORT_XP_MS = 60_000;
/** XP for putting a seed in the ground; the harvest pays the crop's full XP. */
export const plantXp = (cropXp: number) => Math.max(2, Math.round(cropXp / 6));
