import { TICK_MS, VIEW_DISTANCE, WANDERERS, WANDERER_ID_BASE, type AmbientAdventurerDef, type AmbientGearTier, type AmbientSessionLifecycle, type AmbientState, type PresenceSnapshot, type ServerPacket } from '@hollowmere/shared';
import { courtyardOf, inCourtyard, resourceNodeKey, DIRS, type Settlement, type World } from '@hollowmere/world';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import { gearOf, lookOf, toolMetal } from './kit.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import { LINES, type Approach } from './lines.js';
import { Roads, type Route } from './roads.js';

/**
 * Wanderers live entirely in here. They are not players: they are in no list of players, earn nothing, own
 * nothing, take no tree, rock, pool or monster (they only pose beside them) and are saved nowhere. The server
 * moves them, and tells each real player only of those in view. One who has nobody near is put away until
 * somebody is, so an empty part of the map costs nothing.
 */

/** Most wanderers any one player is told of. */
export const IN_VIEW = 6;
/** With this many real players already in sight, a place is lively enough on its own. */
const CROWDED = 20;
/** Real players online at which no wanderers are left. */
export const TAPER_AT = 30;
/** Farther than this from every real player and a wanderer is put away. */
const PARK = VIEW_DISTANCE + 22;
/** Ticks between one path search and the next. */
const SEARCH_EVERY = 3;
/** The director looks round this often, in ticks (about five seconds). */
const EVERY = 8;

/** How busy each hour of the day is, UK time, from midnight. */
const HOURS = [0.55, 0.45, 0.35, 0.3, 0.25, 0.25, 0.25, 0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.6, 0.65, 0.7, 0.75, 0.85, 0.9, 1, 1, 0.95, 0.85, 0.7];
const uk = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', minute: 'numeric', weekday: 'short', hourCycle: 'h23' });
export function curveAt(ms: number) {
  const parts = Object.fromEntries(uk.formatToParts(ms).map((p) => [p.type, p.value]));
  const h = Number(parts.hour) % 24, f = Number(parts.minute) / 60;
  const v = HOURS[h]! * (1 - f) + HOURS[(h + 1) % 24]! * f;
  return parts.weekday === 'Sat' || parts.weekday === 'Sun' ? Math.min(1, v * 1.1) : v;
}
export const targetOut = (max: number, curve: number, real: number) => (real ? Math.round(max * curve * Math.max(0, 1 - real / TAPER_AT)) : 0);
/** A session in milliseconds: mostly short, a few long, 18 to 95 minutes. */
export const sessionMs = (rng: () => number) => Math.min(95, 18 + -Math.log(1 - rng() * 0.999) * 22) * 60_000;

/** The kinds of gear seen about each settlement: poorest near the start, richest far out. */
export function tiersAt(s: Pick<Settlement, 'name' | 'tier'>): readonly AmbientGearTier[] {
  if (s.tier <= 1) return ['STARTER'];
  if (s.name === 'Varnholt') return ['BLACK_STEEL', 'COBALT'];
  if (s.tier <= 3) return ['IRON', 'BLACK_STEEL'];
  return s.tier === 4 ? ['COBALT'] : ['COBALT', 'GOLD_PLATE'];
}

interface Work { skill: string; tool: string | null; x: number; y: number }
interface Errand { state: AmbientState; ticks: number; work: Work | null }
interface Body {
  x: number;
  y: number;
  state: AmbientState;
  hub: string;
  path: number[];
  /** How far off the middle of the road they like to walk. */
  off: readonly [number, number];
  errand: Errand | null;
  work: Work | null;
  /** Until this tick they are busy where they are. */
  until: number;
  /** Until this tick they stand a while: a pause, or an emote. */
  still: number;
  stride: number;
  told: number;
  moved: boolean;
  /** When they last greeted each player, by tick. */
  greeted: Map<number, number>;
}
interface Session { def: AmbientAdventurerDef; id: number; life: AmbientSessionLifecycle; leaving: boolean; body: Body | null }

export interface WandererNode { key: string; skill: string; tool: string; level: number }
export interface WandererOptions {
  /** Most out at once, at the busiest hour. */
  max: number;
  nodes: readonly WandererNode[];
  /** True if the thing on this tile is used up. */
  usedUp?: (tile: number) => boolean;
  /** Names real accounts already hold (registered before the names were set aside). */
  benched?: ReadonlySet<string>;
  now?: () => number;
  rng?: () => number;
}

type Spot = { x: number; y: number };
interface Things { bank: Spot[]; hearth: Spot[]; forge: Spot[]; gather: { at: Spot; node: WandererNode }[]; doors: Spot[] }

export class Wanderers {
  private readonly sessions: Session[] = [];
  private readonly seen = new WeakMap<PlayerState, Set<number>>();
  private readonly replied = new WeakMap<PlayerState, number>();
  private readonly rested = new Map<string, number>();
  private readonly things = new Map<string, Things>();
  private readonly roads: Roads;
  private readonly now: () => number;
  private readonly rng: () => number;
  private ticks = 0;
  private curve = 0;
  /** Path searches are the only part of this that costs more than a sum, so no more than one every few ticks. */
  private searchedAt = -SEARCH_EVERY;

  constructor(private readonly engine: GameEngine, private readonly world: World, private readonly opts: WandererOptions) {
    this.roads = new Roads(world);
    this.now = opts.now ?? Date.now;
    this.rng = opts.rng ?? Math.random;
  }

  /** For staff: how many are out, never added to the number of players. */
  snapshot(): PresenceSnapshot {
    return { realPlayersOnline: this.engine.players.size, activeAmbientSessions: this.sessions.length, curveMultiplier: Math.round(this.curve * 100) / 100, updatedAtIso: new Date(this.now()).toISOString() };
  }
  /** Those standing in the world now, for tests and staff. */
  placed() {
    return this.sessions.flatMap((s) => (s.body ? [{ id: s.id, name: s.def.username, x: s.body.x, y: s.body.y, state: s.body.state, leaving: s.leaving, tier: s.def.equippedGearTier }] : []));
  }

  step() {
    this.ticks++;
    if (!this.engine.players.size) {
      for (const s of this.sessions) s.body = null;
      return;
    }
    if (this.ticks % EVERY === 1) this.direct();
    for (const s of [...this.sessions]) if (s.body) this.live(s, s.body);
    this.tell();
  }

  /* ----- who is out, and where ----- */

  private direct() {
    this.roads.learn();
    const now = this.now();
    this.curve = curveAt(now);
    const players = [...this.engine.players.values()];
    const target = targetOut(this.opts.max, this.curve, players.length);
    for (const s of [...this.sessions]) {
      if (!s.leaving && now >= s.life.scheduledLogoutAtMs) this.dismiss(s, 'TIMER_EXPIRED');
      if (s.body && !players.some((p) => near(p, s.body!, PARK))) s.body = null;
      if (s.leaving && !s.body) this.end(s);
    }
    let out = this.sessions.filter((s) => !s.leaving);
    while (out.length > target) {
      const s = out.find((o) => !o.body) ?? out[Math.floor(this.rng() * out.length)]!;
      this.dismiss(s, 'POPULATION_TAPER');
      if (!s.body) this.end(s);
      out = out.filter((o) => o !== s);
    }
    let placing = 3;
    const start = Math.floor(this.rng() * players.length);
    for (let i = 0; i < players.length && placing; i++) {
      const p = players[(start + i) % players.length]!;
      if (!this.welcomeAt(p.x, p.y) || p.visible.size >= CROWDED) continue;
      const hub = this.hubAt(p.x, p.y);
      let here = 0;
      for (const s of this.sessions) if (s.body && near(p, s.body, VIEW_DISTANCE + 14)) here++;
      // busier of an evening than before dawn: five in a town or two on a road at the peak
      if (here >= Math.ceil((hub ? 5 : 2) * this.curve)) continue;
      if (this.place(p, hub, target)) placing--;
    }
  }

  /** Not in the Deepwild, and not in the walled yard where new players are taught. */
  private welcomeAt(x: number, y: number) {
    return y > this.world.data.deepwildY && !inCourtyard(courtyardOf(this.world.data), x, y);
  }
  private hubAt(x: number, y: number): Settlement | undefined {
    return this.world.data.settlements.find((s) => (s.x - x) ** 2 + (s.y - y) ** 2 <= (s.r + 16) ** 2);
  }
  private nearestHub(x: number, y: number) {
    return this.world.data.settlements.reduce((a, b) => ((a.x - x) ** 2 + (a.y - y) ** 2 <= (b.x - x) ** 2 + (b.y - y) ** 2 ? a : b));
  }
  private unseen(x: number, y: number) {
    for (const p of this.engine.players.values()) if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= VIEW_DISTANCE) return false;
    return true;
  }

  /** Brings one wanderer to a spot a player will come upon. False if there was nobody or nowhere suitable. */
  private place(p: PlayerState, hub: Settlement | undefined, target: number) {
    const tiers = tiersAt(hub ?? this.nearestHub(p.x, p.y));
    const spot = this.arrival(p, hub);
    if (!spot) return false;
    let s = this.sessions.find((o) => !o.leaving && !o.body && tiers.includes(o.def.equippedGearTier));
    if (!s) {
      let out = this.sessions.filter((o) => !o.leaving);
      // somebody put away elsewhere makes room for one who belongs here
      const spare = out.length >= target ? out.find((o) => !o.body) : undefined;
      if (spare) { this.dismiss(spare, 'HUB_ROTATION'); this.end(spare); out = out.filter((o) => o !== spare); }
      if (out.length >= target) return false;
      s = this.begin(tiers, out.length === 0);
      if (!s) return false;
    }
    const lane = () => Math.floor(this.rng() * 3) - 1;
    const body: Body = { x: spot.x, y: spot.y, state: 'TRAVELING', hub: hub?.name ?? spot.route!.to, path: [], off: [lane(), lane()], errand: null, work: null, until: 0, still: 0, stride: 0, told: -1, moved: false, greeted: new Map() };
    if (spot.route) body.path = spot.path!;
    s.body = body;
    return true;
  }

  /** Out of a doorway, or along a road from just out of sight. */
  private arrival(p: PlayerState, hub: Settlement | undefined): (Spot & { route?: Route; path?: number[] }) | null {
    const W = this.world.W;
    if (hub) {
      const doors = this.thingsAt(hub).doors.filter((d) => { const m = Math.max(Math.abs(d.x - p.x), Math.abs(d.y - p.y)); return m >= 5 && m <= VIEW_DISTANCE + 14; });
      if (doors.length) return doors[Math.floor(this.rng() * doors.length)]!;
    }
    const road = this.roads.around(p.x, p.y, VIEW_DISTANCE + 1, VIEW_DISTANCE + 14).filter(([r, k]) => this.unseen(r.tiles[k]! % W, Math.floor(r.tiles[k]! / W)));
    if (!road.length) return null;
    const [route, k] = road[Math.floor(this.rng() * road.length)]!;
    const x = route.tiles[k]! % W, y = Math.floor(route.tiles[k]! / W);
    // walk whichever way along the road brings them past the player
    const far = (t: number | undefined) => (t === undefined ? Infinity : Math.max(Math.abs((t % W) - p.x), Math.abs(Math.floor(t / W) - p.y)));
    const onward = far(route.tiles[Math.min(route.tiles.length - 1, k + 20)]) <= far(route.tiles[Math.max(0, k - 20)]);
    return { x, y, route: onward ? route : { from: route.to, to: route.from, tiles: route.tiles }, path: onward ? route.tiles.slice(k + 1) : route.tiles.slice(0, k).reverse() };
  }

  private begin(tiers: readonly AmbientGearTier[], first: boolean): Session | undefined {
    const now = this.now();
    const busy = new Set(this.sessions.map((s) => s.def.id));
    const free = WANDERERS.filter((w) => tiers.includes(w.equippedGearTier) && !busy.has(w.id) && !this.opts.benched?.has(w.username.toLowerCase()) && (this.rested.get(w.id) ?? 0) <= now);
    if (!free.length) return undefined;
    const def = free[Math.floor(this.rng() * free.length)]!;
    // the first out after a quiet spell are part way through their day already, so they do not all leave together
    const length = sessionMs(this.rng), done = first || this.ticks <= EVERY * 4 ? this.rng() * length * 0.8 : 0;
    const s: Session = { def, id: WANDERER_ID_BASE + WANDERERS.indexOf(def), leaving: false, body: null, life: { adventurerId: def.id, loginAtMs: now - done, scheduledLogoutAtMs: now - done + length, despawnTrigger: 'TIMER_EXPIRED' } };
    this.sessions.push(s);
    return s;
  }

  private dismiss(s: Session, why: AmbientSessionLifecycle['despawnTrigger']) {
    s.leaving = true;
    s.life.despawnTrigger = why;
    const b = s.body;
    if (b) { this.stopWork(s, b); b.errand = null; b.path = []; b.until = 0; }
  }
  private end(s: Session) {
    const i = this.sessions.indexOf(s);
    if (i >= 0) this.sessions.splice(i, 1);
    // gone for a while, unless they were only making room
    if (s.life.despawnTrigger !== 'HUB_ROTATION') this.rested.set(s.def.id, this.now() + 10 * 60_000);
    s.body = null;
  }

  /* ----- what each one does ----- */

  private live(s: Session, b: Body) {
    this.greet(s, b);
    if (b.still > this.ticks) return;
    if (b.until > this.ticks) {
      if (b.state === 'COMBAT_LOOP' && this.ticks % 5 === 0) this.toWatchers(s.id, { t: 'swings', list: [[1, s.id, 0, 0]] });
      return;
    }
    if (b.path.length) return this.walk(s, b);
    if (b.errand) {
      const e = b.errand;
      b.errand = null;
      b.state = e.state;
      b.until = this.ticks + e.ticks;
      if (e.work) { b.work = e.work; this.toWatchers(s.id, { t: 'work', id: s.id, ...e.work }); }
      return;
    }
    if (b.work) this.stopWork(s, b);
    if (b.until) {
      // a breath between one thing and the next: 5 to 15 seconds
      b.until = 0;
      b.still = this.ticks + this.between(8, 25);
      return;
    }
    if (s.leaving) {
      // indoors, or far enough along the road that nobody is looking
      const hub = this.world.data.settlements.find((h) => h.name === b.hub);
      const doors = hub ? this.thingsAt(hub).doors : [];
      if (this.unseen(b.x, b.y) || doors.some((d) => d.x === b.x && d.y === b.y)) return this.end(s);
      if (!this.maySearch()) return;
      const door = doors.length ? doors.reduce((a, c) => (dist(a, b) <= dist(c, b) ? a : c)) : null;
      const path = door && this.search(b, (x, y) => x === door.x && y === door.y);
      if (path?.length) b.path = path;
      else this.end(s);
      return;
    }
    if (this.maySearch()) this.choose(s, b);
  }

  private walk(s: Session, b: Body) {
    const W = this.world.W, mounted = !!s.def.mountSpeciesId;
    if (this.rng() < 1 / 60) { b.still = this.ticks + this.between(8, 25); return; }
    b.state = 'TRAVELING';
    const due = b.stride + (mounted ? 1.3 : 1);
    let steps = Math.floor(due + 1e-9);
    b.stride = due - steps;
    while (steps-- > 0 && b.path.length) {
      const at = b.path[0]!, x = at % W, y = (at - x) / W;
      // their own side of the road where it can be walked, the road itself where it cannot
      const to = this.world.passable(x + b.off[0], y + b.off[1]) && b.path.length > 1 ? { x: x + b.off[0], y: y + b.off[1] } : { x, y };
      const step = this.towards(b, to) ?? this.towards(b, { x, y });
      if (!step) { b.path = []; b.errand = null; return; }
      b.x = step.x;
      b.y = step.y;
      if (dist(b, { x, y }) <= 1) b.path.shift();
    }
    if (!b.path.length && !b.errand) b.hub = this.nearestHub(b.x, b.y).name;
  }
  /** The next step from where they stand towards a tile nearby, or null if the way is shut. */
  private towards(from: Spot, to: Spot): Spot | null {
    let best: Spot | null = null, far = (to.x - from.x) ** 2 + (to.y - from.y) ** 2;
    if (!far) return { x: from.x, y: from.y };
    for (const [dx, dy] of DIRS) {
      const d = (to.x - from.x - dx) ** 2 + (to.y - from.y - dy) ** 2;
      if (d < far && this.world.canStep(from.x, from.y, dx, dy)) { far = d; best = { x: from.x + dx, y: from.y + dy }; }
    }
    return best;
  }

  private maySearch() {
    return this.ticks - this.searchedAt >= SEARCH_EVERY;
  }
  private search(from: Spot, goal: (x: number, y: number) => boolean) {
    this.searchedAt = this.ticks;
    return this.world.findPath(from.x, from.y, goal, 3_000);
  }

  private between(a: number, b: number) {
    return a + Math.floor(this.rng() * (b - a + 1));
  }
  private one<T>(list: readonly T[]): T | undefined {
    return list[Math.floor(this.rng() * list.length)];
  }

  /** What to do next. */
  private choose(s: Session, b: Body) {
    const hub = this.world.data.settlements.find((h) => h.name === b.hub);
    if (!hub) return;
    const things = this.thingsAt(hub), W = this.world.W;
    const roll = this.rng();
    const seconds = (a: number, c: number) => Math.round((this.between(a, c) * 1000) / TICK_MS);
    const by = (at: Spot, errand: Errand) => {
      // a place of their own beside it, not on top of another wanderer
      const claimed = (x: number, y: number) => this.sessions.some((o) => o.body && o.body !== b && ((o.body.x === x && o.body.y === y) || (o.body.path.at(-1) === y * W + x)));
      const path = this.search(b, (x, y) => Math.abs(x - at.x) + Math.abs(y - at.y) === 1 && !claimed(x, y));
      if (!path) return false;
      b.path = path;
      b.errand = errand;
      return true;
    };
    if (roll < 0.26) {
      const metal = toolMetal(s.def);
      const open = things.gather.filter((g) => g.node.level <= s.def.combatLevel && !this.wanted(g.at));
      const g = this.one(open);
      if (g) {
        const tool = g.node.tool === 'axe' || g.node.tool === 'pickaxe' ? `${metal}_${g.node.tool}` : g.node.tool === 'net' ? 'small_net' : g.node.tool === 'rod' ? 'fishing_rod' : null;
        if (by(g.at, { state: 'SKILLING', ticks: seconds(30, 100), work: { skill: g.node.skill, tool, x: g.at.x, y: g.at.y } })) return;
      }
    } else if (roll < 0.4) {
      const at = this.one(things.bank);
      if (at && by(at, { state: 'BANKSTANDING', ticks: seconds(20, 70), work: null })) return;
    } else if (roll < 0.5) {
      const at = this.one(things.hearth);
      if (at && by(at, { state: 'HEARTH_RESTING', ticks: seconds(120, 360), work: { skill: 'cooking', tool: null, x: at.x, y: at.y } })) return;
    } else if (roll < 0.58) {
      const at = this.one(things.forge);
      if (at && by(at, { state: 'SKILLING', ticks: seconds(30, 80), work: { skill: 'smithing', tool: 'hammer', x: at.x, y: at.y } })) return;
    } else if (roll < 0.66) {
      // sword drill on open ground at the edge of town, well away from any creature
      const x = hub.x + this.between(-hub.r, hub.r), y = hub.y + this.between(-hub.r, hub.r);
      if (this.world.passable(x, y)) {
        const path = this.search(b, (i, j) => i === x && j === y);
        if (path) { b.path = path; b.errand = { state: 'COMBAT_LOOP', ticks: seconds(15, 45), work: null }; return; }
      }
    } else {
      const route = this.one(this.roads.from.get(hub.name) ?? []);
      if (route) {
        // join the road at its nearest point in town, then follow it
        let k = 0;
        for (let i = 1; i < Math.min(route.tiles.length, 40); i++) if (dist(b, { x: route.tiles[i]! % W, y: Math.floor(route.tiles[i]! / W) }) < dist(b, { x: route.tiles[k]! % W, y: Math.floor(route.tiles[k]! / W) })) k = i;
        const first = route.tiles[k]!;
        const path = this.search(b, (x, y) => y * W + x === first);
        if (path) { b.path = [...path, ...route.tiles.slice(k + 1)]; b.state = 'TRAVELING'; return; }
      }
    }
    // nothing came of it: stand a while
    b.still = this.ticks + this.between(8, 25);
  }

  /** True if a real player is at this, or it is used up: then it is left alone. */
  private wanted(at: Spot) {
    if (this.opts.usedUp?.(at.y * this.world.W + at.x)) return true;
    for (const p of this.engine.players.values()) if (Math.abs(p.x - at.x) <= 2 && Math.abs(p.y - at.y) <= 2) return true;
    return false;
  }

  /** The bank chests, fires, anvils, things to gather and doorways of a settlement, looked up once. */
  private thingsAt(hub: Settlement): Things {
    let t = this.things.get(hub.name);
    if (t) return t;
    t = { bank: [], hearth: [], forge: [], gather: [], doors: [] };
    const reach = hub.r + 18, nodes = new Map(this.opts.nodes.map((n) => [n.key, n]));
    for (let y = hub.y - reach; y <= hub.y + reach; y++) for (let x = hub.x - reach; x <= hub.x + reach; x++) {
      const o = this.world.object(x, y);
      if (!o || !this.welcomeAt(x, y)) continue;
      const inTown = dist({ x, y }, hub) <= hub.r + 2;
      if (o.t === 'chest' && inTown) t.bank.push({ x, y });
      else if ((o.t === 'range' || o.t === 'hearth' || o.t === 'well') && inTown) t.hearth.push({ x, y });
      else if (o.t === 'anvil' && inTown) t.forge.push({ x, y });
      else {
        const node = nodes.get(resourceNodeKey(o) ?? '');
        if (node && ['woodcutting', 'mining', 'fishing'].includes(node.skill)) t.gather.push({ at: { x, y }, node });
      }
    }
    // a doorway is a gap in a house's walls; the tile just inside it is where they come and go
    for (const [x0, y0, x1, y1] of this.world.data.houses as unknown as number[][]) {
      if (dist({ x: x0!, y: y0! }, hub) > hub.r + 4) continue;
      for (let x = x0! + 1; x < x1!; x++) for (const [y, iy] of [[y0!, y0! + 1], [y1!, y1! - 1]] as const) if (this.world.passable(x, y) && this.world.passable(x, iy)) t.doors.push({ x, y: iy });
      for (let y = y0! + 1; y < y1!; y++) for (const [x, ix] of [[x0!, x0! + 1], [x1!, x1! - 1]] as const) if (this.world.passable(x, y) && this.world.passable(ix, y)) t.doors.push({ x: ix, y });
    }
    t.doors = t.doors.filter((d) => this.welcomeAt(d.x, d.y));
    this.things.set(hub.name, t);
    return t;
  }

  private stopWork(s: Session, b: Body) {
    if (!b.work) return;
    b.work = null;
    this.toWatchers(s.id, { t: 'work', id: s.id, skill: null, tool: null, x: 0, y: 0 });
  }

  /* ----- players ----- */

  /** Now and then, a nod to a player who passes close. */
  private greet(s: Session, b: Body) {
    if (b.work) return;
    for (const p of this.engine.players.values()) {
      if (Math.abs(p.x - b.x) > 3 || Math.abs(p.y - b.y) > 3 || !this.seen.get(p)?.has(s.id)) continue;
      const last = b.greeted.get(p.id);
      if (last !== undefined && this.ticks - last < 500) continue;
      b.greeted.set(p.id, this.ticks);
      if (this.rng() < 0.4) this.emote(s, b, this.one(['TIP_HAT', 'HEARTH_WAVE', 'CHECK_LEDGER'])!);
    }
  }
  private emote(s: Session, b: Body, emote: string) {
    b.still = Math.max(b.still, this.ticks + 4);
    this.toWatchers(s.id, { t: 'emote', id: s.id, emote });
  }

  /** A player offered a trade, a fight or a word. The answer goes to them alone. */
  approach(p: PlayerState, id: number, how: Approach) {
    const s = this.sessions.find((o) => o.id === id);
    if (!s?.body || !this.seen.get(p)?.has(id)) return;
    if (this.ticks - (this.replied.get(p) ?? -100) < 5) return;
    this.replied.set(p, this.ticks);
    p.send({ t: 'chat', from: s.def.username, channel: 'local', text: this.one(LINES[how])! });
    this.emote(s, s.body, how === 'talk' ? 'HEARTH_WAVE' : 'SHRUG_BOG');
  }

  /** Something said aloud nearby: a wanderer called by name answers. */
  heard(p: PlayerState, text: string) {
    const said = ` ${text.toLowerCase().replace(/[^a-z]+/g, ' ')} `;
    for (const s of this.sessions) {
      if (!s.body || !near(p, s.body, 10)) continue;
      const name = s.def.username.toLowerCase();
      const first = name.split(' ')[0]!;
      if (said.includes(` ${name} `) || (!['old', 'sir', 'mother', 'widow'].includes(first) && said.includes(` ${first} `))) return this.approach(p, s.id, 'talk');
    }
  }

  /* ----- what players are told ----- */

  private toWatchers(id: number, pk: ServerPacket) {
    for (const p of this.engine.players.values()) if (this.seen.get(p)?.has(id)) p.send(pk);
  }

  private tell() {
    const placed = this.sessions.filter((s) => s.body);
    for (const s of placed) {
      const b = s.body!, at = b.y * this.world.W + b.x;
      b.moved = at !== b.told;
      b.told = at;
    }
    for (const p of this.engine.players.values()) {
      const before = this.seen.get(p);
      if (!placed.length && !before?.size) continue;
      const inView = p.visible.size >= CROWDED ? [] : placed.filter((s) => near(p, s.body!, VIEW_DISTANCE));
      // those already there are kept, so that nobody blinks out to make room for another
      if (inView.length > IN_VIEW) inView.sort((a, c) => Number(!!before?.has(c.id)) - Number(!!before?.has(a.id)) || dist(p, a.body!) - dist(p, c.body!)).length = IN_VIEW;
      const now = new Set<number>();
      const add: Extract<ServerPacket, { t: 'wander' }>['add'] = [];
      const ents: [number, number, number][] = [];
      const fresh: Session[] = [];
      for (const s of inView) {
        now.add(s.id);
        const b = s.body!;
        if (!before?.has(s.id)) { add.push([s.id, s.def.username, b.x, b.y, lookOf(s.def), s.def.combatLevel]); fresh.push(s); }
        else if (b.moved) ents.push([s.id, b.x, b.y]);
      }
      const gone = [...(before ?? [])].filter((id) => !now.has(id));
      this.seen.set(p, now);
      if (add.length || ents.length || gone.length) p.send({ t: 'wander', add, ents, gone });
      for (const s of fresh) {
        const kit = gearOf(s.def); // a wanderer wears no jewellery: the other places are sent empty
        p.send({ t: 'gear', id: s.id, eq: EQUIP_SLOTS.map((_, i) => kit[i] ?? null) });
        if (s.def.mountSpeciesId || s.def.companionSpeciesId) p.send({ t: 'steed', id: s.id, mount: s.def.mountSpeciesId ?? null, pet: s.def.companionSpeciesId ?? null });
        if (s.body!.work) p.send({ t: 'work', id: s.id, ...s.body!.work });
      }
    }
  }
}

const dist = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const near = (a: Spot, b: Spot, range: number) => dist(a, b) <= range;
