/*
 * Taking a player out of the ordinary world for a minigame and bringing them back, without ever moving an
 * item. While away their gameplay data is unloaded and only `back` is saved for them; the Phantom Vault row
 * brings them home if the server stops under them. Every minigame uses this and no other way.
 */
import { randomUUID } from 'node:crypto';
import * as L from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { CrucibleStore, VaultReturn } from '../crucible/store.js';

export interface Away {
  p: PlayerState; characterId: number; name: string; mode: PlayerData['mode']; role: PlayerData['role'];
  /** Where and how they were: what is saved, and what they come back to. */
  back: VaultReturn;
  boosts: [string, { amount: number; left: number }][];
  snapshotId: string;
}

/** Those being written into the vault right now, by whichever minigame: nobody is taken twice. */
const taking = new WeakSet<PlayerState>();

export class SafeKeeping {
  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly store: CrucibleStore, private readonly now: () => number = Date.now) {}

  /**
   * Writes them into the vault and unloads their things. Null if they are no longer here to take; throws if
   * the vault cannot be written, and then nothing has changed. `held` runs as soon as they are yours, before
   * the unload is waited for. Afterwards: teleport them, dress them (p.gear and a `gear` packet).
   */
  async takeAway(p: PlayerState, held?: (away: Away) => void): Promise<Away | null> {
    const d = this.gp.data.get(p.id);
    if (!d || d.leaving || p.away || taking.has(p) || this.engine.players.get(p.id) !== p) return null;
    taking.add(p);
    p.path = [];
    const back: VaultReturn = { x: p.x, y: p.y, hp: d.hp, energy: p.energy };
    const snapshotId = randomUUID();
    try {
      await this.store.vault(d.characterId, {
      returnTo: back, snapshotId, playerId: String(p.id), savedAtMs: this.now(), skullState: this.gp.pvp.skullOf(d),
      equippedSlots: Object.fromEntries(d.inv.equipment.map((s, i) => [String(i), s?.item ?? null])), inventoryItemIds: d.inv.inventory.flatMap((s) => (s ? [s.item] : [])), hp: d.hp,
      });
    } catch (err) {
      taking.delete(p);
      throw err;
    }
    // from here on only where they stood is ever saved for them
    p.away = back;
    taking.delete(p);
    const away: Away = {
      p, characterId: d.characterId, name: p.name, mode: d.mode, role: d.role, back, snapshotId,
      boosts: [...d.boosts].map(([k, b]) => [k, { amount: b.amount, left: b.until - this.engine.tick }]),
    };
    held?.(away);
    await this.gp.leave(p.id);
    if (this.engine.players.get(p.id) !== p) return away;
    p.run = false;
    p.work = null;
    p.steed = null;
    p.rootUntil = p.slowUntil = 0;
    p.gait = p.strain = 1;
    p.easeUntil = p.warmUntil = 0;
    p.energy = 10_000;
    for (const o of this.seeing(p)) o.send({ t: 'steed', id: p.id, mount: null, pet: null }), o.send({ t: 'work', id: p.id, skill: null, tool: null, x: 0, y: 0 });
    return away;
  }

  /** Home again, with everything they had. False if they have gone, and then only the vault row is struck. */
  async bringBack(away: Away): Promise<boolean> {
    const { p, back } = away;
    // gone already: the engine saves their place from `away`
    if (this.engine.players.get(p.id) !== p) return await this.release(away), false;
    p.path = [];
    p.gear = null;
    p.rootUntil = p.slowUntil = 0;
    p.energy = back.energy;
    this.engine.teleport(p.id, back.x, back.y);
    for (const o of this.seeing(p)) o.send({ t: 'gear', id: p.id, eq: Array<null>(L.EQUIP_SLOTS.length).fill(null) });
    await this.gp.join(p, away.characterId, back.hp, away.mode, away.role, p.look ?? null);
    const d = this.gp.data.get(p.id);
    if (d) for (const [k, b] of away.boosts) if (b.left > 0) d.boosts.set(k as never, { amount: b.amount, until: this.engine.tick + b.left });
    if (d && away.boosts.length) this.gp.sendBoosts(p, d);
    p.away = null;
    p.dirty = true;
    await this.release(away);
    return true;
  }

  /** For a quit: the ordinary save has their place, so the vault row is no longer wanted. */
  release(away: Away) {
    return this.store.release(away.characterId);
  }

  private seeing(p: PlayerState) {
    return [...this.engine.players.values()].filter((o) => o === p || o.visible.has(p.id));
  }
}
