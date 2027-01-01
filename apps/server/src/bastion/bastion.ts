// Bastion defence: one defender and their warband hold the Wyrdstone Core against what comes down the lane.
// The server decides all of it. It is a staff-only first slice: /bastion goes in, and nothing is paid out.
//
// Like every minigame the defender is taken out of the ordinary game altogether while they are there
// (minigame/safekeeping.ts), so nothing of theirs is loaded and nothing of theirs can be lost. They fight with
// lent arms and lent beasts, which live here and go when the defence does.
import type { GameData } from '@hollowmere/game-data';
import {
  BASTION_COMMAND, BASTION_CORE_HP, BASTION_HP, BASTION_LULL_S, BASTION_PREP_S, BASTION_SQUAD, BASTION_TIMBER, BUILDABLES, TICK_MS,
  WARBAND_STANCES, WARBAND_UNITS, type BastionHow, type ClientPacket, type ServerPacket,
} from '@hollowmere/shared';
import { planBastion } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay } from '../engine/gameplay.js';
import type { CrucibleStore } from '../crucible/store.js';
import type { Minigame } from '../minigame/registry.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import { Warband, far, type Battlefield, type Point, type Unit } from '../warband/warband.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const SWORD = { min: 7, max: 13, speed: 3 };
const DOWN = ticks(6);
/** Kept looking at how it ended before anyone is taken home. */
const AFTER = ticks(4);
/** A vanguard this near draws what would have gone elsewhere. */
const TAUNT = 3;
const BUILD_REACH = 8;
/** Monster numbers start well clear of the realm's own creatures and the other minigames'. */
const MOB_BASE = 1_007_000_000;

export type FoeKind = 'mudling' | 'cave_grub' | 'crypt_shambler' | 'shadow_stalker';
/** What each does here. Its health and its look are the game's own. */
export const FOES: Record<FoeKind, { hit: number; speed: number; step: number }> = {
  mudling: { hit: 4, speed: 5, step: 2 },
  cave_grub: { hit: 7, speed: 6, step: 3 },
  crypt_shambler: { hit: 8, speed: 5, step: 2 },
  shadow_stalker: { hit: 11, speed: 4, step: 1 },
};
export const WAVES: readonly (readonly [FoeKind, number])[][] = [
  [['mudling', 4], ['cave_grub', 2]],
  [['crypt_shambler', 5], ['mudling', 3], ['shadow_stalker', 1]],
];

export interface Mob extends Point { id: number; kind: FoeKind; hp: number; max: number; wait: number; stride: number; onUs: boolean; crowded: number }

export interface Defence {
  p: PlayerState;
  id: number;
  away: Away;
  squad: Warband;
  hp: number; riseAt: number | null; wait: number; target: number | null;
  /** What is left of the core, and of the barricade across the gate (0 = none stands). */
  core: number; wall: number; timber: number;
  mobs: Map<number, Mob>;
  coming: FoeKind[]; spawnAt: number;
  /** The wave under way, or the last one seen off; 0 before the first. */
  wave: number; fighting: boolean; nextAt: number;
  over: { how: BastionHow; at: number } | null;
  kills: number;
  seen: Map<number, string>;
  sent: string; squadSent: string;
  hits: [0 | 1, number, number, number][];
  swings: [0 | 1, number, 0 | 1, number][];
  blows: [number, number][];
}

export class Bastion implements Minigame {
  readonly name = 'Bastion';
  private readonly keeping: SafeKeeping;
  private readonly plan = planBastion();
  private readonly gate: Set<number>;
  defence: Defence | null = null;
  /** Players on their way over or back: they belong to the yard until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  private holder: number | null = null;
  private nextMob = MOB_BASE;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, store: CrucibleStore,
    private readonly rand: () => number = Math.random, private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.keeping = new SafeKeeping(engine, gp, store);
    this.gate = new Set(this.plan.gate.map((g) => this.tile(g)));
  }

  private tile(at: Point) {
    return at.y * this.engine.world.W + at.x;
  }
  holds(id: number) {
    return this.holder === id || this.moving.has(id);
  }

  /* ----- going in ----- */

  command(p: PlayerState, role: string, text: string): boolean {
    const [cmd, a] = text.trim().toLowerCase().split(/\s+/);
    if (cmd !== BASTION_COMMAND) return false;
    if (role !== 'admin') return this.gp.say(p, 'The Bastion is not open yet.', 'bad'), true;
    if (a === 'leave') {
      if (this.defence?.id === p.id) this.finish(this.defence, 'quit');
      else this.gp.say(p, 'You are not in the Bastion.');
      return true;
    }
    this.enter(p);
    return true;
  }

  private enter(p: PlayerState) {
    if (this.gp.minigames.of(p.id)) return;
    if (this.holder !== null) return this.gp.say(p, 'The Bastion is being held by someone else. Wait a little.', 'bad');
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    this.holder = p.id;
    this.transit(p.id, () => this.cross(p));
  }

  private transit(id: number, work: () => Promise<unknown>) {
    const run: Promise<void> = (this.moving.get(id) ?? Promise.resolve()).then(work).then(() => {}).catch((err: unknown) => this.log(err, 'bastion crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }
  /** Resolves when nobody is on their way anywhere (tests, and a restart). */
  async settled() {
    while (this.moving.size) await Promise.all(this.moving.values());
  }

  private async cross(p: PlayerState) {
    let away: Away | null = null;
    try {
      away = await this.keeping.takeAway(p);
    } finally {
      // nothing was written down, or they have gone: nobody is taken anywhere
      if (!away) (this.holder = null), this.gp.say(p, 'Your things could not be written down, so you stay where you are. Try again.', 'bad');
    }
    if (!away || this.engine.players.get(p.id) !== p) return;
    this.engine.teleport(p.id, this.plan.start.x, this.plan.start.y);
    this.defence = this.open(p, away);
    this.dress(p);
    this.gp.say(p, 'You stand in the Bastion with three lent beasts. Your own things are held safe until you return.', 'level');
    this.gp.say(p, `Build the barricade at the gate, then hold the core. Sound the horn when you are ready.`, 'game');
  }

  private open(p: PlayerState, away: Away): Defence {
    const d: Defence = {
      p, id: p.id, away, squad: null as unknown as Warband, hp: BASTION_HP, riseAt: null, wait: 0, target: null,
      core: BASTION_CORE_HP, wall: 0, timber: BASTION_TIMBER, mobs: new Map(), coming: [], spawnAt: 0,
      wave: 0, fighting: false, nextAt: this.engine.tick + ticks(BASTION_PREP_S), over: null, kills: 0, seen: new Map(), sent: '', squadSent: '', hits: [], swings: [], blows: [],
    };
    d.squad = new Warband(BASTION_SQUAD, this.plan.start, this.field(d), this.rand);
    return d;
  }

  /** The yard as a warband sees it. */
  private field(d: Defence): Battlefield {
    const world = this.engine.world, W = world.W, engine = this.engine;
    return {
      get tick() { return engine.tick; },
      open: (x, y) => world.passable(x, y),
      path: (from, to) => (world.pathTo(from.x, from.y, to.x, to.y, 1500) ?? []).map((i) => ({ x: i % W, y: Math.floor(i / W) })),
      foes: () => d.mobs.values(),
      foe: (id) => d.mobs.get(id),
      strike: (u, foe, damage) => {
        const m = d.mobs.get(foe.id);
        if (!m) return;
        d.blows.push([u.id, m.id]);
        this.wound(d, m, damage);
      },
    };
  }

  private dress(p: PlayerState) {
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    const wear = (slot: (typeof EQUIP_SLOTS)[number], key: string) => { if (this.game.itemMap.has(key)) eq[EQUIP_SLOTS.indexOf(slot)] = key; };
    wear('weapon', 'iron_longsword');
    wear('head', 'leather_heavy_coif');
    wear('body', 'leather_reinforced_body');
    wear('legs', 'leather_chaps');
    wear('feet', 'leather_boots');
    p.gear = eq;
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send({ t: 'gear', id: p.id, eq });
  }

  /* ----- what is asked ----- */

  moved(id: number) {
    if (this.defence?.id === id) this.defence.target = null;
  }

  /** A packet from the defender. Everything else they send is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const d = this.defence;
    if (!d || d.id !== p.id) return;
    if (pk.t === 'bst' && pk.a === 'leave') return this.finish(d, 'quit');
    if (d.over || d.riseAt !== null) return;
    if (pk.t === 'attack') {
      if (!d.mobs.has(pk.npcId)) return;
      d.target = pk.npcId;
      p.path = [];
      return;
    }
    if (pk.t === 'wb') return this.order(d, pk);
    if (pk.t !== 'bst') return;
    if (pk.a === 'horn') {
      if (!d.fighting) d.nextAt = this.engine.tick;
      return;
    }
    if (pk.a === 'build') return this.build(d);
  }

  private order(d: Defence, pk: Extract<ClientPacket, { t: 'wb' }>) {
    const squad = d.squad;
    if (pk.a === 'hold') return squad.hold(), this.gp.say(d.p, 'Your warband holds its ground.');
    if (pk.a === 'follow') return squad.follow(), this.gp.say(d.p, 'Your warband comes to heel.');
    if (pk.a === 'stance') {
      const next = WARBAND_STANCES[(WARBAND_STANCES.indexOf(squad.stance) + 1) % WARBAND_STANCES.length]!;
      squad.setStance(next);
      return this.gp.say(d.p, `Your warband is now ${next.toLowerCase()}.`);
    }
    // the foe named, or else the one you are fighting, or else the nearest
    const near = () => [...d.mobs.values()].sort((a, b) => far(a, d.p) - far(b, d.p) || a.id - b.id)[0]?.id;
    const id = (pk.n !== undefined && d.mobs.has(pk.n) ? pk.n : null) ?? d.target ?? near();
    if (id === undefined || !squad.attack(id)) this.gp.say(d.p, d.fighting ? 'There is nothing to set them on.' : 'Nothing has come down the lane yet.', 'bad');
  }

  private build(d: Defence) {
    const what = BUILDABLES.spike_barricade;
    if (d.wall > 0) return this.gp.say(d.p, 'The barricade is standing.');
    if (d.timber < what.timber) return this.gp.say(d.p, `A barricade takes ${what.timber} timber. You have ${d.timber}.`, 'bad');
    if (Math.min(...this.plan.gate.map((g) => far(g, d.p))) > BUILD_REACH) return this.gp.say(d.p, 'Go to the gate to build it.', 'bad');
    d.timber -= what.timber;
    d.wall = what.hp;
    this.gp.say(d.p, `You throw up a ${what.name.toLowerCase()} across the gate.`, 'good');
  }

  /* ----- blows ----- */

  private wound(d: Defence, m: Mob, damage: number) {
    const taken = Math.min(m.hp, damage);
    m.hp -= taken;
    d.hits.push([0, m.id, taken, m.hp]);
    if (m.hp > 0) return;
    d.mobs.delete(m.id);
    d.kills++;
    if (d.target === m.id) d.target = null;
  }

  private hurt(d: Defence, damage: number) {
    if (d.riseAt !== null || damage <= 0) return;
    const taken = Math.min(d.hp, Math.round(damage * d.squad.shelter(d.p)));
    d.hp -= taken;
    d.hits.push([1, d.id, taken, d.hp]);
    if (d.hp > 0) return;
    d.riseAt = this.engine.tick + DOWN;
    d.target = null;
    d.p.path = [];
    this.gp.say(d.p, 'You are beaten down. Your beasts fall back to you.', 'bad');
  }

  /* ----- what comes down the lane ----- */

  private spawn(d: Defence) {
    const at = this.plan.spawns.find((s) => this.room(d, s)) ?? this.plan.spawns.find((s) => ![...d.mobs.values()].some((m) => this.tile(m) === this.tile(s)));
    if (!at) return;
    const kind = d.coming.shift()!, id = this.nextMob++;
    const hp = this.game.npcs.find((n) => n.key === kind)!.hitpoints!;
    d.mobs.set(id, { id, kind, x: at.x, y: at.y, hp, max: hp, wait: 2, stride: 0, onUs: false, crowded: 0 });
  }

  private mobTick(d: Defence, m: Mob) {
    const s = FOES[m.kind], world = this.engine.world, W = world.W;
    if (m.wait > 0) m.wait--;
    if (m.stride > 0) m.stride--;
    m.onUs = false;
    const units = d.squad.units.filter((u) => u.hp > 0);
    const master = d.riseAt === null ? d.p : null;
    const taunt = units.find((u) => WARBAND_UNITS[u.kind].archetype === 'VANGUARD' && far(u, m) <= TAUNT);
    const beside: Unit | undefined = taunt && far(taunt, m) <= 1 ? taunt : units.find((u) => far(u, m) <= 1);
    const onMaster = !!master && far(master, m) <= 1 && !(taunt && far(taunt, m) <= 1);
    const hitting = onMaster ? 'master' : beside ? 'beast' : far(this.plan.core, m) <= 1 ? 'core' : null;
    if (hitting) {
      m.onUs = hitting !== 'core';
      if (m.wait) return;
      m.wait = s.speed;
      const dmg = Math.round(s.hit * (0.5 + this.rand() * 0.5));
      if (hitting === 'master') return d.swings.push([0, m.id, 1, d.id]), this.hurt(d, dmg);
      d.swings.push([0, m.id, 0, m.id]);
      if (hitting === 'beast') return void d.squad.hurt(beside!, dmg);
      d.core = Math.max(0, d.core - dmg);
      return;
    }
    if (m.stride > 0) return;
    const goal: Point = taunt ?? this.plan.core;
    const next = world.pathTo(m.x, m.y, goal.x, goal.y, 1500)?.[0];
    if (next === undefined) return;
    // the barricade is the only thing in the way: break it, and be spiked for it
    if (d.wall > 0 && this.gate.has(next)) {
      if (m.wait) return;
      m.wait = s.speed;
      d.swings.push([0, m.id, 0, m.id]);
      d.wall = Math.max(0, d.wall - s.hit);
      if (!d.wall) this.gp.say(d.p, 'The barricade is broken!', 'bad');
      return this.wound(d, m, BUILDABLES.spike_barricade.spikes);
    }
    const to = this.step(d, m, goal, { x: next % W, y: Math.floor(next / W) });
    if (!to) return;
    m.x = to.x;
    m.y = to.y;
    m.stride = s.step;
  }

  /** Nothing else that came down the lane is on that square or touching it. */
  private room(d: Defence, at: Point, but?: Mob) {
    return ![...d.mobs.values()].some((o) => o !== but && far(o, at) <= 1);
  }

  /**
   * Soft collision: they would rather not touch one another, so one steps wide when that gets it no further from
   * where it is going. Where there is no room (a gate, a corner) they close up, but never share a square.
   */
  private step(d: Defence, m: Mob, goal: Point, next: Point): Point | undefined {
    const world = this.engine.world;
    const wide = [-1, 1].flatMap((side) => (next.x === m.x ? [{ x: m.x + side, y: next.y }, { x: m.x + side, y: m.y }] : next.y === m.y ? [{ x: next.x, y: m.y + side }, { x: m.x, y: m.y + side }] : []));
    const choices = [next, ...wide.filter((p) => world.passable(p.x, p.y) && far(p, goal) <= far(m, goal) && !(d.wall > 0 && this.gate.has(this.tile(p))))];
    // standing still is better than closing up, for a moment
    const clear = choices.find((p) => this.room(d, p, m));
    if (clear) return clear;
    if (++m.crowded < 4) return undefined;
    m.crowded = 0;
    return [...d.mobs.values()].some((o) => o !== m && this.tile(o) === this.tile(next)) ? undefined : next;
  }

  /* ----- the clock ----- */

  tick() {
    const d = this.defence, now = this.engine.tick;
    if (!d) return;
    if (d.over) {
      if (now >= d.over.at) this.leave(d, d.over.how);
      return;
    }
    if (d.riseAt !== null && now >= d.riseAt) {
      d.riseAt = null;
      d.hp = BASTION_HP;
      this.engine.teleport(d.id, this.plan.start.x, this.plan.start.y);
    }
    if (!d.fighting && now >= d.nextAt) {
      d.coming = WAVES[d.wave]!.flatMap(([k, n]) => Array<FoeKind>(n).fill(k));
      d.wave++;
      d.fighting = true;
      d.spawnAt = now;
      this.gp.say(d.p, `Wave ${d.wave} of ${WAVES.length} comes down the lane.`, 'bad');
    }
    if (d.coming.length && now >= d.spawnAt) this.spawn(d), (d.spawnAt = now + 3);
    this.strikeBack(d);
    d.squad.tick({ x: d.p.x, y: d.p.y, down: d.riseAt !== null });
    for (const m of [...d.mobs.values()]) if (d.mobs.has(m.id)) this.mobTick(d, m);
    if (!d.core) this.over(d, 'core');
    else if (d.fighting && !d.coming.length && !d.mobs.size) {
      d.fighting = false;
      if (d.wave >= WAVES.length) this.over(d, 'held');
      else {
        d.nextAt = now + ticks(BASTION_LULL_S);
        this.gp.say(d.p, `Wave ${d.wave} is seen off.`, 'good');
      }
    }
    this.tell(d);
  }

  private strikeBack(d: Defence) {
    if (d.wait > 0) d.wait--;
    const m = d.target === null ? undefined : d.mobs.get(d.target);
    if (!m || d.riseAt !== null) return;
    const p = d.p;
    if (far(p, m) > 1) {
      if (!p.path.length) p.path = this.engine.world.pathTo(p.x, p.y, m.x, m.y, 1500)?.slice(0, 2) ?? [];
      return;
    }
    p.path = [];
    if (d.wait) return;
    d.wait = SWORD.speed;
    d.swings.push([1, d.id, 0, m.id]);
    this.wound(d, m, Math.round(SWORD.min + this.rand() * (SWORD.max - SWORD.min)));
  }

  private over(d: Defence, how: BastionHow) {
    d.over = { how, at: this.engine.tick + AFTER };
    this.gp.say(d.p, how === 'held' ? 'The Bastion holds!' : 'The Wyrdstone Core is broken.', how === 'held' ? 'level' : 'bad');
  }

  private tell(d: Defence) {
    const p = d.p, now = this.engine.tick;
    const add: [number, string, number, number, number, number][] = [], move: [number, number, number][] = [];
    for (const m of d.mobs.values()) {
      const was = d.seen.get(m.id), at = `${m.x},${m.y}`;
      if (was === undefined) add.push([m.id, m.kind, m.x, m.y, m.hp, m.max]);
      else if (was !== at) move.push([m.id, m.x, m.y]);
      d.seen.set(m.id, at);
    }
    if (add.length || move.length) p.send({ t: 'npcs', add, move, gone: [] });
    if (d.swings.length) p.send({ t: 'swings', list: d.swings });
    if (d.hits.length) p.send({ t: 'hits', list: d.hits });
    // after the blows, so that the fallen are seen to fall
    const gone = [...d.seen.keys()].filter((id) => !d.mobs.has(id));
    if (gone.length) {
      for (const id of gone) d.seen.delete(id);
      p.send({ t: 'npcs', add: [], move: [], gone });
    }
    const squad: ServerPacket = {
      t: 'warband', stance: d.squad.stance, target: d.squad.ordered ?? 0, blows: d.blows,
      units: d.squad.units.map((u) => [u.id, u.kind, u.x, u.y, u.hp, u.max, u.state, u.target ?? 0]),
    };
    const key = JSON.stringify(squad);
    if (key !== d.squadSent) (d.squadSent = key), p.send(squad);
    const pk: ServerPacket = {
      t: 'bst', on: true, wave: d.wave, waves: WAVES.length, wait: d.fighting ? 0 : Math.max(0, Math.ceil(((d.nextAt - now) * TICK_MS) / 1000)), left: d.coming.length + d.mobs.size,
      hp: d.hp, down: d.riseAt !== null, core: d.core, timber: d.timber, wall: d.wall, origin: [this.plan.core.x, this.plan.core.y],
    };
    const state = JSON.stringify(pk);
    if (state !== d.sent) (d.sent = state), p.send(pk);
    d.hits = [];
    d.swings = [];
    d.blows = [];
  }

  /* ----- going home ----- */

  private finish(d: Defence, how: BastionHow) {
    this.leave(d, d.over?.how ?? how);
  }
  /** Out of the yard and on the way home. Safe to call twice. */
  private leave(d: Defence, how: BastionHow) {
    if (this.defence !== d) return;
    this.defence = null;
    const p = d.p;
    p.send({ t: 'npcs', add: [], move: [], gone: [...d.seen.keys()] });
    p.send({ t: 'warband', stance: d.squad.stance, target: 0, blows: [], units: [] });
    p.send({ t: 'bstend', how, waves: d.fighting ? d.wave - 1 : d.wave, kills: d.kills, core: d.core });
    this.transit(d.id, () => this.goHome(d));
  }

  private async goHome(d: Defence) {
    const p = d.p;
    if (this.engine.players.get(d.id) === p) p.send({ t: 'bst', on: false });
    const back = await this.keeping.bringBack(d.away);
    this.holder = null;
    if (back) this.gp.say(p, 'You are back where you were, with your own things.', 'level');
  }

  quit(id: number): Promise<void> | undefined {
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const d = this.defence;
    if (d?.id !== id) return;
    this.defence = null;
    this.holder = null;
    await this.keeping.release(d.away).catch((err: unknown) => this.log(err, 'vault not released'));
  }
}
