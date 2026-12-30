// One Forge War race on the island: the two yards, everyone in them, the engines and the shots between them.
// The server decides all of it. Nothing carried here is a real item, and no experience is paid for any of it:
// everyone has the same health, the same two weapons and the same pace of work, whatever their levels.
import {
  FORGE_CARRY, FORGE_GATE_HITS, FORGE_GOOD_NAMES, FORGE_HP, FORGE_RIVAL_NAME, FORGE_SIDES, FORGE_WEAPONS, FORGEWAR_TIMEOUT_S, TICK_MS, forgeNeeds,
  type ClientPacket, type ForgeGood, type ForgeSide, type ForgeStation, type ForgeWeapon, type ServerPacket,
} from '@hollowmere/shared';
import { FORGE_YARDS, inForgeWar, planForgeWar, type ForgeThing } from '@hollowmere/world';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import { EQUIP_SLOTS } from '../items/logic.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
export const T = {
  /** Before anyone may work or fight. */
  muster: ticks(5),
  mine: 3, chop: 3, smelt: 3, smith: 3, shot: 4, deliver: 2,
  wind: 8, flight: 5,
  sabotage: 8, sabotageRest: ticks(20),
  down: ticks(6), guard: ticks(3),
  /** Kept watching the gate fall before anyone is taken home. */
  fall: ticks(7),
  starRest: ticks(20),
  /** The computer's yard: how long it takes to raise its engine, and between its shots once it has. */
  rivalBuild: ticks(180), rivalShot: ticks(33),
};
const SAFE = 4, SIGHT = 12, STAR_HITS = 8;

export interface ForgeStats { mined: number; cut: number; smelted: number; forged: number; delivered: number; shots: number; felled: number; wrecked: number; damage: number }
export interface Smith {
  p: PlayerState;
  id: number;
  name: string;
  side: ForgeSide;
  hp: number;
  weapon: ForgeWeapon;
  carry: Record<ForgeGood, number>;
  /** The station or pile they have set about, by tile. */
  job: { tile: number; k: ForgeStation | 'pile'; s?: ForgeSide } | null;
  progress: number; need: number;
  target: number | null; wait: number;
  downUntil: number; guardUntil: number; hurtAt: number;
  stats: ForgeStats;
  sent: string;
}
interface Yard {
  timber: number; fittings: number; loaded: boolean;
  needT: number; needF: number; shotBars: number;
  windAt: number | null; winder: number | null;
  /** Shots that have struck this yard's gate. */
  struck: number;
  safeUntil: number;
}
export type ForgeHow = 'gate' | 'time' | 'forfeit';

export class ForgeMatch {
  readonly smiths = new Map<number, Smith>();
  readonly yards: [Yard, Yard];
  readonly startTick: number;
  readonly liveTick: number;
  /** Set once it is decided: who won (null for a draw), how, and when everyone is sent home. */
  over: { winner: ForgeSide | null; how: ForgeHow; homeAt: number } | null = null;
  private readonly things = new Map<number, ForgeThing>();
  private readonly piles = new Map<number, Partial<Record<ForgeGood, number>>>();
  private readonly flying: { from: ForgeSide; at: number }[] = [];
  private readonly star = new Map<number, { hits: number; until: number }>();
  /** The computer's yard: how far along it is, in ticks of work. */
  private clock = 0;
  private hits: [0 | 1, number, number, number][] = [];
  private swings: [0 | 1, number, 0 | 1, number][] = [];
  private shots: [0 | 1, number, 0 | 1, number, 'arrow'][] = [];

  constructor(private readonly engine: GameEngine, readonly rival: boolean, size: number, private readonly rand: () => number = Math.random,
    private readonly say: (p: PlayerState, text: string, kind?: 'game' | 'good' | 'bad' | 'level') => void = () => {}) {
    const need = forgeNeeds(size);
    const yard = (): Yard => ({ timber: 0, fittings: 0, loaded: false, needT: need.timber, needF: need.fittings, shotBars: Math.min(FORGE_CARRY.bar, need.shotBars), windAt: null, winder: null, struck: 0, safeUntil: 0 });
    this.yards = [yard(), yard()];
    this.startTick = engine.tick;
    this.liveTick = engine.tick + T.muster;
    const W = engine.world.W;
    for (const t of planForgeWar().things) this.things.set(t.y * W + t.x, t);
  }

  /** Where the `n`th of a side wakes. */
  spawnOf(side: ForgeSide, n: number) {
    const list = FORGE_YARDS[side].spawn;
    return list[n % list.length]!;
  }
  add(p: PlayerState, side: ForgeSide) {
    const f: Smith = {
      p, id: p.id, name: p.name, side, hp: FORGE_HP, weapon: 'blade', carry: { ore: 0, bar: 0, timber: 0, fitting: 0, shot: 0 }, job: null, progress: 0, need: 1,
      target: null, wait: 0, downUntil: 0, guardUntil: 0, hurtAt: -1e9, stats: { mined: 0, cut: 0, smelted: 0, forged: 0, delivered: 0, shots: 0, felled: 0, wrecked: 0, damage: 0 }, sent: '',
    };
    this.smiths.set(p.id, f);
    this.dress(f);
    return f;
  }
  /** Gone from the match, by choice or by losing the line. Their load stays where they stood. */
  remove(id: number) {
    const f = this.smiths.get(id);
    if (!f) return;
    this.drop(f);
    this.smiths.delete(id);
    for (const y of this.yards) if (y.winder === id) y.windAt = y.winder = null;
    if (!this.over && !this.of(f.side).length) this.finish(this.smiths.size ? (f.side === 0 ? 1 : 0) : null, 'forfeit');
  }
  private of(side: ForgeSide) {
    return [...this.smiths.values()].filter((f) => f.side === side);
  }

  /** Both yards wear their colours and the same plain kit, so nobody's own gear shows or counts. */
  dress(f: Smith) {
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    const put = (slot: (typeof EQUIP_SLOTS)[number], key: string) => (eq[EQUIP_SLOTS.indexOf(slot)] = key);
    put('weapon', f.weapon === 'blade' ? 'iron_shortsword' : 'ash_crossbow');
    put('body', 'leather_ranger_body');
    put('legs', 'leather_chaps');
    put('back', f.side === 0 ? 'cinder_mantle' : 'crow_mantle');
    f.p.gear = eq;
    for (const o of this.engine.players.values()) if (o === f.p || o.visible.has(f.id)) o.send({ t: 'gear', id: f.id, eq });
  }

  /* ----- what is asked ----- */

  moved(id: number) {
    const f = this.smiths.get(id);
    if (!f) return;
    f.job = null;
    f.target = null;
    f.progress = 0;
    this.unwind(f);
  }

  act(p: PlayerState, pk: ClientPacket) {
    const f = this.smiths.get(p.id);
    if (!f || this.over) return;
    const now = this.engine.tick;
    if (now < f.downUntil) return;
    if (pk.t === 'attack') {
      const o = this.smiths.get(pk.npcId);
      if (!o || o.side === f.side) return;
      if (now < this.liveTick) return this.say(p, 'Not until the horn.', 'bad');
      if (now < o.downUntil || now < o.guardUntil) return;
      if (this.safe(o)) return this.say(p, 'Nobody can be touched by their own hearth.', 'bad');
      this.moved(f.id);
      f.target = o.id;
      p.path = [];
      return;
    }
    if (pk.t !== 'fw') return;
    if (pk.a === 'swap') {
      f.weapon = f.weapon === 'blade' ? 'crossbow' : 'blade';
      f.wait = Math.max(f.wait, 1);
      return this.dress(f);
    }
    if (pk.a === 'use' && pk.n !== undefined) return this.start(f, pk.n);
  }

  private start(f: Smith, tile: number) {
    if (this.engine.tick < this.liveTick) return this.say(f.p, 'Not until the horn.', 'bad');
    const thing = this.things.get(tile);
    const pile = this.piles.has(tile);
    const k = pile ? 'pile' : (thing?.k as ForgeStation | undefined);
    if (!k || !(pile || ['ore', 'star', 'timber', 'furnace', 'anvil', 'engine', 'gate', 'hearth'].includes(k))) return;
    if (k === 'gate') return this.say(f.p, thing!.s === f.side ? `Your gate has taken ${this.yards[f.side].struck} of the ${FORGE_GATE_HITS} strikes it can bear.` : 'Their gate. Steel will not mark it: it wants your engine.');
    if (k === 'hearth') return this.say(f.p, 'Stand by your own hearth and nobody can touch you.');
    // the furnace, the anvil and the seams belong to whoever stands at them, but each yard works its own
    if (!pile && thing!.s !== undefined && thing!.s !== f.side && k !== 'engine') return this.say(f.p, 'That is the other yard’s. Wreck their engine instead.', 'bad');
    if (!pile && k === 'engine' && thing!.s === undefined) return;
    this.moved(f.id);
    f.job = { tile, k, ...(thing?.s === undefined ? {} : { s: thing.s }) };
    const W = this.engine.world.W, x = tile % W, y = Math.floor(tile / W), reach = k === 'engine' ? 2 : 1;
    if (cheb(f.p, { x, y }) <= reach) return;
    const spots: { x: number; y: number }[] = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) if ((k === 'pile' || Math.max(Math.abs(i), Math.abs(j)) === reach) && this.engine.world.passable(x + i, y + j)) spots.push({ x: x + i, y: y + j });
    spots.sort((a, b) => Math.hypot(a.x - f.p.x, a.y - f.p.y) - Math.hypot(b.x - f.p.x, b.y - f.p.y));
    if (!spots.slice(0, 4).some((s) => this.engine.queueMove(f.id, s.x, s.y, true))) {
      f.job = null;
      this.say(f.p, "You can't reach that.", 'bad');
    }
  }

  /* ----- work ----- */

  private built(y: Yard) {
    return y.timber >= y.needT && y.fittings >= y.needF;
  }
  /** Fittings the engine still wants that nobody in the yard is already carrying. */
  private fittingsShort(side: ForgeSide) {
    return this.yards[side].needF - this.yards[side].fittings - this.of(side).reduce((a, f) => a + f.carry.fitting, 0);
  }

  /** What the next stroke of this job would do, or why there is none. */
  private stroke(f: Smith): { ticks: number; done: () => void } | { stop: string | null } {
    const j = f.job!, c = f.carry, mine = this.yards[f.side], now = this.engine.tick;
    const full = (g: ForgeGood) => c[g] >= FORGE_CARRY[g];
    const make = (n: number, done: () => void) => ({ ticks: n, done });
    if (j.k === 'pile') {
      const pile = this.piles.get(j.tile);
      if (!pile) return { stop: null };
      return make(1, () => {
        for (const g of Object.keys(pile) as ForgeGood[]) {
          const n = Math.min(pile[g]!, FORGE_CARRY[g] - c[g]);
          c[g] += n;
          if (!(pile[g]! -= n)) delete pile[g];
        }
        if (!Object.keys(pile).length) this.piles.delete(j.tile), this.sendPiles();
        f.job = null;
      });
    }
    if (j.k === 'ore') return full('ore') ? { stop: 'You can carry no more ore. Take it to the furnace.' } : make(T.mine, () => { c.ore++; f.stats.mined++; });
    if (j.k === 'timber') return full('timber') ? { stop: 'You can carry no more timber. Take it to the engine.' } : make(T.chop, () => { c.timber++; f.stats.cut++; });
    if (j.k === 'star') {
      const s = this.star.get(j.tile);
      if (s && now < s.until) return { stop: 'The star-iron is spent for now.' };
      if (full('ore')) return { stop: 'You can carry no more ore. Take it to the furnace.' };
      return make(T.mine, () => {
        const n = Math.min(2, FORGE_CARRY.ore - c.ore);
        c.ore += n;
        f.stats.mined += n;
        const seam = this.star.get(j.tile) ?? { hits: 0, until: 0 };
        if (++seam.hits >= STAR_HITS) seam.hits = 0, (seam.until = this.engine.tick + T.starRest), this.tellAll({ t: 'fwfx', k: 'spent', tile: j.tile, ticks: T.starRest });
        this.star.set(j.tile, seam);
      });
    }
    if (j.k === 'furnace') {
      if (full('bar')) return { stop: 'You can carry no more iron. Take it to the anvil.' };
      if (c.ore < 2) return { stop: c.bar ? null : 'The furnace wants two ore for each bar of iron.' };
      return make(T.smelt, () => { c.ore -= 2; c.bar++; f.stats.smelted++; });
    }
    if (j.k === 'anvil') {
      if (this.fittingsShort(f.side) > 0) {
        if (full('fitting')) return { stop: 'Your arms are full of fittings. Take them to the engine.' };
        if (!c.bar) return { stop: c.fitting ? null : 'The anvil wants iron from the furnace.' };
        return make(T.smith, () => { c.bar--; c.fitting++; f.stats.forged++; });
      }
      if (full('shot')) return { stop: 'One shot is all a smith can carry. Load it.' };
      if (c.bar < mine.shotBars) return { stop: `A shot takes ${mine.shotBars} iron. You have ${c.bar}.` };
      return make(T.shot, () => { c.bar -= mine.shotBars; c.shot++; f.stats.forged++; this.say(f.p, 'The shot is forged. Carry it to your engine.', 'good'); });
    }
    if (j.k !== 'engine') return { stop: null };
    if (j.s !== f.side) {
      const theirs = this.yards[j.s!];
      if (now < theirs.safeUntil) return { stop: 'Their crew are watching it closely. Wait a little.' };
      if (!theirs.timber && !theirs.fittings && !theirs.loaded && !this.rival) return { stop: 'There is nothing built there to wreck yet.' };
      return make(T.sabotage, () => this.wreck(f, j.s!));
    }
    const timber = Math.min(c.timber, mine.needT - mine.timber), fittings = Math.min(c.fitting, mine.needF - mine.fittings);
    const load = c.shot > 0 && !mine.loaded && mine.timber + timber >= mine.needT && mine.fittings + fittings >= mine.needF;
    if (timber > 0 || fittings > 0 || load) return make(T.deliver, () => this.deliver(f));
    if (mine.loaded) {
      if (mine.winder !== null && mine.winder !== f.id) return { stop: 'It is already being wound.' };
      return make(T.wind, () => this.loose(f));
    }
    return { stop: this.built(mine) ? 'The engine stands ready. Forge it a shot at the anvil.' : `The engine wants ${mine.needT - mine.timber} more timber and ${mine.needF - mine.fittings} more fittings.` };
  }

  private deliver(f: Smith) {
    const y = this.yards[f.side], c = f.carry, was = this.built(y);
    const timber = Math.min(c.timber, y.needT - y.timber), fittings = Math.min(c.fitting, y.needF - y.fittings);
    y.timber += timber;
    y.fittings += fittings;
    c.timber -= timber;
    c.fitting -= fittings;
    f.stats.delivered += timber + fittings;
    if (!was && this.built(y)) this.horn(f.side, 'built');
    if (c.shot > 0 && this.built(y) && !y.loaded) {
      c.shot--;
      y.loaded = true;
      f.stats.delivered++;
      this.say(f.p, 'Loaded. Work the engine again to wind and loose it.', 'good');
    }
  }

  private loose(f: Smith) {
    const y = this.yards[f.side];
    if (!y.loaded) return;
    y.loaded = false;
    y.windAt = y.winder = null;
    f.stats.shots++;
    f.job = null;
    this.fire(f.side);
  }
  private fire(from: ForgeSide) {
    this.flying.push({ from, at: this.engine.tick + T.flight });
    this.tellAll({ t: 'fwfx', k: 'shot', side: from, ticks: T.flight });
  }

  private wreck(f: Smith, side: ForgeSide) {
    const y = this.yards[side];
    f.job = null;
    f.stats.wrecked++;
    y.safeUntil = this.engine.tick + T.sabotageRest;
    if (this.rival && side === 1) {
      this.clock = Math.max(0, this.clock - Math.round(this.clock < T.rivalBuild ? T.rivalBuild / 4 : Math.min(this.clock - T.rivalBuild, T.rivalShot)));
      this.rivalYard();
    } else if (y.loaded) y.loaded = false;
    else {
      y.timber = Math.max(0, y.timber - Math.ceil(y.needT / 4));
      y.fittings = Math.max(0, y.fittings - Math.ceil(y.needF / 4));
    }
    if (y.winder !== null) y.windAt = y.winder = null;
    this.tellAll({ t: 'fwfx', k: 'wreck', side });
    for (const o of this.smiths.values()) this.say(o.p, o.side === side ? `${f.name} has wrecked part of your engine!` : `${f.name} has wrecked their engine.`, o.side === side ? 'bad' : 'good');
  }

  private horn(side: ForgeSide, k: 'built') {
    this.tellAll({ t: 'fwfx', k, side });
    for (const o of this.smiths.values()) this.say(o.p, o.side === side ? 'Your engine stands! Forge shot and feed it.' : `${this.nameOf(side)} has raised its engine. Wreck it!`, o.side === side ? 'level' : 'bad');
  }
  nameOf(side: ForgeSide) {
    return this.rival && side === 1 ? FORGE_RIVAL_NAME : `The ${FORGE_SIDES[side]}`;
  }

  /* ----- fighting ----- */

  private safe(f: Smith) {
    return cheb(f.p, FORGE_YARDS[f.side].hearth) <= SAFE;
  }
  private clear(a: { x: number; y: number }, b: { x: number; y: number }) {
    const n = cheb(a, b), w = this.engine.world;
    for (let i = 1; i < n; i++) if (!w.passable(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n))) return false;
    return true;
  }
  private unwind(f: Smith) {
    for (const y of this.yards) if (y.winder === f.id) y.windAt = y.winder = null;
  }
  private drop(f: Smith) {
    const goods = (Object.keys(f.carry) as ForgeGood[]).filter((g) => f.carry[g] > 0);
    if (!goods.length || !inForgeWar(f.p.x, f.p.y)) return;
    const tile = f.p.y * this.engine.world.W + f.p.x;
    const pile = this.piles.get(tile) ?? {};
    for (const g of goods) pile[g] = (pile[g] ?? 0) + f.carry[g], (f.carry[g] = 0);
    this.piles.set(tile, pile);
    this.sendPiles();
  }
  private strike(f: Smith, o: Smith) {
    const w = FORGE_WEAPONS[f.weapon];
    f.wait = w.ticks;
    this.swings.push([1, f.id, 1, o.id]);
    if (f.weapon === 'crossbow') this.shots.push([1, f.id, 1, o.id, 'arrow']);
    const dmg = Math.min(o.hp, this.rand() < 0.85 ? w.min + Math.floor(this.rand() * (w.max - w.min + 1)) : 0);
    o.hp -= dmg;
    o.hurtAt = this.engine.tick;
    f.stats.damage += dmg;
    this.hits.push([1, o.id, dmg, o.hp]);
    // a blow taken breaks whatever careful work they were at
    if (dmg && o.job?.k === 'engine') this.unwind(o), (o.progress = 0);
    if (o.hp > 0) return;
    f.stats.felled++;
    f.target = null;
    this.say(f.p, `You have felled ${o.name}. Take what they carried.`, 'good');
    this.say(o.p, `${f.name} fells you. You will wake by your hearth, and what you carried lies where you fell.`, 'bad');
    this.drop(o);
    this.unwind(o);
    o.job = null;
    o.target = null;
    o.progress = 0;
    o.downUntil = this.engine.tick + T.down;
    const home = this.spawnOf(o.side, this.of(o.side).indexOf(o));
    this.engine.teleport(o.id, home.x, home.y);
    o.p.rootUntil = o.downUntil;
  }

  /* ----- each tick ----- */

  /** The computer's yard, worked by nobody: it rises with the clock, and looses on time once it stands. */
  private rivalYard() {
    const y = this.yards[1], k = Math.min(1, this.clock / T.rivalBuild);
    y.timber = Math.floor(y.needT * Math.min(1, k * 1.6));
    y.fittings = Math.floor(y.needF * Math.max(0, (k - 0.25) / 0.75));
    y.loaded = this.clock >= T.rivalBuild + T.rivalShot - T.wind;
  }
  private rivalTick() {
    const y = this.yards[1], was = this.built(y);
    this.clock++;
    this.rivalYard();
    if (!was && this.built(y)) this.horn(1, 'built');
    if (this.clock >= T.rivalBuild + T.rivalShot) {
      this.clock = T.rivalBuild;
      y.loaded = false;
      this.fire(1);
    }
  }

  tick() {
    const now = this.engine.tick;
    if (this.over) return this.send();
    if (now < this.liveTick) return this.send();
    if (this.rival) this.rivalTick();
    for (const f of this.smiths.values()) {
      if (now < f.downUntil) continue;
      if (f.downUntil && now === f.downUntil) f.hp = FORGE_HP, (f.guardUntil = now + T.guard), (f.p.rootUntil = 0);
      if (f.hp < FORGE_HP && now - f.hurtAt > ticks(6) && now % 2 === 0) f.hp = Math.min(FORGE_HP, f.hp + 2);
      if (f.wait > 0) f.wait--;
      if (!inForgeWar(f.p.x, f.p.y)) continue;
      if (f.target !== null) this.chase(f);
      else if (f.job) this.work(f);
      if (this.over) return this.send();
    }
    // whoever walks over a fallen load picks it up
    for (const [i, s] of this.flying.entries()) {
      if (now < s.at) continue;
      this.flying.splice(i, 1);
      const to: ForgeSide = s.from === 0 ? 1 : 0, y = this.yards[to];
      y.struck++;
      this.tellAll({ t: 'fwfx', k: 'strike', side: to, n: y.struck });
      for (const o of this.smiths.values()) this.say(o.p, o.side === to ? `Their shot strikes your gate! ${FORGE_GATE_HITS - y.struck} more will bring it down.` : `Your shot strikes home: ${y.struck} of ${FORGE_GATE_HITS}.`, o.side === to ? 'bad' : 'good');
      if (y.struck >= FORGE_GATE_HITS) this.finish(s.from, 'gate');
      break;
    }
    if (!this.over && now - this.liveTick >= ticks(FORGEWAR_TIMEOUT_S)) {
      const a = this.score(0), b = this.score(1);
      this.finish(a === b ? null : a > b ? 0 : 1, 'time');
    }
    this.send();
  }
  /** At the horn's last call: strikes dealt first, then how far the engine got. */
  private score(side: ForgeSide) {
    const y = this.yards[side];
    return this.yards[side === 0 ? 1 : 0].struck * 1000 + Math.round((100 * (y.timber + y.fittings)) / (y.needT + y.needF));
  }
  private finish(winner: ForgeSide | null, how: ForgeHow) {
    if (this.over) return;
    this.over = { winner, how, homeAt: this.engine.tick + (how === 'gate' ? T.fall : 1) };
    for (const f of this.smiths.values()) f.p.path = [], (f.job = null), (f.target = null);
    if (how === 'gate') this.tellAll({ t: 'fwfx', k: 'fall', side: winner === 0 ? 1 : 0 });
  }

  private chase(f: Smith) {
    const o = this.smiths.get(f.target!), now = this.engine.tick;
    if (!o || now < o.downUntil || now < o.guardUntil || this.safe(o) || cheb(f.p, o.p) > SIGHT) return void (f.target = null);
    const w = FORGE_WEAPONS[f.weapon];
    if (cheb(f.p, o.p) <= w.range && this.clear(f.p, o.p)) {
      f.p.path = [];
      if (f.wait <= 0 && !this.safe(f)) this.strike(f, o);
      return;
    }
    const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => ({ x: o.p.x + a!, y: o.p.y + b! })).filter((s) => this.engine.world.passable(s.x, s.y)).sort((a, b) => cheb(a, f.p) - cheb(b, f.p))[0];
    if (near) this.engine.queueMove(f.id, near.x, near.y, true);
  }

  private work(f: Smith) {
    const j = f.job!, W = this.engine.world.W, at = { x: j.tile % W, y: Math.floor(j.tile / W) };
    if (cheb(f.p, at) > (j.k === 'engine' ? 2 : 1)) {
      if (!f.p.path.length) f.job = null;
      return;
    }
    f.p.path = [];
    const s = this.stroke(f);
    if ('stop' in s) {
      if (s.stop) this.say(f.p, s.stop, 'game');
      f.job = null;
      f.progress = 0;
      return;
    }
    if (f.progress === 0) {
      f.need = s.ticks;
      if (j.k === 'engine' && s.ticks === T.wind && j.s === f.side) this.yards[f.side].winder = f.id, (this.yards[f.side].windAt = this.engine.tick + T.wind);
      if (j.k === 'engine' && j.s !== f.side) for (const o of this.of(j.s!)) this.say(o.p, `${f.name} is at your engine!`, 'bad');
    }
    if (++f.progress < f.need) return;
    f.progress = 0;
    s.done();
  }

  /* ----- telling ----- */

  private tellAll(pk: ServerPacket) {
    for (const f of this.smiths.values()) f.p.send(pk);
  }
  private sendPiles() {
    this.tellAll({ t: 'fwpiles', tiles: [...this.piles.keys()] });
  }
  private send() {
    const now = this.engine.tick, hits = this.hits, swings = this.swings, shots = this.shots;
    this.hits = []; this.swings = []; this.shots = [];
    const secs = (t: number) => Math.max(0, Math.ceil(((t - now) * TICK_MS) / 1000));
    const yards = this.yards.map((y) => ({
      timber: y.timber, fittings: y.fittings, needT: y.needT, needF: y.needF, shotBars: y.shotBars, loaded: y.loaded, struck: y.struck,
      wind: y.windAt === null ? 0 : Math.max(1, y.windAt - now),
    }));
    const jobs = [...this.smiths.values()].flatMap((o): [number, string, number][] => {
      const j = o.job, W = this.engine.world.W;
      if (!j || o.p.path.length || cheb(o.p, { x: j.tile % W, y: Math.floor(j.tile / W) }) > (j.k === 'engine' ? 2 : 1)) return [];
      if (j.k !== 'engine') return [[o.id, j.k, j.tile]];
      if (j.s !== o.side) return [[o.id, 'wreck', j.tile]];
      return this.yards[o.side].winder === o.id ? [[o.id, 'wind', j.tile]] : [];
    });
    for (const f of this.smiths.values()) {
      const seen = (id: number) => id === f.id || f.p.visible.has(id);
      const h = hits.filter(([, id]) => seen(id));
      if (h.length) f.p.send({ t: 'hits', list: h });
      const s = swings.filter(([, id]) => seen(id));
      if (s.length) f.p.send({ t: 'swings', list: s });
      const sh = shots.filter(([, id]) => seen(id));
      if (sh.length) f.p.send({ t: 'shots', list: sh });
      const pk: ServerPacket = {
        t: 'fw', on: true, side: f.side, rival: this.rival, horn: secs(this.liveTick), secs: secs(this.liveTick + ticks(FORGEWAR_TIMEOUT_S)), hp: f.hp, down: secs(f.downUntil), weapon: f.weapon,
        carry: { ...f.carry }, job: f.job && f.progress ? [f.job.k, f.progress, f.need] : null, yards,
        crews: [...this.smiths.values()].map((o) => [o.id, o.side]), jobs,
      };
      const key = JSON.stringify(pk);
      if (key !== f.sent) (f.sent = key), f.p.send(pk);
    }
  }
}

export const carriedNames = (c: Record<ForgeGood, number>) => (Object.keys(c) as ForgeGood[]).filter((g) => c[g]).map((g) => `${c[g]} ${FORGE_GOOD_NAMES[g].toLowerCase()}`).join(', ');
function cheb(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
