import type { z } from 'zod';
import type { Npc } from './schema.js';

/*
 * The bosses of the long quests. Each stands in one lair on the map (packages/world/src/lairs.ts), fights only
 * whoever starts on it, and can be attacked only by someone who has taken on its quest. `slam` is its one
 * warned blow: after that many ordinary attacks it says it is winding up, and the next attack falls on the
 * ground marked under its target. Every other one is wide (nine tiles), so one step is not enough. `cry` is what
 * it says when it is nearly beaten and turns vicious. How they fight: apps/server/src/engine/combat.ts.
 * The cries are shown before the last quest is done, so they say nothing about the ending.
 */
type Boss = [key: string, name: string, saga: string, lvl: number, style: 'melee' | 'ranged' | 'magic', weakness: 'fire' | 'water' | 'air' | 'earth', slam: number, cry: string];
const BOSSES: Boss[] = [
  ['bell_widow', 'The Widow Under the Bell', 'S01', 82, 'magic', 'fire', 4, 'The Widow wrenches the bell rope. "Stay. Stay under it with me."'],
  ['rift_maw', 'Ulgrath, the Rift Maw', 'S03', 92, 'magic', 'earth', 4, 'Ulgrath splits wider than any mouth should, and the ground leans toward it.'],
  ['vault_colossus', 'The Vault Colossus', 'S04', 90, 'melee', 'water', 3, 'Stone grinds on stone. The Colossus stops guarding the door and starts coming for you.'],
  ['high_chancellor', 'The Hollow Chancellor', 'S09', 84, 'magic', 'air', 4, '"You were not on the list," says the Chancellor, and the politeness is gone.'],
  ['slag_tyrant', 'The Slag Tyrant', 'S10', 90, 'melee', 'water', 3, 'The Slag Tyrant cracks open along the seams, white and spitting.'],
  ['drowned_miller', 'The Drowned Miller', 'S12', 86, 'melee', 'air', 4, 'Black water pours from the Miller\'s mouth. The wheel is turning again.'],
  ['rot_mother', 'The Rot-Mother of the Canopy', 'S13', 88, 'ranged', 'fire', 4, 'The Rot-Mother bursts in a dozen places and does not seem to mind.'],
  ['horned_famine', 'The Horned Famine', 'S14', 94, 'melee', 'water', 3, 'The Horned Famine smells your blood and forgets everything but hunger.'],
  ['guild_knife', 'Old Sallow, Master of Knives', 'S15', 88, 'ranged', 'earth', 3, 'Old Sallow lets the limp go. There was never anything wrong with that leg.'],
  ['loom_horror', 'The Thing at the Loom', 'S16', 90, 'magic', 'fire', 4, 'The thing tears itself off the loom, trailing threads, and reaches with all of them.'],
  ['siege_marshal', 'The Flayed Marshal', 'S17', 96, 'melee', 'earth', 3, 'The Flayed Marshal throws down what is left of the standard. No quarter.'],
  ['spire_echo', 'The Last Archmage', 'S18', 96, 'magic', 'air', 3, 'The Last Archmage begins to shout every spell it ever learned at once.'],
  ['trench_regent', 'The Regent Below', 'S19', 95, 'ranged', 'earth', 4, 'The Regent rises to its full height. The water cannot cover it any more.'],
  ['gloom_matriarch', 'The Gloomdrake Matriarch', 'S02', 98, 'ranged', 'air', 4, 'The Matriarch screams for a brood that will not answer, and turns it all on you.'],
  ['riftfang_maw', 'Maw of the Riftfang', 'S05', 100, 'melee', 'earth', 3, 'The Maw stops chewing and starts lunging.'],
  ['ancient_wyrm', 'The Ancient Bog Wyrm', 'S11', 92, 'magic', 'fire', 4, 'The Bog Wyrm heaves its whole length out of the mire. It was only half awake before.'],
];

export const bosses: z.input<typeof Npc>[] = BOSSES.map(([key, name, saga, lvl, style, weakness, slam, cry]) => ({
  key, name, combatLevel: lvl, hitpoints: lvl * 4, attack: Math.round(lvl * 0.9), defence: Math.round(lvl * 0.7),
  maxHit: Math.floor(lvl / 7), attackSpeedTicks: 5, aggressive: false, respawnTicks: 100, attackStyle: style, range: style === 'melee' ? 1 : 6, weakness,
  quest: saga, slam, cry,
  drops: [{ item: 'coins', chance: 1, min: lvl * 2, max: lvl * 4 }, { item: 'void_eel', chance: 0.1, min: 1, max: 2 }],
  // Pay stays ordinary: a boss stays killable after its quest, so it must not be a coin tap.
}));
