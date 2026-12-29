/* The counters that remember what staff have done to a character's quests and Renown, and how Renown adds up. */
import { RENOWN_BY_TIER, type GameData } from '@hollowmere/game-data';

/** The main story, ticked like a quest. */
export const STORY_ID = 'story';
export const RENOWN_PLUS = 'renown_plus';
export const RENOWN_MINUS = 'renown_minus';
export const STAFF_RENOWN_MAX = 999;
/** Set while a quest stands complete because staff said so; its value is where the player had got to. */
export const staffMark = (deed: string) => `staff_deed_${deed}`;
export const STAFF_STORY = 'staff_story';
/** Set once a reward has been paid for a quest that staff then unticked. */
export const paidMark = (deed: string) => `paid_deed_${deed}`;
export const PAID_STORY = 'paid_story';

export function questRenown(game: GameData, rows: Iterable<{ deed: string; done: boolean }>) {
  let n = 0;
  for (const r of rows) {
    const def = game.deedMap.get(r.deed);
    if (r.done && def) n += RENOWN_BY_TIER[def.tier];
  }
  return n;
}

export function totalRenown(game: GameData, rows: Iterable<{ deed: string; done: boolean }>, counters: ReadonlyMap<string, number>) {
  return Math.max(0, questRenown(game, rows) + (counters.get(RENOWN_PLUS) ?? 0) - (counters.get(RENOWN_MINUS) ?? 0));
}
