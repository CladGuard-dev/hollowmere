// The Black Convoy: a mule wagon walked up a night road while raiders come out of the trees. Fighters hold
// them off and wheelwrights keep the wheels turning. The server decides everything; both sides read these.

export const CONVOY_NPC = { key: 'hesk', name: 'Wagonmaster Hesk', title: 'Master of the night road', hub: 'Hollowmere' } as const;
export const CONVOY_MAX_PLAYERS = 8;
/** Once someone is waiting, the wagon leaves this long after. They may also set out at once. */
export const CONVOY_COUNTDOWN_S = 25;
export const CONVOY_TIMEOUT_S = 720;

export type ConvoyRole = 'warden' | 'bowman' | 'wright';
export const CONVOY_ROLES: Record<ConvoyRole, {
  name: string; line: string; hp: number; hit: number; speed: number; range: number; mend: number;
  special: { name: string; rest: number; line: string }; gear: Record<string, string>;
}> = {
  warden: { name: 'Warden', line: 'Blade and shield. Hits hard and stands in the way.', hp: 140, hit: 16, speed: 4, range: 1, mend: 2,
    special: { name: 'Sweep', rest: 12, line: 'Strikes every raider beside you' },
    gear: { weapon: 'blacksteel_longsword', offhand: 'blacksteel_kite_shield', head: 'blacksteel_open_helm', body: 'blacksteel_chainbody', legs: 'blacksteel_greaves', hands: 'blacksteel_gauntlets', feet: 'blacksteel_boots' } },
  bowman: { name: 'Bowman', line: 'Strikes from seven paces. Thin leathers.', hp: 100, hit: 12, speed: 4, range: 7, mend: 2,
    special: { name: 'Volley', rest: 14, line: 'Looses on your target and all beside it' },
    gear: { weapon: 'yew_shortbow', head: 'studded_coif', body: 'studded_ranger_body', legs: 'studded_chaps', hands: 'studded_vambraces', feet: 'studded_boots', back: 'studded_quiver' } },
  wright: { name: 'Wheelwright', line: 'Mends wheels four times as fast, and can brace the wagon.', hp: 125, hit: 11, speed: 4, range: 1, mend: 8,
    special: { name: 'Brace', rest: 30, line: 'The wagon takes half harm for 10 seconds' },
    gear: { weapon: 'iron_mace', offhand: 'tallow_lantern', head: 'ashen_hood', body: 'forge_apron', legs: 'leather_chaps', hands: 'anvilgrip_gloves', feet: 'cobblers_boots' } },
};

export type RaiderKind = 'convoy_cutthroat' | 'convoy_wrecker' | 'convoy_bowman' | 'convoy_hound' | 'convoy_captain';
/** `hit` against crew, `smash` against the wagon; `speed` ticks between blows; `pace` ticks a step. */
export const RAIDERS: Record<RaiderKind, { name: string; level: number; hp: number; hit: number; smash: number; speed: number; pace: number; range: number }> = {
  convoy_cutthroat: { name: 'Road cutthroat', level: 24, hp: 22, hit: 4, smash: 2, speed: 5, pace: 2, range: 1 },
  convoy_wrecker: { name: 'Wheel breaker', level: 32, hp: 38, hit: 4, smash: 6, speed: 5, pace: 2, range: 1 },
  convoy_bowman: { name: 'Hedge archer', level: 28, hp: 18, hit: 3, smash: 1, speed: 6, pace: 2, range: 6 },
  convoy_hound: { name: 'Gallows hound', level: 20, hp: 16, hit: 3, smash: 1, speed: 4, pace: 1, range: 1 },
  convoy_captain: { name: 'The Toll Captain', level: 60, hp: 230, hit: 13, smash: 9, speed: 5, pace: 2, range: 1 },
};

/** Where along the road (0 to 1) each ambush breaks cover, and who is in it for one person. */
export const CONVOY_WAVES: readonly { at: number; name: string; who: Partial<Record<RaiderKind, number>> }[] = [
  { at: 0.08, name: 'Cutthroats in the ditch', who: { convoy_cutthroat: 4 } },
  { at: 0.24, name: 'Wheel breakers', who: { convoy_wrecker: 2, convoy_cutthroat: 2 } },
  { at: 0.40, name: 'The hounds are loosed', who: { convoy_hound: 5 } },
  { at: 0.55, name: 'Archers in the hedge', who: { convoy_bowman: 2, convoy_cutthroat: 3 } },
  { at: 0.70, name: 'They come from both sides', who: { convoy_wrecker: 2, convoy_hound: 3, convoy_bowman: 1 } },
  { at: 0.86, name: 'The Toll Captain bars the road', who: { convoy_captain: 1, convoy_cutthroat: 3 } },
];

/** How an ambush grows with the crew: more raiders, and each a little tougher. */
export const raiderCount = (base: number, crew: number) => Math.max(1, Math.round(base * (0.5 + 0.5 * crew)));
export const raiderHp = (kind: RaiderKind, crew: number) =>
  kind === 'convoy_captain' ? RAIDERS[kind].hp + 150 * (crew - 1) : Math.round(RAIDERS[kind].hp * (1 + 0.05 * (crew - 1)));

export interface ConvoyShopEntry { id: string; name: string; seals: number; line: string }
export const CONVOY_SHOP: readonly ConvoyShopEntry[] = [
  { id: 'roadwarden_cloak', name: "Roadwarden's Cloak", seals: 90, line: 'A cloak for looks. No defence.' },
  { id: 'wagon_lantern', name: 'Wagon Lantern', seals: 60, line: 'A lantern burning a cold road-blue.' },
];

/** Seals for one who did their share: ambushes beaten, goods saved, and getting there. */
export function convoySeals(waves: number, cargo: number, delivered: boolean) {
  return waves * 2 + (delivered ? 8 + Math.floor(Math.max(0, cargo) / 10) : 0);
}

export interface ConvoyRaiderView { id: number; kind: RaiderKind }
