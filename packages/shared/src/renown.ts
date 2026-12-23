/*
 * What Renown unlocks (docs/RENOWN.md). Renown is the total of finished quests and nothing else. The server
 * enforces every one of these; the client only quotes them.
 */
import { EXCHANGE_TAX_BP } from './economy.js';
import { PRESET_SLOTS } from './prefs.js';

export const RENOWN_AT = { gate: 10, hearth: 15, lamp: 30, tax: 45, waystones: 60, gilded: 100, seasoned: 150, artificer: 200, cape: 280 } as const;

/** Where the Region Waystones reach: from 60 Renown these teleports ask for no Magic level. */
export const WAYSTONES: readonly string[] = ['Cinderlea', 'Kestrelgate', 'Varnholt'];
/** Gathering with a pickaxe, hatchet or fishing gear from 100 Renown. */
export const GILDED_GATHER = 1.05;
export const LAMP_XP_PER_RENOWN = 125;
export const PRESET_SLOTS_SEASONED = 10;

export const exchangeTaxBp = (renown: number) => (renown >= RENOWN_AT.tax ? 100 : EXCHANGE_TAX_BP);
/** Wardenry contract block slots. */
export const blockSlots = (renown: number) => (renown >= RENOWN_AT.seasoned ? 3 : renown >= RENOWN_AT.hearth ? 1 : 0);
export const presetSlots = (renown: number) => (renown >= RENOWN_AT.seasoned ? PRESET_SLOTS_SEASONED : PRESET_SLOTS);
/** What a Relicblade costs to assemble, in shards or coins: a quarter off from 200 Renown. */
export const assemblyFee = (base: number, renown: number) => (renown >= RENOWN_AT.artificer ? Math.ceil(base * 0.75) : base);
export const lampXp = (renown: number) => renown * LAMP_XP_PER_RENOWN;
/** The week a time falls in, turning over at 00:00 UTC each Monday. */
export const lampWeek = (now: number) => Math.floor((now / 86_400_000 + 3) / 7);

/** The milestones as the journal lists them. */
export const MILESTONES: readonly { at: number; name: string; text: string }[] = [
  { at: RENOWN_AT.gate, name: 'A made name', text: 'Sell raw goods, hold more places on the Exchange board, and work the rich rocks and trees of Mossbank, Stonereach and the Deepwild.' },
  { at: RENOWN_AT.hearth, name: 'A second hearth', text: 'Name any settlement you are standing in as home, and wake there when you fall. One Wardenry block slot.' },
  { at: RENOWN_AT.lamp, name: 'The Elderspire lamp', text: 'Once a week, the shrine in Hollowmere pays XP to your lowest skill: 125 for every point of Renown.' },
  { at: RENOWN_AT.tax, name: 'Trusted trader', text: 'The Exchange takes 1% of your sales, not 1.5%.' },
  { at: RENOWN_AT.waystones, name: 'Region Waystones', text: 'Teleport to Cinderlea, Kestrelgate and Varnholt at any Magic level.' },
  { at: RENOWN_AT.gilded, name: 'Gilded tools', text: 'Pickaxes, hatchets and fishing gear gather 5% faster.' },
  { at: RENOWN_AT.seasoned, name: 'Old campaigner', text: 'Ten loadouts instead of five, and three Wardenry block slots.' },
  { at: RENOWN_AT.artificer, name: 'Master Artificer', text: 'A quarter off the cost of assembling a Relicblade.' },
  { at: RENOWN_AT.cape, name: 'Chronicle Cape', text: 'Yours on finishing the last quest, the Chronicle of Wyrdmere, once every other is done. Worn, every teleport works at any Magic level.' },
];
