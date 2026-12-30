/**
 * Emotes: the list, and the one rule for which are open to a character. The server answers that with its own
 * records; the browser uses the same rule for labels, and for play without a server.
 */
export type EmoteCategory = 'STARTER' | 'SKILLING' | 'COMBAT_SANCTUM' | 'PRESTIGE' | 'SEASONAL';

export interface EmoteDef {
  id: string;
  name: string;
  slashCommand: string;
  category: EmoteCategory;
  durationMs: number;
  unlockRequirement: {
    type: 'DEFAULT' | 'CRUCIBLE' | 'SKILL_LEVEL' | 'WARDENRY_COUNT' | 'RENOWN' | 'SAGA_BOSS' | 'EVENT' | 'ITEM_EQUIPPED';
    value: string | number;
    label: string;
  };
  /** What the figure does, in words, for the panel. */
  action: string;
  foleyCue: string;
  vfxTag?: 'EMBER_SPARK' | 'BRASS_GLINT' | 'BLADE_SPARK' | 'LANTERN_ARC' | 'ELEMENTAL_MOTES' | 'SIGIL_FLARE' | 'FROST_PUFF';
}

const starter = { type: 'DEFAULT', value: 0, label: 'Starter' } as const;

export const WYRDMERE_EMOTES: readonly EmoteDef[] = [
  { id: 'TIP_HAT', name: 'Tip Hat', slashCommand: '/tiphat', category: 'STARTER', durationMs: 1800, unlockRequirement: starter, action: 'A nod and a touch to the brim.', foleyCue: 'sfx_emote_tip_hat', vfxTag: 'BRASS_GLINT' },
  { id: 'HEARTH_WAVE', name: 'Hearth Wave', slashCommand: '/wave', category: 'STARTER', durationMs: 2200, unlockRequirement: starter, action: 'A raised hand, as across a lit hall.', foleyCue: 'sfx_emote_hearth_wave', vfxTag: 'EMBER_SPARK' },
  { id: 'SHRUG_BOG', name: 'Shrug of the Bog', slashCommand: '/shrug', category: 'STARTER', durationMs: 2000, unlockRequirement: starter, action: 'Both palms up. Who can say.', foleyCue: 'sfx_emote_bog_shrug' },
  { id: 'COIN_FLIP', name: 'Coin Flip', slashCommand: '/coinflip', category: 'STARTER', durationMs: 2400, unlockRequirement: starter, action: 'A coin spun high and caught. It is only for show.', foleyCue: 'sfx_emote_coin_flip', vfxTag: 'BRASS_GLINT' },
  { id: 'CHECK_LEDGER', name: 'Check Ledger', slashCommand: '/ledger', category: 'STARTER', durationMs: 2500, unlockRequirement: starter, action: 'Unroll the accounts and frown at them.', foleyCue: 'sfx_emote_ledger_rustle' },
  { id: 'WHET_BLADE', name: 'Whet Blade', slashCommand: '/whet', category: 'SKILLING', durationMs: 2600, unlockRequirement: { type: 'SKILL_LEVEL', value: 'SMITHING:20', label: '20 Smithing' }, action: 'Draw a stone down the edge until it sparks.', foleyCue: 'sfx_emote_whet_blade', vfxTag: 'BLADE_SPARK' },
  { id: 'BREW_TOAST', name: 'Brew Toast', slashCommand: '/toast', category: 'SKILLING', durationMs: 2200, unlockRequirement: { type: 'SKILL_LEVEL', value: 'COOKING:20', label: '20 Cooking' }, action: 'Lift a full mug to the company.', foleyCue: 'sfx_emote_mug_clink' },
  { id: 'LANTERN_SWEEP', name: 'Lantern Sweep', slashCommand: '/lantern', category: 'SKILLING', durationMs: 2800, unlockRequirement: { type: 'ITEM_EQUIPPED', value: 'ANY_LIGHT_SOURCE', label: 'Equip any light source' }, action: 'Swing a lantern slowly across the dark.', foleyCue: 'sfx_emote_lantern_arc', vfxTag: 'LANTERN_ARC' },
  { id: 'CHALK_MARK', name: 'Chalk Mark', slashCommand: '/tally', category: 'SKILLING', durationMs: 2500, unlockRequirement: { type: 'WARDENRY_COUNT', value: 10, label: '10 Wardenry contracts' }, action: 'Go down on one knee and chalk up the tally.', foleyCue: 'sfx_emote_chalk_scrape' },
  { id: 'WARDEN_SALUTE', name: 'Warden Salute', slashCommand: '/salute', category: 'COMBAT_SANCTUM', durationMs: 2200, unlockRequirement: { type: 'RENOWN', value: 50, label: '50 Renown' }, action: 'Strike a fist to the breast and stand tall.', foleyCue: 'sfx_emote_gauntlet_thud' },
  { id: 'RELIC_KNEEL', name: 'Relic Kneel', slashCommand: '/kneel', category: 'COMBAT_SANCTUM', durationMs: 3000, unlockRequirement: { type: 'SAGA_BOSS', value: 'S06_S08_ANY', label: 'Defeat any Sanctum boss' }, action: 'Kneel with head bowed as old light rises.', foleyCue: 'sfx_emote_relic_hum', vfxTag: 'ELEMENTAL_MOTES' },
  { id: 'CHRONICLE_FLOURISH', name: 'Chronicle Flourish', slashCommand: '/chronicle', category: 'PRESTIGE', durationMs: 3200, unlockRequirement: { type: 'RENOWN', value: 200, label: '200 Renown' }, action: 'Turn full circle as the sigil flares.', foleyCue: 'sfx_emote_cloak_sigil', vfxTag: 'SIGIL_FLARE' },
  { id: 'SOLSTICE_JINGLE', name: 'Solstice Jingle', slashCommand: '/jingle', category: 'SEASONAL', durationMs: 2600, unlockRequirement: { type: 'EVENT', value: 'E_XMAS', label: 'Solstice Fair (0 Renown)' }, action: 'Shake two brass bells for the season.', foleyCue: 'sfx_emote_solstice_bells', vfxTag: 'FROST_PUFF' },
  { id: 'FERRY_SALUTE', name: "Ferryman's Salute", slashCommand: '/ferry', category: 'PRESTIGE', durationMs: 2400, unlockRequirement: { type: 'CRUCIBLE', value: 'ferry_salute', label: 'Bought with Crucible Marks' }, action: 'Lift two fingers to the hood, as to the one who rows.', foleyCue: 'sfx_emote_gauntlet_thud' },
  { id: 'SCATTER_ASH', name: 'Scatter the Ash', slashCommand: '/ash', category: 'PRESTIGE', durationMs: 2800, unlockRequirement: { type: 'CRUCIBLE', value: 'ash_scatter', label: 'Bought with Crucible Marks' }, action: 'Cast a handful of ash across the wind.', foleyCue: 'sfx_emote_chalk_scrape', vfxTag: 'EMBER_SPARK' },
];

export const emoteById = (id: string) => WYRDMERE_EMOTES.find((e) => e.id === id);
export const emoteByCommand = (text: string) => WYRDMERE_EMOTES.find((e) => e.slashCommand === text.trim().toLowerCase());

/** The boss kills, any one of which opens a SAGA_BOSS emote, and the sagas that hold them. */
export const SANCTUM_BOSSES = ['aurelia', 'vaelen', 'caelor'] as const;
/** Lights that are worn. A soul wick that is alight counts as well. */
export const WORN_LIGHTS: readonly string[] = ['festival_lantern', 'tallow_lantern'];

/** What is true of a character, as far as emotes care. */
export interface EmoteFacts {
  level(skill: string): number;
  renown: number;
  contracts: number;
  sanctumBoss: boolean;
  solsticeDone: boolean;
  light: boolean;
  /** Whether they have bought this from the Crucible's camp stall. */
  bought?(id: string): boolean;
}

export function emoteUnlocked(e: EmoteDef, f: EmoteFacts): boolean {
  const { type, value } = e.unlockRequirement;
  switch (type) {
    case 'DEFAULT': return true;
    case 'SKILL_LEVEL': {
      const [skill, level] = String(value).split(':');
      return f.level(skill!.toLowerCase()) >= Number(level);
    }
    case 'WARDENRY_COUNT': return f.contracts >= Number(value);
    case 'RENOWN': return f.renown >= Number(value);
    case 'SAGA_BOSS': return f.sanctumBoss;
    case 'EVENT': return f.solsticeDone;
    case 'ITEM_EQUIPPED': return f.light;
    case 'CRUCIBLE': return !!f.bought?.(String(value));
  }
}
