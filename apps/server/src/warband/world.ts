// A warband out in the world. It uses the same mind as in the Bastion (warband.ts) and is told only about what
// it may fight: creatures that are on its master or that its master is on, and, if ordered or AGGRESSIVE, ones
// nobody else has touched. Never a player, never another player's quarry, never a quest creature or a great one.
// Its blows count towards the master's claim on a kill and pay no XP. Only its master is sent it.
import {
  VIEW_DISTANCE, WARBAND, WARBAND_STANCES, WARBAND_UNITS, warbandCap, warbandSquad,
  type ClientPacket, type ServerPacket,
} from '@hollowmere/shared';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { Monster } from '../engine/combat.js';
import { inDeepwild } from '@hollowmere/world';
import { Warband, far, type Battlefield, type Foe, type Unit } from './warband.js';

/** A master who has not moved for this long is taken to be away: their beasts stop going looking for fights. */
const AWAY_TICKS = 100;
/** How far a creature nobody has started on may be for an order to reach it. */
const ORDER_RANGE = 12;
type Order = Extract<ClientPacket, { t: 'wb' }>;

interface Out {
  p: PlayerState;
  squad: Warband;
  at: { x: number; y: number };
  movedAt: number;
  sent: string;
  blows: [number, number][];
}

export class WorldWarbands {
  readonly out = new Map<number, Out>();
  /** What each player has been shown of other people's warbands: viewer -> owner -> as last sent. */
  private readonly shown = new Map<number, Map<number, string>>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly rand: () => number = Math.random) {}

  /** The Companion level that counts, and how many beasts it holds. */
  standing(p: PlayerState, d: PlayerData) {
    const level = this.gp.reach(d, 'companion'), { picked, trial } = this.gp.beasts?.warband(p.id) ?? { picked: [], trial: false };
    return { level, picked, trial, cap: warbandCap(level, trial) };
  }

  private roster(p: PlayerState, d: PlayerData, open = false) {
    const s = this.standing(p, d);
    p.send({ t: 'wbroster', ...(open ? { open } : {}), ...s, out: this.out.has(p.id) });
  }

  handle(p: PlayerState, d: PlayerData, pk: Order) {
    const w = this.out.get(p.id);
    switch (pk.a) {
      case 'open': return this.roster(p, d, true);
      case 'pick': {
        const { level, cap } = this.standing(p, d);
        const picked = (pk.kinds ?? []).filter((k) => WARBAND_UNITS[k].level <= level).slice(0, cap);
        this.gp.beasts?.setWarband(p, d, { picked });
        if (w) (this.dismiss(p.id), this.call(p, d));
        return this.roster(p, d);
      }
      case 'call': return (this.call(p, d), this.roster(p, d));
      case 'dismiss': return (this.dismiss(p.id), this.roster(p, d));
    }
    if (!w) return;
    const squad = w.squad;
    switch (pk.a) {
      case 'hold': return (squad.hold(), this.gp.say(p, 'Your warband holds its ground.'));
      case 'follow': return (squad.follow(), this.gp.say(p, 'Your warband comes to heel.'));
      case 'scatter': return (squad.scatter(), this.gp.say(p, 'Your warband scatters.'));
      case 'flank': return void this.gp.say(p, squad.flank() ? 'Your warband works round behind.' : 'They are not on anything to get behind.');
      case 'allin': return void this.gp.say(p, squad.allIn() ? 'All in!' : 'Your warband is still spent.', 'game');
      case 'stance': {
        const next = WARBAND_STANCES[(WARBAND_STANCES.indexOf(squad.stance) + 1) % WARBAND_STANCES.length]!;
        squad.setStance(next);
        return this.gp.say(p, `Your warband is now ${next.toLowerCase()}.`);
      }
      case 'attack': {
        const mine = this.gp.combat.fighters.get(p.id)?.target;
        const id = pk.n ?? mine ?? this.gp.combat.near(p.x, p.y, ORDER_RANGE).filter((m) => this.fair(p, m)).sort((a, b) => far(a, p) - far(b, p) || a.id - b.id)[0]?.id;
        const m = id === undefined || id === null ? undefined : this.gp.combat.monsters.get(id);
        if (!m || !this.fair(p, m) || far(m, p) > ORDER_RANGE || !squad.attack(m.id)) this.gp.say(p, 'There is nothing here your warband may take on.', 'bad');
      }
    }
  }

  private allowed(p: PlayerState) {
    return !this.gp.minigames.of(p.id) && !inDeepwild(this.engine.world, p.x, p.y);
  }

  private call(p: PlayerState, d: PlayerData) {
    if (this.out.has(p.id)) return;
    if (!this.allowed(p)) return void this.gp.say(p, 'Your warband will not come here.', 'bad');
    const { level, picked, cap } = this.standing(p, d);
    const w: Out = { p, squad: null as unknown as Warband, at: { x: p.x, y: p.y }, movedAt: this.engine.tick, sent: '', blows: [] };
    w.squad = new Warband(warbandSquad(picked, level, cap), p, this.field(w), this.rand);
    this.out.set(p.id, w);
    this.gp.say(p, cap === 1 ? 'Your beast answers the call.' : `Your warband of ${cap} answers the call.`, 'good');
  }

  dismiss(id: number) {
    const w = this.out.get(id);
    if (!w) return;
    this.out.delete(id);
    w.p.send({ t: 'warband', world: true, stance: w.squad.stance, target: 0, blows: [], units: [] });
  }

  /** Whether this warband may touch a creature at all: nothing of anyone else's, and nothing that matters. */
  private fair(p: PlayerState, m: Monster) {
    if (m.dead || m.def.quest || m.def.slam || m.summoned || m.def.key.startsWith('patrol_')) return false;
    if (m.target !== null && m.target !== p.id) return false;
    for (const id of m.damage.keys()) if (id !== p.id) return false;
    for (const [id, f] of this.gp.combat.fighters) if (id !== p.id && f.target === m.id) return false;
    return true;
  }

  private field(w: Out): Battlefield {
    const engine = this.engine, world = engine.world, W = world.W;
    const foe = (m: Monster): Foe => ({ id: m.id, x: m.x, y: m.y, hp: m.hp, onUs: m.target === w.p.id || this.gp.combat.fighters.get(w.p.id)?.target === m.id });
    return {
      get tick() { return engine.tick; },
      open: (x, y) => world.passable(x, y),
      path: (from, to) => (world.pathTo(from.x, from.y, to.x, to.y, 600) ?? []).map((i) => ({ x: i % W, y: Math.floor(i / W) })),
      foes: () => {
        const p = w.p, hunting = w.squad.stance === 'AGGRESSIVE' && engine.tick - w.movedAt < AWAY_TICKS;
        return this.gp.combat.near(p.x, p.y, ORDER_RANGE).filter((m) => this.fair(p, m)).map(foe)
          .filter((f) => f.onUs || f.id === w.squad.ordered || (hunting && this.gp.combat.monsters.get(f.id)!.def.aggressive));
      },
      foe: (id) => {
        const m = this.gp.combat.monsters.get(id);
        return m && far(m, w.p) <= VIEW_DISTANCE && this.fair(w.p, m) ? foe(m) : undefined;
      },
      strike: (u, f, damage) => {
        const m = this.gp.combat.monsters.get(f.id);
        if (!m) return;
        w.blows.push([u.id, m.id]);
        this.gp.combat.beastBlow(w.p, m, Math.max(1, Math.round(damage * WARBAND.worldShare)));
      },
    };
  }

  /** A creature is about to strike the master: a vanguard beside it may take the blow. */
  guards(p: PlayerState, m: Monster, damage: () => number) {
    const w = this.out.get(p.id);
    const u: Unit | undefined = w?.squad.units.find((o) => o.hp > 0 && WARBAND_UNITS[o.kind].archetype === 'VANGUARD' && far(o, m) <= 1);
    if (!u || this.rand() >= WARBAND.guard) return false;
    w!.squad.hurt(u, damage());
    return true;
  }

  tick() {
    for (const [id, w] of this.out) {
      const p = w.p, d = this.gp.data.get(id);
      if (this.engine.players.get(id) !== p || !d) {
        this.out.delete(id);
        continue;
      }
      if (!this.allowed(p)) {
        this.dismiss(id);
        this.gp.say(p, 'Your warband will not follow you here.');
        continue;
      }
      if (p.x !== w.at.x || p.y !== w.at.y) (w.at = { x: p.x, y: p.y }), (w.movedAt = this.engine.tick);
      w.squad.tick({ x: p.x, y: p.y, down: d.hp <= 0 });
      this.tell(w);
    }
    this.show();
  }

  /** Someone has left: when they come back they are told afresh. */
  forget(viewer: number) {
    this.shown.delete(viewer);
  }

  /** Each player near another's warband is sent where its beasts stand, when that changes. Only the nearest few. */
  private show() {
    if (!this.out.size && !this.shown.size) return;
    const near = new Map<PlayerState, [number, number][]>();
    for (const [id, w] of this.out) for (const o of this.engine.playersWithin(w.p.x, w.p.y, VIEW_DISTANCE)) {
      if (o === w.p || this.gp.minigames.of(o.id)) continue;
      let list = near.get(o);
      if (!list) near.set(o, (list = []));
      list.push([far(o, w.p), id]);
    }
    const drawn = new Map<number, string>();
    const look = (owner: number) => {
      let s = drawn.get(owner);
      if (s === undefined) drawn.set(owner, (s = JSON.stringify(this.out.get(owner)!.squad.units.map((u) => [u.id, u.kind, u.x, u.y, u.hp > 0 ? 1 : 0]))));
      return s;
    };
    const viewers = new Set<number>();
    for (const [o, list] of near) {
      viewers.add(o.id);
      let had = this.shown.get(o.id);
      if (!had) this.shown.set(o.id, (had = new Map()));
      const now = new Set(list.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, WARBAND.seen).map((x) => x[1]));
      for (const owner of had.keys()) if (!now.has(owner)) (had.delete(owner), o.send({ t: 'wbsee', id: owner, units: [] }));
      for (const owner of now) {
        const s = look(owner);
        if (had.get(owner) !== s) (had.set(owner, s), o.send({ t: 'wbsee', id: owner, units: JSON.parse(s) as [number, string, number, number, number][] }));
      }
    }
    for (const [viewer, had] of this.shown) {
      if (viewers.has(viewer)) continue;
      const o = this.engine.players.get(viewer);
      if (o) for (const owner of had.keys()) o.send({ t: 'wbsee', id: owner, units: [] });
      this.shown.delete(viewer);
    }
  }

  private tell(w: Out) {
    const pk: ServerPacket = {
      t: 'warband', world: true, stance: w.squad.stance, target: w.squad.ordered ?? 0, blows: w.blows, rest: Math.ceil(w.squad.rest),
      units: w.squad.units.map((u) => [u.id, u.kind, u.x, u.y, u.hp, u.max, u.state, u.target ?? 0]),
    };
    const key = JSON.stringify({ ...pk, rest: w.squad.rest > 0 });
    if (key !== w.sent) (w.sent = key), w.p.send(pk);
    w.blows = [];
  }
}
