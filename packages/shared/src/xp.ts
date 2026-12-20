/**
 * Hollowmere's own experience curve.
 * XP needed to reach level L is floor(25 * (L - 1)^2.1), capped at level 99.
 * The total is stored as an integer and clamped at XP_CAP.
 */
export const MAX_LEVEL = 99;
export const XP_CAP = 50_000_000;

const table: number[] = [0, 0];
for (let level = 2; level <= MAX_LEVEL; level++) table[level] = Math.floor(25 * Math.pow(level - 1, 2.1));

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
