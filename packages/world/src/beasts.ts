/**
 * Where the tameable wild beasts graze. Kept apart from spawnMonsters so that adding them moves no other
 * creature: the server appends these after everything else.
 */
import type { MonsterSpawn, World, MonsterKind } from './index.js';
import { SPAWN_CLEAR, TILE, townGap } from './index.js';

/** Which beast, the settlement it lives by, how many, and the ground it likes (empty means any open ground). */
const HERDS: readonly [MonsterKind, string, number, 'mud' | ''][] = [
  ['moor_mule', 'Hollowmere', 7, ''],
  ['ashen_fox', 'Hollowmere', 4, ''],
  ['ashen_fox', 'Owlbrook', 6, ''],
  ['glow_moth', 'Pebblecross', 8, ''],
  ['fernwick_stag', 'Fernwick', 8, ''],
  ['bog_strider', 'Mossbank', 6, 'mud'],
  ['bog_strider', 'Reedholm', 5, 'mud'],
  ['cinder_hound', 'Embervale', 7, ''],
];

export function spawnBeasts(world: World, taken: ReadonlySet<number>): MonsterSpawn[] {
  const out: MonsterSpawn[] = [], used = new Set(taken);
  const open = (x: number, y: number) => world.passable(x, y) && townGap(world, x, y) >= SPAWN_CLEAR && !([TILE.ROAD, TILE.PATH, TILE.BRIDGE, TILE.PAVING, TILE.FLOOR] as number[]).includes(world.tile(x, y));
  HERDS.forEach(([kind, town, count, likes], h) => {
    const s = world.data.settlements.find((t) => t.name === town);
    if (!s) return;
    let placed = 0;
    // Outward in rings from just past the houses, taking every so many tiles, so the herd is scattered and always the same.
    for (let pass = 0; pass < 2 && placed < count; pass++)
      for (let r = s.r + SPAWN_CLEAR; r < s.r + 90 && placed < count; r += 3)
        for (let i = 0; i < 24 && placed < count; i++) {
          const a = ((i * 7 + h * 5 + r) % 24) / 24;
          const x = Math.round(s.x + Math.cos(a * Math.PI * 2) * r), y = Math.round(s.y + Math.sin(a * Math.PI * 2) * r);
          // favoured ground first; any open ground if there is too little of it
          if (!open(x, y) || (pass === 0 && likes.length && world.tile(x, y) !== TILE.MUD)) continue;
          const at = y * world.W + x;
          if (used.has(at) || out.some((o) => Math.abs(o.x - x) < 6 && Math.abs(o.y - y) < 6)) continue;
          used.add(at);
          out.push({ kind, x, y });
          placed++;
        }
  });
  return out;
}
