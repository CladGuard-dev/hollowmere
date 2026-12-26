// The Palehythe boat: a jetty near Fernwick and one on the island (world/src/palehythe.ts). Ketta rows out
// anyone who can look after themselves, and rows anyone back.
import { PALEHYTHE_COMBAT, PALEHYTHE_LANDING, PALEHYTHE_NAME, type World, type WorldObject } from '@hollowmere/world';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

const EXAMINE: Record<string, string> = {
  board: 'A name board. It has been painted, and painted again. It is blank.',
  hulk: 'A boat that did not make it in. Somebody is still bailing, very slowly, somewhere under it.',
  candle: 'A stump of candle the height of your knee. The wind does nothing to it.',
  vat: 'It stinks of lime and fat.',
  frame: 'A skin stretched tight on a frame and scraped thin as an eyelid.',
  desk: 'A sloped desk, a curved knife, and shavings ankle deep.',
  gable: 'The end of a house. The windows look out on the street and in on nothing.',
  rack: 'Wicks hung in a row to set. Some of them are plaited from something like hair.',
  shell: 'A house with no roof left to speak of. The boards beside the door are bare.',
  table: 'A long table worn pale in the middle, and tools laid out in order.',
};

export class Boat {
  private readonly walking = new Map<number, number>();
  /** Where the boat to the mainland sets you down: the foot of the jetty by Fernwick. */
  readonly mainland: { x: number; y: number };

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay) {
    this.mainland = findMainland(engine.world);
  }

  leave(id: number) {
    this.walking.delete(id);
  }
  onMove(id: number) {
    this.walking.delete(id);
  }

  interact(p: PlayerState, d: PlayerData, tile: number, o: WorldObject): boolean {
    if (o.t !== 'hythe') return false;
    d.action = null;
    const boat = o.k === 'out' || o.k === 'back';
    if (!this.gp.walkNextTo(p, tile)) this.gp.say(p, "You can't reach that.", 'bad');
    else if (!boat) this.gp.say(p, EXAMINE[o.k ?? ''] ?? 'Nothing stirs.');
    else if (p.path.length) this.walking.set(p.id, tile);
    else this.row(p, d, o.k!);
    return true;
  }

  tick() {
    for (const [id, tile] of this.walking) {
      const p = this.engine.players.get(id), d = this.gp.data.get(id);
      if (!p || !d) { this.walking.delete(id); continue; }
      if (p.path.length) continue;
      this.walking.delete(id);
      const W = this.engine.world.W, x = tile % W, y = Math.floor(tile / W);
      const o = this.engine.world.object(x, y);
      if (o?.t === 'hythe' && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 1) this.row(p, d, o.k!);
    }
  }

  private row(p: PlayerState, d: PlayerData, way: string) {
    const out = way === 'out';
    const shut = out ? this.gp.islandShut(d) : null;
    if (shut) return this.gp.say(p, shut, 'bad');
    // staff are let across whatever their level, to look the place over
    if (out && d.role === 'player' && this.gp.combat.combatLevel(d.xp) < PALEHYTHE_COMBAT) return this.gp.say(p, `The ferrywoman looks you over and shakes her head. "Come back at combat level ${PALEHYTHE_COMBAT}. I will not row you out to die."`, 'bad');
    const to = out ? PALEHYTHE_LANDING : this.mainland;
    this.gp.combat.stop(p.id);
    d.action = null;
    this.engine.teleport(p.id, to.x, to.y);
    this.gp.say(p, out ? `The oars dip for a long while. You step ashore on ${PALEHYTHE_NAME}.` : 'You are rowed back to the mainland.', 'good');
  }
}

function findMainland(world: World) {
  const i = world.data.obj.findIndex((o) => o?.t === 'hythe' && o.k === 'out');
  // the jetty runs west out to the boat: its landward end is just past the three boards
  return { x: (i % world.W) + 4, y: Math.floor(i / world.W) };
}
