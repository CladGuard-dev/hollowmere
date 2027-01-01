// The Ashen Crucible: the queue at Marshal Cael's skiff, the crossing, the closing Gloom Ring, what is found,
// the fighting and the way home. The server decides all of it.
//
// While a player is over the water they are taken out of the ordinary game altogether (Gameplay.leave): no
// packet of theirs can reach their pack, bank, trades or the Exchange, because none of that is loaded. They
// remain only a figure the engine moves. What they fight with lives here, in memory, and dies with the match.
import { randomUUID } from 'node:crypto';
import type { GameData } from '@hollowmere/game-data';
import {
  CRUCIBLE_CONSUMABLES, CRUCIBLE_COUNTDOWN_S, CRUCIBLE_EARLY_PLAYERS, CRUCIBLE_EARLY_WAIT_S, CRUCIBLE_HP, CRUCIBLE_MAX_PLAYERS, CRUCIBLE_MIN_PLAYERS, CRUCIBLE_NPC, CRUCIBLE_SHOP, CRUCIBLE_TIMEOUT_S,
  GLOOM, GLOOM_BITE_TICKS, TICK_MS, crucibleMarks, type ClientPacket, type CrucibleConsumable, type CrucibleMatchResult, type CrucibleMatchState, type GloomPhase, type ServerPacket,
} from '@hollowmere/shared';
import { CRUCIBLE_CENTRE, inCrucible, planCrucible, type CrucibleContainer } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import { ARMOUR_SLOTS, KINDS, lootTables, starter, tierPower, weaponHit, weaponScore, type Loot, type Weapon } from './loot.js';
import type { CrucibleStore } from './store.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import type { Minigame } from '../minigame/registry.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const DROP_TICKS = ticks(5);
const QUEUE_REACH = 14;
const HEAVY_TICKS = 4, HEAVY_REST = ticks(8), BREAK_REST = ticks(10), BREAK_REACH = 5, REEL_TICKS = 3;
const PIN_TICKS = ticks(2.4), ENERGY_COST = 50, BAG = 3;
const WARD_WICK = ticks(12), WARD_LANTERN = ticks(6), LANTERN_REST = ticks(60);
const HEAL = { vial: 35, bread: 18 } as const;
const EAT_REST = { vial: ticks(3), bread: ticks(5), wick: ticks(2), dip: ticks(1) } as const;
/** The same two meeting again within this long are worth less each time. */
const REPEAT_MS = 2 * 3600_000;

interface Fighter extends Away {
  id: number;
  hp: number; energy: number; armed: boolean;
  weapons: Weapon[]; held: number;
  worn: Partial<Record<(typeof ARMOUR_SLOTS)[number], string>>;
  cons: Record<CrucibleConsumable, number>; dips: number; coated: number;
  target: number | null; wait: number; eatAt: number;
  cast: { at: number; target: number } | null; heavyAt: number; breakAt: number; reelUntil: number;
  bleed: { left: number; next: number; by: number } | null;
  wardUntil: number; lanternAt: number; wasOutside: boolean;
  lootAt: number | null;
  kills: number; paid: number; damage: number; byWeapon: Map<string, number>;
  sent: string;
  alive: boolean;
}

interface Match {
  id: string; state: CrucibleMatchState; startedAt: number; startTick: number; liveTick: number;
  total: number; staffTest: boolean; marksOn: boolean;
  /** The Ember Hour's share of Marks, fixed as the match starts. */
  ember: number;
  phase: GloomPhase; phaseTick: number;
  ring: { x: number; y: number; r: number }; from: { x: number; y: number; r: number }; centres: { x: number; y: number }[];
  opened: Set<number>;
  piles: Map<number, Loot[]>;
  eliminated: number[];
}

export class Crucible implements Minigame {
  readonly name = 'Crucible';
  private readonly keep: SafeKeeping;
  private readonly queued = new Map<number, PlayerState>();
  private readonly fighters = new Map<number, Fighter>();
  /** Players on their way over or back: they belong to the arena until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  private match: Match | null = null;
  /** The tick each took their place; only those still in the queue count. */
  private readonly since = new Map<number, number>();
  private countdownAt: number | null = null;
  min = CRUCIBLE_MIN_PLAYERS;
  private readonly plan = planCrucible();
  private readonly containers = new Map<number, CrucibleContainer>();
  private readonly roll: ReturnType<typeof lootTables>;
  private readonly repeats = new Map<string, { n: number; until: number }>();
  private calledAt = -1e9;
  private camp: { x: number; y: number };
  /** The last results, for tests and staff. */
  readonly results: CrucibleMatchResult[] = [];
  now = () => Date.now();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly store: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> }, private readonly rand: () => number = Math.random,
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.roll = lootTables(game, rand);
    this.keep = new SafeKeeping(engine, gp, store, () => this.now());
    const W = engine.world.W;
    for (const c of this.plan.containers) this.containers.set(c.y * W + c.x, c.k);
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === CRUCIBLE_NPC.key);
    this.camp = { x: i % W, y: Math.floor(i / W) };
  }

  /** A database that is down at boot leaves the default in place; it must not stop the server starting. */
  async start() {
    this.min = (await this.store.setting('min').catch((err: unknown) => (this.log(err, 'crucible settings unreadable'), null))) ?? CRUCIBLE_MIN_PLAYERS;
  }

  /** True while the island is the Gloom's; and the other way about, when a squad match has it. */
  get running() {
    return !!this.match;
  }
  blocked: () => boolean = () => false;

  /** True while this player's packets are the arena's to answer. */
  holds(id: number) {
    return this.fighters.has(id) || this.moving.has(id);
  }
  /** How many it takes once they have waited; never more than the full number. */
  private get early() {
    return Math.min(CRUCIBLE_EARLY_PLAYERS, this.min);
  }
  private waitedEnough() {
    let n = 0;
    for (const id of this.queued.keys()) if (this.engine.tick - this.since.get(id)! >= ticks(CRUCIBLE_EARLY_WAIT_S)) n++;
    return n >= this.early;
  }
  private atCamp(p: PlayerState, reach = QUEUE_REACH) {
    return Math.max(Math.abs(p.x - this.camp.x), Math.abs(p.y - this.camp.y)) <= reach;
  }

  /* ----- the camp ----- */

  /** Marshal Cael has been spoken to. */
  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== CRUCIBLE_NPC.key) return false;
    if (this.gp.npcBeside(p, npc, CRUCIBLE_NPC.hub)) this.sendCamp(p, d, true);
    return true;
  }
  private sendCamp(p: PlayerState, d: PlayerData, open = false) {
    p.send({
      t: 'crucamp', ...(open ? { open } : {}), queued: this.queued.has(p.id), count: this.queued.size, min: this.min, early: this.early, max: CRUCIBLE_MAX_PLAYERS,
      countdown: this.countdownAt === null ? 0 : Math.ceil(((this.countdownAt - this.engine.tick) * TICK_MS) / 1000), match: !!this.match,
      marks: d.counters.get('cru_marks') ?? 0, owned: CRUCIBLE_SHOP.filter((s) => d.counters.get(`cru_own:${s.id}`)).map((s) => s.id), tokens: d.counters.get('cru_repair') ?? 0,
    });
  }
  private tellQueue() {
    for (const p of this.queued.values()) {
      const d = this.gp.data.get(p.id);
      if (d) this.sendCamp(p, d);
    }
  }

  /** A packet from a player in the ordinary world. */
  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'cru') return false;
    this.ask(p, d, pk);
    return true;
  }
  private ask(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'cru' }>) {
    if (pk.a === 'open') return this.sendCamp(p, d);
    if (pk.a === 'leave') {
      if (this.queued.delete(p.id)) this.gp.say(p, 'You step back from the skiff.');
      this.sendCamp(p, d);
      return this.tellQueue();
    }
    if (!this.atCamp(p)) return this.gp.say(p, `Find ${CRUCIBLE_NPC.name} at the staging camp on the shore by ${CRUCIBLE_NPC.hub}.`, 'bad');
    if (pk.a === 'join') return this.join(p, d);
    if (pk.a === 'buy') return this.gp.bg(p, this.buy(p, d, pk.arg ?? ''));
    if (pk.a === 'mend') return this.gp.bg(p, this.mend(p, d));
  }

  private join(p: PlayerState, d: PlayerData) {
    if (this.gp.minigames.of(p.id)) return;
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    if (this.queued.size >= CRUCIBLE_MAX_PLAYERS) return this.gp.say(p, 'The skiff is full. Wait for the next crossing.', 'bad');
    if (this.queued.has(p.id)) return this.sendCamp(p, d);
    this.queued.set(p.id, p);
    this.since.set(p.id, this.engine.tick);
    this.gp.say(p, this.match ? 'A crossing is already under way. You are first for the next one: stay by the camp.' : `You take a place by the skiff: ${this.queued.size} of ${this.min} waiting. ${this.early < this.min ? `With ${this.early} or more, the skiffs leave after ${CRUCIBLE_EARLY_WAIT_S / 60} minutes. ` : ''}Stay by the camp.`, 'good');
    this.tellQueue();
    if (!this.match && this.queued.size < this.early && this.engine.tick - this.calledAt > ticks(300)) {
      this.calledAt = this.engine.tick;
      for (const q of this.engine.players.values()) q.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name} waits at the Ferryman's skiff by ${CRUCIBLE_NPC.hub}. The Ashen Crucible minigame needs ${this.early - this.queued.size} more.` });
    }
  }

  /** `/crucible start|min N|status` from the chat box. True if it was ours. */
  command(p: PlayerState, role: string, text: string): boolean {
    const [cmd, a, b] = text.slice(1).trim().split(/\s+/);
    if (cmd?.toLowerCase() !== 'crucible') return false;
    if (role !== 'admin') return this.gp.say(p, 'Only an admin can do that.', 'bad'), true;
    if (a === 'min' && b) {
      const n = Math.round(Number(b));
      if (!(n >= 1 && n <= CRUCIBLE_MAX_PLAYERS)) return this.gp.say(p, `Give a number from 1 to ${CRUCIBLE_MAX_PLAYERS}.`, 'bad'), true;
      this.min = n;
      this.gp.bg(p, this.store.set('min', n));
      this.gp.say(p, `The skiff now leaves at once with ${n} waiting, or with ${this.early} after ${CRUCIBLE_EARLY_WAIT_S / 60} minutes.`, 'good');
      this.tellQueue();
    } else if (a === 'start') {
      if (this.match) this.gp.say(p, 'A match is already running.', 'bad');
      else if (!this.queued.size) this.gp.say(p, 'Nobody is waiting at the skiff. Join at Marshal Cael first.', 'bad');
      else this.begin(true);
    } else this.gp.say(p, `Waiting: ${this.queued.size}. Needed: ${this.min}, or ${this.early} after ${CRUCIBLE_EARLY_WAIT_S / 60} minutes. ${this.match ? `A match is running with ${this.alive().length} alive.` : 'No match is running.'} Use /crucible start or /crucible min <number>.`);
    return true;
  }

  /* ----- the camp stall ----- */

  private async buy(p: PlayerState, d: PlayerData, id: string) {
    const s = CRUCIBLE_SHOP.find((x) => x.id === id);
    if (!s) return;
    await this.gp.queue(p, d, async () => {
      const owned = !!d.counters.get(`cru_own:${id}`);
      const item = s.kind === 'cloak' || s.kind === 'lantern' ? id : null;
      if (owned && s.kind === 'emote') return this.gp.say(p, 'You already know that one.', 'bad');
      // something bought once and since lost is handed back for nothing
      const price = owned ? 0 : s.marks;
      if (owned && item && this.gp.holds(d, item)) return this.gp.say(p, `You already carry the ${s.name}.`, 'bad');
      if ((d.counters.get('cru_marks') ?? 0) < price) return this.gp.say(p, `${s.name} costs ${s.marks} Crucible Marks.`, 'bad');
      if (item) {
        await this.gp.pay(p, d, (c) => {
        const at = c.inventory.indexOf(null);
        if (at < 0) throw new L.ItemError('inventory_full', 'Your pack is full.');
        c.inventory[at] = { item, qty: 1 };
      }, 'cru_marks', -price);
        d.counters.set('cru_marks', (d.counters.get('cru_marks') ?? 0) - price);
      } else await this.count(d, 'cru_marks', -price);
      if (s.kind === 'repair') await this.count(d, 'cru_repair', 1);
      else if (!owned) await this.count(d, `cru_own:${id}`, 1);
      if (s.kind === 'emote') this.gp.sendEmotes(p, d);
      this.gp.say(p, `${s.name} is yours.`, 'good');
      this.sendCamp(p, d);
    });
  }
  /** Written down, and known at once: the price check and the panel read the copy in memory. */
  private async count(d: PlayerData, key: string, n: number) {
    d.counters.set(key, await this.gp.addCounter(d, key, n));
  }
  /** A repair token: puts the first worn piece you hold right. */
  private async mend(p: PlayerState, d: PlayerData) {
    await this.gp.queue(p, d, async () => {
      if (!d.counters.get('cru_repair')) return this.gp.say(p, 'You have no repair token.', 'bad');
      const worn = [...d.inv.equipment, ...d.inv.inventory].find((s) => s && /~w\d+/.test(s.item));
      if (!worn) return this.gp.say(p, 'Nothing you carry needs repair.', 'bad');
      const key = worn.item, clean = key.replace(/~w\d+/, '');
      await this.gp.pay(p, d, (c) => {
        const s = [...c.equipment, ...c.inventory].find((x) => x?.item === key);
        if (!s) throw new L.ItemError('empty_slot', 'It is no longer there.');
        s.item = clean;
      }, 'cru_repair', -1);
      d.counters.set('cru_repair', (d.counters.get('cru_repair') ?? 0) - 1);
      this.gp.say(p, `Your ${this.game.itemMap.get(clean)?.name.toLowerCase() ?? 'piece'} is as good as new.`, 'good');
      this.sendCamp(p, d);
    });
  }

  /* ----- crossing over ----- */

  private begin(staffTest: boolean) {
    if (this.blocked()) return;
    const going = [...this.queued.values()].filter((p) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id) && !this.gp.minigames.of(p.id)).slice(0, CRUCIBLE_MAX_PLAYERS);
    this.countdownAt = null;
    if (!going.length) return;
    for (const p of going) this.queued.delete(p.id);
    const C = CRUCIBLE_CENTRE, drift = (r: number) => Math.round((this.rand() * 2 - 1) * r);
    const second = { x: C.x + drift(10), y: C.y + drift(10) };
    const centres = [{ ...C }, second, { x: C.x + drift(6), y: C.y + drift(6) }, { ...C }, { ...C }];
    const m: Match = {
      id: randomUUID(), state: 'DROPPING', startedAt: this.now(), startTick: this.engine.tick, liveTick: this.engine.tick + DROP_TICKS, total: going.length, staffTest, ember: this.gp.ember?.crucibleTimes() ?? 1,
      // accounts from one address cannot earn off each other
      marksOn: going.length === 1 ? staffTest : new Set(going.map((p) => p.ipMark ?? p.id)).size > 1,
      phase: 1, phaseTick: this.engine.tick + DROP_TICKS, ring: { ...C, r: GLOOM[0]!.radiusTiles }, from: { ...C, r: GLOOM[0]!.radiusTiles }, centres, opened: new Set(), piles: new Map(), eliminated: [],
    };
    this.match = m;
    const spots = [...this.plan.drops];
    const gap = Math.max(1, Math.floor(spots.length / going.length)), turn = Math.floor(this.rand() * spots.length);
    going.forEach((p, i) => this.transit(p.id, () => this.cross(m, p, spots[(turn + i * gap) % spots.length]!)));
    this.tellQueue();
  }

  private transit(id: number, work: () => Promise<void>) {
    const run = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'crucible crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }

  private async cross(m: Match, p: PlayerState, to: { x: number; y: number }) {
    let f: Fighter | null = null;
    let away: Away | null;
    try {
      away = await this.keep.takeAway(p, (a) => {
        f = {
          ...a, id: p.id, hp: CRUCIBLE_HP, energy: 100, armed: false, weapons: [starter()], held: 0, worn: { offhand: 'tallow_lantern' },
          cons: { vial: 0, bread: 1, wick: 0, dip: 0 }, dips: 0, coated: 0, target: null, wait: 0, eatAt: 0, cast: null, heavyAt: 0, breakAt: 0, reelUntil: 0, bleed: null,
          wardUntil: 0, lanternAt: 0, wasOutside: false, lootAt: null, kills: 0, paid: 0, damage: 0, byWeapon: new Map(), sent: '', alive: true,
        };
        this.fighters.set(p.id, f);
      });
    } catch (err) {
      // nothing is written down, so nobody is taken anywhere
      m.total--;
      this.gp.say(p, 'The Ferryman cannot write your name in his book. You stay ashore; try again.', 'bad');
      throw err;
    }
    if (!away || !f) return void (m.total--);
    if (this.engine.players.get(p.id) !== p) return;
    p.rootUntil = m.liveTick;
    this.engine.teleport(p.id, to.x, to.y);
    this.dress(f);
    this.sendMap(f);
    this.gp.say(p, 'The Ferryman puts you ashore in the Ashen Crucible. Your own things are held safe until you return.', 'level');
  }

  private dress(f: Fighter) {
    // the same order as everyone's worn things (EQUIP_SLOTS), so each piece is drawn where it belongs
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    eq[0] = f.weapons[f.held]!.key;
    for (const slot of ARMOUR_SLOTS) if (f.worn[slot]) eq[EQUIP_SLOTS.indexOf(slot)] = f.worn[slot]!;
    if (KINDS[f.weapons[f.held]!.kind].two) eq[EQUIP_SLOTS.indexOf('offhand')] = null;
    f.p.gear = eq;
    for (const o of this.engine.players.values()) if (o === f.p || o.visible.has(f.id)) o.send({ t: 'gear', id: f.id, eq });
  }

  /* ----- in the arena ----- */

  private alive() {
    return [...this.fighters.values()].filter((f) => f.alive);
  }
  moved(id: number) {
    const f = this.fighters.get(id);
    if (!f) return;
    f.target = null;
    f.lootAt = null;
    f.cast = null;
  }

  /** A packet from a player who is over the water. Everything else they send is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const f = this.fighters.get(p.id), m = this.match;
    if (!f || !f.alive || !m) return;
    const now = this.engine.tick;
    if (pk.t === 'attack') {
      const o = this.fighters.get(pk.npcId);
      if (!o || !o.alive || o === f) return;
      if (now < m.liveTick) return this.gp.say(p, 'Not yet: the skiffs are still landing.', 'bad');
      f.target = o.id;
      f.lootAt = null;
      p.path = [];
      return;
    }
    if (pk.t !== 'cru') return;
    if (pk.a === 'forfeit') return this.leaveMatch(f, 'forfeit', null);
    if (now < m.liveTick || now < f.reelUntil) return;
    if (pk.a === 'loot' && pk.n !== undefined) return this.reach(f, pk.n);
    if (pk.a === 'use') return this.use(f, pk.arg as CrucibleConsumable);
    if (pk.a === 'swap' && pk.n !== undefined && f.weapons[pk.n]) {
      f.held = pk.n;
      f.cast = null;
      f.wait = Math.max(f.wait, 1);
      return this.dress(f);
    }
    if (pk.a === 'heavy') {
      const o = f.target === null ? null : this.fighters.get(f.target);
      if (!o?.alive) return this.gp.say(p, 'Choose someone to strike first.', 'bad');
      if (now < f.heavyAt || f.cast) return;
      if (!this.inRange(f, o)) return this.gp.say(p, 'Get closer before you wind up.', 'bad');
      f.cast = { at: now + HEAVY_TICKS, target: o.id };
      f.heavyAt = now + HEAVY_REST;
      p.path = [];
      this.gp.say(o.p, `${f.name} winds up a heavy blow. Interrupt it, or get clear!`, 'bad');
      return;
    }
    if (pk.a === 'interrupt') {
      if (now < f.breakAt) return;
      const casting = this.alive().filter((o) => o !== f && o.cast && cheb(f.p, o.p) <= BREAK_REACH);
      const o = casting.find((x) => x.cast!.target === f.id) ?? casting[0];
      f.breakAt = now + BREAK_REST;
      if (!o) return this.gp.say(p, 'There is nothing to interrupt.', 'bad');
      o.cast = null;
      o.reelUntil = now + REEL_TICKS;
      o.p.rootUntil = now + REEL_TICKS;
      o.p.path = [];
      this.gp.say(p, `You break ${o.name}'s blow. They stagger.`, 'good');
      this.gp.say(o.p, `${f.name} breaks your blow. You stagger.`, 'bad');
      return;
    }
    if (pk.a === 'special') {
      if (f.energy < ENERGY_COST && !f.armed) return this.gp.say(p, 'Not enough energy for a special.', 'bad');
      f.armed = !f.armed;
    }
  }

  private use(f: Fighter, k: CrucibleConsumable) {
    const now = this.engine.tick;
    if (!(k in CRUCIBLE_CONSUMABLES) || !f.cons[k] || now < f.eatAt) return;
    if ((k === 'vial' || k === 'bread') && f.hp >= CRUCIBLE_HP) return this.gp.say(f.p, 'You are unhurt.');
    if (k === 'dip') {
      const thrown = f.weapons[f.held]!.kind;
      if (thrown !== 'knife' && thrown !== 'dart') return this.gp.say(f.p, 'Take knives or darts in hand to dip them.', 'bad');
      f.coated = 8;
    } else if (k === 'wick') f.wardUntil = now + WARD_WICK;
    else f.hp = Math.min(CRUCIBLE_HP, f.hp + HEAL[k]);
    f.cons[k]--;
    f.eatAt = now + EAT_REST[k];
    f.wait = Math.max(f.wait, 2);
  }

  /** Walks to a container or a fallen pack and takes what is better than what they have. */
  private reach(f: Fighter, tile: number) {
    const m = this.match!;
    if (!(this.containers.has(tile) && !m.opened.has(tile)) && !m.piles.has(tile)) return this.gp.say(f.p, 'Nothing is left there.', 'bad');
    const W = this.engine.world.W, x = tile % W, y = Math.floor(tile / W);
    f.target = null;
    f.lootAt = tile;
    if (Math.max(Math.abs(f.p.x - x), Math.abs(f.p.y - y)) <= 1) return this.open(f);
    const spot = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ x: x + a!, y: y + b! }))
      .filter((s) => this.engine.world.passable(s.x, s.y)).sort((a, b) => cheb(a, f.p) - cheb(b, f.p))[0];
    if (!spot || !this.engine.queueMove(f.id, spot.x, spot.y, true)) f.lootAt = null, this.gp.say(f.p, "You can't reach that.", 'bad');
  }
  private open(f: Fighter) {
    const m = this.match!, tile = f.lootAt!;
    f.lootAt = null;
    const pile = m.piles.get(tile);
    let found: Loot[];
    if (pile) found = pile, m.piles.delete(tile);
    else if (this.containers.has(tile) && !m.opened.has(tile)) found = this.roll(this.containers.get(tile)!), m.opened.add(tile);
    else return this.gp.say(f.p, 'Someone was here first.', 'bad');
    const took = found.map((l) => this.take(f, l)).filter((s): s is string => !!s);
    this.gp.say(f.p, took.length ? `You take: ${took.join(', ')}.` : 'Nothing here is better than what you carry.', took.length ? 'good' : 'game');
    this.dress(f);
    for (const o of this.fighters.values()) this.sendMap(o);
  }

  private nameOf(key: string) {
    return this.game.itemMap.get(key)?.name ?? key;
  }
  private guard(key: string | undefined) {
    const i = key ? this.game.itemMap.get(key) : null, e = i?.equip;
    if (!e) return 0;
    return e.defence + e.magicDefence * 0.4 + (i!.look?.tier ?? 1) * 0.5;
  }
  /** Puts one find where it belongs if it helps, and says what was taken. */
  take(f: Fighter, l: Loot): string | null {
    if (l.t === 'con') {
      const def = CRUCIBLE_CONSUMABLES[l.k], n = Math.min(l.n, def.max - f.cons[l.k]);
      if (n <= 0) return null;
      f.cons[l.k] += n;
      return def.name;
    }
    if (l.t === 'armour') {
      const slot = this.game.itemMap.get(l.key)?.equip?.slot as (typeof ARMOUR_SLOTS)[number] | undefined;
      if (!slot || !ARMOUR_SLOTS.includes(slot)) return null;
      // a lantern or a festival light is not thrown away for a plain shield unless the shield is worth it
      if (this.guard(l.key) <= this.guard(f.worn[slot])) return null;
      f.worn[slot] = l.key;
      return this.nameOf(l.key);
    }
    const w = { ...l.w };
    const same = f.weapons.find((x) => x.key === w.key);
    if (same) {
      if (same.ammo === null) return null;
      same.ammo = Math.min(99, same.ammo + (w.ammo ?? 0));
      return this.nameOf(w.key);
    }
    let at = f.weapons.findIndex((x) => x.kind === 'blade' || x.ammo === 0);
    if (at < 0 && f.weapons.length < BAG) at = f.weapons.push(w) - 1;
    else {
      if (at < 0) {
        const worst = f.weapons.reduce((a, x, i) => (weaponScore(x) < weaponScore(f.weapons[a]!) ? i : a), 0);
        if (weaponScore(f.weapons[worst]!) >= weaponScore(w)) return null;
        at = worst;
      }
      f.weapons[at] = w;
    }
    if (f.weapons.length === 1 || f.weapons[f.held]!.kind === 'blade' || f.weapons[f.held]!.ammo === 0) f.held = at;
    return this.nameOf(w.key);
  }

  private inRange(f: Fighter, o: Fighter) {
    const k = KINDS[f.weapons[f.held]!.kind];
    const d = cheb(f.p, o.p);
    return d <= k.range && (k.range > 2 || d >= 0) && this.clear(f.p, o.p);
  }
  /** Walls and keeps stop arrows and blows alike. */
  private clear(a: { x: number; y: number }, b: { x: number; y: number }) {
    const n = cheb(a, b), w = this.engine.world;
    for (let i = 1; i < n; i++) if (!w.passable(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n))) return false;
    return true;
  }

  private protection(o: Fighter) {
    let def = 0;
    for (const slot of ['head', 'body', 'legs', 'hands', 'feet', 'offhand'] as const) {
      if (slot === 'offhand' && KINDS[o.weapons[o.held]!.kind].two) continue;
      def += this.game.itemMap.get(o.worn[slot] ?? '')?.equip?.defence ?? 0;
    }
    return (100 / (100 + def * 0.9)) * (o.worn.back ? 0.95 : 1);
  }

  private hits: [0 | 1, number, number, number][] = [];
  private swings: [0 | 1, number, 0 | 1, number][] = [];
  private shots: [0 | 1, number, 0 | 1, number, 'arrow' | 'magic'][] = [];

  private damage(o: Fighter, dmg: number, by: Fighter | null, weapon?: string) {
    if (!o.alive) return;
    const n = Math.min(o.hp, Math.max(0, Math.round(dmg)));
    o.hp -= n;
    if (by) {
      by.damage += n;
      if (weapon) by.byWeapon.set(weapon, (by.byWeapon.get(weapon) ?? 0) + n);
    }
    this.hits.push([1, o.id, n, o.hp]);
    if (o.hp <= 0) this.fall(o, by);
  }

  private swing(f: Fighter, o: Fighter, heavy: boolean) {
    const w = f.weapons[f.held]!, k = KINDS[w.kind];
    if (w.ammo !== null) {
      if (w.ammo <= 0) {
        // out of shot: back to whatever can still be swung
        const next = f.weapons.findIndex((x) => x.ammo === null || x.ammo > 0);
        if (next < 0) f.weapons.push(starter());
        f.held = next < 0 ? f.weapons.length - 1 : next;
        this.dress(f);
        return this.gp.say(f.p, 'You have nothing left to loose.', 'bad');
      }
      w.ammo--;
    }
    f.wait = k.speed;
    this.swings.push([1, f.id, 1, o.id]);
    if (k.ranged || w.kind === 'staff') this.shots.push([1, f.id, 1, o.id, w.kind === 'staff' ? 'magic' : 'arrow']);
    const special = f.armed && f.energy >= ENERGY_COST ? (k.energy ?? 'heavy') : null;
    if (special) f.energy -= ENERGY_COST, f.armed = false;
    const sure = heavy || !!special;
    const chance = f.worn.neck ? 0.84 : 0.78;
    let dmg = sure || this.rand() < chance ? weaponHit(w) * (0.4 + this.rand() * 0.6) : 0;
    if (heavy) dmg = weaponHit(w) * 1.8;
    if (special === 'heavy') dmg *= 1.35;
    if (special === 'drain') dmg *= 1.5;
    if (f.worn.ring) dmg *= 1.06;
    dmg *= this.protection(o);
    if (w.kind === 'knife' && dmg > 0) o.bleed = { left: 3, next: this.engine.tick + 2, by: f.id };
    if ((w.kind === 'knife' || w.kind === 'dart') && f.coated > 0) f.coated--, dmg && (dmg += 3 * tierPower(w.tier));
    if (special === 'pin' || special === 'root') o.p.rootUntil = this.engine.tick + PIN_TICKS, o.p.path = [];
    if (special === 'drain') f.hp = Math.min(CRUCIBLE_HP, f.hp + Math.round(dmg * 0.25));
    this.damage(o, dmg, f, w.key);
  }

  /* ----- falling, winning, going home ----- */

  private fall(o: Fighter, by: Fighter | null) {
    const m = this.match!;
    if (by && by !== o && by.alive) {
      by.kills++;
      by.paid += this.worth(by, o);
      this.gp.say(by.p, `You have felled ${o.name}.`, 'good');
      by.energy = Math.min(100, by.energy + 25);
    }
    // what they carried lies where they fell, until the match is over
    const loot: Loot[] = [...o.weapons.filter((w) => w.kind !== 'blade').map((w): Loot => ({ t: 'weapon', w })), ...ARMOUR_SLOTS.flatMap((s): Loot[] => (o.worn[s] && o.worn[s] !== 'tallow_lantern' ? [{ t: 'armour', key: o.worn[s]! }] : [])),
      ...(Object.keys(o.cons) as CrucibleConsumable[]).flatMap((k): Loot[] => (o.cons[k] ? [{ t: 'con', k, n: o.cons[k] }] : []))];
    const tile = o.p.y * this.engine.world.W + o.p.x;
    if (loot.length) m.piles.set(tile, [...(m.piles.get(tile) ?? []), ...loot]);
    for (const q of this.alive()) if (q !== o && q !== by) this.gp.say(q.p, `${o.name} has fallen${by ? ` to ${by.name}` : ' to the Gloom'}.`);
    this.leaveMatch(o, 'eliminated', by);
    for (const f of this.fighters.values()) this.sendMap(f);
  }
  /** What one elimination counts for: less each time the same two meet, nothing from one's own address. */
  private worth(by: Fighter, o: Fighter) {
    if (by.p.ipMark && by.p.ipMark === o.p.ipMark) return 0;
    const now = this.now(), key = `${by.characterId}:${o.characterId}`;
    for (const [k, v] of this.repeats) if (v.until <= now) this.repeats.delete(k);
    const seen = this.repeats.get(key)?.n ?? 0;
    this.repeats.set(key, { n: seen + 1, until: now + REPEAT_MS });
    return seen === 0 ? 1 : seen === 1 ? 0.5 : 0;
  }

  private resultOf(f: Fighter, rank: number, forfeit: boolean): CrucibleMatchResult {
    const m = this.match!;
    const top = [...f.byWeapon].sort((a, b) => b[1] - a[1])[0]?.[0] ?? f.weapons[f.held]!.key;
    const marks = m.marksOn ? Math.round(crucibleMarks(m.phase, f.paid, m.total > 1 ? rank : 99, forfeit) * m.ember) : 0;
    return { playerId: String(f.id), snapshotId: f.snapshotId, placementRank: rank, kills: f.kills, damageDealt: f.damage, survivalSeconds: Math.max(0, Math.round(((this.engine.tick - m.liveTick) * TICK_MS) / 1000)), topWeaponName: top === 'tin_dagger' ? 'Crude blade' : this.nameOf(top), crucibleMarksAwarded: marks, restoredToHub: false };
  }

  /** Out of the match for good, and on the way home. Safe to call twice. */
  private leaveMatch(f: Fighter, how: 'victory' | 'eliminated' | 'forfeit' | 'timeout', by: Fighter | null) {
    const m = this.match;
    if (!f.alive || !m) return;
    const rank = how === 'victory' ? 1 : this.alive().length;
    f.alive = false;
    f.target = f.lootAt = null;
    f.cast = null;
    m.eliminated.push(f.id);
    const result = this.resultOf(f, rank, how === 'forfeit');
    this.results.push(result);
    if (this.results.length > 60) this.results.shift();
    f.p.send({ t: 'cruend', rank, total: m.total, kills: f.kills, damage: f.damage, seconds: result.survivalSeconds, weapon: result.topWeaponName, marks: result.crucibleMarksAwarded, how, by: by?.name ?? null });
    this.transit(f.id, () => this.returnPlayerToHub(f, result));
    this.judge();
  }

  private async returnPlayerToHub(f: Fighter, result: CrucibleMatchResult) {
    const p = f.p;
    if (result.crucibleMarksAwarded) await this.counters.addCounter(f.characterId, 'cru_marks', result.crucibleMarksAwarded);
    this.fighters.delete(f.id);
    if (this.engine.players.get(f.id) === p) p.send({ t: 'cru', on: false });
    if (!(await this.keep.bringBack(f))) return;
    result.restoredToHub = true;
    this.gp.say(p, result.crucibleMarksAwarded ? `You are back at the camp with your own things. ${result.crucibleMarksAwarded} Crucible Marks are yours.` : 'You are back at the camp with your own things.', 'level');
  }

  /** The engine is about to take this player out of the world: a logout, a lost signal, a restart. */
  quit(id: number): Promise<void> | undefined {
    if (this.queued.delete(id)) this.tellQueue();
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const f = this.fighters.get(id);
    if (!f) return;
    if (f.alive) {
      const m = this.match;
      if (m) m.eliminated.push(f.id);
      f.alive = false;
    }
    this.fighters.delete(id);
    await this.keep.release(f).catch((err: unknown) => this.log(err, 'vault not released'));
    this.judge();
  }

  /** Ends the match when one is left, or none. */
  private judge() {
    const m = this.match;
    if (!m) return;
    const left = this.alive();
    if (left.length === 1 && m.total > 1) return this.leaveMatch(left[0]!, 'victory', null);
    if (!left.length) {
      m.state = 'FINISHED';
      // everything found on the island goes with it
      this.match = null;
      this.tellQueue();
    }
  }

  /* ----- each tick ----- */

  tick() {
    const now = this.engine.tick;
    // those who wander off lose their place
    for (const [id, p] of this.queued) if (this.engine.players.get(id) !== p || !this.atCamp(p)) {
      this.queued.delete(id);
      if (this.engine.players.get(id) === p) this.gp.say(p, 'You have wandered from the skiff and lost your place.', 'bad');
      this.tellQueue();
    }
    const m = this.match;
    if (!m) {
      if (!this.blocked() && (this.queued.size >= this.min || this.waitedEnough())) {
        if (this.countdownAt === null) {
          this.countdownAt = now + (this.queued.size >= CRUCIBLE_MAX_PLAYERS ? ticks(5) : ticks(CRUCIBLE_COUNTDOWN_S));
          for (const p of this.queued.values()) this.gp.say(p, `The Ferryman takes up his oar. The skiffs leave in ${Math.ceil(((this.countdownAt - now) * TICK_MS) / 1000)} seconds.`, 'level');
          this.tellQueue();
        } else if (now >= this.countdownAt) this.begin(false);
      } else if (this.countdownAt !== null) {
        this.countdownAt = null;
        this.tellQueue();
      }
      return;
    }
    // nobody made it across
    if (!this.alive().length && !this.moving.size) return void (this.match = null);
    if (now >= m.liveTick) {
      if (m.state === 'DROPPING') m.state = 'ACTIVE';
      this.ringTick(m);
      if (this.match !== m) return;
      this.fightTick(m);
    }
    if (this.match === m && now - m.liveTick >= ticks(CRUCIBLE_TIMEOUT_S)) {
      // the worst placed go first, so that the healthiest takes the best rank
      for (const f of this.alive().sort((a, b) => a.hp - b.hp || a.kills - b.kills)) this.leaveMatch(f, 'timeout', null);
    }
    this.send();
  }

  private ringTick(m: Match) {
    const now = this.engine.tick, g = GLOOM[m.phase - 1]!;
    const since = now - m.phaseTick, shrink = ticks(g.shrinkDurationSeconds), hold = ticks(g.holdDurationSeconds);
    const centre = m.centres[m.phase - 1]!;
    if (since < shrink) {
      const t = since / shrink;
      m.state = 'SHRINKING';
      m.ring = { x: m.from.x + (centre.x - m.from.x) * t, y: m.from.y + (centre.y - m.from.y) * t, r: m.from.r + (g.radiusTiles - m.from.r) * t };
    } else if (since < shrink + hold) {
      m.state = 'ACTIVE';
      m.ring = { ...centre, r: g.radiusTiles };
    } else if (m.phase < 5) {
      m.from = { ...centre, r: g.radiusTiles };
      m.phase = (m.phase + 1) as GloomPhase;
      m.phaseTick = now;
      for (const f of this.alive()) this.gp.say(f.p, `The Creeping Gloom stirs: phase ${m.phase} of 5.`, 'bad');
    } else {
      // the last of it closes over everything
      m.state = 'SHRINKING';
      m.ring = { ...centre, r: Math.max(0, g.radiusTiles * (1 - (since - shrink - hold) / ticks(20))) };
    }
    if ((now - m.liveTick) % GLOOM_BITE_TICKS) return;
    for (const f of this.alive()) {
      if (this.match !== m || !f.alive) continue;
      const out = this.outside(m, f.p);
      if (out && !f.wasOutside && f.worn.offhand === 'festival_lantern' && now >= f.lanternAt && !KINDS[f.weapons[f.held]!.kind].two) {
        f.wardUntil = Math.max(f.wardUntil, now + WARD_LANTERN);
        f.lanternAt = now + LANTERN_REST;
        this.gp.say(f.p, 'Your Festival Lantern flares and holds the Gloom back a moment.', 'good');
      }
      f.wasOutside = out;
      if (out) this.damage(f, g.damagePerTickOutside * (f.wardUntil > now ? g.lanternMitigationMultiplier : 1), null);
    }
  }
  private outside(m: Match, at: { x: number; y: number }) {
    return Math.hypot(at.x - m.ring.x, at.y - m.ring.y) > m.ring.r;
  }

  private fightTick(m: Match) {
    const now = this.engine.tick;
    for (const f of this.alive()) {
      if (this.match !== m || !f.alive || !inCrucible(f.p.x, f.p.y)) continue;
      if (f.energy < 100 && now % 2 === 0) f.energy++;
      if (f.wait > 0) f.wait--;
      if (f.bleed && now >= f.bleed.next) {
        const by = this.fighters.get(f.bleed.by) ?? null;
        f.bleed = --f.bleed.left > 0 ? { ...f.bleed, next: now + 2 } : null;
        this.damage(f, 3, by?.alive ? by : null);
        if (!f.alive) continue;
      }
      if (now < f.reelUntil) continue;
      if (f.lootAt !== null && !f.p.path.length) {
        const W = this.engine.world.W;
        if (Math.max(Math.abs(f.p.x - (f.lootAt % W)), Math.abs(f.p.y - Math.floor(f.lootAt / W))) <= 1) this.open(f);
        else f.lootAt = null;
      }
      if (f.cast) {
        if (now < f.cast.at) continue;
        const o = this.fighters.get(f.cast.target);
        f.cast = null;
        if (o?.alive && this.inRange(f, o)) this.swing(f, o, true);
        else this.gp.say(f.p, 'Your heavy blow meets nothing.', 'bad');
        continue;
      }
      const o = f.target === null ? null : this.fighters.get(f.target);
      if (!o?.alive) { f.target = null; continue; }
      if (this.inRange(f, o)) {
        f.p.path = [];
        if (f.wait <= 0) this.swing(f, o, false);
      } else {
        // give chase while they are in sight
        if (cheb(f.p, o.p) > 20) { f.target = null; continue; }
        const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => ({ x: o.p.x + a!, y: o.p.y + b! })).filter((s) => this.engine.world.passable(s.x, s.y)).sort((a, b) => cheb(a, f.p) - cheb(b, f.p))[0];
        if (near) {
          const keep = f.target;
          this.engine.queueMove(f.id, near.x, near.y, true);
          f.target = keep;
        }
      }
    }
  }

  private sendMap(f: Fighter) {
    if (this.match) f.p.send({ t: 'crumap', opened: [...this.match.opened], piles: [...this.match.piles.keys()] });
  }

  private send() {
    const m = this.match, now = this.engine.tick;
    const hits = this.hits, swings = this.swings, shots = this.shots;
    this.hits = []; this.swings = []; this.shots = [];
    if (!m) return;
    const secs = (t: number) => Math.max(0, Math.ceil(((t - now) * TICK_MS) / 1000));
    const g = GLOOM[m.phase - 1]!, next = GLOOM[m.phase], nc = m.centres[m.phase];
    const phaseEnd = m.phaseTick + ticks(g.shrinkDurationSeconds) + ticks(g.holdDurationSeconds);
    const alive = this.alive();
    const round = (n: number) => Math.round(n * 10) / 10;
    for (const f of alive) {
      const seen = (id: number) => id === f.id || f.p.visible.has(id);
      const h = hits.filter(([, id]) => seen(id));
      if (h.length) f.p.send({ t: 'hits', list: h });
      const s = swings.filter(([, id]) => seen(id));
      if (s.length) f.p.send({ t: 'swings', list: s });
      const sh = shots.filter(([, id]) => seen(id));
      if (sh.length) f.p.send({ t: 'shots', list: sh });
      const winding = alive.find((o) => o !== f && o.cast && cheb(o.p, f.p) <= BREAK_REACH);
      const pk: ServerPacket = {
        t: 'cru', on: true, state: m.state, phase: m.phase, secs: now < m.liveTick ? secs(m.liveTick) : secs(phaseEnd),
        ring: [round(m.ring.x), round(m.ring.y), round(m.ring.r)], next: next && nc ? [nc.x, nc.y, next.radiusTiles] : null,
        alive: alive.length, total: m.total, kills: f.kills, hp: f.hp, energy: f.energy, armed: f.armed,
        weapons: f.weapons.map((w) => [w.key, w.ammo]), held: f.held, worn: ARMOUR_SLOTS.flatMap((s) => (f.worn[s] ? [f.worn[s]!] : [])), cons: { ...f.cons }, dips: f.coated,
        outside: now >= m.liveTick && this.outside(m, f.p), wardS: secs(f.wardUntil), heavyS: secs(f.heavyAt), breakS: secs(f.breakAt),
        casting: f.cast ? f.cast.at - now : 0, warn: winding ? winding.name : null,
      };
      const key = JSON.stringify(pk);
      if (key !== f.sent) (f.sent = key), f.p.send(pk);
    }
  }
}

function cheb(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
