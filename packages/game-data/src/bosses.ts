import type { z } from 'zod';
import type { Npc } from './schema.js';

/*
 * The bosses of the long quests. Each stands in one lair on the map (packages/world/src/lairs.ts), fights only
 * whoever starts on it, and can be attacked only by someone who has taken on its quest. `slam` is its one
 * warned blow: after that many ordinary attacks it says it is winding up, and the next attack falls on the
 * tile its target stood on. Step off the tile and it misses.
 */
type Boss = [key: string, name: string, saga: string, lvl: number, style: 'melee' | 'ranged' | 'magic', weakness: 'fire' | 'water' | 'air' | 'earth', slam: number];
const BOSSES: Boss[] = [
  ['bell_widow', 'The Widow Under the Bell', 'S01', 82, 'magic', 'fire', 4],
  ['rift_maw', 'Ulgrath, the Rift Maw', 'S03', 92, 'magic', 'earth', 4],
  ['vault_colossus', 'The Vault Colossus', 'S04', 90, 'melee', 'water', 3],
  ['high_chancellor', 'The Hollow Chancellor', 'S09', 84, 'magic', 'air', 4],
  ['slag_tyrant', 'The Slag Tyrant', 'S10', 90, 'melee', 'water', 3],
  ['drowned_miller', 'The Drowned Miller', 'S12', 86, 'melee', 'air', 4],
  ['rot_mother', 'The Rot-Mother of the Canopy', 'S13', 88, 'ranged', 'fire', 4],
  ['horned_famine', 'The Horned Famine', 'S14', 94, 'melee', 'water', 3],
  ['guild_knife', 'Old Sallow, Master of Knives', 'S15', 88, 'ranged', 'earth', 3],
  ['loom_horror', 'The Thing at the Loom', 'S16', 90, 'magic', 'fire', 4],
  ['siege_marshal', 'The Flayed Marshal', 'S17', 96, 'melee', 'earth', 3],
  ['spire_echo', 'The Last Archmage', 'S18', 96, 'magic', 'air', 3],
  ['trench_regent', 'The Regent Below', 'S19', 95, 'ranged', 'earth', 4],
  ['gloom_matriarch', 'The Gloomdrake Matriarch', 'S02', 98, 'ranged', 'air', 4],
  ['riftfang_maw', 'Maw of the Riftfang', 'S05', 100, 'melee', 'earth', 3],
  ['ancient_wyrm', 'The Ancient Bog Wyrm', 'S11', 92, 'magic', 'fire', 4],
];

export const bosses: z.input<typeof Npc>[] = BOSSES.map(([key, name, saga, lvl, style, weakness, slam]) => ({
  key, name, combatLevel: lvl, hitpoints: lvl * 4, attack: Math.round(lvl * 0.9), defence: Math.round(lvl * 0.7),
  maxHit: Math.floor(lvl / 7), attackSpeedTicks: 5, aggressive: false, respawnTicks: 100, attackStyle: style, range: style === 'melee' ? 1 : 6, weakness,
  quest: saga, slam,
  drops: [{ item: 'coins', chance: 1, min: lvl * 2, max: lvl * 4 }, { item: 'void_eel', chance: 0.1, min: 1, max: 2 }],
  // Pay stays ordinary: a boss stays killable after its quest, so it must not be a coin tap.
}));
