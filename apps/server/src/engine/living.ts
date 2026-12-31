// The living world (docs/LIVING_WORLD.md). Three things, all decided here:
//  - towns answer what is done in their country: much gathering brings a rush, much killing puts the watch on alert;
//  - the dark of the Deepwild, and the cold and damp of the wild, bite those who go unprepared;
//  - wagons and ferries leave on the clock and carry whoever is waiting.
// Town states live in memory: a restart simply quietens the towns.
import { TICK_MS, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import { DIRS, EXPOSURE, EXPOSURE_COMBAT, LIGHTS, TRANSIT, WARM_GEAR, exposureAt, stopsFrom, untilDeparture, type Exposure, type TransitKind, type WorldObject } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { Monster } from './combat.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

/** A town's country reaches this far from its middle. */
export const COUNTRY = 150;
/** The raiders a ward alert brings out, and what helping to put one down is worth. */
export const PATROL = { count: 3, hitpoints: 3, stagger: 0.25, thanks: 6 };
export const RUSH = { gathers: 60, kills: 30, window: 20 * 60_000, rushFor: 30 * 60_000, alertFor: 20 * 60_000, rest: 20 * 60_000, order: 20, discount: 0.9, marks: 1.25 };
const RUSH_NAME: Record<string, string> = { woodcutting: 'Timber rush', mining: 'Ore rush', fishing: 'Fish run' };
/** Ticks between looks at who is cold or in the dark. */
const EVERY = 5;

interface Town {
  gathers: { at: number; skill: string; item: string }[];
  kills: { at: number; kind: string; x: number; y: number }[];
  rush?: { name: string; item: string; until: number; delivered: Set<number> };
  rushRest: number;
  alertUntil: number;
  alertRest: number;
}
interface Ride { kind: TransitKind; from: number; to: string; at: number; fare: number }



/** The lines at a stop as one phrase: "North, East and West road wagons" rather than three names in a row. */
export function lineNames(names: string[]): string {
  const tail = ' road wagon';
  if (names.length < 2 || !names.every((n) => n.endsWith(tail))) return names.join(' and ');
  const ways = names.map((n) => n.slice(0, -tail.length));
  return `${ways.slice(0, -1).join(', ')} and ${ways.at(-1)} road wagons`;
}

export class Living {
  private readonly towns = new Map<string, Town>();
  private readonly stops = new Map<string, { x: number; y: number; tile: number }>();
  private readonly rides = new Map<number, Ride>();
  private readonly walking = new Map<number, number>();
  private readonly told = new Map<number, string>();
  private readonly exposed = new Map<number, { kind: Exposure; shielded: boolean }>();
  /** Wall-clock time, so the client can show the same countdown. Tests set their own. */
  now: () => number = Date.now;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData) {
    const w = engine.world;
    w.data.obj.forEach((o, i) => {
      if (o?.t === 'transit') this.stops.set(`${o.k}:${o.home}`, { x: i % w.W, y: Math.floor(i / w.W), tile: i });
    });
  }

  leave(id: number) {
    this.rides.delete(id);
    this.walking.delete(id);
    this.told.delete(id);
    this.exposed.delete(id);
  }
  /** Setting off somewhere else gives up the walk to a stop. A booked seat is only lost by being gone when it leaves. */
  onMove(id: number) {
    this.walking.delete(id);
  }

  /* ----- towns ----- */

  townAt(x: number, y: number): string | null {
    let best: string | null = null, far = COUNTRY * COUNTRY;
    for (const s of this.engine.world.data.settlements) {
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < far) (far = d), (best = s.name);
    }
    return best;
  }
  private town(name: string) {
    let t = this.towns.get(name);
    if (!t) this.towns.set(name, (t = { gathers: [], kills: [], rushRest: 0, alertUntil: 0, alertRest: 0 }));
    return t;
  }
  rushIn(name: string) {
    const r = this.towns.get(name)?.rush;
    return r && r.until > this.now() ? r : null;
  }
  onAlert(name: string) {
    return (this.towns.get(name)?.alertUntil ?? 0) > this.now();
  }

  /** Something was gathered. Enough of one trade in a town's country starts a rush there. */
  gathered(p: PlayerState, skill: string, item: string) {
    if (!RUSH_NAME[skill]) return;
    const name = this.townAt(p.x, p.y);
    if (!name) return;
    const t = this.town(name), now = this.now();
    if (t.rush && t.rush.until > now) return;
    if (now < t.rushRest) return;
    t.gathers = t.gathers.filter((g) => now - g.at < RUSH.window);
    t.gathers.push({ at: now, skill, item });
    const same = t.gathers.filter((g) => g.skill === skill);
    if (same.length < RUSH.gathers) return;
    const count = new Map<string, number>();
    for (const g of same) count.set(g.item, (count.get(g.item) ?? 0) + 1);
    const most = [...count].sort((a, b) => b[1] - a[1])[0]![0];
    t.rush = { name: RUSH_NAME[skill]!, item: most, until: now + RUSH.rushFor, delivered: new Set() };
    t.rushRest = now + RUSH.rushFor + RUSH.rest;
    t.gathers = [];
    this.shout(`${t.rush.name} at ${name}: the traders there sell cheaper for half an hour, and the noticeboard is asking for ${this.itemName(most)}.`);
  }

  /** A timber rush called without waiting for the chopping that would bring one. */
  callRush(name: string) {
    const t = this.town(name), now = this.now();
    const tree = this.game.nodes.filter((n) => n.skill === 'woodcutting').sort((a, b) => a.level - b.level)[0];
    if (!tree || (t.rush && t.rush.until > now)) return;
    t.rush = { name: RUSH_NAME.woodcutting!, item: tree.product, until: now + RUSH.rushFor, delivered: new Set() };
    t.rushRest = now + RUSH.rushFor + RUSH.rest;
    this.shout(`${t.rush.name} at ${name}: the traders there sell cheaper for half an hour, and the noticeboard is asking for ${this.itemName(tree.product)}.`);
  }

  /** A ward alert called at once: raiders of whatever creature lives nearest the town. */
  callAlert(name: string) {
    const s = this.engine.world.data.settlements.find((q) => q.name === name);
    const t = this.town(name), now = this.now();
    if (!s || t.alertUntil > now) return;
    const far = (m: Monster) => (m.sx - s.x) ** 2 + (m.sy - s.y) ** 2;
    const wild = [...this.gp.combat.monsters.values()].filter((m) => !m.dead && !m.def.quest && !m.def.slam && !/^(elder|patrol|mutant|champion|event)_/.test(m.def.key) && !this.engine.world.settlementAt(m.sx, m.sy)).sort((a, b) => far(a) - far(b));
    const nearest = wild[0];
    if (!nearest) return;
    this.raid(wild.filter((m) => m.def.key === nearest.def.key).slice(0, PATROL.count).map((m) => ({ at: now, kind: m.def.key, x: m.sx, y: m.sy })));
    t.alertUntil = now + RUSH.alertFor;
    t.alertRest = t.alertUntil + RUSH.rest;
    this.shout(`Ward alert at ${name}: armoured raiders are loose, and Warden contracts finished in that country pay a quarter more marks for twenty minutes.`);
  }

  /** Something was killed out in a town's country. Enough of it puts the watch on alert. */
  killed(p: PlayerState, m: Monster) {
    if (this.engine.world.settlementAt(p.x, p.y)) return;
    const name = this.townAt(p.x, p.y);
    if (!name) return;
    const t = this.town(name), now = this.now();
    if (now < t.alertRest || t.alertUntil > now) return;
    t.kills = t.kills.filter((k) => now - k.at < RUSH.window);
    t.kills.push({ at: now, kind: m.def.key.replace(/^(elder|patrol|mutant|champion|event)_/, ''), x: m.x, y: m.y });
    if (t.kills.length < RUSH.kills) return;
    const raiders = t.kills;
    t.kills = [];
    this.raid(raiders);
    t.alertUntil = now + RUSH.alertFor;
    t.alertRest = t.alertUntil + RUSH.rest;
    this.shout(`Ward alert at ${name}: armoured raiders are loose, and Warden contracts finished in that country pay a quarter more marks for twenty minutes.`);
  }

  /** Armoured ones of the kind most hunted there come looking, where they were hunted. */
  private raid(kills: Town['kills']) {
    const count = new Map<string, number>();
    for (const k of kills) count.set(k.kind, (count.get(k.kind) ?? 0) + 1);
    const base = [...count].sort((a, b) => b[1] - a[1]).map(([key]) => this.game.npcs.find((n) => n.key === key)).find((n) => n && !n.quest && !n.slam);
    if (!base) return;
    const spots = kills.filter((k) => k.kind === base.key).reverse();
    let out = 0;
    for (const s of spots) {
      if (out >= PATROL.count) break;
      const placed = this.gp.combat.place({
        ...base, key: `patrol_${base.key}`, name: `Armoured ${base.name.toLowerCase()}`, combatLevel: Math.ceil(base.combatLevel * 1.25),
        hitpoints: base.hitpoints * PATROL.hitpoints, attack: Math.round(base.attack * 1.2), defence: Math.round(base.defence * 1.3), maxHit: base.maxHit + 2,
        drops: base.drops.map((e) => (e.item === 'coins' ? { ...e, min: e.min * 3, max: e.max * 3 } : e)),
      }, s.x, s.y, Math.round(RUSH.alertFor / TICK_MS));
      if (placed) out++;
    }
  }

  /** Someone did their share against one of the raiders: the town pays them for it. */
  helped(p: PlayerState, d: PlayerData, m: Monster) {
    const town = this.townAt(m.x, m.y), coins = m.def.combatLevel * PATROL.thanks;
    this.gp.bg(p, this.gp.trade_(p, d, (c) => L.addToInventory(this.game, c, 'coins', coins), () => this.gp.say(p, `${town ?? 'The watch'} thanks you: ${coins.toLocaleString('en-GB')} coins for your part against the raiders.`, 'good')));
  }

  /** Extra marks for a contract finished in a country on alert. */
  marksFactor(p: PlayerState) {
    const name = this.townAt(p.x, p.y);
    return name && this.onAlert(name) ? RUSH.marks : 1;
  }

  private shout(text: string) {
    for (const p of this.engine.players.values()) this.gp.say(p, text, 'good');
  }
  private itemName(key: string) {
    return (this.game.itemMap.get(key)?.name ?? key).toLowerCase();
  }
  private orderPay(item: string) {
    return Math.max(1, this.game.itemMap.get(item)?.value ?? 1) * RUSH.order;
  }

  /** A shop's price in a town with a rush on: a tenth off, never so low that it could be sold straight back. */
  price(town: string | null, item: string, price: number, buyRate: number) {
    if (!town || !this.rushIn(town)) return price;
    const floor = Math.floor((this.game.itemMap.get(item)?.value ?? 0) * buyRate) + 1;
    return Math.min(price, Math.max(floor, Math.floor(price * RUSH.discount)));
  }

  private notices(p: PlayerState, d: PlayerData) {
    const here = this.engine.world.settlementAt(p.x, p.y)?.name ?? null, now = this.now();
    const towns: Extract<ServerPacket, { t: 'notices' }>['towns'] = [];
    for (const [name, t] of this.towns) {
      const rush = t.rush && t.rush.until > now ? t.rush : null;
      if (!rush && t.alertUntil <= now) continue;
      towns.push({ name, ...(rush ? { rush: rush.name, rushMs: rush.until - now } : {}), ...(t.alertUntil > now ? { alertMs: t.alertUntil - now } : {}) });
    }
    const rush = here ? this.rushIn(here) : null;
    p.send({ t: 'notices', here, towns, ...(rush ? { order: { item: rush.item, qty: RUSH.order, coins: this.orderPay(rush.item), done: rush.delivered.has(d.characterId), have: L.countOf(d.inv, rush.item) } } : {}) });
  }

  private deliver(p: PlayerState, d: PlayerData) {
    const here = this.engine.world.settlementAt(p.x, p.y)?.name;
    const rush = here ? this.rushIn(here) : null;
    if (!rush) return this.gp.say(p, 'No order is posted here.', 'bad');
    if (rush.delivered.has(d.characterId)) return this.gp.say(p, 'You have filled this order already.', 'bad');
    if (L.countOf(d.inv, rush.item) < RUSH.order) return this.gp.say(p, `The order is for ${RUSH.order} ${this.itemName(rush.item)}, carried with you.`, 'bad');
    const coins = this.orderPay(rush.item), who = d.characterId;
    rush.delivered.add(who);
    this.gp.bg(p, this.gp.trade_(p, d, (c) => {
      L.removeFromInventory(c, rush.item, RUSH.order);
      L.addToInventory(this.game, c, 'coins', coins);
    }, () => this.gp.say(p, `The order is filled: ${coins.toLocaleString('en-GB')} coins for ${RUSH.order} ${this.itemName(rush.item)}.`, 'good'), () => rush.delivered.delete(who)));
    return this.notices(p, d);
  }

  /* ----- the dark and the weather ----- */

  /** Whether they carry a light: worn, or one that walks beside them. */
  hasLight(p: PlayerState, d: PlayerData) {
    return d.inv.equipment.some((s) => s && LIGHTS.has(s.item)) || !!this.gp.beasts?.lights(p.id);
  }
  private readied(p: PlayerState, d: PlayerData, kind: Exposure) {
    const worn = d.inv.equipment.map((s) => s?.item).filter((k) => k !== undefined);
    if (kind === 'dark') return worn.some((k) => LIGHTS.has(k)) || !!this.gp.beasts?.lights(p.id);
    return d.boosts.size > 0 || !!this.gp.magic?.coatedNow(p.id) || worn.some((k) => WARM_GEAR.has(k)) || this.gp.byFire(p);
  }
  private exposureOf(p: PlayerState, d: PlayerData) {
    const kind = exposureAt(this.engine.world.data, p.x, p.y);
    if (!kind || this.gp.combatLevelOf(d) < EXPOSURE_COMBAT) return null;
    return { kind, shielded: this.readied(p, d, kind) };
  }
  /** What their aim against creatures is multiplied by. */
  aim(id: number) {
    const e = this.exposed.get(id);
    return e && !e.shielded ? EXPOSURE.aim : 1;
  }
  /** How many tiles further a creature notices someone stumbling about in the dark without a light. */
  noticed(id: number) {
    const e = this.exposed.get(id);
    return e?.kind === 'dark' && !e.shielded ? EXPOSURE.notice : 0;
  }
  /** What running costs them beyond the usual. */
  gait(id: number) {
    const e = this.exposed.get(id);
    return e && e.kind !== 'dark' && !e.shielded ? EXPOSURE.gait : 1;
  }

  private look(p: PlayerState, d: PlayerData) {
    const e = this.exposureOf(p, d);
    if (e) this.exposed.set(p.id, e);
    else this.exposed.delete(p.id);
    p.strain = this.gait(p.id);
    const state = e ? `${e.kind}:${e.shielded}` : '';
    if (state === (this.told.get(p.id) ?? '')) return;
    this.told.set(p.id, state);
    p.send({ t: 'exposure', kind: e?.kind ?? null, shielded: e?.shielded ?? false });
  }

  /* ----- wagons and ferries ----- */

  fare(from: string, to: string) {
    const a = this.settlement(from), b = this.settlement(to);
    return 10 + Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 25);
  }
  private settlement(name: string) {
    return this.engine.world.data.settlements.find((s) => s.name === name)!;
  }
  /** Where a stop sets you down: open ground beside it, at the landward end of a jetty. */
  private landing(kind: string, home: string) {
    const stop = this.stops.get(`${kind}:${home}`), w = this.engine.world;
    if (!stop) return null;
    const reach = kind === 'ferry' ? 4 : 1;
    for (let r = reach; r <= reach + 2; r++) for (const [dx, dy] of DIRS) {
      const x = stop.x + dx * r, y = stop.y + dy * r;
      if (w.passable(x, y) && w.data.reach[y * w.W + x]) return { x, y };
    }
    return null;
  }
  /** Why they may not be carried there, or null. A sentry's border holds on the road and the water alike. */
  private refusal(p: PlayerState, d: PlayerData, ride: { kind: TransitKind; to: string }) {
    const at = this.landing(ride.kind, ride.to);
    if (!at) return 'Nothing is going there.';
    if (!this.gp.mayGoTo(p, d, at.x, at.y)) return `The sentries at ${ride.to} would turn you back: ${this.gp.standingNeeded(d)}, or a quest that leads there.`;
    return null;
  }

  private openStop(p: PlayerState, d: PlayerData, tile: number, o: WorldObject) {
    const kind = o.k as TransitKind, home = o.home!, booked = this.rides.get(p.id);
    p.send({
      t: 'stop', tile, kind, home, line: lineNames(TRANSIT.filter((l) => l.kind === kind && l.stops.includes(home)).map((l) => l.name)), leavesMs: untilDeparture(kind, this.now()),
      dests: stopsFrom(kind, home).map((to) => ({ to, fare: this.fare(home, to), why: this.refusal(p, d, { kind, to }) })),
      ...(booked ? { booked: booked.to } : {}),
    });
  }

  interact(p: PlayerState, d: PlayerData, tile: number, o: WorldObject): boolean {
    if (o.t !== 'transit') return false;
    d.action = null;
    const w = this.engine.world, x = tile % w.W, y = Math.floor(tile / w.W);
    if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 1) this.openStop(p, d, tile, o);
    else if (!this.gp.walkNextTo(p, tile)) this.gp.say(p, "You can't reach that.", 'bad');
    else this.walking.set(p.id, tile);
    return true;
  }

  private stopBeside(p: PlayerState) {
    for (const s of this.stops.values()) if (Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y)) <= 1) return this.engine.world.data.obj[s.tile]!;
    return null;
  }

  private ride(p: PlayerState, d: PlayerData, to: string | undefined) {
    if (to === undefined) {
      if (this.rides.delete(p.id)) p.send({ t: 'ride', to: null });
      return;
    }
    const stop = this.stopBeside(p);
    if (!stop) return this.gp.say(p, 'You need to be at the stop.', 'bad');
    const kind = stop.k as TransitKind, home = stop.home!;
    if (!stopsFrom(kind, home).includes(to)) return this.gp.say(p, 'Nothing is going there from here.', 'bad');
    const why = this.refusal(p, d, { kind, to });
    if (why) return this.gp.say(p, why, 'bad');
    const fare = this.fare(home, to);
    if (L.countOf(d.inv, 'coins') < fare) return this.gp.say(p, `The fare is ${fare} coins, carried with you.`, 'bad');
    const wait = untilDeparture(kind, this.now());
    this.rides.set(p.id, { kind, from: this.stops.get(`${kind}:${home}`)!.tile, to, at: this.now() + wait, fare });
    p.send({ t: 'ride', to, kind, leavesMs: wait, fare });
    this.gp.say(p, `You take a seat for ${to}. ${kind === 'ferry' ? 'The ferry sails' : 'The wagon rolls'} in ${Math.ceil(wait / 1000)} seconds: stay close.`, 'good');
  }

  private depart(id: number, r: Ride) {
    const p = this.engine.players.get(id), d = this.gp.data.get(id);
    if (!p || !d) return;
    const w = this.engine.world, sx = r.from % w.W, sy = Math.floor(r.from / w.W);
    const gone = (why: string) => { p.send({ t: 'ride', to: null }); this.gp.say(p, why, 'bad'); };
    if (Math.max(Math.abs(p.x - sx), Math.abs(p.y - sy)) > 4) return gone(`The ${r.kind} left for ${r.to} without you. Nothing was paid.`);
    if (this.gp.busyFighting(p, d)) return gone(`You can't slip away while someone is attacking you. The ${r.kind} goes without you.`);
    const why = this.refusal(p, d, r);
    if (why) return gone(why);
    const at = this.landing(r.kind, r.to)!;
    this.gp.bg(p, this.gp.trade_(p, d, (c) => L.removeFromInventory(c, 'coins', r.fare), () => {
      if (!this.engine.players.has(id)) return;
      this.gp.combat.stop(id);
      this.gp.onMove(id);
      this.engine.teleport(id, at.x, at.y);
      p.send({ t: 'ride', to: null, arrived: r.to });
      this.gp.say(p, `${r.kind === 'ferry' ? 'The hull grinds against the jetty' : 'The wagon pulls up'}: ${r.to}.`, 'good');
    }));
  }

  handle(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'living' }>) {
    if (pk.a === 'board') return this.notices(p, d);
    if (pk.a === 'deliver') return this.deliver(p, d);
    return this.ride(p, d, pk.to);
  }

  tick() {
    for (const [id, tile] of this.walking) {
      const p = this.engine.players.get(id), d = this.gp.data.get(id);
      if (!p || !d) { this.walking.delete(id); continue; }
      if (p.path.length) continue;
      this.walking.delete(id);
      const w = this.engine.world, o = w.data.obj[tile];
      if (o && Math.max(Math.abs(p.x - (tile % w.W)), Math.abs(p.y - Math.floor(tile / w.W))) <= 1) this.openStop(p, d, tile, o);
    }
    const now = this.now();
    for (const [id, r] of this.rides) if (now >= r.at) {
      this.rides.delete(id);
      this.depart(id, r);
    }
    if (this.engine.tick % EVERY) return;
    for (const p of this.engine.players.values()) {
      const d = this.gp.data.get(p.id);
      if (d && !d.leaving) this.look(p, d);
    }
  }
}
