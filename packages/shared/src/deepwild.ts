/**
 * The rules of who may fight whom in the Deepwild, shared so that what the client shows is what the
 * server enforces. A "level" here is the Deepwild level of the tile a player stands on (0 outside it).
 */
export const MIN_COMBAT_LEVEL = 3;
/** Attack, strength, defence and hitpoints all at 99. */
export const MAX_COMBAT_LEVEL = 113;
/** Teleport spells fail deeper than this. */
export const DEEPWILD_TELEPORT_MAX_LEVEL = 20;

/** Two players may fight if their combat levels differ by at most the lower of their two Deepwild levels. */
export function deepwildCanFight(combatA: number, levelA: number, combatB: number, levelB: number) {
  return levelA > 0 && levelB > 0 && Math.abs(combatA - combatB) <= Math.min(levelA, levelB);
}

/**
 * The combat levels that could attack someone of this combat level standing at this depth (an attacker
 * standing shallower reaches less far). Null outside the Deepwild.
 */
export function deepwildRange(combat: number, level: number): { min: number; max: number } | null {
  if (level <= 0) return null;
  return { min: Math.max(MIN_COMBAT_LEVEL, combat - level), max: Math.min(MAX_COMBAT_LEVEL, combat + level) };
}
