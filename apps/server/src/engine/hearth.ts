/** Gathering round a fire: who is at which hearth, what it gives them, and tending it (shared HEARTH). */
import { HEARTH } from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

export class Hearth {
  /** Who has put a log on each burning fire, the one who lit it among them. */
  private readonly tenders = new Map<number, Set<number>>();
  /** Those at work beside a hearth, and until when it counts. */
  private readonly at = new Map<number, { hearth: string; until: number }>();
  private readonly tended = new Map<number, number>();
  private readonly told = new Map<number, number>();
  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay) {}

  lit(tile: number, characterId: number) {
    this.tenders.set(tile, new Set([characterId]));
    this.blaze(tile);
  }
  /** How big a fire stands: one step for each who has fed it. */
  private size(tile: number) {
    return Math.min(HEARTH.most, this.tenders.get(tile)?.size ?? 1);
  }
  private blaze(tile: number) {
    for (const p of this.engine.players.values()) p.send({ t: 'blaze', list: [[tile, this.size(tile)]] });
  }
  /** Tells a newcomer how big the fires already burning are. */
  join(p: PlayerState) {
    const list: [number, number][] = [...this.tenders.keys()].map((tile) => [tile, this.size(tile)]);
    if (list.length) p.send({ t: 'blaze', list });
  }
  out(tile: number) {
    this.tenders.delete(tile);
  }
  leave(id: number) {
    this.at.delete(id);
    this.tended.delete(id);
    this.told.delete(id);
  }
  reach(tile: number) {
    return HEARTH.reach + Math.min(HEARTH.moreReach, Math.max(0, (this.tenders.get(tile)?.size ?? 1) - 1));
  }
  /** The hearth a player stands at: a burning fire within its reach, else a soul wick carried alight close by. */
  near(p: PlayerState): string | null {
    const W = this.engine.world.W;
    for (const tile of this.gp.fires.keys()) {
      if (Math.max(Math.abs((tile % W) - p.x), Math.abs(Math.floor(tile / W) - p.y)) <= this.reach(tile)) return `fire:${tile}`;
    }
    for (const o of this.engine.playersWithin(p.x, p.y, HEARTH.reach)) if (this.gp.wickAlight(o.id)) return `wick:${o.id}`;
    return null;
  }
  /** Called for each thing cooked, made or repaired: counts them as part of the company at the hearth. */
  worked(p: PlayerState): boolean {
    const hearth = this.near(p);
    if (!hearth) return false;
    this.at.set(p.id, { hearth, until: this.engine.tick + HEARTH.lastsTicks });
    this.tell(p);
    return true;
  }
  /** How many are at work round this player's hearth, themselves included; none if they are not. */
  company(id: number) {
    const mine = this.at.get(id);
    if (!mine || mine.until <= this.engine.tick) return 0;
    let n = 0;
    for (const o of this.at.values()) if (o.hearth === mine.hearth && o.until > this.engine.tick) n++;
    return Math.min(HEARTH.most, n);
  }
  /** How much faster health and Focus come back: 1 for no help. */
  recovery(id: number) {
    return 1 + HEARTH.recover * this.company(id);
  }
  private tell(p: PlayerState) {
    const n = this.company(p.id);
    if ((this.told.get(p.id) ?? 0) === n) return;
    this.told.set(p.id, n);
    p.send({ t: 'hearth', n });
  }
  tick() {
    if (this.engine.tick % 5) return;
    for (const [id, a] of this.at) {
      const p = this.engine.players.get(id);
      // walking away from the fire ends it at once
      if (!p || a.until <= this.engine.tick || this.near(p) !== a.hearth) this.at.delete(id);
      if (p) this.tell(p);
    }
  }

  /** A log on someone's fire: it burns longer, and each new pair of hands widens its reach. */
  tend(p: PlayerState, d: PlayerData, tile: number) {
    const ends = this.gp.fires.get(tile), W = this.engine.world.W;
    if (ends === undefined) return this.gp.say(p, 'That fire has gone out.', 'bad');
    if (Math.max(Math.abs((tile % W) - p.x), Math.abs(Math.floor(tile / W) - p.y)) > HEARTH.reach) return this.gp.say(p, 'Stand closer to the fire.', 'bad');
    if (this.engine.tick - (this.tended.get(p.id) ?? -HEARTH.tendEveryTicks) < HEARTH.tendEveryTicks) return;
    const logs = d.inv.inventory.find((s) => s?.item.endsWith('_logs'))?.item;
    if (!logs) return this.gp.say(p, 'You have no logs to put on it.', 'bad');
    this.tended.set(p.id, this.engine.tick);
    return this.gp.pay(p, d, (c) => L.removeFromInventory(c, logs, 1)).then(() => {
      if (!this.gp.fires.has(tile)) return;
      this.gp.fires.set(tile, Math.min(this.engine.tick + HEARTH.longestTicks, Math.max(ends, this.gp.fires.get(tile)!) + HEARTH.logTicks));
      (this.tenders.get(tile) ?? this.tenders.set(tile, new Set()).get(tile)!).add(d.characterId);
      this.blaze(tile);
      this.gp.say(p, 'You feed the fire. It burns on.', 'good');
    });
  }
}
