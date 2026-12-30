// The Black Convoy: the crew gathering at Wagonmaster Hesk's yard, the wagon on the night road, the ambushes,
// the wheels, and the way home. The server decides all of it.
//
// A crew is kept safe by the minigames' shared safe-keeping (minigame/safekeeping.ts): while on the road they are
// out of the ordinary game and nothing of theirs is loaded. What they carry on the road is lent, lives in memory
// and dies with the run.
import type { GameData } from '@hollowmere/game-data';
import {
  CONVOY_COUNTDOWN_S, CONVOY_MAX_PLAYERS, CONVOY_NPC, CONVOY_ROLES, CONVOY_SHOP, CONVOY_TIMEOUT_S, CONVOY_WAVES, RAIDERS, TICK_MS,
  convoySeals, levelForXp, raiderCount, raiderHp, type ClientPacket, type ConvoyRole, type RaiderKind, type ServerPacket,
} from '@hollowmere/shared';
import { inConvoy, planConvoy } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { CrucibleStore } from '../crucible/store.js';
import type { Minigame } from '../minigame/registry.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const secs = (t: number) => Math.max(0, Math.ceil((t * TICK_MS) / 1000));
const CAMP_REACH = 12;
/** Tiles the wagon covers in a tick. */
const WAGON_PACE = 0.45;
/** Someone must walk this close for the mule to go on, and raiders this close hold it. */
const ESCORT = 9, BLOCK = 3, MEND_REACH = 2, MEND_CALL = 6;
const DOWN_S = 10, BANDAGES = 3, BANDAGE_HEAL = 55, BANDAGE_REST = ticks(8), BRACE_TICKS = ticks(10);
/** What one must have done to be paid. */
const SHARE_DAMAGE = 60, SHARE_MEND = 60;
const RAIDER_IDS = 900_000_000;

interface Crew {
  p: PlayerState;
  id: number;
  away: Away;
  job: ConvoyRole;
  /** 1 to 1.2 in a fight, 1 to 1.5 at the wheels, from the levels they brought. */
  might: number; craft: number;
  hp: number; target: number | null; wait: number; downUntil: number;
  bandages: number; bandageAt: number; specialAt: number; mending: boolean;
  kills: number; damage: number; mended: number;
  known: Set<number>; sent: string;
  /** The wheel their hammer is seen to fall on, as last told. */
  hammer: string;
}

interface Raider { id: number; kind: RaiderKind; x: number; y: number; hp: number; max: number; wait: number; stepAt: number }

interface Run {
  startTick: number;
  at: number;
  cargo: number;
  wheels: [number, number, number, number];
  wave: number;
  cleared: number;
  braceUntil: number;
  halt: string | null;
  call: string | null; callUntil: number;
  raiders: Map<number, Raider>;
  size: number;
  over: boolean;
}

export class Convoy implements Minigame {
  readonly name = 'night road';
  private readonly keep: SafeKeeping;
  private readonly queued = new Map<number, PlayerState>();
  private readonly crew = new Map<number, Crew>();
  private readonly moving = new Map<number, Promise<void>>();
  private readonly jobs = new Map<number, ConvoyRole>();
  private run: Run | null = null;
  private countdownAt: number | null = null;
  private nextRaider = RAIDER_IDS;
  private readonly road = planConvoy().road;
  private readonly camp: { x: number; y: number };
  private hits: [0 | 1, number, number, number][] = [];
  private swings: [0 | 1, number, 0 | 1, number][] = [];
  private shots: [0 | 1, number, 0 | 1, number, 'arrow'][] = [];

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, store: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> }, private readonly rand: () => number = Math.random,
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.keep = new SafeKeeping(engine, gp, store);
    const W = engine.world.W;
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === CONVOY_NPC.key);
    this.camp = { x: i % W, y: Math.floor(i / W) };
  }

  /** True while this player's packets are the road's to answer. */
  holds(id: number) {
    return this.crew.has(id) || this.moving.has(id);
  }
  private atCamp(p: PlayerState) {
    return Math.max(Math.abs(p.x - this.camp.x), Math.abs(p.y - this.camp.y)) <= CAMP_REACH;
  }
  private jobOf(id: number): ConvoyRole {
    return this.jobs.get(id) ?? 'warden';
  }

  /* ----- the yard ----- */

  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== CONVOY_NPC.key) return false;
    this.sendCamp(p, d, true);
    return true;
  }
  private sendCamp(p: PlayerState, d: PlayerData, open = false) {
    p.send({
      t: 'cvycamp', ...(open ? { open } : {}), queued: this.queued.has(p.id), count: this.queued.size, max: CONVOY_MAX_PLAYERS,
      countdown: this.countdownAt === null ? 0 : secs(this.countdownAt - this.engine.tick), running: !!this.run, role: this.jobOf(p.id),
      seals: d.counters.get('cvy_seals') ?? 0, owned: CONVOY_SHOP.filter((s) => d.counters.get(`cvy_own:${s.id}`)).map((s) => s.id),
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
    if (pk.t !== 'cvy') return false;
    this.yard(p, d, pk);
    return true;
  }
  private yard(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'cvy' }>) {
    if (pk.a === 'open') return this.sendCamp(p, d);
    if (pk.a === 'leave') {
      if (this.queued.delete(p.id)) this.gp.say(p, 'You step away from the wagon.');
      this.sendCamp(p, d);
      return this.tellQueue();
    }
    if (!this.atCamp(p)) return this.gp.say(p, `Find ${CONVOY_NPC.name} at the wagon yard outside ${CONVOY_NPC.hub}.`, 'bad');
    if (pk.a === 'role') {
      if (pk.arg && pk.arg in CONVOY_ROLES) this.jobs.set(p.id, pk.arg as ConvoyRole);
      return this.sendCamp(p, d);
    }
    if (pk.a === 'join') return this.join(p, d);
    if (pk.a === 'start') {
      if (this.run) return this.gp.say(p, 'The wagon is out on the road. Wait for it to come back.', 'bad');
      if (this.queued.has(p.id)) this.begin();
      return;
    }
    if (pk.a === 'buy') return this.gp.bg(p, this.buy(p, d, pk.arg ?? ''));
  }

  private join(p: PlayerState, d: PlayerData) {
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    if (this.gp.minigames.of(p.id)) return;
    if (this.queued.has(p.id)) return this.sendCamp(p, d);
    if (this.queued.size >= CONVOY_MAX_PLAYERS) return this.gp.say(p, 'The crew is full. Wait for the next wagon.', 'bad');
    this.queued.set(p.id, p);
    this.gp.say(p, this.run ? 'A wagon is already out. You are on the crew for the next one: stay by the yard.' : 'You are on the crew. Stay by the yard.', 'good');
    if (!this.run && this.queued.size === 1)
      for (const q of this.engine.players.values()) if (q !== p) q.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name} is crewing the Black Convoy at the wagon yard outside ${CONVOY_NPC.hub}.` });
    this.tellQueue();
  }

  private async buy(p: PlayerState, d: PlayerData, id: string) {
    const s = CONVOY_SHOP.find((x) => x.id === id);
    if (!s) return;
    await this.gp.queue(p, d, async () => {
      const owned = !!d.counters.get(`cvy_own:${id}`);
      // something bought once and since lost is handed back for nothing
      const price = owned ? 0 : s.seals;
      if (owned && this.gp.holds(d, id)) return this.gp.say(p, `You already carry the ${s.name}.`, 'bad');
      if ((d.counters.get('cvy_seals') ?? 0) < price) return this.gp.say(p, `${s.name} costs ${s.seals} Road Seals.`, 'bad');
      await this.gp.pay(p, d, (c) => {
        const at = c.inventory.indexOf(null);
        if (at < 0) throw new L.ItemError('inventory_full', 'Your pack is full.');
        c.inventory[at] = { item: id, qty: 1 };
      }, 'cvy_seals', -price);
      // pay() writes the counter down but leaves what is held in memory, so that is put right here
      d.counters.set('cvy_seals', (d.counters.get('cvy_seals') ?? 0) - price);
      if (!owned) d.counters.set(`cvy_own:${id}`, await this.gp.addCounter(d, `cvy_own:${id}`, 1));
      this.gp.say(p, `${s.name} is yours.`, 'good');
      this.sendCamp(p, d);
    });
  }

  /* ----- setting out ----- */

  private begin() {
    const going = [...this.queued.values()].filter((p) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id) && !this.gp.minigames.of(p.id)).slice(0, CONVOY_MAX_PLAYERS);
    this.countdownAt = null;
    if (!going.length) return;
    for (const p of going) this.queued.delete(p.id);
    const run: Run = {
      startTick: this.engine.tick, at: 0, cargo: 100, wheels: [100, 100, 100, 100], wave: 0, cleared: 0, braceUntil: 0,
      halt: null, call: 'Keep the wagon whole to the waystation.', callUntil: this.engine.tick + ticks(5), raiders: new Map(), size: going.length, over: false,
    };
    this.run = run;
    going.forEach((p, i) => this.transit(p.id, () => this.cross(run, p, i)));
    this.tellQueue();
  }

  private transit(id: number, work: () => Promise<void>) {
    const next = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'convoy crossing failed'));
    this.moving.set(id, next);
    void next.finally(() => this.moving.get(id) === next && this.moving.delete(id));
  }

  private async cross(run: Run, p: PlayerState, i: number) {
    const d = this.gp.data.get(p.id);
    if (!d) return;
    const job = this.jobOf(p.id);
    const level = (sk: string) => levelForXp((d.xp as Record<string, number>)[sk] ?? 0);
    const up = (lvl: number, most: number) => 1 + most * ((Math.min(99, lvl) - 1) / 98);
    const might = up(job === 'bowman' ? level('ranged') : Math.max(level('attack'), level('strength')), 0.2);
    const craft = up(Math.max(level('crafting'), level('smithing')), 0.5);
    let c: Crew | undefined;
    try {
      await this.keep.takeAway(p, (away) => {
        c = {
          p, id: p.id, away, job, might, craft,
          hp: CONVOY_ROLES[job].hp, target: null, wait: 0, downUntil: 0, bandages: BANDAGES, bandageAt: 0, specialAt: 0, mending: false,
          kills: 0, damage: 0, mended: 0, known: new Set(), sent: '', hammer: '',
        };
        this.crew.set(p.id, c);
      });
    } catch (err) {
      // nothing is written down, so nobody is taken anywhere
      if (!c) this.gp.say(p, 'The wagonmaster cannot write your name down. You stay at the yard; try again.', 'bad');
      throw err;
    }
    if (!c || this.engine.players.get(p.id) !== p) return;
    p.run = true;
    const start = this.road[0]!;
    this.engine.teleport(p.id, Math.round(start.x) - 2 + (i % 5), Math.round(start.y) - 2 - Math.floor(i / 5));
    this.dress(c);
    if (this.run === run) run.size = Math.max(run.size, this.crew.size);
    this.gp.say(p, 'You set out on the night road. Your own things are held safe until you return.', 'level');
  }

  private gearOf(job: ConvoyRole) {
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    for (const [slot, key] of Object.entries(CONVOY_ROLES[job].gear)) eq[EQUIP_SLOTS.indexOf(slot as (typeof EQUIP_SLOTS)[number])] = key;
    return eq;
  }
  private dress(c: Crew) {
    const eq = this.gearOf(c.job);
    c.p.gear = eq;
    for (const o of this.engine.players.values()) if (o === c.p || o.visible.has(c.id)) o.send({ t: 'gear', id: c.id, eq });
  }

  /* ----- on the road ----- */

  moved(id: number) {
    const c = this.crew.get(id);
    if (!c) return;
    c.target = null;
    c.mending = false;
  }

  /** A packet from a crew member. Everything else they send is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const c = this.crew.get(p.id), run = this.run;
    if (!c || !run || run.over) return;
    const now = this.engine.tick;
    if (pk.t === 'cvy' && pk.a === 'forfeit') return this.sendHome(c, 'forfeit');
    if (c.downUntil) return;
    if (pk.t === 'attack') {
      if (!run.raiders.has(pk.npcId) || (c.target === pk.npcId && !c.mending)) return;
      c.target = pk.npcId;
      c.mending = false;
      p.path = [];
      return;
    }
    if (pk.t !== 'cvy') return;
    const job = CONVOY_ROLES[c.job];
    if (pk.a === 'mend') {
      if (c.mending) return void (c.mending = false);
      if (Math.min(...run.wheels) >= 100) return this.gp.say(p, 'All four wheels are sound.');
      if (cheb(p, this.wagonTile()) > MEND_CALL) return this.gp.say(p, 'Get closer to the wagon to mend it.', 'bad');
      c.mending = true;
      c.target = null;
      p.path = [];
      this.toWheel(c);
      return;
    }
    if (pk.a === 'bandage') {
      if (!c.bandages || now < c.bandageAt) return;
      if (c.hp >= job.hp) return this.gp.say(p, 'You are unhurt.');
      c.bandages--;
      c.bandageAt = now + BANDAGE_REST;
      c.hp = Math.min(job.hp, c.hp + BANDAGE_HEAL);
      this.hits.push([1, c.id, 0, c.hp]);
      return;
    }
    if (pk.a === 'special') {
      if (now < c.specialAt) return;
      if (c.job === 'wright') {
        run.braceUntil = now + BRACE_TICKS;
        this.call(run, `${p.name} braces the wagon.`, 3);
      } else {
        let caught: Raider[];
        if (c.job === 'warden') caught = [...run.raiders.values()].filter((r) => cheb(r, p) <= 1);
        else {
          const aimed = (c.target !== null && run.raiders.get(c.target)) || this.nearest(run, p, job.range);
          caught = aimed && cheb(aimed, p) <= job.range ? [...run.raiders.values()].filter((r) => cheb(r, aimed) <= 1) : [];
        }
        if (!caught.length) return this.gp.say(p, c.job === 'warden' ? 'Nobody is beside you.' : 'Nobody is in range.', 'bad');
        this.swings.push([1, c.id, 0, caught[0]!.id]);
        for (const r of caught) {
          if (c.job === 'bowman') this.shots.push([1, c.id, 0, r.id, 'arrow']);
          this.wound(run, r, job.hit * 1.5 * c.might, c);
        }
        c.wait = job.speed;
      }
      c.specialAt = now + ticks(job.special.rest);
      c.mending = false;
    }
  }

  private byWagon(c: Crew) {
    return cheb(c.p, this.wagonTile()) <= MEND_REACH;
  }
  private wagonAt() {
    const i = Math.min(this.road.length - 1, Math.floor(this.run?.at ?? 0)), a = this.road[i]!, b = this.road[Math.min(this.road.length - 1, i + 1)]!;
    const t = (this.run?.at ?? 0) - i;
    const from = this.road[Math.max(0, i - 1)]!, to = b === a ? a : b;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading: Math.atan2(to.x - from.x, to.y - from.y) };
  }
  /** The tile a wheel stands on (`out` small), or where one kneels to work on it (`out` larger). */
  private wheelTile(i: number, out: number) {
    const w = this.wagonAt(), lx = (i % 2 === 0 ? 1 : -1) * out, lz = i < 2 ? 0.5 : -0.9, c = Math.cos(w.heading), s = Math.sin(w.heading);
    return { x: Math.round(w.x + c * lx + s * lz), y: Math.round(w.y - s * lx + c * lz) };
  }
  private worst() {
    const wheels = this.run!.wheels;
    return wheels.indexOf(Math.min(...wheels));
  }
  /** Close enough to strike it. */
  private atWheel(c: Crew) {
    return cheb(c.p, this.wheelTile(this.worst(), 0.3)) <= 1;
  }
  /** Walks a mender to the hurt wheel. */
  private toWheel(c: Crew) {
    const at = this.wheelTile(this.worst(), 1.2);
    if (!this.engine.world.passable(at.x, at.y) || (at.x === c.p.x && at.y === c.p.y)) return false;
    return this.engine.queueMove(c.id, at.x, at.y, true);
  }
  /** Lets the whole crew see whose hammer is at which wheel. */
  private showHammer(c: Crew) {
    const at = c.mending && !c.p.path.length && this.atWheel(c) ? this.wheelTile(this.worst(), 0.3) : null;
    const key = at ? `${at.x},${at.y}` : '';
    if (key === c.hammer) return;
    c.hammer = key;
    const pk: ServerPacket = { t: 'work', id: c.id, skill: at ? 'mining' : null, tool: at ? 'belt:mallet:2' : null, x: at?.x ?? 0, y: at?.y ?? 0 };
    for (const o of this.crew.values()) o.p.send(pk);
  }

  private wagonTile() {
    const w = this.wagonAt();
    return { x: Math.round(w.x), y: Math.round(w.y) };
  }
  private call(run: Run, text: string, s = 4) {
    run.call = text;
    run.callUntil = this.engine.tick + ticks(s);
  }

  private nearest(run: Run, at: { x: number; y: number }, reach: number) {
    let best: Raider | null = null, far = reach + 1;
    for (const r of run.raiders.values()) {
      const d = cheb(r, at);
      if (d < far) (best = r), (far = d);
    }
    return best;
  }

  private wound(run: Run, r: Raider, dmg: number, by: Crew) {
    if (!run.raiders.has(r.id)) return;
    const n = Math.min(r.hp, Math.max(0, Math.round(dmg * (0.7 + this.rand() * 0.6))));
    r.hp -= n;
    by.damage += n;
    this.hits.push([0, r.id, n, Math.ceil((100 * r.hp) / r.max)]);
    if (r.hp > 0) return;
    by.kills++;
    run.raiders.delete(r.id);
    if (r.kind === 'convoy_captain') this.call(run, 'The Toll Captain is down!');
  }

  private hurt(c: Crew, dmg: number) {
    const n = Math.min(c.hp, Math.max(0, Math.round(dmg)));
    c.hp -= n;
    this.hits.push([1, c.id, n, c.hp]);
    if (c.hp > 0) return;
    c.downUntil = this.engine.tick + ticks(DOWN_S);
    c.target = null;
    c.mending = false;
    c.p.path = [];
    c.p.rootUntil = c.downUntil;
    this.gp.say(c.p, `You are beaten down. You will be back on your feet in ${DOWN_S} seconds.`, 'bad');
    for (const o of this.crew.values()) if (o !== c) this.gp.say(o.p, `${c.p.name} is down!`, 'bad');
  }

  private spawn(run: Run) {
    const wave = CONVOY_WAVES[run.wave]!, w = this.wagonTile(), world = this.engine.world;
    run.wave++;
    this.call(run, wave.name);
    const spots: { x: number; y: number }[] = [];
    for (let y = w.y - 9; y <= w.y + 9; y++) for (let x = w.x - 9; x <= w.x + 9; x++) {
      const d = cheb({ x, y }, w);
      if (d >= 5 && d <= 8 && inConvoy(x, y) && world.passable(x, y) && world.pathTo(x, y, w.x, w.y, 900, true)) spots.push({ x, y });
    }
    const crew = Math.max(1, this.crew.size);
    // they break cover together, from one place, or from two when they come from both sides
    const nests: { x: number; y: number }[] = [];
    if (spots.length) nests.push(spots[Math.floor(this.rand() * spots.length)]!);
    if (nests[0] && wave.name.includes('both')) nests.push([...spots].sort((a, b) => cheb(b, nests[0]!) - cheb(a, nests[0]!))[0]!);
    let count = 0;
    const take = () => {
      const nest = nests[count++ % Math.max(1, nests.length)];
      if (!nest || !spots.length) return w;
      let best = 0;
      for (let i = 1; i < spots.length; i++) if (cheb(spots[i]!, nest) < cheb(spots[best]!, nest)) best = i;
      return spots.splice(best, 1)[0]!;
    };
    for (const [kind, base] of Object.entries(wave.who) as [RaiderKind, number][]) {
      const n = kind === 'convoy_captain' ? base : raiderCount(base, crew);
      for (let k = 0; k < n; k++) {
        const at = take();
        const hp = raiderHp(kind, crew), id = this.nextRaider++;
        run.raiders.set(id, { id, kind, x: at.x, y: at.y, hp, max: hp, wait: 2, stepAt: this.engine.tick + 2 });
      }
    }
  }

  private step(r: Raider, to: { x: number; y: number }) {
    const world = this.engine.world, run = this.run!;
    const taken = (x: number, y: number) => [...run.raiders.values()].some((o) => o !== r && o.x === x && o.y === y);
    let best: { x: number; y: number } | null = null, far = Math.hypot(r.x - to.x, r.y - to.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = r.x + dx, y = r.y + dy, d = Math.hypot(x - to.x, y - to.y);
      if (d < far && world.passable(x, y) && !taken(x, y)) (best = { x, y }), (far = d);
    }
    if (!best) {
      const next = world.pathTo(r.x, r.y, to.x, to.y, 900, true)?.[0];
      if (next !== undefined) best = { x: next % world.W, y: Math.floor(next / world.W) };
    }
    if (best) (r.x = best.x), (r.y = best.y);
  }

  private raiderTick(run: Run, r: Raider) {
    const now = this.engine.tick, def = RAIDERS[r.kind], wagon = this.wagonTile();
    if (r.wait > 0) r.wait--;
    const up = [...this.crew.values()].filter((c) => !c.downUntil && inConvoy(c.p.x, c.p.y));
    let prey: Crew | null = null, far = 99;
    for (const c of up) {
      const d = cheb(r, c.p);
      if (d < far) (prey = c), (far = d);
    }
    // wreckers care only for the wheels; hounds only for people; the rest turn on whoever is close
    const sight = r.kind === 'convoy_hound' ? 40 : r.kind === 'convoy_wrecker' ? 0 : r.kind === 'convoy_bowman' ? def.range : 4;
    if (prey && far <= sight) {
      if (far <= def.range && !(far === 0)) {
        if (r.wait) return;
        r.wait = def.speed;
        this.swings.push([0, r.id, 1, prey.id]);
        if (def.range > 1) this.shots.push([0, r.id, 1, prey.id, 'arrow']);
        this.hurt(prey, this.rand() < 0.8 ? def.hit * (0.6 + this.rand() * 0.6) : 0);
      } else if (now >= r.stepAt) {
        r.stepAt = now + def.pace;
        this.step(r, prey.p);
      }
      return;
    }
    const d = cheb(r, wagon), reach = def.range > 1 ? def.range : 2;
    if (d <= reach && d > 0) {
      if (r.wait) return;
      r.wait = def.speed;
      this.swings.push([0, r.id, 1, 0]);
      const braced = run.braceUntil > now ? 0.5 : 1;
      if (r.kind === 'convoy_wrecker' || r.kind === 'convoy_captain') {
        // they set about one wheel until it gives
        const sound = run.wheels.map((v, i) => [v, i] as const).filter(([v]) => v > 0).sort((a, b) => a[0] - b[0])[0];
        if (sound) {
          const i = sound[1];
          run.wheels[i] = Math.max(0, Math.round(run.wheels[i]! - def.smash * braced));
          if (!run.wheels[i]) this.call(run, 'A wheel is broken! The wagon cannot move.', 5);
        }
        run.cargo = Math.max(0, run.cargo - braced);
      } else run.cargo = Math.max(0, run.cargo - def.smash * braced);
      return;
    }
    if (now >= r.stepAt) {
      r.stepAt = now + def.pace;
      // stand beside the wagon, not on it
      this.step(r, d === 0 ? { x: wagon.x + 2, y: wagon.y } : wagon);
    }
  }

  private crewTick(run: Run, c: Crew) {
    const now = this.engine.tick, job = CONVOY_ROLES[c.job];
    if (c.wait > 0) c.wait--;
    if (c.downUntil) {
      if (now < c.downUntil) return;
      const w = this.wagonTile();
      c.downUntil = 0;
      c.hp = Math.round(job.hp * 0.6);
      c.p.rootUntil = 0;
      this.engine.teleport(c.id, w.x + 1, w.y);
      this.hits.push([1, c.id, 0, c.hp]);
      return;
    }
    if (!run.raiders.size && c.hp < job.hp && now % 2 === 0) c.hp++;
    if (c.mending) {
      const low = this.worst();
      if (cheb(c.p, this.wagonTile()) > MEND_CALL || run.wheels[low]! >= 100) c.mending = false;
      else if (c.p.path.length) return;
      else if (!this.atWheel(c) && !this.toWheel(c) && !this.byWagon(c)) return void (c.mending = false);
      else if (c.p.path.length) return;
      else {
        const was = run.wheels[low]!;
        run.wheels[low] = Math.min(100, Math.round(was + job.mend * c.craft));
        c.mended += run.wheels[low]! - was;
        return;
      }
    }
    let r = c.target === null ? null : run.raiders.get(c.target) ?? null;
    if (!r) {
      c.target = null;
      // with nobody chosen they strike whoever comes within reach, without going after them
      if (c.p.path.length) return;
      r = this.nearest(run, c.p, job.range);
      if (!r) return;
    }
    const d = cheb(c.p, r);
    if (d <= job.range) {
      c.p.path = [];
      if (c.wait) return;
      c.wait = job.speed;
      this.swings.push([1, c.id, 0, r.id]);
      if (job.range > 1) this.shots.push([1, c.id, 0, r.id, 'arrow']);
      if (this.rand() < 0.9) this.wound(run, r, job.hit * c.might, c);
      else this.hits.push([0, r.id, 0, Math.ceil((100 * r.hp) / r.max)]);
    } else {
      // give chase to the one they chose
      const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => ({ x: r.x + a!, y: r.y + b! })).filter((s) => this.engine.world.passable(s.x, s.y)).sort((a, b) => cheb(a, c.p) - cheb(b, c.p))[0];
      if (near) this.engine.queueMove(c.id, near.x, near.y, true);
    }
  }

  /* ----- coming home ----- */

  private sendHome(c: Crew, how: 'delivered' | 'lost' | 'forfeit' | 'timeout') {
    const run = this.run;
    if (!run || !this.crew.delete(c.id)) return;
    const share = c.damage >= SHARE_DAMAGE || c.mended >= SHARE_MEND;
    const seals = how === 'forfeit' || !share ? 0 : convoySeals(run.cleared, run.cargo, how === 'delivered');
    c.p.send({ t: 'cvyend', how, cargo: Math.round(run.cargo), waves: run.cleared, kills: c.kills, damage: c.damage, mended: c.mended, seconds: secs(this.engine.tick - run.startTick), seals });
    this.transit(c.id, () => this.home(c, seals));
    if (!this.crew.size) run.over = true;
  }

  private async home(c: Crew, seals: number) {
    const p = c.p;
    if (seals) await this.counters.addCounter(c.away.characterId, 'cvy_seals', seals);
    if (this.engine.players.get(c.id) === p) {
      p.send({ t: 'npcs', add: [], move: [], gone: [...c.known] });
      p.send({ t: 'work', id: c.id, skill: null, tool: null, x: 0, y: 0 });
      p.send({ t: 'cvy', on: false });
    }
    if (!(await this.keep.bringBack(c.away))) return;
    this.gp.say(p, seals ? `You are back at the yard with your own things. ${seals} Road Seals are yours.` : 'You are back at the yard with your own things.', 'level');
  }

  /** The engine is about to take this player out of the world: a logout, a lost signal, a restart. */
  quit(id: number): Promise<void> | undefined {
    if (this.queued.delete(id)) this.tellQueue();
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const c = this.crew.get(id);
    if (!c) return;
    this.crew.delete(id);
    await this.keep.release(c.away).catch((err: unknown) => this.log(err, 'vault not released'));
  }

  /* ----- each tick ----- */

  tick() {
    const now = this.engine.tick;
    for (const [id, p] of this.queued) if (this.engine.players.get(id) !== p || !this.atCamp(p)) {
      this.queued.delete(id);
      if (this.engine.players.get(id) === p) this.gp.say(p, 'You have wandered from the yard and lost your place on the crew.', 'bad');
      this.tellQueue();
    }
    const run = this.run;
    if (!run) {
      if (this.queued.size) {
        if (this.countdownAt === null || this.queued.size >= CONVOY_MAX_PLAYERS && this.countdownAt - now > ticks(3)) {
          this.countdownAt = now + ticks(this.queued.size >= CONVOY_MAX_PLAYERS ? 3 : CONVOY_COUNTDOWN_S);
          for (const p of this.queued.values()) this.gp.say(p, `The mule is being harnessed. The wagon leaves in ${secs(this.countdownAt - now)} seconds.`, 'level');
          this.tellQueue();
        } else if (now >= this.countdownAt) this.begin();
      } else this.countdownAt = null;
      return;
    }
    if (!this.crew.size) {
      if (!this.moving.size) this.run = null, this.tellQueue();
      return;
    }
    // the road waits until everyone has arrived
    if (this.moving.size && now - run.startTick < ticks(5)) return this.send(run);

    for (const c of [...this.crew.values()]) this.crewTick(run, c);
    for (const c of this.crew.values()) this.showHammer(c);
    for (const r of run.raiders.values()) this.raiderTick(run, r);

    if (run.wave && !run.raiders.size && run.cleared < run.wave) {
      run.cleared = run.wave;
      if (run.wave < CONVOY_WAVES.length) this.call(run, 'The road is clear. On!', 3);
    }

    const end = this.road.length - 1, wagon = this.wagonTile();
    const broken = run.wheels.some((v) => v <= 0) || (run.halt === 'wheel' && run.wheels.some((v) => v < 50));
    run.halt = broken ? 'wheel' : [...this.crew.values()].some((c) => c.mending) ? 'mending' : [...run.raiders.values()].some((r) => cheb(r, wagon) <= BLOCK) ? 'raiders'
      : ![...this.crew.values()].some((c) => !c.downUntil && cheb(c.p, wagon) <= ESCORT) ? 'alone' : null;
    if (!run.halt) run.at = Math.min(end, run.at + WAGON_PACE);
    const next = CONVOY_WAVES[run.wave];
    // an ambush waits for the one before it to be seen off
    if (next && !run.raiders.size && run.at / end >= next.at) this.spawn(run);

    const how = run.cargo <= 0 ? 'lost' : run.at >= end && run.wave >= CONVOY_WAVES.length && !run.raiders.size ? 'delivered'
      : now - run.startTick >= ticks(CONVOY_TIMEOUT_S) ? 'timeout' : null;
    if (how) {
      run.over = true;
      this.send(run);
      for (const c of [...this.crew.values()]) this.sendHome(c, how);
      return;
    }
    this.send(run);
  }

  private send(run: Run) {
    const now = this.engine.tick, hits = this.hits, swings = this.swings, shots = this.shots;
    this.hits = []; this.swings = []; this.shots = [];
    const wagon = this.wagonAt(), round = (n: number) => Math.round(n * 100) / 100;
    for (const c of this.crew.values()) {
      if (!inConvoy(c.p.x, c.p.y)) continue;
      const add: Extract<ServerPacket, { t: 'npcs' }>['add'] = [], move: [number, number, number][] = [], gone: number[] = [];
      for (const r of run.raiders.values()) {
        if (c.known.has(r.id)) move.push([r.id, r.x, r.y]);
        else c.known.add(r.id), add.push([r.id, r.kind, r.x, r.y, Math.ceil((100 * r.hp) / r.max), 100]);
      }
      // the fallen are named after their last wound, so that they are seen to fall
      if (hits.length) c.p.send({ t: 'hits', list: hits });
      for (const id of c.known) if (!run.raiders.has(id)) c.known.delete(id), gone.push(id);
      if (add.length || move.length || gone.length) c.p.send({ t: 'npcs', add, move, gone });
      if (swings.length) c.p.send({ t: 'swings', list: swings });
      if (shots.length) c.p.send({ t: 'shots', list: shots });
      const job = CONVOY_ROLES[c.job];
      const pk: ServerPacket = {
        t: 'cvyrun', role: c.job, gear: this.gearOf(c.job), wagon: [round(wagon.x), round(wagon.y), round(wagon.heading)], moving: !run.halt, halt: run.halt,
        cargo: Math.ceil(run.cargo), wheels: [...run.wheels], progress: round(run.at / (this.road.length - 1)), wave: run.wave, waves: CONVOY_WAVES.length,
        call: run.callUntil > now ? run.call : null, hp: c.hp, maxHp: job.hp, downS: c.downUntil ? secs(c.downUntil - now) : 0,
        bandages: c.bandages, bandageS: secs(c.bandageAt - now), specialS: secs(c.specialAt - now), braceS: secs(run.braceUntil - now),
        mending: c.mending, nearWagon: cheb(c.p, this.wagonTile()) <= MEND_CALL, crew: this.crew.size, secs: secs(ticks(CONVOY_TIMEOUT_S) - (now - run.startTick)), fighting: [...run.raiders.keys()],
      };
      const key = JSON.stringify(pk);
      if (key !== c.sent) (c.sent = key), c.p.send(pk);
    }
  }
}

function cheb(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
