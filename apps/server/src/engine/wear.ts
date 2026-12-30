/**
 * Wear and repair (packages/game-data/src/wear.ts). How worn a piece is travels in its own key (`sword~w35`,
 * uses.ts), so it stays with that piece wherever it goes. The character only counts uses towards the next step,
 * in the counter `wear:<item>`.
 */
import { WEAR, WEAR_STEP, baseKey, keyWithWear, repairCost, wearLimit, wornPct, type GameData } from '@hollowmere/game-data';
import { assemblyFee } from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

/** Uses are written down in batches this size, and whenever the player leaves. */
const BATCH = 20;
const PLACES = ['equipment', 'inventory'] as const;

export class Wear {
  /** Uses counted but not yet written, by character and item. */
  private readonly owed = new Map<number, Map<string, number>>();
  constructor(private readonly gp: Gameplay, private readonly game: GameData) {}

  /** What is left of a piece's strength: less than all of it only when it is worn right out. */
  factor(_d: PlayerData, key: string | null | undefined) {
    return key && wornPct(key) >= 100 ? WEAR.worn : 1;
  }
  /** One swing or one thing gathered with this very piece. */
  use(p: PlayerState, d: PlayerData, key: string | null | undefined) {
    const limit = key ? wearLimit(this.game.itemMap.get(key)) : null;
    if (!limit || wornPct(key!) >= 100) return;
    const kind = baseKey(key!), counter = `wear:${kind}`, step = Math.ceil((limit * WEAR_STEP) / 100);
    const n = (d.counters.get(counter) ?? 0) + 1;
    d.counters.set(counter, n);
    let mine = this.owed.get(d.characterId);
    if (!mine) this.owed.set(d.characterId, (mine = new Map()));
    mine.set(kind, (mine.get(kind) ?? 0) + 1);
    if (n >= step) {
      d.counters.set(counter, n - step);
      this.gp.bg(p, this.gp.queue(p, d, () => this.wearOn(p, d, key!, step)));
    } else if (mine.get(kind)! >= BATCH) this.gp.bg(p, this.gp.queue(p, d, () => this.write(d, kind)));
  }
  /** Moves one piece on a step: the wielded one first, else the first like it in the pack. */
  private async wearOn(p: PlayerState, d: PlayerData, key: string, step: number) {
    const kind = baseKey(key);
    await this.write(d, kind);
    const pct = wornPct(key) + WEAR_STEP, next = keyWithWear(kind, pct);
    let done = false;
    await this.gp.pay(p, d, (c) => {
      done = false;
      for (const place of PLACES) {
        const s = c[place].find((x) => x?.item === key);
        if (!s) continue;
        s.item = next;
        done = true;
        return;
      }
    }, `wear:${kind}`, -step);
    if (!done) return;
    const name = this.game.itemMap.get(kind)!.name.toLowerCase();
    if (pct === 100) this.gp.say(p, `Your ${name} is worn out: it works worse until you repair it at an anvil.`, 'bad');
    else if (pct === 80) this.gp.say(p, `Your ${name} is getting worn. An anvil will put it right.`, 'bad');
  }
  private async write(d: PlayerData, kind: string) {
    const mine = this.owed.get(d.characterId), n = mine?.get(kind) ?? 0;
    if (!n) return;
    mine!.delete(kind);
    await this.gp.addCounter(d, `wear:${kind}`, n);
  }
  /** Writes what is still owed, as a player leaves. */
  async flush(d: PlayerData) {
    for (const kind of [...(this.owed.get(d.characterId)?.keys() ?? [])]) await this.write(d, kind);
    this.owed.delete(d.characterId);
  }

  repair(p: PlayerState, d: PlayerData, key: string) {
    const item = this.game.itemMap.get(baseKey(key)), pct = wornPct(key);
    if (!item || !pct || !wearLimit(item)) return this.gp.say(p, 'That needs no repair.', 'bad');
    if (!this.gp.atAnvil(p, d)) return this.gp.say(p, 'You need to be next to an anvil.', 'bad');
    if (!this.gp.holds(d, key)) return this.gp.say(p, `Bring the ${item.name.toLowerCase()} with you.`, 'bad');
    return this.gp.queue(p, d, async () => {
      const renown = this.gp.renownOf(d);
      const c = repairCost(item, pct / 100, (n) => assemblyFee(n, renown)), mat = this.game.itemMap.get(c.material)!.name.toLowerCase();
      if (!this.gp.holds(d, key)) return;
      if (L.countOf(d.inv, 'coins') < c.coins) return this.gp.say(p, `The repair takes ${c.coins.toLocaleString('en-GB')} coins.`, 'bad');
      if (L.countOf(d.inv, c.material) < c.qty) return this.gp.say(p, `The repair takes ${c.qty} × ${mat}.`, 'bad');
      await this.gp.pay(p, d, (inv) => {
        const s = PLACES.flatMap((place) => inv[place]).find((x) => x?.item === key);
        if (!s) throw new L.ItemError('empty_slot', 'It is no longer there.');
        L.removeFromInventory(inv, 'coins', c.coins);
        L.removeFromInventory(inv, c.material, c.qty);
        s.item = item.key;
      });
      this.gp.say(p, `Your ${item.name.toLowerCase()} is as good as new, for ${c.coins.toLocaleString('en-GB')} coins and ${c.qty} × ${mat}.`, 'good');
    });
  }
}
