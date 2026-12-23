// How each quest boss looks: one of the sixteen creature shapes made larger, stained its own dark colour
// and crowned (creatures.js builds it). `high` is where its health bar sits.
const look = (base, tint, scale, crown, high, text, glow = 0xff6414) => ({ base, tint, scale, crown, high, text, glow });

export const BOSS_LOOK = {
  bell_widow: look('wraith', 0x7a8aa8, 1.45, 'light', 3.9, 'She hangs where the bell fell, and she is still listening for it.', 0x9fc8ff),
  rift_maw: look('void_beast', 0x7a2a9a, 1.5, 'horns', 4.4, 'Something on the far side is using it as a mouth.'),
  vault_colossus: look('warden', 0xb07a3a, 1.3, 'thorns', 4.6, 'Built to guard a vault. Nobody left knows how to tell it to stop.'),
  high_chancellor: look('shadow_stalker', 0x8a7a40, 1.55, 'light', 3.1, 'He signed away a city, one name at a time. There is not much of him left but the hand.', 0xd8c060),
  slag_tyrant: look('warden', 0xa02a10, 1.4, 'horns', 4.9, 'The furnace never went out. It stood up.'),
  drowned_miller: look('duskbear', 0x2a7a6a, 1.55, 'thorns', 3.5, 'He went into the sluice with the flood gates in his fists. He has not let go.'),
  rot_mother: look('weavespider', 0x5a7a1a, 2.1, 'light', 3.2, 'Her web is what still holds the old trees up.', 0xa8ff40),
  horned_famine: look('duskbear', 0x8a5a2a, 1.75, 'horns', 4, 'It eats and eats and you can count its ribs.'),
  guild_knife: look('shadow_stalker', 0x9a1a1a, 1.4, 'thorns', 2.9, 'Sixty years a thief and never once seen from the front.'),
  loom_horror: look('weavespider', 0xb02a4a, 1.9, 'horns', 3.1, 'It is weaving something the shape of a person.'),
  siege_marshal: look('warden', 0x6a1414, 1.2, 'light', 4.4, 'He leads the siege from the front because nothing can hurt him now.'),
  spire_echo: look('wraith', 0x4a2ad0, 1.6, 'horns', 4.3, 'The last thing the archmage said, still saying it.'),
  gloom_matriarch: look('wyvern', 0x3a2a52, 1.6, 'horns', 4.9, 'She has been eating the watch, and keeping the buttons.'),
  riftfang_maw: look('void_beast', 0x8a1a2a, 1.65, 'thorns', 4.8, 'Mostly teeth. The rest of it is still coming through.'),
  bog_wyrm: look('basilisk', 0x4a5a1a, 2.6, null, 3, 'Older than the village, and the village is built on its back.'),
  trench_regent: look('wyvern', 0x0e5a6a, 1.4, 'thorns', 4.3, 'It was crowned before the city sank, and it has not been told.'),
};
