/*
 * A warband's mind. It knows nothing of the engine, arenas or packets: only a battlefield it is told about, so
 * that the Bastion, the open world and anything later can use the same squad. It thinks once a game tick.
 */
import { WARBAND, WARBAND_UNITS, type WarbandKind, type WarbandStance, type WarbandState } from '@hollowmere/shared';

export interface Point { x: number; y: number }
export interface Foe extends Point {
  id: number;
  hp: number;
  /** Set while it is striking the master or one of the beasts. */
  onUs?: boolean;
}
export interface Battlefield {
  readonly tick: number;
  /** Whether a beast may stand there. */
  open(x: number, y: number): boolean;
  /** The steps from one tile to another, without the first; empty if there are none. */
  path(from: Point, to: Point): Point[];
  foes(): Iterable<Foe>;
  foe(id: number): Foe | undefined;
  /** A beast's blow has landed. The field takes the health and says what else follows. */
  strike(unit: Unit, foe: Foe, damage: number): void;
}

export interface Unit extends Point {
  id: number;
  kind: WarbandKind;
  hp: number;
  max: number;
  state: WarbandState;
  /** The foe it is on, ordered or chosen. */
  target: number | null;
  /** Where it was told to hold; null while it follows. */
  post: Point | null;
  wait: number;
  /** For how many ticks it has wanted to move and could not. */
  stuck: number;
  downUntil: number;
}

/** The master: where they are, and whether they are down. */
export interface Leader extends Point { down: boolean }

export const far = (a: Point, b: Point) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/* the loose spread they keep about their master: out to each side and one behind, so that all three can be seen */
const SPREAD: readonly (readonly [number, number])[] = [[-2, 0], [2, 0], [-1, 2], [1, 2], [-2, -2]];
const RING: readonly (readonly [number, number])[] = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

export class Warband {
  stance: WarbandStance = 'DEFENSIVE';
  /** The foe the master has set them on. */
  ordered: number | null = null;
  readonly units: Unit[] = [];
  private fallen = false;

  constructor(kinds: readonly WarbandKind[], at: Point, private readonly field: Battlefield, private readonly rand: () => number = Math.random, firstId = 1) {
    kinds.forEach((kind, i) => {
      const spot = this.slot(i, at) ?? this.freeNear(at, this.taken(), at);
      const hp = WARBAND_UNITS[kind].hp;
      this.units.push({ id: firstId + i, kind, x: spot.x, y: spot.y, hp, max: hp, state: 'IDLE', target: null, post: null, wait: 0, stuck: 0, downUntil: 0 });
    });
  }

  private get standing() {
    return this.units.filter((u) => u.hp > 0);
  }

  /* ----- orders ----- */

  /** False if there is no such foe. */
  attack(foeId: number) {
    if (!this.field.foe(foeId)) return false;
    this.ordered = foeId;
    return true;
  }
  /** Each stays where it stands. */
  hold() {
    this.ordered = null;
    for (const u of this.units) (u.post = { x: u.x, y: u.y }), (u.target = null);
  }
  /** Back to the master, dropping whatever they were about. */
  follow() {
    this.ordered = null;
    for (const u of this.units) (u.post = null), (u.target = null);
  }
  setStance(s: WarbandStance) {
    this.stance = s;
    if (s === 'PASSIVE') for (const u of this.units) u.target = null;
  }

  /* ----- what the field asks ----- */

  /** A blow on a beast. Returns what got through. */
  hurt(u: Unit, damage: number) {
    if (u.hp <= 0) return 0;
    const through = Math.max(0, Math.round((damage - WARBAND_UNITS[u.kind].armour) * this.shelter(u)));
    const taken = Math.min(u.hp, through);
    u.hp -= taken;
    if (!u.hp) (u.downUntil = this.field.tick + WARBAND.downTicks), (u.target = null), (u.state = 'IDLE');
    return taken;
  }
  /** The share of a blow that lands near a support beast's aura. */
  shelter(at: Point) {
    return this.standing.some((u) => WARBAND_UNITS[u.kind].archetype === 'SUPPORT' && far(u, at) <= WARBAND.aura.reach) ? 1 - WARBAND.aura.less : 1;
  }

  /* ----- a tick ----- */

  tick(leader: Leader) {
    if (leader.down) {
      if (!this.fallen) this.follow();
      this.fallen = true;
      for (const u of this.standing) u.state = 'RETREAT';
    } else this.fallen = false;
    if (this.ordered !== null && !this.field.foe(this.ordered)) this.ordered = null;

    for (const u of this.units) {
      if (u.hp <= 0) {
        if (this.field.tick >= u.downUntil) (u.hp = u.max), this.setDown(u, leader);
        continue;
      }
      if (u.wait > 0) u.wait--;
      if (far(u, leader) > WARBAND.leash) (u.state = 'RETREAT'), (u.post = null), (u.target = null), (this.ordered = null);
      if (u.state === 'RETREAT') {
        if (far(u, leader) > WARBAND.heel || leader.down) {
          this.go(u, [this.heelSpot(u, leader)], WARBAND_UNITS[u.kind].pace);
          if (u.stuck >= WARBAND.stuckTicks) this.setDown(u, leader);
          continue;
        }
        u.state = 'FOLLOW';
      }
      this.act(u, leader);
      if (u.stuck >= WARBAND.stuckTicks) this.setDown(u, u.post ?? leader);
    }
    this.spread();
  }

  private act(u: Unit, leader: Leader) {
    const def = WARBAND_UNITS[u.kind];
    const foe = this.choose(u, leader);
    u.target = foe?.id ?? null;
    if (foe) {
      u.state = u.post ? 'HOLD_POSITION' : 'ATTACK_TARGET';
      if (far(u, foe) > def.range) return this.go(u, this.around(foe, u, def.range), def.pace);
      u.stuck = 0;
      if (u.wait) return;
      u.wait = def.speed;
      return this.field.strike(u, foe, Math.round(def.min + this.rand() * (def.max - def.min)));
    }
    if (u.post) {
      u.state = 'HOLD_POSITION';
      return far(u, u.post) ? this.go(u, [u.post], 1) : void (u.stuck = 0);
    }
    u.state = far(u, leader) > WARBAND.heel ? 'FOLLOW' : 'IDLE';
    const heel = this.heelSpot(u, leader);
    return far(u, heel) ? this.go(u, [heel], far(u, leader) > 5 ? def.pace : 1) : void (u.stuck = 0);
  }

  /** A holding beast only ever takes on what it can reach without leaving its tether. */
  private within(u: Unit, foe: Point) {
    return !u.post || far(foe, u.post) <= WARBAND.tether + WARBAND_UNITS[u.kind].range;
  }
  private choose(u: Unit, leader: Leader): Foe | undefined {
    const ordered = this.ordered === null ? undefined : this.field.foe(this.ordered);
    if (ordered && far(ordered, leader) <= WARBAND.leash && this.within(u, ordered)) return ordered;
    if (this.stance === 'PASSIVE') return undefined;
    const anchor = u.post ?? leader, reach = WARBAND.engage[this.stance];
    const near = [...this.field.foes()].filter((f) => f.hp > 0 && this.within(u, f) && (far(f, anchor) <= reach || (f.onUs && far(f, anchor) <= WARBAND.engage.AGGRESSIVE)));
    if (!near.length) return undefined;
    // keep at what it has started unless that has got away
    const same = near.find((f) => f.id === u.target);
    if (same) return same;
    const role = WARBAND_UNITS[u.kind].archetype;
    const rank = (f: Foe) => (role === 'STRIKER' ? f.hp : role === 'VANGUARD' ? (f.onUs ? 0 : 100) + far(f, u) : far(f, leader));
    return near.sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0];
  }

  /* ----- moving ----- */

  private taken(but?: Unit) {
    const out = new Set<string>();
    for (const u of this.standing) if (u !== but) out.add(`${u.x},${u.y}`);
    for (const f of this.field.foes()) out.add(`${f.x},${f.y}`);
    return out;
  }
  private freeNear(at: Point, taken: Set<string>, otherwise: Point): Point {
    for (const [dx, dy] of RING) {
      const p = { x: at.x + dx, y: at.y + dy };
      if (this.field.open(p.x, p.y) && !taken.has(`${p.x},${p.y}`)) return p;
    }
    return otherwise;
  }
  private slot(n: number, leader: Point): Point | undefined {
    const [dx, dy] = SPREAD[n % SPREAD.length]!;
    const p = { x: leader.x + dx, y: leader.y + dy };
    return this.field.open(p.x, p.y) ? p : undefined;
  }
  private heelSpot(u: Unit, leader: Leader) {
    // each has its own place about the master; where that is shut, the nearest open side
    const n = this.units.indexOf(u);
    const own = this.slot(n, leader);
    if (own) return own;
    for (let i = 0; i < RING.length; i++) {
      const [dx, dy] = RING[(n * 3 + i) % RING.length]!;
      if (this.field.open(leader.x + dx, leader.y + dy)) return { x: leader.x + dx, y: leader.y + dy };
    }
    return leader;
  }
  /** The tiles it could strike a foe from, best first. A striker goes for the side away from the vanguard. */
  private around(foe: Point, u: Unit, range: number): Point[] {
    const taken = this.taken(u), spots: Point[] = [];
    const reach = range > 1 ? range - 1 : 1;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const p = { x: foe.x + dx, y: foe.y + dy };
      if (Math.max(Math.abs(dx), Math.abs(dy)) === reach && this.field.open(p.x, p.y) && !taken.has(`${p.x},${p.y}`) && this.within(u, foe) && (!u.post || far(p, u.post) <= WARBAND.tether)) spots.push(p);
    }
    const shield = WARBAND_UNITS[u.kind].archetype === 'STRIKER' ? this.standing.find((o) => WARBAND_UNITS[o.kind].archetype === 'VANGUARD') : undefined;
    const score = (p: Point) => far(p, u) - (shield ? far(p, shield) * 1.5 : 0);
    return spots.sort((a, b) => score(a) - score(b));
  }

  /** Steps towards the first of these it can find a way to; set down beside home if it cannot get on for too long. */
  private go(u: Unit, goals: Point[], pace: number) {
    let way: Point[] = [];
    let to = goals[0];
    for (const g of goals.slice(0, 3)) {
      way = this.field.path(u, g);
      if (way.length) { to = g; break; }
    }
    const from = { x: u.x, y: u.y };
    for (let i = 0; i < pace && way.length; i++) {
      const next = way.shift()!;
      u.x = next.x;
      u.y = next.y;
      if (to && u.x === to.x && u.y === to.y) break;
    }
    // a master who walks on is not being stuck: only standing still while wanting to move counts
    if (far(u, from)) u.stuck = 0;
    else u.stuck++;
  }
  /** The unstuck rule: put beside where it belongs. */
  private setDown(u: Unit, home: Point) {
    const spot = this.freeNear(home, this.taken(u), home);
    u.x = spot.x;
    u.y = spot.y;
    u.stuck = 0;
  }
  /** Soft collision: beasts pass through one another, but two never finish on one tile. */
  private spread() {
    const seen = new Set<string>();
    for (const u of this.standing) {
      if (seen.has(`${u.x},${u.y}`)) {
        const spot = this.freeNear(u, this.taken(u), u);
        u.x = spot.x;
        u.y = spot.y;
      }
      seen.add(`${u.x},${u.y}`);
    }
  }
}
