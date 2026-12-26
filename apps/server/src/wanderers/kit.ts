import { WANDERERS, type AmbientAdventurerDef, type AmbientGearTier, type Look } from '@hollowmere/shared';

/** How each wanderer looks and what they wear: fixed by who they are, so that they are the same every time. */
const WOMEN = new Set(['Nora Kettle', 'Meg Sallow', 'Sera of Moss', 'Ysa Fenn', 'Tansy Roe', 'Ilsa Varn', 'Mother Quill', 'Bess Ironside', 'Sable Wren', 'Widow Cray', 'Ashen Maud', 'Isolde Marr']);
const SKIN = [0xe0b090, 0xc98d6c, 0x9a6a48, 0xd8a888, 0x7a4e34];
const HAIR = [0x1a1410, 0x3a2416, 0x6a4a2a, 0x8a7a62, 0x6a6a6a, 0x4a1c10];
const TUNIC = [0x35281a, 0x2c4a38, 0x4a1c18, 0x2a3448, 0x3a3430, 0x4a3a20, 0x33283c];
const METAL: Record<AmbientGearTier, string> = { STARTER: 'tin', IRON: 'iron', BLACK_STEEL: 'blacksteel', COBALT: 'cobalt', GOLD_PLATE: 'goldplate' };
const WHIPS = new Set(['Sir Osric Vane', 'Kestrel Dane']);
const LANTERNS = new Set(['Nora Kettle', 'Mother Quill', 'Lank Peter', 'Widow Cray', 'Harl the Quiet']);

export function lookOf(def: AmbientAdventurerDef): Look {
  const n = WANDERERS.indexOf(def), female = WOMEN.has(def.username);
  return { female, skin: SKIN[(n * 3) % SKIN.length]!, hair: HAIR[(n * 5 + 1) % HAIR.length]!, tunic: TUNIC[(n * 2 + 3) % TUNIC.length]!, hairStyle: female ? n % 3 : (n * 7) % 4, beard: !female && n % 3 !== 0 };
}

/** Worn item keys by equipment slot: weapon, head, body, legs, hands, feet, offhand, back. */
export function gearOf(def: AmbientAdventurerDef): (string | null)[] {
  const n = WANDERERS.indexOf(def), tier = def.equippedGearTier, m = METAL[tier], heavy = n % 2 === 0;
  const weapon = WHIPS.has(def.username) ? 'bonespine_whip' : `${tier === 'STARTER' && n % 2 ? 'bronze' : m}_${['shortsword', 'longsword', 'mace'][n % 3]}`;
  if (tier === 'STARTER') return [weapon, null, n % 3 === 0 ? 'tin_chainbody' : null, null, null, n % 2 ? 'tin_boots' : null, LANTERNS.has(def.username) ? 'festival_lantern' : null, null];
  return [
    weapon,
    n % 3 === 0 ? null : `${m}_${heavy ? 'full_helm' : 'open_helm'}`,
    `${m}_${heavy ? 'platebody' : 'chainbody'}`,
    `${m}_${heavy ? 'platelegs' : 'greaves'}`,
    `${m}_${heavy ? 'heavy_gauntlets' : 'gauntlets'}`,
    `${m}_${heavy ? 'sabatons' : 'boots'}`,
    LANTERNS.has(def.username) ? 'festival_lantern' : n % 4 === 1 ? `${m}_kite_shield` : null,
    n % 3 === 1 ? `${m}_${heavy ? 'heavy_cloak' : 'cape'}` : null,
  ];
}

/** The metal of the tools they work with. */
export const toolMetal = (def: AmbientAdventurerDef) => METAL[def.equippedGearTier];
