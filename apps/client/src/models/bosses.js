// How each quest boss looks. Most have a body of their own (boss-figures.js); the rest are a creature shape
// made larger, stained a dark colour and marked out (creatures.js). `high` is where its health bar sits.
const look = (base, tint, scale, crown, high, text, extra = {}) => ({ base, tint, scale, crown, high, text, ...extra });
const own = (scale, high, text) => look(null, 0, scale, null, high, text);

export const BOSS_LOOK = {
  bell_widow: own(1.75, 3.7, 'She hangs where the bell fell, and she is still listening for it.'),
  rift_maw: own(1.35, 4.2, 'Something on the far side is using it as a mouth.'),
  vault_colossus: own(1.3, 3.7, 'Built to guard a vault. Nobody left knows how to tell it to stop.'),
  high_chancellor: own(1.8, 3.9, 'He signed away a city, one name at a time. There is not much of him left but the hand.'),
  slag_tyrant: own(1.3, 4.2, 'The furnace never went out. It stood up.'),
  drowned_miller: own(1.6, 3.5, 'He went into the sluice with the flood gates in his fists. He has not let go.'),
  rot_mother: look('weavespider', 0x5a7a1a, 2.1, null, 3.2, 'Her web is what still holds the old trees up.', { sacs: [[-0.17, 0.62, -0.36, 0.17], [0.19, 0.6, -0.42, 0.15], [0.02, 0.72, -0.56, 0.19], [-0.24, 0.5, -0.6, 0.12], [0.24, 0.52, -0.62, 0.11]] }),
  horned_famine: look('duskbear', 0x8a5a2a, 1.75, 'horns', 4, 'It eats and eats and you can count its ribs.'),
  guild_knife: own(1.6, 3.3, 'Sixty years a thief and never once seen from the front.'),
  loom_horror: look('weavespider', 0xb02a4a, 1.9, 'horns', 3.1, 'It is weaving something the shape of a person.'),
  siege_marshal: own(1.8, 3.9, 'He leads the siege from the front because nothing can hurt him now.'),
  spire_echo: look('wraith', 0x4a2ad0, 1.6, 'horns', 4.3, 'The last thing the archmage said, still saying it.'),
  gloom_matriarch: look('wyvern', 0x3a2a52, 1.6, 'horns', 4.9, 'She has been eating the watch, and keeping the buttons.'),
  riftfang_maw: own(1.4, 4.0, 'Mostly teeth. The rest of it is still coming through.'),
  ancient_wyrm: look('basilisk', 0x4a5a1a, 2.6, null, 3, 'Older than the village, and the village is built on its back.'),
  trench_regent: own(1.75, 4.3, 'It was crowned before the city sank, and it has not been told.'),
  wick_mother: own(1.45, 3.9, 'She keeps them sitting close, so nobody has to be out in the dark.'),
  bailiff_of_none: own(1.3, 3.9, 'He has a writ for every door, and he means to serve them all again.'),
  the_scraper: own(1.3, 4.3, 'Very patient hands. He has never once cut through.'),
};
