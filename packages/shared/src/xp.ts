/**
 * Hollowmere's own experience curve.
 * XP needed to reach level L is floor(floor(25 * (L - 1)^2.1) * XP_SCALE), capped at level 99.
 * The total is stored as an integer and clamped at XP_CAP.
 */
export const MAX_LEVEL = 99;
export const XP_CAP = 50_000_000;
/** Every level asks this many times what it first did. Migration 0048 multiplied what had been earned by the same. */
export const XP_SCALE = 2.5;

const table: number[] = [0, 0];
for (let level = 2; level <= MAX_LEVEL; level++) table[level] = Math.floor(Math.floor(25 * Math.pow(level - 1, 2.1)) * XP_SCALE);

export function xpForLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`invalid level ${level}`);
  return table[Math.min(level, MAX_LEVEL)]!;
}

export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp < 0) throw new RangeError(`invalid xp ${xp}`);
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (table[mid]! <= xp) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Adds XP, never exceeding the cap. Returns the new integer total. */
export function addXp(current: number, gained: number): number {
  if (gained < 0) throw new RangeError('xp gain cannot be negative');
  return Math.min(XP_CAP, Math.floor(current + gained));
}
