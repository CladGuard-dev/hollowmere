// The Drowned Vault: Tide-Reeve Vey's camp by Reedholm, the parties that go down, and what they bring up. The
// server decides all of it. While below, a player is taken out of the ordinary game by the shared safe-keeping
// (minigame/safekeeping.ts): their own things are never loaded, moved or at risk. What they find is only a
// list in memory until they climb out, when it is counted once into Salt Marks; drowning, giving up, losing the
// line or a restart leaves it below.
import type { GameData } from '@hollowmere/game-data';
import {
  TICK_MS, VAULT_COUNTDOWN_S, VAULT_FINDS, VAULT_NPC, VAULT_PARTY, VAULT_SHOP, VAULT_SECONDS, type ClientPacket,
} from '@hollowmere/shared';
import { DROWNED_TOMBS, stairAt } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { CrucibleStore } from '../crucible/store.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { Minigame } from '../minigame/registry.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import { layVault } from './layout.js';
import { VaultRun, loadOf, marksOf, ticks, type Delver, type RunEvent } from './run.js';

const CAMP_REACH = 12;
const WALL = 5;

interface Member { away: Away; sent: string; startTick: number }
interface Descent { run: VaultRun; members: Map<number, Member>; shut: number[]; floor: number[] }

export class DrownedVault implements Minigame {
  readonly name = 'Drowned Vault';
  private readonly waiting = new Map<number, PlayerState>();
  private countdownAt: number | null = null;
  private readonly tombs: (Descent | null)[] = Array<Descent | null>(DROWNED_TOMBS).fill(null);
  /** Players on their way down or up: they are ours until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  private readonly safe: SafeKeeping;
  private readonly camp: { x: number; y: number };

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, store: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> }, private readonly rand: () => number = Math.random,
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.safe = new SafeKeeping(engine, gp, store);
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === VAULT_NPC.key);
    this.camp = { x: i % engine.world.W, y: Math.floor(i / engine.world.W) };
  }

  private descentOf(id: number) {
    return this.tombs.find((t) => t?.members.has(id)) ?? null;
  }
  holds(id: number) {
    return this.moving.has(id) || !!this.descentOf(id);
  }

  /* ----- the camp ----- */

  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== VAULT_NPC.key) return false;
    if (this.gp.npcBeside(p, npc, VAULT_NPC.hub)) this.sendCamp(p, d, true);
    return true;
  }
  private sendCamp(p: PlayerState, d: PlayerData, open = false) {
    p.send({
      t: 'vltcamp', ...(open ? { open } : {}), queued: this.waiting.has(p.id), party: [...this.waiting.values()].map((q) => q.name),
      countdown: this.countdownAt === null ? 0 : Math.max(0, Math.ceil(((this.countdownAt - this.engine.tick) * TICK_MS) / 1000)), free: this.tombs.filter((t) => !t).length,
      marks: d.counters.get('vault_marks') ?? 0, owned: VAULT_SHOP.filter((s) => d.counters.get(`vault_own:${s.id}`)).map((s) => s.id),
    });
  }
  private tellParty() {
    for (const p of this.waiting.values()) {
      const d = this.gp.data.get(p.id);
      if (d) this.sendCamp(p, d);
    }
  }
  private atCamp(p: PlayerState) {
    return Math.max(Math.abs(p.x - this.camp.x), Math.abs(p.y - this.camp.y)) <= CAMP_REACH;
  }

  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'vlt') return false;
    if (pk.a === 'open') this.sendCamp(p, d);
    else if (pk.a === 'leave') {
      if (this.waiting.delete(p.id)) this.gp.say(p, 'You step back from the way down.');
      this.sendCamp(p, d);
      this.tellParty();
    } else if (!this.atCamp(p)) this.gp.say(p, `Find ${VAULT_NPC.name} by the sunken door near ${VAULT_NPC.hub}.`, 'bad');
    else if (pk.a === 'join') this.join(p, d);
    else if (pk.a === 'go' && this.waiting.has(p.id)) this.countdownAt = this.engine.tick;
    else if (pk.a === 'buy') this.gp.bg(p, this.buy(p, d, pk.arg ?? ''));
    return true;
  }

  private join(p: PlayerState, d: PlayerData) {
    if (this.gp.minigames.of(p.id)) return;
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    if (this.waiting.has(p.id)) return this.sendCamp(p, d);
    if (this.waiting.size >= VAULT_PARTY) return this.gp.say(p, 'That party is full. The next one goes down after it.', 'bad');
    this.waiting.set(p.id, p);
    if (this.countdownAt === null) this.countdownAt = this.engine.tick + ticks(VAULT_COUNTDOWN_S);
    this.tellParty();
  }

  private async buy(p: PlayerState, d: PlayerData, id: string) {
    const s = VAULT_SHOP.find((x) => x.id === id);
    if (!s) return;
    await this.gp.queue(p, d, async () => {
      const owned = !!d.counters.get(`vault_own:${id}`);
      // something bought once and since lost is handed back for nothing
      const price = owned ? 0 : s.marks;
      if (owned && this.gp.holds(d, id)) return this.gp.say(p, `You already carry the ${s.name}.`, 'bad');
      if ((d.counters.get('vault_marks') ?? 0) < price) return this.gp.say(p, `${s.name} costs ${s.marks} Salt Marks.`, 'bad');
      await this.gp.pay(p, d, (c) => {
        const at = c.inventory.indexOf(null);
        if (at < 0) throw new L.ItemError('inventory_full', 'Your pack is full.');
        c.inventory[at] = { item: id, qty: 1 };
      }, 'vault_marks', -price);
      // the database has it; what is held in memory has to be told too, or the same Marks would spend twice
      d.counters.set('vault_marks', (d.counters.get('vault_marks') ?? 0) - price);
      if (!owned) d.counters.set(`vault_own:${id}`, await this.gp.addCounter(d, `vault_own:${id}`, 1));
      this.gp.say(p, `${s.name} is yours.`, 'good');
      this.sendCamp(p, d);
    });
  }

  /* ----- going down ----- */

  private descend() {
    const tomb = this.tombs.indexOf(null);
    if (tomb < 0) return; // they wait; the countdown stays run out until a tomb is empty
    this.countdownAt = null;
    const going = [...this.waiting.values()].filter((p) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id) && !this.gp.minigames.of(p.id));
    this.waiting.clear();
    if (!going.length) return;
    const W = this.engine.world.W, tiles = this.engine.world.data.tiles;
    const run = new VaultRun(tomb, layVault(tomb, this.rand), this.engine.tick);
    const shut = run.layout.shut.flatMap((door) => door.tiles.map((t) => t.y * W + t.x));
    const descent: Descent = { run, members: new Map(), shut, floor: shut.map((i) => tiles[i]!) };
    for (const i of shut) tiles[i] = WALL;
    this.tombs[tomb] = descent;
    going.forEach((p, i) => this.transit(p.id, () => this.takeDown(descent, p, i)));
  }

  private transit(id: number, work: () => Promise<void>) {
    const next = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'vault crossing failed'));
    this.moving.set(id, next);
    void next.finally(() => this.moving.get(id) === next && this.moving.delete(id));
  }

  private async takeDown(descent: Descent, p: PlayerState, place: number) {
    const d = this.gp.data.get(p.id);
    // their own things, for others below to see them by; nothing is moved
    const worn = d?.inv.equipment.map((s) => s?.item ?? null) ?? [];
    let away: Away | null;
    try {
      away = await this.safe.takeAway(p, (a) => descent.members.set(p.id, { away: a, sent: '', startTick: this.engine.tick }));
    } catch (err) {
      this.gp.say(p, `${VAULT_NPC.name} cannot write your name in the ledger. You stay above; try again.`, 'bad');
      throw err;
    }
    if (!away || this.engine.players.get(p.id) !== p) return;
    const stair = stairAt(descent.run.tomb);
    this.engine.teleport(p.id, stair.x + [0, -1, 1, 0][place]!, stair.y - [1, 1, 1, 2][place]!);
    p.gear = worn;
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send({ t: 'gear', id: p.id, eq: worn });
    descent.run.add(p.id, p);
    this.sendState(descent, p.id);
    this.sendMap(descent, p);
    this.gp.say(p, 'The Reeve bars the door behind you. Your own things are safe whatever happens below.', 'level');
  }

  /* ----- below ----- */

  act(p: PlayerState, pk: ClientPacket) {
    const descent = this.descentOf(p.id);
    if (!descent || pk.t !== 'vlt') return;
    const { run } = descent, d = run.delvers.get(p.id);
    if (!d || d.out) return;
    if (pk.a === 'flee') run.flee(p.id);
    else if (pk.a === 'climb') run.climb(p.id);
    else if (pk.a === 'wheel') run.turnWheel(p.id);
    else if (pk.a === 'drop') run.cutLoose(p.id);
    else if (pk.a === 'loot' && pk.n !== undefined) this.walkToFind(p, run, pk.n);
    this.deliver(descent);
  }
  private walkToFind(p: PlayerState, run: VaultRun, n: number) {
    const f = run.reach(p.id, n);
    if (!f || Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y)) <= 1) return;
    if (!this.engine.queueMove(p.id, f.x, f.y, true)) run.moved(p.id), this.gp.say(p, "You can't reach that.", 'bad');
  }
  moved(id: number) {
    this.descentOf(id)?.run.moved(id);
  }

  private sendMap(descent: Descent, p: PlayerState) {
    const { run } = descent, W = this.engine.world.W;
    p.send({
      t: 'vltmap', tomb: run.tomb, shut: descent.shut, finds: run.finds.flatMap((f, n): [number, number, string][] => (f ? [[n, f.y * W + f.x, f.k]] : [])),
      wheel: run.layout.wheel.y * W + run.layout.wheel.x, wheelTurned: run.wheelTurned,
    });
  }
  private sendState(descent: Descent, id: number) {
    const m = descent.members.get(id), d = descent.run.delvers.get(id);
    if (!m || !d || d.out) return;
    const pk = {
      t: 'vlt' as const, on: true, secs: descent.run.left(), level: Math.round(descent.run.level * 100) / 100, breath: Math.round(d.breath * 10) / 10,
      haul: [...d.haul], marks: marksOf(d.haul), load: loadOf(d.haul), held: descent.run.held(),
    };
    const key = JSON.stringify(pk);
    if (key !== m.sent) (m.sent = key), m.away.p.send(pk);
  }

  /** Passes on what the run has to say. */
  private deliver(descent: Descent) {
    for (const e of descent.run.drain()) this.event(descent, e);
  }
  private event(descent: Descent, e: RunEvent) {
    if (e.t === 'map') {
      for (const [id, m] of descent.members) if (!descent.run.delvers.get(id)?.out) this.sendMap(descent, m.away.p);
      return;
    }
    const m = descent.members.get(e.id), d = descent.run.delvers.get(e.id);
    if (!m || !d) return;
    if (e.t === 'say') return this.gp.say(m.away.p, e.text, e.kind);
    this.transit(e.id, () => this.bringUp(descent, m, d, e.how));
  }

  private async bringUp(descent: Descent, m: Member, d: Delver, how: 'escaped' | 'drowned' | 'fled') {
    const marks = how === 'escaped' ? marksOf(d.haul) : 0;
    m.away.p.send({
      t: 'vltend', how, marks, found: d.haul.map((k) => VAULT_FINDS[k].name), deepest: d.deepest,
      seconds: Math.min(VAULT_SECONDS * 2, Math.round(((this.engine.tick - m.startTick) * TICK_MS) / 1000)),
    });
    // counted before they are home, so that it is there when their things are read back
    if (marks) await this.counters.addCounter(m.away.characterId, 'vault_marks', marks).catch((err: unknown) => this.log(err, `vault marks not paid: ${m.away.characterId} ${marks}`));
    m.away.p.send({ t: 'vlt', on: false });
    descent.members.delete(d.id);
    descent.run.delvers.delete(d.id);
    if (await this.safe.bringBack(m.away)) this.gp.say(m.away.p, marks ? `You are back above with ${marks} Salt Marks' worth.` : how === 'drowned' ? 'You wake coughing on the Reeve\'s step. What you carried is still below.' : 'You are back above, empty-handed.', marks ? 'good' : 'game');
    this.close(descent);
  }

  /** An empty tomb is put back as it was, ready for the next party. */
  private close(descent: Descent) {
    if (descent.members.size || this.tombs[descent.run.tomb] !== descent) return;
    const tiles = this.engine.world.data.tiles;
    descent.shut.forEach((i, n) => (tiles[i] = descent.floor[n]!));
    this.tombs[descent.run.tomb] = null;
  }

  /* ----- leaving the world, and each tick ----- */

  quit(id: number): Promise<void> | undefined {
    if (this.waiting.delete(id)) this.tellParty();
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const descent = this.descentOf(id), m = descent?.members.get(id);
    if (!descent || !m) return;
    descent.members.delete(id);
    descent.run.delvers.delete(id);
    await this.safe.release(m.away).catch((err: unknown) => this.log(err, 'vault not released'));
    this.close(descent);
  }

  tick() {
    const now = this.engine.tick;
    for (const [id, p] of this.waiting) if (this.engine.players.get(id) !== p || !this.atCamp(p)) {
      this.waiting.delete(id);
      if (this.engine.players.get(id) === p) this.gp.say(p, 'You have wandered from the door and lost your place.', 'bad');
      this.tellParty();
    }
    if (!this.waiting.size) this.countdownAt = null;
    else if (this.countdownAt !== null && now >= this.countdownAt) this.descend();
    else if (this.countdownAt !== null && (this.countdownAt - now) % ticks(3) === 0) this.tellParty();
    for (const descent of this.tombs) {
      if (!descent) continue;
      descent.run.tick(now);
      this.deliver(descent);
      for (const id of descent.members.keys()) this.sendState(descent, id);
      // nobody made it down
      if (!descent.members.size && !this.moving.size) this.close(descent);
    }
  }
}
