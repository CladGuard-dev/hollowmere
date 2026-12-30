/** Wear and repair (packages/game-data/src/wear.ts). Kept in the character's counters as `wear:<item>`. */
import { WEAR, repairCost, wearLimit, type GameData } from '@hollowmere/game-data';
import { assemblyFee } from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

/** Uses are written down in batches this size, and whenever the player leaves. */
const BATCH = 20;

export class Wear {
  /** Uses counted but not yet written, by character and item. */
  private readonly owed = new Map<number, Map<string, number>>();
  constructor(private readonly gp: Gameplay, private readonly game: GameData) {}

  private uses(d: PlayerData, key: string) {
    return d.counters.get(`wear:${key}`) ?? 0;
  }
  /** What is left of a piece's strength: less than all of it only when it is worn right out. */
  factor(d: PlayerData, key: string | null | undefined) {
    const limit = key ? wearLimit(this.game.itemMap.get(key)) : null;
    return limit && this.uses(d, key!) >= limit ? WEAR.worn : 1;
  }
  /** One swing or one thing gathered. */
  use(p: PlayerState, d: PlayerData, key: string | null | undefined) {
    const limit = key ? wearLimit(this.game.itemMap.get(key)) : null;
    if (!limit) return;
    const n = this.uses(d, key!);
    if (n >= limit) return;
    d.counters.set(`wear:${key}`, n + 1);
    let mine = this.owed.get(d.characterId);
    if (!mine) this.owed.set(d.characterId, (mine = new Map()));
    mine.set(key!, (mine.get(key!) ?? 0) + 1);
    const name = this.game.itemMap.get(key!)!.name.toLowerCase();
    if (n + 1 === limit) this.gp.say(p, `Your ${name} is worn out: it works worse until you repair it at an anvil.`, 'bad');
    else if (n + 1 === Math.ceil(limit * 0.8)) this.gp.say(p, `Your ${name} is getting worn. An anvil will put it right.`, 'bad');
    const step = Math.ceil(limit / 20);
    if (mine.get(key!)! >= BATCH || n + 1 === limit) this.gp.bg(p, this.gp.queue(p, d, () => this.write(d, key!)));
    if ((n + 1) % step === 0 || n === 0) this.send(p, d);
  }
  private async write(d: PlayerData, key: string) {
    const mine = this.owed.get(d.characterId), n = mine?.get(key) ?? 0;
    if (!n) return;
    mine!.delete(key);
    await this.gp.addCounter(d, `wear:${key}`, n);
  }
  /** Writes what is still owed, as a player leaves. */
  async flush(d: PlayerData) {
    for (const key of [...(this.owed.get(d.characterId)?.keys() ?? [])]) await this.write(d, key);
    this.owed.delete(d.characterId);
  }

  /** What each worn piece this character has ever worked with would cost to repair now. */
  send(p: PlayerState, d: PlayerData) {
    const items: Record<string, { pct: number; coins: number; material: string; qty: number }> = {};
    for (const [counter, n] of d.counters) {
      if (!counter.startsWith('wear:') || n <= 0) continue;
      const key = counter.slice(5), item = this.game.itemMap.get(key), limit = wearLimit(item);
      if (!limit) continue;
      items[key] = { pct: Math.min(100, Math.max(1, Math.floor((n / limit) * 100))), ...this.cost(d, key, n / limit) };
    }
    p.send({ t: 'wear', items });
  }
  private cost(d: PlayerData, key: string, worn: number) {
    const renown = this.gp.renownOf(d);
    return repairCost(this.game.itemMap.get(key)!, worn, (n) => assemblyFee(n, renown));
  }

  repair(p: PlayerState, d: PlayerData, key: string) {
    const item = this.game.itemMap.get(key), limit = wearLimit(item);
    if (!item || !limit || this.uses(d, key) <= 0) return this.gp.say(p, 'That needs no repair.', 'bad');
    if (!this.gp.atAnvil(p, d)) return this.gp.say(p, 'You need to be next to an anvil.', 'bad');
    if (!this.gp.holds(d, key)) return this.gp.say(p, `Bring the ${item.name.toLowerCase()} with you.`, 'bad');
    return this.gp.queue(p, d, async () => {
      await this.write(d, key);
      const n = this.uses(d, key);
      if (n <= 0) return;
      const c = this.cost(d, key, n / limit), mat = this.game.itemMap.get(c.material)!.name.toLowerCase();
      if (L.countOf(d.inv, 'coins') < c.coins) return this.gp.say(p, `The repair takes ${c.coins.toLocaleString('en-GB')} coins.`, 'bad');
      if (L.countOf(d.inv, c.material) < c.qty) return this.gp.say(p, `The repair takes ${c.qty} × ${mat}.`, 'bad');
      await this.gp.pay(p, d, (inv) => { L.removeFromInventory(inv, 'coins', c.coins); L.removeFromInventory(inv, c.material, c.qty); }, `wear:${key}`, -n);
      d.counters.set(`wear:${key}`, 0);
      this.gp.say(p, `Your ${item.name.toLowerCase()} is as good as new, for ${c.coins.toLocaleString('en-GB')} coins and ${c.qty} × ${mat}.`, 'good');
      this.send(p, d);
    });
  }
}
