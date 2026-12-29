// The last quest's own rules: who may pass the Sovereign Hall's door, the cape and its trim, and what
// happens when the Chronicle is finished. Only made when the finale is in the game (game-data `finale`).
import { CAPE, CAPE_TRIMMED, FINALE_ID, type Deed, type GameData } from '@hollowmere/game-data';
import { SOVEREIGN_NAME, inSovereign, raiseSovereign, type Sovereign, type WorldObject } from '@hollowmere/world';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';

export class Finale {
  readonly hall: Sovereign;
  private readonly walking = new Set<number>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly items: ItemService, private readonly game: GameData) {
    this.hall = raiseSovereign(engine.world);
  }

  private done(d: PlayerData) {
    return !!d.deeds.get(FINALE_ID)?.done;
  }
  /** Those who finished, and those on the last step: the book has to be carried in. */
  mayEnter(d: PlayerData) {
    const row = d.deeds.get(FINALE_ID);
    return !!row && (row.done || row.step === this.game.deedMap.get(FINALE_ID)!.steps.length - 1);
  }
  /** Staff unticked the last quest: nobody stays in a hall whose door would not open for them. */
  expel(p: PlayerState, d: PlayerData) {
    if (inSovereign(this.hall, p.x, p.y) && !this.mayEnter(d)) this.engine.teleport(p.id, this.hall.outside.x, this.hall.outside.y);
  }
  wearsCape(d: PlayerData) {
    const worn = d.inv.equipment[L.EQUIP_SLOTS.indexOf('back')]?.item;
    return worn === CAPE || worn === CAPE_TRIMMED;
  }

  async join(p: PlayerState, d: PlayerData) {
    if (inSovereign(this.hall, p.x, p.y) && !this.mayEnter(d)) this.engine.teleport(p.id, this.hall.outside.x, this.hall.outside.y);
    await this.syncCape(p, d);
  }
  leave(id: number) {
    this.walking.delete(id);
  }
  onMove(id: number) {
    this.walking.delete(id);
  }

  interact(p: PlayerState, d: PlayerData, tile: number, o: WorldObject): boolean {
    if (o.t !== 'sovereign') return false;
    d.action = null;
    if (!this.gp.walkNextTo(p, tile)) this.gp.say(p, "You can't reach that.", 'bad');
    else if (o.k !== 'door') this.gp.say(p, o.k === 'lectern' ? 'The lectern where the Chronicle rests. The names run further down the page than the page goes.' : 'Cold stone, older than the town.');
    else if (p.path.length) this.walking.add(p.id);
    else this.pass(p, d);
    return true;
  }
  tick() {
    for (const id of this.walking) {
      const p = this.engine.players.get(id), d = this.gp.data.get(id);
      if (!p || !d) { this.walking.delete(id); continue; }
      if (p.path.length) continue;
      this.walking.delete(id);
      if (Math.max(Math.abs(p.x - this.hall.door.x), Math.abs(p.y - this.hall.door.y)) <= 1) this.pass(p, d);
    }
  }
  private pass(p: PlayerState, d: PlayerData) {
    if (inSovereign(this.hall, p.x, p.y)) return this.land(p, d, this.hall.outside, 'The great door shuts behind you.');
    if (!this.mayEnter(d)) return this.gp.say(p, 'The door does not give. It opens for a finished Chronicle, and yours is not.', 'bad');
    this.land(p, d, this.hall.inside, `You step into the ${SOVEREIGN_NAME}.`);
  }
  private land(p: PlayerState, d: PlayerData, at: { x: number; y: number }, line: string) {
    this.gp.combat.stop(p.id);
    d.action = null;
    this.engine.teleport(p.id, at.x, at.y);
    this.gp.say(p, line, 'good');
  }

  /** The last hand-over pays the cape, so there must be somewhere to put it. */
  canFinish(p: PlayerState, d: PlayerData, def: Deed, step: number) {
    if (def.id !== FINALE_ID || step !== def.steps.length - 1 || L.freeSlots(d.inv)) return true;
    this.gp.say(p, 'Make room in your pack first. There is something for you to take away.', 'bad');
    return false;
  }

  /**
   * Keeps a finisher's cape right: one is given if they have none anywhere, and a plain one is made gilded.
   */
  async syncCape(p: PlayerState, d: PlayerData) {
    if (!this.done(d)) return;
    const stacks = (c: L.Containers) => [...c.inventory, ...c.bank, ...c.equipment, ...c.mount];
    const owns = stacks(d.inv).some((s) => s?.item === CAPE_TRIMMED), stale = stacks(d.inv).some((s) => s?.item === CAPE);
    if (owns && !stale) return;
    const { state } = await this.items.mutate(d.characterId, (c) => {
      for (const s of stacks(c)) if (s?.item === CAPE) s.item = CAPE_TRIMMED;
      if (stacks(c).some((s) => s?.item === CAPE_TRIMMED)) return;
      if (L.freeSlots(c)) L.addToInventory(this.game, c, CAPE_TRIMMED, 1);
      else c.bank.push({ item: CAPE_TRIMMED, qty: 1 });
    }, 'finale.cape');
    d.inv = state;
    this.gp.sendItems(p, d);
    if (stale) this.gp.say(p, 'Gold returns to the edges of your Chronicle Cape.', 'level');
  }

  /** A quest was just finished: the last one brings the cape, and is news for everyone. */
  async finished(p: PlayerState, d: PlayerData, def: Deed) {
    await this.syncCape(p, d);
    if (def.id !== FINALE_ID) return;
    p.send({ t: 'finale', name: p.name, deeds: this.game.deeds.filter((q) => d.deeds.get(q.id)?.done).map((q) => q.name) });
    // the crier tells it, and keeps the name back if asked
    if (this.gp.news) return this.gp.news.cape(d);
    for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name} has completed the Chronicle of Wyrdmere.` });
  }
}
