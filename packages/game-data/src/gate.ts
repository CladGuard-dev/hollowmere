import { RENOWN_AT, STANDING } from '@hollowmere/shared';
import { RENOWN_BY_TIER } from './deeds.js';

/** Renown a brand-new character can really reach: the errands in the game that ask for no Renown first. */
export function starterRenown(deeds: readonly { tier: keyof typeof RENOWN_BY_TIER; requires?: { renown?: number | undefined } | undefined }[]) {
  return deeds.reduce((n, d) => n + (d.tier === 'errand' && !d.requires?.renown ? RENOWN_BY_TIER[d.tier] : 0), 0);
}

/**
 * What a new account must reach to be trusted. Until quests in the game can pay 10 Renown, the gentler first rule
 * stands (shared/economy.ts STANDING), so nobody is shut out by quests that do not exist yet. From then on it is
 * 10 Renown and nothing else, with no change needed here.
 */
export function standingRule(game: { deeds: Parameters<typeof starterRenown>[0] }): { renown: number; totalLevel: number; open: boolean } {
  return starterRenown(game.deeds) >= RENOWN_AT.gate ? { renown: RENOWN_AT.gate, totalLevel: 0, open: true } : { renown: STANDING.renown, totalLevel: STANDING.totalLevel, open: false };
}
