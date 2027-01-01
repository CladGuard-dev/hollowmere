// Commander Mode: two squads on the Ashen Crucible island. Each is one commander, who sees only a war map of
// what their squad can see, and three fighters on foot. Places nobody takes are filled by sworn hands, and a
// squad with no commander is given a simple one, so that a match can be had with a single player.
//
// As in the Crucible, a player in a match is taken out of the ordinary game (SafeKeeping): nothing of theirs
// is loaded or can be lost. A sworn hand is a creature this file walks and strikes with; the ordinary combat
// never decides anything for one.
import type { GameData, Npc } from '@hollowmere/game-data';
import {
  ABILITIES, BARRAGE_DAMAGE, BARRAGE_RADIUS, BARRAGE_REST_S, BARRAGE_TICKS, BEACON_TICKS, CACHE_BACK_S, COMMANDER_COUNTDOWN_S, COMMANDER_FIGHTERS, COMMANDER_HP, COMMANDER_MARKS,
  COMMANDER_SWORN_HP, COMMANDER_TEAMS, COMMANDER_TIMEOUT_S, COMMANDER_TWO_SQUADS, CRUCIBLE_NPC, ESSENCE_CACHE, ESSENCE_KILL, ESSENCE_MAX, ESSENCE_START, ESSENCE_TRICKLE_TICKS,
  SHRINE_HEAL, SHRINE_RADIUS, SIGHT_FIGHTER, SIGHT_HOUND, TICK_MS, type Ability, type ClientPacket, type PingKind, type ServerPacket,
} from '@hollowmere/shared';
import { CRUCIBLE_CENTRE } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { Monster } from '../engine/combat.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import type { Minigame } from '../minigame/registry.js';
import { KINDS, weaponHit, type ArenaKind, type Weapon } from './loot.js';
import type { CrucibleStore } from './store.js';

const ticks = (s: number) => Math.round((s * 1000) / TICK_MS);
const QUEUE_REACH = 14;
const PING_TICKS = ticks(30);
/* the computer commander is made to be beaten by somebody learning */
const COMPUTER_HOLDS_S = 45;
const COMPUTER_BARRAGE_REST_S = 30;
type At = { x: number; y: number };
type Role = 'commander' | 'fighter';
const cheb = (a: At, b: At) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

/** The three a squad fields: a blade, a bow and a staff, all of the same middling make. */
const LOADOUTS: { name: string; key: string; kind: ArenaKind }[] = [
  { name: 'Reaver', key: 'iron_shortsword', kind: 'shortsword' },
  { name: 'Bowman', key: 'yew_shortbow', kind: 'shortbow' },
  { name: 'Pyre', key: 'yew_staff_fire', kind: 'staff' },
];
const ARMOUR = [['head', 'iron_open_helm'], ['body', 'iron_chainbody'], ['legs', 'iron_greaves']] as const;

interface Unit {
  /** The player's id, or the creature's. */
  id: number; team: number; kind: 'player' | 'sworn' | 'hound';
  name: string; load: number; weapon: Weapon;
  hp: number; max: number;
  x: number; y: number;
  player: Fighter | null; m: Monster | null;
  target: number | null; wait: number;
  /** A sworn hand's road, and where it was laid to. */
  path: number[]; goal: number;
}
interface Fighter extends Away { role: Role; team: number; sent: string }
interface Thing { id: number; team: number; ability: Exclude<Ability, 'barrage'>; x: number; y: number; hp: number; until: number; born: number }
interface Team {
  commander: Fighter | null;
  essence: number; pings: { kind: PingKind; x: number; y: number; until: number }[];
  barrageAt: number; kills: number; base: At; thinkAt: number; shellAt: number;
}
interface Match {
  startTick: number; teams: [Team, Team]; units: Map<number, Unit>; things: Map<number, Thing>;
  barrages: { team: number; x: number; y: number; at: number }[];
  caches: { x: number; y: number; back: number }[];
  /** True when both squads have players: only then are Marks paid. */
  contested: boolean;
}

export class Commander implements Minigame {
  readonly name = 'Commander Mode';
  private readonly keep: SafeKeeping;
  private readonly queued = new Map<number, { p: PlayerState; role: Role }>();
  private readonly players = new Map<number, Fighter>();
  private readonly moving = new Map<number, Promise<void>>();
  match: Match | null = null;
  private countdownAt: number | null = null;
  private nextThing = 1;
  private camp: At;
  /** True while the island is in the Crucible's hands. */
  taken: () => boolean = () => false;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly store: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> }, private readonly rand: () => number = Math.random,
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.keep = new SafeKeeping(engine, gp, store);
    const W = engine.world.W, i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === CRUCIBLE_NPC.key);
    this.camp = { x: i % W, y: Math.floor(i / W) };
  }

  /** True while a squad match has the island. */
  get busy() {
    return !!this.match || this.moving.size > 0;
  }
  holds(id: number) {
    return this.players.has(id) || this.moving.has(id);
  }

  /* ----- the camp ----- */

  private atCamp(p: PlayerState) {
    return cheb(p, this.camp) <= QUEUE_REACH;
  }
  private sendCamp(p: PlayerState, open = false) {
    const q = [...this.queued.values()];
    p.send({
      t: 'cmdcamp', ...(open ? { open } : {}), queued: this.queued.get(p.id)?.role ?? null, commanders: q.filter((e) => e.role === 'commander').length,
      fighters: q.filter((e) => e.role === 'fighter').length, countdown: this.countdownAt === null ? 0 : Math.max(1, Math.ceil(((this.countdownAt - this.engine.tick) * TICK_MS) / 1000)),
      busy: !!this.match || this.taken(),
    });
  }
  private tellQueue() {
    for (const e of this.queued.values()) this.sendCamp(e.p);
  }

  handle(p: PlayerState, _d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'cmd') return false;
    if (pk.a === 'open') this.sendCamp(p, true);
    else if (pk.a === 'leave') {
      if (this.queued.delete(p.id)) this.gp.say(p, 'You step back from the war table.');
      this.sendCamp(p);
      this.tellQueue();
    } else if (pk.a === 'join') {
      if (!this.atCamp(p)) this.gp.say(p, `Find ${CRUCIBLE_NPC.name} at the staging camp on the shore by ${CRUCIBLE_NPC.hub}.`, 'bad');
      else if (this.gp.minigames.of(p.id)) return true;
      else if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) this.gp.say(p, 'Not while you are fighting.', 'bad');
      else {
        this.queued.set(p.id, { p, role: pk.role ?? 'fighter' });
        this.gp.say(p, `You stand ready as ${pk.role === 'commander' ? 'a commander' : 'a fighter'}. Stay by the camp.`, 'good');
        this.tellQueue();
      }
    }
    return true;
  }

  /* ----- crossing over ----- */

  /** Splits those waiting into squads and starts the match. */
  private begin() {
    this.countdownAt = null;
    const going = [...this.queued.values()].filter(({ p }) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id) && !this.gp.minigames.of(p.id));
    if (!going.length) return;
    const two = going.length >= COMMANDER_TWO_SQUADS;
    const places: { p: PlayerState; team: number; role: Role }[] = [];
    const filled = [{ commander: false, fighters: 0 }, { commander: false, fighters: 0 }];
    const seat = (p: PlayerState, want: Role) => {
      const teams = two ? [0, 1].sort((a, b) => filled[a]!.fighters + +filled[a]!.commander - (filled[b]!.fighters + +filled[b]!.commander)) : [0];
      for (const role of [want, want === 'commander' ? 'fighter' : 'commander'] as const) {
        const team = teams.find((t) => (role === 'commander' ? !filled[t]!.commander : filled[t]!.fighters < COMMANDER_FIGHTERS));
        if (team === undefined) continue;
        if (role === 'commander') filled[team]!.commander = true;
        else filled[team]!.fighters++;
        places.push({ p, team, role });
        return;
      }
    };
    for (const e of [...going].sort((a, b) => +(b.role === 'commander') - +(a.role === 'commander'))) seat(e.p, e.role);
    for (const { p } of places) this.queued.delete(p.id);
    const C = CRUCIBLE_CENTRE, side = (dx: number): Team => ({ commander: null, essence: ESSENCE_START, pings: [], barrageAt: 0, kills: 0, base: this.open({ x: C.x + dx, y: C.y }), thinkAt: 0, shellAt: 0 });
    const m: Match = {
      startTick: this.engine.tick, teams: [side(-26), side(26)], units: new Map(), things: new Map(), barrages: [], contested: two,
      caches: [[0, 0], [-13, -13], [13, 13], [13, -13], [-13, 13]].map(([dx, dy]) => ({ ...this.open({ x: C.x + dx!, y: C.y + dy! }), back: 0 })),
    };
    this.match = m;
    for (const place of places) this.transit(place.p.id, () => this.cross(m, place.p, place.team, place.role));
    this.tellQueue();
  }

  private open(at: At): At {
    const w = this.engine.world;
    for (let d = 0; d < 20; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === d && w.passable(at.x + dx, at.y + dy)) return { x: at.x + dx, y: at.y + dy };
    return at;
  }

  private transit(id: number, work: () => Promise<void>) {
    const run = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'commander crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }

  private async cross(m: Match, p: PlayerState, team: number, role: Role) {
    const got: { f?: Fighter } = {};
    try {
      await this.keep.takeAway(p, (a) => this.players.set(p.id, (got.f = { ...a, role, team, sent: '' })));
    } catch (err) {
      this.gp.say(p, 'Your name cannot be written in the book. You stay ashore; try again.', 'bad');
      throw err;
    }
    const f = got.f;
    if (!f || this.engine.players.get(p.id) !== p || this.match !== m) return;
    const t = m.teams[team]!;
    if (role === 'commander') {
      // they stay where they stand, over the war map; only the squad goes over the water
      t.commander = f;
      p.rootUntil = Number.MAX_SAFE_INTEGER;
      this.gp.say(p, `You command the ${COMMANDER_TEAMS[team]} Sworn. Your war map shows only what your squad can see.`, 'level');
      return;
    }
    const load = this.freeLoad(m, team);
    const at = this.open({ x: t.base.x, y: t.base.y + (load - 1) * 2 });
    this.engine.teleport(p.id, at.x, at.y);
    const u = this.unit(p.id, team, 'player', load, p.name, COMMANDER_HP, at);
    u.player = f;
    m.units.set(u.id, u);
    this.dress(u);
    this.gp.say(p, `You are the ${LOADOUTS[load]!.name} of the ${COMMANDER_TEAMS[team]} Sworn. Your own things are held safe.`, 'level');
  }

  private freeLoad(m: Match, team: number) {
    const used = new Set([...m.units.values()].filter((u) => u.team === team && u.kind !== 'hound').map((u) => u.load));
    return [0, 1, 2].find((i) => !used.has(i)) ?? 0;
  }
  private unit(id: number, team: number, kind: Unit['kind'], load: number, name: string, max: number, at: At): Unit {
    const l = LOADOUTS[load]!;
    return { id, team, kind, name, load, weapon: { key: l.key, kind: l.kind, tier: 3, ammo: null }, hp: max, max, x: at.x, y: at.y, player: null, m: null, target: null, wait: 0, path: [], goal: -1 };
  }

  private dress(u: Unit) {
    const p = u.player!.p;
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    eq[0] = u.weapon.key;
    for (const [slot, key] of ARMOUR) if (this.game.itemMap.has(key)) eq[EQUIP_SLOTS.indexOf(slot)] = key;
    p.gear = eq;
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send({ t: 'gear', id: p.id, eq });
  }

  /** A creature to stand for a sworn hand or a squad's hound. */
  private figure(team: number, kind: 'sworn' | 'hound', load: number, at: At): Monster | null {
    const base = this.game.npcs.find((n) => n.key === 'deepwild_poacher')!;
    const who = `${COMMANDER_TEAMS[team]} ${kind === 'hound' ? 'Hound' : LOADOUTS[load]!.name}`;
    const def: Npc = { ...base, key: kind === 'hound' ? `event_cmd_hound${team}` : `event_cmd_${team}`, name: who, hitpoints: COMMANDER_SWORN_HP, maxHit: 0, aggressive: false, drops: [], quest: undefined };
    return this.gp.combat.place(def, at.x, at.y, ticks(COMMANDER_TIMEOUT_S * 2));
  }

  /** Fills every empty place on both squads with sworn hands, and gives each its hound. */
  private muster(m: Match) {
    m.teams.forEach((t, team) => {
      const count = () => [...m.units.values()].filter((u) => u.team === team && u.kind !== 'hound').length;
      while (count() < COMMANDER_FIGHTERS) {
        const load = this.freeLoad(m, team);
        const fig = this.figure(team, 'sworn', load, this.open({ x: t.base.x, y: t.base.y + (load - 1) * 2 }));
        if (!fig) break;
        const u = this.unit(fig.id, team, 'sworn', load, fig.def.name, COMMANDER_SWORN_HP, fig);
        u.m = fig;
        m.units.set(u.id, u);
      }
      const hound = this.figure(team, 'hound', 0, t.base);
      if (hound) m.units.set(hound.id, { ...this.unit(hound.id, team, 'hound', 0, hound.def.name, 40, hound), m: hound });
    });
  }

  /* ----- what a squad can see ----- */

  private sources(m: Match, team: number): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const u of m.units.values()) if (u.team === team && u.hp > 0) out.push([u.x, u.y, u.kind === 'hound' ? SIGHT_HOUND : SIGHT_FIGHTER]);
    for (const t of m.things.values()) if (t.team === team) out.push([t.x, t.y, ABILITIES[t.ability].sight]);
    return out;
  }
  sees(team: number, at: At) {
    return !!this.match && this.sources(this.match, team).some(([x, y, r]) => Math.hypot(at.x - x, at.y - y) <= r);
  }

  /* ----- the commander's orders ----- */

  /** One order from a squad's commander, human or not. Says why if it cannot be done. */
  private order(m: Match, team: number, a: 'ping' | Ability, at: At, ping: PingKind = 'attack'): string | null {
    const t = m.teams[team]!, now = this.engine.tick, w = this.engine.world;
    if (!this.onField(at)) return 'Not off the field.';
    if (a === 'ping') {
      t.pings = [...t.pings.filter((p) => p.kind !== ping), { kind: ping, x: at.x, y: at.y, until: now + PING_TICKS }];
      return null;
    }
    const def = ABILITIES[a];
    if (t.essence < def.cost) return `${def.name} needs ${def.cost} essence.`;
    if (!this.sources(m, team).some(([x, y, r]) => Math.hypot(at.x - x, at.y - y) <= r)) return 'Your squad cannot see that ground.';
    if (a === 'barrage') {
      if (now < t.barrageAt) return 'The barrage is not ready yet.';
      t.essence -= def.cost;
      t.barrageAt = now + ticks(BARRAGE_REST_S);
      m.barrages.push({ team, x: at.x, y: at.y, at: now + BARRAGE_TICKS });
      return null;
    }
    const taken = (x: number, y: number) => !w.passable(x, y) || [...m.things.values()].some((q) => q.x === x && q.y === y) || [...m.units.values()].some((u) => u.hp > 0 && u.x === x && u.y === y);
    // a wall stands across the way between the two camps
    const squares = a === 'wall' ? [-1, 0, 1].map((d) => ({ x: at.x, y: at.y + d })).filter((s) => !taken(s.x, s.y)) : taken(at.x, at.y) ? [] : [at];
    if (!squares.length) return 'There is no room there.';
    t.essence -= def.cost;
    // one shrine and one beacon at a time
    if (a === 'shrine' || a === 'beacon') for (const q of [...m.things.values()]) if (q.team === team && q.ability === a) this.clear(m, q);
    for (const s of squares) {
      const thing: Thing = { id: this.nextThing++, team, ability: a, x: s.x, y: s.y, hp: def.hp, born: now, until: a === 'beacon' ? Number.MAX_SAFE_INTEGER : now + ticks(def.seconds) };
      m.things.set(thing.id, thing);
      if (a === 'wall') w.walls.add(s.y * w.W + s.x);
    }
    return null;
  }
  private onField(at: At) {
    return Math.abs(at.x - CRUCIBLE_CENTRE.x) <= 40 && Math.abs(at.y - CRUCIBLE_CENTRE.y) <= 40;
  }
  private clear(m: Match, t: Thing) {
    m.things.delete(t.id);
    if (t.ability === 'wall') this.engine.world.walls.delete(t.y * this.engine.world.W + t.x);
  }

  /** Everything a player in a match sends. */
  act(p: PlayerState, pk: ClientPacket) {
    const f = this.players.get(p.id), m = this.match;
    if (!f || !m) return;
    if (pk.t === 'cmd' && pk.a === 'forfeit') return this.leaveEarly(f);
    const u = m.units.get(p.id);
    if (pk.t === 'attack' && u && u.hp > 0) {
      const o = m.units.get(pk.npcId);
      const thing = m.things.get(-pk.npcId);
      if ((o && o.team !== u.team && o.hp > 0) || thing) (u.target = pk.npcId), (p.path = []);
      return;
    }
    if (pk.t !== 'cmd') return;
    // walls have no figure to press on: a fighter strikes the one they point at
    if (f.role === 'fighter' && pk.a === 'ping' && pk.x !== undefined && pk.y !== undefined && u && u.hp > 0) {
      const t = [...m.things.values()].find((q) => q.team !== u.team && q.x === pk.x && q.y === pk.y);
      if (t) (u.target = -t.id), (p.path = []);
      return;
    }
    if (f.role !== 'commander' || pk.x === undefined || pk.y === undefined || pk.a === 'open' || pk.a === 'join' || pk.a === 'leave' || pk.a === 'forfeit') return;
    const why = this.order(m, f.team, pk.a, { x: pk.x, y: pk.y }, pk.ping);
    if (why) this.gp.say(p, why, 'bad');
  }

  moved(id: number) {
    const u = this.match?.units.get(id);
    if (u) u.target = null;
  }

  /* ----- blows ----- */

  private hits: [0 | 1, number, number, number][] = [];
  private swings: [0 | 1, number, 0 | 1, number][] = [];
  private shots: [0 | 1, number, 0 | 1, number, 'arrow' | 'magic'][] = [];
  private tag = (u: Unit): 0 | 1 => (u.kind === 'player' ? 1 : 0);

  private hurt(m: Match, u: Unit, dmg: number, by: number) {
    if (u.hp <= 0) return;
    const n = Math.min(u.hp, Math.max(0, Math.round(dmg)));
    u.hp -= n;
    this.hits.push([this.tag(u), u.id, n, u.hp]);
    if (u.m) u.m.hp = Math.max(1, u.hp);
    if (u.hp > 0) return;
    const foe = m.teams[1 - u.team]!;
    if (by === 1 - u.team && u.kind !== 'hound') (foe.kills++, (foe.essence = Math.min(ESSENCE_MAX, foe.essence + ESSENCE_KILL)));
    u.target = null;
    if (u.m) this.fell(u);
    if (u.player) {
      const p = u.player.p;
      p.path = [];
      p.rootUntil = Number.MAX_SAFE_INTEGER;
      this.gp.say(p, 'You are down. A Respawn Beacon from your commander will raise you.', 'bad');
    }
  }
  private fell(u: Unit) {
    if (u.m && this.gp.combat.monsters.get(u.m.id) === u.m) this.gp.combat.remove(u.m);
    u.m = null;
  }

  private clearShot(a: At, b: At) {
    const n = cheb(a, b), w = this.engine.world;
    for (let i = 1; i < n; i++) if (!w.passable(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n))) return false;
    return true;
  }
  private inRange(u: Unit, at: At) {
    return cheb(u, at) <= KINDS[u.weapon.kind].range && this.clearShot(u, at);
  }

  /** One blow or loosing at a unit, or at something built. */
  private strike(m: Match, u: Unit, o: Unit | null, thing: Thing | null) {
    const k = KINDS[u.weapon.kind];
    u.wait = k.speed;
    const dmg = weaponHit(u.weapon) * (0.4 + this.rand() * 0.6) * (u.kind === 'sworn' ? 0.8 : 1);
    if (thing) {
      thing.hp -= Math.round(dmg);
      if (thing.hp <= 0) this.clear(m, thing);
      return;
    }
    if (!o) return;
    this.swings.push([this.tag(u), u.id, this.tag(o), o.id]);
    if (k.range > 2) this.shots.push([this.tag(u), u.id, this.tag(o), o.id, u.weapon.kind === 'staff' ? 'magic' : 'arrow']);
    this.hurt(m, o, this.rand() < 0.8 ? dmg : 0, u.team);
  }

  /* ----- walking ----- */

  /** Takes a sworn hand one square towards somewhere. */
  private walk(u: Unit, to: At) {
    const w = this.engine.world, W = w.W, fig = u.m!;
    if (cheb(fig, to) === 0) return;
    const goal = to.y * W + to.x;
    const next = u.path[0];
    if (u.goal !== goal || next === undefined || !w.passable(next % W, Math.floor(next / W)) || Math.max(Math.abs((next % W) - fig.x), Math.abs(Math.floor(next / W) - fig.y)) > 1) {
      u.goal = goal;
      u.path = w.pathTo(fig.x, fig.y, to.x, to.y, 20_000) ?? [];
    }
    const step = u.path[0];
    if (step === undefined) return;
    this.gp.combat.march(fig, step % W, Math.floor(step / W));
    if (fig.x === step % W && fig.y === Math.floor(step / W)) u.path.shift();
  }

  /** What a sworn hand does with its tick: heeds the latest ping, and fights what it meets. */
  private sworn(m: Match, u: Unit) {
    const t = m.teams[u.team]!, ping = t.pings.at(-1);
    const foes = [...m.units.values()].filter((o) => o.team !== u.team && o.hp > 0 && this.sees(u.team, o));
    const near = foes.sort((a, b) => dist(a, u) - dist(b, u))[0];
    const spread = (at: At) => this.open({ x: at.x, y: at.y + u.load - 1 });
    const guard = ping?.kind === 'defend';
    if (ping?.kind !== 'retreat') {
      // an enemy beacon or wall close by is worth breaking
      const built = [...m.things.values()].find((q) => q.team !== u.team && (q.ability === 'beacon' || q.ability === 'shrine') && cheb(q, u) <= 8 && this.sees(u.team, q));
      const prey = near && dist(near, u) <= (guard ? 6 : 8) && (!guard || dist(near, ping) <= 9) ? near : null;
      if (prey) {
        if (this.inRange(u, prey)) return void (u.wait <= 0 && this.strike(m, u, prey, null));
        return this.walk(u, prey);
      }
      if (built) {
        if (this.inRange(u, built)) return void (u.wait <= 0 && this.strike(m, u, null, built));
        return this.walk(u, this.open(built));
      }
    }
    if (ping?.kind === 'retreat') return this.walk(u, spread(t.base));
    if (ping?.kind === 'loot') {
      const cache = m.caches.filter((c) => c.back <= this.engine.tick).sort((a, b) => dist(a, ping) - dist(b, ping))[0];
      return this.walk(u, cache ?? spread(ping));
    }
    if (ping) return this.walk(u, spread(ping));
    // no order: keep with a player of the squad, or make for the middle
    const lead = [...m.units.values()].find((o) => o.team === u.team && o.kind === 'player' && o.hp > 0);
    if (lead) {
      if (cheb(lead, u) > 2) this.walk(u, spread(lead));
    } else this.walk(u, spread(CRUCIBLE_CENTRE));
  }

  /** A player's fighter closes on what they have chosen and strikes it. */
  private fight(m: Match, u: Unit) {
    const p = u.player!.p;
    if (u.target === null) return;
    const thing = u.target < 0 ? (m.things.get(-u.target) ?? null) : null;
    const o = u.target > 0 ? (m.units.get(u.target) ?? null) : null;
    const at = thing ?? (o && o.hp > 0 ? o : null);
    if (!at) return void (u.target = null);
    if (this.inRange(u, at)) {
      p.path = [];
      if (u.wait <= 0) this.strike(m, u, o, thing);
    } else if (cheb(u, at) <= 20) {
      const keep = u.target, spot = this.open(at);
      this.engine.queueMove(p.id, spot.x, spot.y, true);
      u.target = keep;
    } else u.target = null;
  }

  /* ----- the simple commander, for a squad with none ----- */

  private think(m: Match, team: number) {
    const t = m.teams[team]!, now = this.engine.tick;
    if (now < t.thinkAt) return;
    t.thinkAt = now + 5;
    const mine = [...m.units.values()].filter((u) => u.team === team && u.kind !== 'hound');
    const up = mine.filter((u) => u.hp > 0);
    const foes = [...m.units.values()].filter((u) => u.team !== team && u.hp > 0 && u.kind !== 'hound' && this.sees(team, u));
    const beacon = [...m.things.values()].some((q) => q.team === team && q.ability === 'beacon');
    if (up.length < mine.length && !beacon && up[0] && t.essence >= ABILITIES.beacon.cost) this.order(m, team, 'beacon', this.open({ x: up[0].x + (team ? 2 : -2), y: up[0].y }));
    const hurt = up.find((u) => u.hp < u.max * 0.5);
    if (hurt && t.essence >= ABILITIES.shrine.cost + 20) this.order(m, team, 'shrine', this.open({ x: hurt.x, y: hurt.y + 1 }));
    const prey = foes[0];
    // it saves for a beacon once anyone is down
    const opening = now - m.startTick < ticks(COMPUTER_HOLDS_S);
    if (prey && !opening && now >= t.shellAt && t.essence >= ABILITIES.barrage.cost + (up.length < mine.length && !beacon ? ABILITIES.beacon.cost : 30)) {
      this.order(m, team, 'barrage', prey);
      t.shellAt = now + ticks(COMPUTER_BARRAGE_REST_S);
    }
    const lead = up[0];
    if (!lead) return;
    const cache = m.caches.filter((c) => c.back <= now && (!opening || dist(c, t.base) < dist(c, m.teams[1 - team]!.base))).sort((a, b) => dist(a, lead) - dist(b, lead))[0];
    // it holds back at first, so that whoever faces it has time to find their feet
    if (opening) this.order(m, team, 'ping', cache ?? t.base, cache ? 'loot' : 'defend');
    else if (prey) this.order(m, team, 'ping', prey, 'attack');
    else if (cache && (now - m.startTick) % 60 < 40) this.order(m, team, 'ping', cache, 'loot');
    else this.order(m, team, 'ping', CRUCIBLE_CENTRE, 'attack');
    // the last ping made is the one the sworn heed
    t.pings = [...t.pings].sort((a, b) => a.until - b.until);
  }

  /* ----- each tick ----- */

  tick() {
    const now = this.engine.tick;
    for (const [id, e] of this.queued) if (this.engine.players.get(id) !== e.p || !this.atCamp(e.p)) {
      this.queued.delete(id);
      if (this.engine.players.get(id) === e.p) this.gp.say(e.p, 'You have wandered from the war table and lost your place.', 'bad');
      this.tellQueue();
    }
    const m = this.match;
    if (!m) {
      if (this.queued.size && !this.taken() && !this.moving.size) {
        if (this.countdownAt === null) {
          this.countdownAt = now + ticks(COMMANDER_COUNTDOWN_S);
          this.tellQueue();
        } else if (now >= this.countdownAt) this.begin();
        else if ((this.countdownAt - now) % ticks(3) === 0) this.tellQueue();
      } else this.countdownAt = null;
      return;
    }
    if (this.moving.size) return;
    if (![...this.players.values()].length) return this.finish(m, null);
    if (![...m.units.values()].some((u) => u.kind === 'hound')) this.muster(m);

    for (const u of m.units.values()) {
      if (u.player) (u.x = u.player.p.x), (u.y = u.player.p.y);
      else if (u.m) {
        (u.x = u.m.x), (u.y = u.m.y);
        // it moves only as told here: the ordinary roaming is held off
        u.m.stunUntil = now + 3;
      }
      if (u.wait > 0) u.wait--;
    }
    m.teams.forEach((t, team) => {
      t.pings = t.pings.filter((p) => p.until > now);
      if (now % ESSENCE_TRICKLE_TICKS === 0) t.essence = Math.min(ESSENCE_MAX, t.essence + 1);
      if (!t.commander) this.think(m, team);
    });
    for (const u of [...m.units.values()]) {
      if (u.hp <= 0) continue;
      if (u.kind === 'player') this.fight(m, u);
      else if (u.kind === 'sworn') this.sworn(m, u);
      else {
        const t = m.teams[u.team]!, to = t.pings.at(-1) ?? CRUCIBLE_CENTRE;
        if (u.m && cheb(u, to) > 2) this.walk(u, this.open(to));
      }
      // a cache goes to whoever reaches it
      if (u.kind !== 'hound') for (const c of m.caches) if (c.back <= now && cheb(u, c) <= 1) {
        const t = m.teams[u.team]!;
        t.essence = Math.min(ESSENCE_MAX, t.essence + ESSENCE_CACHE);
        c.back = now + ticks(CACHE_BACK_S);
        if (u.player) this.gp.say(u.player.p, `You gather ${ESSENCE_CACHE} essence for your commander.`, 'good');
      }
    }
    this.works(m, now);
    this.send(m);
    this.judge(m);
  }

  /** What has been built does its work, and what has been called down falls. */
  private works(m: Match, now: number) {
    for (const b of m.barrages.filter((q) => q.at <= now)) {
      for (const u of [...m.units.values()]) if (u.team !== b.team && Math.hypot(u.x - b.x, u.y - b.y) <= BARRAGE_RADIUS) this.hurt(m, u, BARRAGE_DAMAGE, b.team);
      for (const t of [...m.things.values()]) if (t.team !== b.team && Math.hypot(t.x - b.x, t.y - b.y) <= BARRAGE_RADIUS && (t.hp -= BARRAGE_DAMAGE) <= 0) this.clear(m, t);
    }
    m.barrages = m.barrages.filter((q) => q.at > now);
    for (const t of [...m.things.values()]) {
      if (now >= t.until) this.clear(m, t);
      else if (t.ability === 'shrine' && now % 2 === 0) {
        for (const u of m.units.values()) if (u.team === t.team && u.hp > 0 && u.hp < u.max && cheb(u, t) <= SHRINE_RADIUS) {
          const n = Math.min(SHRINE_HEAL, u.max - u.hp);
          u.hp += n;
          if (u.m) u.m.hp = u.hp;
        }
      } else if (t.ability === 'beacon' && now - t.born >= BEACON_TICKS && [...m.units.values()].some((u) => u.team === t.team && u.hp <= 0 && u.kind !== 'hound')) {
        this.raise(m, t);
      }
    }
  }

  /** A beacon gives back everyone of its squad who is down, and is spent. */
  private raise(m: Match, t: Thing) {
    this.clear(m, t);
    for (const u of [...m.units.values()]) {
      if (u.team !== t.team || u.hp > 0 || u.kind === 'hound') continue;
      const at = this.open({ x: t.x + u.load - 1, y: t.y + 1 });
      if (u.player) {
        u.player.p.rootUntil = 0;
        this.engine.teleport(u.id, at.x, at.y);
        this.gp.say(u.player.p, 'The beacon raises you.', 'level');
        u.hp = u.max;
        (u.x = at.x), (u.y = at.y);
      } else {
        const fig = this.figure(u.team, 'sworn', u.load, at);
        if (!fig) continue;
        m.units.delete(u.id);
        m.units.set(fig.id, { ...this.unit(fig.id, u.team, 'sworn', u.load, u.name, u.max, fig), m: fig });
      }
    }
  }

  /* ----- what each is told ----- */

  private send(m: Match) {
    const now = this.engine.tick, hits = this.hits, swings = this.swings, shots = this.shots;
    this.hits = []; this.swings = []; this.shots = [];
    const view = [0, 1].map((team) => {
      const sight = this.sources(m, team);
      const seen = (at: At) => sight.some(([x, y, r]) => Math.hypot(at.x - x, at.y - y) <= r);
      const t = m.teams[team]!;
      const units = [...m.units.values()].filter((u) => u.hp > 0 && (u.team === team || seen(u)));
      const things = [...m.things.values()].filter((q) => q.team === team || q.ability === 'beacon' || seen(q));
      const down = (side: number) => [...m.units.values()].filter((u) => u.team === side && u.kind !== 'hound' && u.hp <= 0).length;
      return {
        team, secs: Math.max(0, COMMANDER_TIMEOUT_S - Math.floor(((now - m.startTick) * TICK_MS) / 1000)), essence: t.essence, cool: Math.max(0, Math.ceil(((t.barrageAt - now) * TICK_MS) / 1000)),
        units: units.map((u): [number, number, number, number, number, string] => [u.x, u.y, u.hp, u.team === team ? 1 : 0, u.kind === 'player' ? 0 : u.kind === 'sworn' ? 1 : 2, u.name]),
        things: things.map((q): [number, string, number, number, number, number] => [q.id, q.ability, q.x, q.y, Math.round((q.hp / ABILITIES[q.ability].hp) * 100), q.team === team ? 1 : 0]),
        pings: t.pings.map((p): [PingKind, number, number] => [p.kind, p.x, p.y]),
        barrages: m.barrages.filter((b) => b.team === team || seen(b)).map((b): [number, number, number] => [b.x, b.y, b.at - now]),
        sight, caches: m.caches.filter((c) => c.back <= now).map((c): [number, number] => [c.x, c.y]),
        foes: units.filter((u) => u.team !== team).map((u) => u.id), down: down(team), foeDown: down(1 - team),
      };
    });
    for (const f of this.players.values()) {
      const p = f.p;
      if (f.role === 'fighter') {
        const known = (id: number) => id === p.id || p.visible.has(id) || m.units.get(id)?.kind !== 'player';
        const h = hits.filter(([, id]) => known(id));
        if (h.length) p.send({ t: 'hits', list: h });
        const s = swings.filter(([, id]) => known(id));
        if (s.length) p.send({ t: 'swings', list: s });
        const sh = shots.filter(([, id]) => known(id));
        if (sh.length) p.send({ t: 'shots', list: sh });
      }
      const pk: ServerPacket = { t: 'cmd', on: true, role: f.role, hp: m.units.get(p.id)?.hp ?? 0, ...view[f.team]! };
      const key = JSON.stringify(pk);
      if (key !== f.sent) (f.sent = key), p.send(pk);
    }
  }

  /* ----- the end ----- */

  private judge(m: Match) {
    const beaten = [0, 1].map((team) => ![...m.units.values()].some((u) => u.team === team && u.kind !== 'hound' && u.hp > 0) && ![...m.things.values()].some((q) => q.team === team && q.ability === 'beacon'));
    if (beaten[0] || beaten[1]) return this.finish(m, beaten[0] && beaten[1] ? null : beaten[0] ? 1 : 0);
    if (this.engine.tick - m.startTick < ticks(COMMANDER_TIMEOUT_S)) return;
    // out of time: the most felled, then the most left standing
    const score = (team: number) => m.teams[team]!.kills * 1000 + [...m.units.values()].filter((u) => u.team === team && u.kind !== 'hound').reduce((n, u) => n + Math.max(0, u.hp), 0);
    this.finish(m, score(0) === score(1) ? null : score(0) > score(1) ? 0 : 1);
  }

  private finish(m: Match, winner: number | null) {
    if (this.match !== m) return;
    this.match = null;
    const seconds = Math.round(((this.engine.tick - m.startTick) * TICK_MS) / 1000);
    for (const u of m.units.values()) this.fell(u);
    for (const t of [...m.things.values()]) this.clear(m, t);
    // two squads from one address cannot earn off each other
    const marksOn = m.contested && new Set([...this.players.values()].map((f) => f.p.ipMark ?? f.p.id)).size > 1;
    for (const f of [...this.players.values()]) {
      const won = winner === f.team, marks = marksOn && winner !== null ? (won ? COMMANDER_MARKS.won : COMMANDER_MARKS.lost) : 0;
      f.p.send({ t: 'cmdend', won, draw: winner === null, kills: m.teams[f.team]!.kills, seconds, marks, sworn: !m.contested });
      this.home(f, marks);
    }
    this.tellQueue();
  }

  private home(f: Fighter, marks = 0) {
    this.transit(f.p.id, async () => {
      if (marks) await this.counters.addCounter(f.characterId, 'cru_marks', marks);
      this.players.delete(f.p.id);
      if (this.engine.players.get(f.p.id) === f.p) f.p.send({ t: 'cmd', on: false });
      f.p.rootUntil = 0;
      if (await this.keep.bringBack(f)) this.gp.say(f.p, marks ? `You are back with your own things. ${marks} Crucible Marks are yours.` : 'You are back at the camp with your own things.', 'level');
    });
  }

  /** Their place on the squad is taken by a sworn hand, or by the simple commander. */
  private giveUp(f: Fighter) {
    const m = this.match;
    if (!m) return;
    const u = m.units.get(f.p.id);
    if (u?.player === f) m.units.delete(u.id);
    const t = m.teams[f.team]!;
    if (t.commander === f) t.commander = null;
    else if (u && u.hp > 0) {
      const fig = this.figure(f.team, 'sworn', u.load, u);
      if (fig) m.units.set(fig.id, { ...this.unit(fig.id, f.team, 'sworn', u.load, fig.def.name, COMMANDER_SWORN_HP, fig), hp: Math.min(u.hp, COMMANDER_SWORN_HP), m: fig });
    }
  }
  private leaveEarly(f: Fighter) {
    // the last player to leave takes the match with them
    if (this.match && [...this.players.values()].every((o) => o === f)) return this.finish(this.match, 1 - f.team);
    this.giveUp(f);
    this.home(f);
  }

  quit(id: number): Promise<void> | undefined {
    if (this.queued.delete(id)) this.tellQueue();
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    await this.moving.get(id);
    const f = this.players.get(id);
    if (!f) return;
    this.giveUp(f);
    this.players.delete(id);
    await this.keep.release(f).catch((err: unknown) => this.log(err, 'vault not released'));
    if (this.match && !this.players.size) this.finish(this.match, null);
  }
}
