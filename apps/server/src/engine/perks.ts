import { RENOWN_AT, WAYSTONES, GILDED_GATHER, lampWeek, lampXp, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { standingRule, type GameData, type SkillId } from '@hollowmere/game-data';
import type { PlayerState } from './engine.js';
import type { PlayerData } from './gameplay.js';
import * as L from '../items/logic.js';

/*
 * What Renown gives beyond the numbers in shared/renown.ts: a home to wake in, the weekly lamp at the Elderspire
 * shrine, the Chronicle Cape, and the small questions the rest of the game asks. All of it is decided here.
 */

export const CAPE = 'chronicle_cape';
export const CAPE_GILDED = 'chronicle_cape_gilded';
/** How close to the shrine one must stand to take what it holds. */
const SHRINE_REACH = 3;
const HOME = 'renown_home';
const LAMP = 'renown_lamp';
const GILDED_SKILLS: readonly string[] = ['mining', 'woodcutting', 'fishing'];

export interface PerkHost {
  game: GameData;
  data: PlayerData;
  renown: number;
  say(text: string, kind?: 'good' | 'bad' | 'level'): void;
  level(skill: string): number;
  /** Adds to a lifetime counter and keeps the character's copy in step. */
  count(key: string, n: number): Promise<void>;
  grantXp(skill: SkillId, xp: number): Promise<unknown>;
  /** One item transaction, with the new pack sent on. False if it was refused. */
  mutate(change: (c: L.Containers) => void): Promise<boolean>;
  settlementAt(x: number, y: number): string | null;
  passable(x: number, y: number): boolean;
  nearShrine(x: number, y: number, reach: number): boolean;
  width: number;
}

/* ----- home ----- */

/** The tile named as home, or null when there is none, it is not yet earned or something now stands on it. */
export function homeOf(h: Pick<PerkHost, 'data' | 'renown' | 'passable' | 'width'>) {
  const n = h.data.counters.get(HOME) ?? 0;
  if (!n || h.renown < RENOWN_AT.hearth) return null;
  const x = (n - 1) % h.width, y = Math.floor((n - 1) / h.width);
  return h.passable(x, y) ? { x, y } : null;
}

/* ----- the weekly lamp ----- */

export const lampReady = (d: PlayerData, renown: number, now = Date.now()) => renown >= RENOWN_AT.lamp && (d.counters.get(LAMP) ?? 0) < lampWeek(now);

/** The skill furthest behind; of equals, the first in the skill list. */
export function lowestSkill(game: GameData, d: PlayerData) {
  return game.skills.reduce((low, s) => ((d.xp[s.id] ?? 0) < (d.xp[low.id] ?? 0) ? s : low), game.skills[0]!);
}

/* ----- the cape ----- */

const sagasDone = (game: GameData, d: PlayerData) => game.deeds.every((q) => q.tier !== 'saga' || !!d.deeds.get(q.id)?.done);
const holds = (d: PlayerData, item: string) => L.countOf(d.inv, item) > 0 || d.inv.bank.some((s) => s?.item === item) || d.inv.equipment.some((s) => s?.item === item);

/** Puts the right trim on a cape already owned, wherever it is kept. Run on joining and after a quest is finished. */
export async function retrim(h: PerkHost) {
  const [right, wrong] = sagasDone(h.game, h.data) ? [CAPE_GILDED, CAPE] : [CAPE, CAPE_GILDED];
  if (!holds(h.data, wrong)) return;
  await h.mutate((c) => {
    for (const box of [c.inventory, c.bank, c.equipment]) for (const s of box) if (s?.item === wrong) s.item = right;
  });
}

export const wearsCape = (d: PlayerData) => d.inv.equipment.some((s) => s?.item === CAPE || s?.item === CAPE_GILDED);

/* ----- what the rest of the game asks ----- */

/** Whether this teleport may be cast without the Magic level for it. */
export const teleportWaived = (d: PlayerData, renown: number, to: string) => wearsCape(d) || (renown >= RENOWN_AT.waystones && WAYSTONES.includes(to));
export const gatherBoost = (skill: string, renown: number) => (renown >= RENOWN_AT.gilded && GILDED_SKILLS.includes(skill) ? GILDED_GATHER : 1);

export function perksPacket(game: GameData, d: PlayerData, renown: number, home: string | null): ServerPacket {
  const rule = standingRule(game);
  return { t: 'perks', trusted: d.trusted, home, lampReady: lampReady(d, renown), gate: { renown: rule.renown, total: rule.totalLevel } };
}

/* ----- asking for things ----- */

export async function renownAction(h: PerkHost, p: PlayerState, action: Extract<ClientPacket, { t: 'renown' }>['action']) {
  const d = h.data;
  if (action === 'home') {
    if (h.renown < RENOWN_AT.hearth) return h.say(`Only someone with ${RENOWN_AT.hearth} Renown is offered a second hearth.`, 'bad');
    const at = h.settlementAt(p.x, p.y);
    if (!at) return h.say('Stand in a village, town or city to make it home.', 'bad');
    await h.count(HOME, p.y * h.width + p.x + 1 - (d.counters.get(HOME) ?? 0));
    return h.say(`${at} is your home now. You will wake here when you fall.`, 'good');
  }
  if (!h.nearShrine(p.x, p.y, SHRINE_REACH)) return h.say('You need to be at the Elderspire shrine in Hollowmere.', 'bad');
  if (action === 'lamp') {
    if (h.renown < RENOWN_AT.lamp) return h.say(`The shrine answers to ${RENOWN_AT.lamp} Renown. You have ${h.renown}.`, 'bad');
    if (!lampReady(d, h.renown)) return h.say('The lamp is cold. It is lit again on Monday.', 'bad');
    const skill = lowestSkill(h.game, d), xp = lampXp(h.renown);
    // Marked before it pays, so a failure loses a week's lamp rather than paying it twice.
    await h.count(LAMP, lampWeek(Date.now()) - (d.counters.get(LAMP) ?? 0));
    await h.grantXp(skill.id, xp);
    return h.say(`The Elderspire lamp flares: +${xp} ${skill.name} XP.`, 'level');
  }
  if (h.renown < RENOWN_AT.cape) return h.say(`The Chronicle Cape is for ${RENOWN_AT.cape} Renown. You have ${h.renown}.`, 'bad');
  if (holds(d, CAPE) || holds(d, CAPE_GILDED)) return h.say('You already have your Chronicle Cape.', 'bad');
  const item = sagasDone(h.game, d) ? CAPE_GILDED : CAPE;
  if (await h.mutate((c) => L.addToInventory(h.game, c, item, 1))) h.say('The shrine gives up the Chronicle Cape. It is yours.', 'level');
}
