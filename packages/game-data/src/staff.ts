// The one thing only an admin may hold: the Grim Reaper's Scythe. It has no numbers of its own. What it does is
// the server's (engine/combat.ts, `reap`), and only for an account whose role is admin at that moment, so in any
// other hands it is an ornament that does nothing.
import type { z } from 'zod';
import type { Item } from './schema.js';

export const REAPER_SCYTHE = 'reaper_scythe';

export const staffItems: z.input<typeof Item>[] = [
  {
    key: REAPER_SCYTHE, name: "Grim Reaper's Scythe", value: 1, tradeable: false,
    note: 'Whatever it touches dies. The realm keeper alone may carry it.',
    look: { family: 'reaper', material: 'grave', tier: 8, piece: 'scythe' },
    equip: { slot: 'weapon', requires: [{ skill: 'attack', level: 1 }], speedTicks: 4, weaponType: 'scythe', twoHanded: true },
  },
];
