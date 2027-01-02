// Bastion defence: a company of up to four and their warbands hold the Wyrdstone Core against what comes down two
// or three lanes. The server decides all of it. Castellan Brannoc lets players in, each company to its own yard.
//
// Like every minigame the defenders are taken out of the ordinary game altogether while they are there
// (minigame/safekeeping.ts), so nothing of theirs is loaded and nothing of theirs can be lost. They fight with
// lent arms and lent beasts, which live here and go when the defence does. What is paid is paid once they are home.
import type { GameData } from '@hollowmere/game-data';
import {
  BASTION_COMMAND, BASTION_CORE_HP, BASTION_EACH, BASTION_GIFT_MAX, BASTION_GIFTS, BASTION_GUARD_HP, BASTION_HEROIC_MAX_S, BASTION_HP, BASTION_LULL_S,
  BASTION_MAX_PLAYERS, BASTION_MAX_S, BASTION_NPC, BASTION_PAY, BASTION_SEAT_S, BASTION_PREP_S, BASTION_REACH, BASTION_SQUAD, BASTION_START, BASTION_YARDS, BUILDABLES,
  TICK_MS, WARBAND, WARBAND_STANCES, WARBAND_UNITS, bastionReward, warbandSquad, type BastionGift, type BastionHow, type BuildableKind, type ClientPacket,
  type Materials, type ServerPacket,
} from '@hollowmere/shared';
import { planBastion, type BastionPlan } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { CrucibleStore } from '../crucible/store.js';
import type { Minigame } from '../minigame/registry.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import { Warband, far, type Battlefield, type Point, type Unit } from '../warband/warband.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const SWORD = { min: 7, max: 13, speed: 3 };
const DOWN = ticks(6);
/** Kept looking at how it ended before anyone is taken home. */
const AFTER = ticks(4);
const COUNTDOWN = ticks(10);
/** A vanguard this near draws what would have gone elsewhere. */
const TAUNT = 3;
/** How far from the Castellan someone may drift and still be of the company. */
const CAMP_REACH = 10;
/** Monster numbers start well clear of the realm's own creatures and the other minigames'. */
const MOB_BASE = 1_007_000_000;

export type FoeKind = 'mudling' | 'cave_grub' | 'crypt_shambler' | 'shadow_stalker' | 'duskbear';
/** What each does here. Its health and its look are the game's own. */
export const FOES: Record<FoeKind, { hit: number; speed: number; step: number }> = {
  mudling: { hit: 4, speed: 5, step: 2 },
  cave_grub: { hit: 7, speed: 6, step: 3 },
  crypt_shambler: { hit: 8, speed: 5, step: 2 },
  shadow_stalker: { hit: 11, speed: 4, step: 1 },
  duskbear: { hit: 16, speed: 6, step: 3 },
};
type Wave = readonly (readonly [FoeKind, number])[];
/** What one defender faces; each one more brings three fifths as many again. */
export const WAVES: readonly Wave[] = [
  [['mudling', 4], ['cave_grub', 2]],
  [['crypt_shambler', 5], ['mudling', 3], ['shadow_stalker', 1]],
  [['cave_grub', 5], ['crypt_shambler', 3]],
  [['crypt_shambler', 5], ['shadow_stalker', 2], ['mudling', 4]],
  [['shadow_stalker', 3], ['crypt_shambler', 4]],
];
export const HEROIC_WAVES: readonly Wave[] = [
  ...WAVES,
  [['mudling', 8], ['shadow_stalker', 2]],
  [['cave_grub', 6], ['crypt_shambler', 4]],
  [['shadow_stalker', 5], ['mudling', 4]],
  [['crypt_shambler', 7], ['cave_grub', 4]],
  [['shadow_stalker', 5], ['crypt_shambler', 5]],
];
/** The Siegebreaker walks with the last wave, and halfway through a heroic defence. */
const BOSS_HP = 220;
/** Ticks after they are seen again before they are taken back to their place. */
const SETTLE = 3;
const TOWERS: readonly BuildableKind[] = ['fire', 'frost', 'storm', 'brazier', 'post'];

export interface Mob extends Point { id: number; kind: FoeKind; hp: number; max: number; wait: number; stride: number; on: number; crowded: number; slow: number; boss: boolean }
export interface Guard extends Point { id: number; hp: number; wait: number; pad: number }
interface Wall { hp: number; max: number; iron: boolean }
interface Pad { kind: BuildableKind; wait: number }

export interface Defender {
  p: PlayerState;
  id: number;
  away: Away;
  squad: Warband;
  hp: number; riseAt: number | null; wait: number; target: number | null;
  kills: number;
  /** Their Companion level was high enough for the trial when they came in. */
  veteran: boolean;
  /** Paid holds they had already had today as they came in: their counters are away while they are. */
  paid: number;
  seen: Map<number, string>;
  sent: string; squadSent: string; matesSent: Map<number, string>;
  blows: [number, number][];
}

export interface Defence {
  /** Whose yard it is, its ground, and the tick by which it must be over. */
  yard: number; plan: BastionPlan; until: number; heroic: boolean;
  defenders: Map<number, Defender>;
  /** How many set out: what comes is reckoned on it. */
  total: number;
  /** One store for the whole company. */
  mats: Materials;
  /** North, west, east. */
  walls: Wall[];
  pads: (Pad | null)[];
  guards: Guard[];
  /** Gate square -> which gate. */
  gates: Map<number, number>;
  core: number;
  mobs: Map<number, Mob>;
  coming: { kind: FoeKind; lane: number; boss?: boolean }[]; spawnAt: number;
  /** The wave under way, or the last one seen off; 0 before the first. */
  wave: number; fighting: boolean; nextAt: number;
  /** Waves called early with the war horn. */
  early: number;
  /** Wreckage already picked over since the last wave. */
  searched: Set<number>;
  over: { how: BastionHow; at: number } | null;
  /** Since when nobody has been in it: it stands still until one of them is back. */
  idleFrom: number;
  /** The Siegebreaker fell. */
  slain: boolean;
  hits: [0 | 1, number, number, number][];
  swings: [0 | 1, number, 0 | 1, number][];
  zaps: [number, number][];
}

type Order = Extract<ClientPacket, { t: 'bst' }>;

/** A place kept for someone whose signal dropped: until when, and how long they have been back. */
interface Seat { d: Defence; f: Defender; until: number; back: number }

export class Bastion implements Minigame {
  readonly name = 'Bastion';
  private readonly keeping: SafeKeeping;
  /** Each defender's defence, which the rest of their company share. */
  readonly defences = new Map<number, Defence>();
  /** Players on their way over or back: they belong to their yard until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  /** Who has each yard, from the moment it is asked for until the last of them is home. */
  private readonly holders = new Map<number, Set<number>>();
  private readonly company = new Map<number, PlayerState>();
  private countdownAt: number | null = null;
  private heroic = false;
  private readonly seats = new Map<number, Seat>();
  /** Carried to the Castellan and not yet built with. */
  private readonly gifts = new Map<number, Partial<Materials>>();
  private nextMob = MOB_BASE;
  /** Passed the trial, to be written down once they are home. */
  private readonly trial = new Set<number>();
  private readonly camping: { x: number; y: number };

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, store: CrucibleStore,
    private readonly rand: () => number = Math.random, private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.keeping = new SafeKeeping(engine, gp, store);
    const W = engine.world.W;
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === BASTION_NPC.key);
    this.camping = { x: i % W, y: Math.floor(i / W) };
  }

  /** The only or first defence under way (tests). */
  get defence(): Defence | null {
    return this.defences.values().next().value ?? null;
  }

  private tile(at: Point) {
    return at.y * this.engine.world.W + at.x;
  }
  private yardOf(id: number) {
    for (const [yard, who] of this.holders) if (who.has(id)) return yard;
    return undefined;
  }
  holds(id: number) {
    return this.yardOf(id) !== undefined || this.moving.has(id);
  }
  private free(id: number) {
    const yard = this.yardOf(id);
    if (yard === undefined) return;
    const who = this.holders.get(yard)!;
    who.delete(id);
    if (!who.size) this.holders.delete(yard);
  }

  /* ----- at the Castellan ----- */

  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== BASTION_NPC.key) return false;
    this.camp(p, d, true);
    return true;
  }
  private camp(p: PlayerState, d: PlayerData, open = false) {
    if (!this.gp.npcBeside(p, BASTION_NPC.key, BASTION_NPC.hub) && !this.company.has(p.id)) return;
    p.send({
      t: 'bstcamp', ...(open ? { open } : {}), free: BASTION_YARDS - this.holders.size, yards: BASTION_YARDS,
      joined: this.company.has(p.id), company: [...this.company.values()].map((q) => q.name), heroic: this.heroic,
      countdown: this.countdownAt === null ? 0 : Math.ceil(((this.countdownAt - this.engine.tick) * TICK_MS) / 1000),
      paid: d.counters.get(this.dayKey()) ?? 0,
    });
  }
  private tellCompany() {
    for (const p of this.company.values()) {
      const d = this.gp.data.get(p.id);
      if (d) this.camp(p, d);
    }
  }
  private drop(id: number) {
    if (!this.company.delete(id)) return;
    if (!this.company.size) (this.countdownAt = null), (this.heroic = false);
    this.tellCompany();
  }

  /** A packet from the ordinary world: the Castellan's panel. */
  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'bst') return false;
    this.atGate(p, d, pk);
    return true;
  }
  private atGate(p: PlayerState, d: PlayerData, pk: Order) {
    if (pk.a === 'open') return this.camp(p, d);
    if (pk.a === 'leave') return (this.drop(p.id), this.camp(p, d));
    if (!this.gp.npcBeside(p, BASTION_NPC.key, BASTION_NPC.hub)) return;
    if (pk.a === 'give') return this.gp.bg(p, this.give(p, d, pk.what as BastionGift));
    if (pk.a === 'mode') {
      // whoever is in the company has a say; someone outside it changes nothing of theirs
      if (this.company.size && !this.company.has(p.id)) return;
      this.heroic = !this.heroic;
      return (this.tellCompany(), this.camp(p, d));
    }
    if (pk.a === 'enter') return (this.drop(p.id), this.begin([p]));
    if (pk.a === 'join') {
      if (!this.company.has(p.id)) {
        if (this.company.size >= BASTION_MAX_PLAYERS) return this.gp.say(p, 'The company is full. Wait for them to set out.', 'bad');
        for (const q of this.company.values()) this.gp.say(q, `${p.name} joins your company.`, 'good');
        this.company.set(p.id, p);
      }
      return this.tellCompany();
    }
    if (pk.a === 'begin' && this.company.has(p.id) && this.countdownAt === null) {
      this.countdownAt = this.engine.tick + COUNTDOWN;
      for (const q of this.company.values()) this.gp.say(q, 'Brannoc takes up the keys. You set out in 10 seconds.', 'level');
      this.tellCompany();
    }
  }

  private async give(p: PlayerState, d: PlayerData, key: BastionGift) {
    const g = BASTION_GIFTS[key];
    if (!g) return;
    await this.gp.queue(p, d, async () => {
      const held: Partial<Materials> = this.gifts.get(p.id) ?? {};
      const [mat, n] = Object.entries(g.gives)[0] as [keyof Materials, number];
      if ((held[mat] ?? 0) + n > BASTION_GIFT_MAX) return this.gp.say(p, 'The Castellan has taken all of that he can carry for you.', 'bad');
      try {
        await this.gp.pay(p, d, (c) => L.removeFromInventory(c, g.item, g.qty));
      } catch (err) {
        if (err instanceof L.ItemError) return this.gp.say(p, err.message, 'bad');
        throw err;
      }
      this.gifts.set(p.id, { ...held, [mat]: (held[mat] ?? 0) + n });
      this.gp.say(p, `Brannoc stacks it for your next defence: ${g.note}.`, 'good');
    });
  }

  command(p: PlayerState, role: string, text: string): boolean {
    const [cmd, a] = text.trim().toLowerCase().split(/\s+/);
    if (cmd !== BASTION_COMMAND) return false;
    if (a === 'leave') {
      const f = this.defences.get(p.id)?.defenders.get(p.id);
      if (f) this.leave(this.defences.get(p.id)!, f, 'quit');
      else this.gp.say(p, 'You are not in the Bastion.');
    } else if (role === 'admin') this.begin([p]);
    else this.gp.say(p, `Speak to ${BASTION_NPC.name}, just outside Hollowmere, to defend the Bastion.`);
    return true;
  }

  /* ----- going in ----- */

  private begin(who: PlayerState[]) {
    const going = who.filter((p) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && !this.gp.minigames.of(p.id));
    for (const p of going.filter((q) => this.gp.underAttack(q.id) || this.gp.pvp.inCombat(q.id))) this.gp.say(p, 'Not while you are fighting.', 'bad');
    const ready = going.filter((q) => !this.gp.underAttack(q.id) && !this.gp.pvp.inCombat(q.id));
    if (!ready.length) return;
    const yard = Array.from({ length: BASTION_YARDS }, (_, i) => i).find((i) => !this.holders.has(i));
    if (yard === undefined) {
      for (const p of ready) this.gp.say(p, 'Every yard is held just now. Wait a little and ask again.', 'bad');
      return;
    }
    const plan = planBastion(yard), n = ready.length;
    const heroic = this.heroic;
    if (!this.company.size) this.heroic = false;
    const mats: Materials = { timber: BASTION_START.timber + BASTION_EACH.timber * (n - 1), iron: BASTION_START.iron + BASTION_EACH.iron * (n - 1), ash: BASTION_START.ash + BASTION_EACH.ash * (n - 1) };
    for (const p of ready) {
      const g = this.gifts.get(p.id);
      this.gifts.delete(p.id);
      mats.timber += g?.timber ?? 0;
      mats.iron += g?.iron ?? 0;
    }
    const d: Defence = {
      yard, plan, until: this.engine.tick + ticks(heroic ? BASTION_HEROIC_MAX_S : BASTION_MAX_S), heroic, defenders: new Map(), total: n, mats,
      walls: plan.gates.map(() => ({ hp: 0, max: 0, iron: false })), pads: plan.pads.map(() => null), guards: [],
      gates: new Map(plan.gates.flatMap((g, i) => g.map((at) => [this.tile(at), i] as const))), core: BASTION_CORE_HP,
      mobs: new Map(), coming: [], spawnAt: 0, wave: 0, fighting: false, nextAt: this.engine.tick + ticks(BASTION_PREP_S), early: 0, searched: new Set(),
      over: null, idleFrom: 0, slain: false, hits: [], swings: [], zaps: [],
    };
    this.holders.set(yard, new Set(ready.map((p) => p.id)));
    ready.forEach((p, i) => {
      // any warband out in the world goes home before the lent one arrives
      this.gp.warbands.dismiss(p.id);
      this.transit(p.id, () => this.cross(d, p, { x: plan.start.x + [0, -1, 1, 0][i]!, y: plan.start.y + [0, 0, 0, 1][i]! }));
    });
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

  private async cross(d: Defence, p: PlayerState, at: Point) {
    let away: Away | null = null;
    const paid = this.gp.data.get(p.id)?.counters.get(this.dayKey()) ?? 0;
    try {
      away = await this.keeping.takeAway(p);
    } finally {
      // nothing was written down, or they have gone: nobody is taken anywhere
      if (!away) {
        this.free(p.id);
        d.total--;
        this.gp.say(p, 'Your things could not be written down, so you stay where you are. Try again.', 'bad');
      }
    }
    if (!away || this.engine.players.get(p.id) !== p) return;
    this.engine.teleport(p.id, at.x, at.y);
    const f: Defender = {
      p, id: p.id, away, squad: null as unknown as Warband, hp: BASTION_HP, riseAt: null, wait: 0, target: null, kills: 0, veteran: false, paid,
      seen: new Map(), sent: '', squadSent: '', matesSent: new Map(), blows: [],
    };
    // three are lent to anyone; a warband that has grown past three brings all its places
    const own = this.gp.data.get(p.id);
    const s = own ? this.gp.warbands.standing(p, own) : { picked: [], level: 1, cap: 1 };
    f.veteran = s.level >= WARBAND.trialLevel;
    f.squad = new Warband(warbandSquad(s.picked, s.level, Math.max(BASTION_SQUAD.length, s.cap)), at, this.field(d, f), this.rand);
    d.defenders.set(p.id, f);
    this.defences.set(p.id, d);
    this.dress(p);
    this.gp.say(p, 'You stand in the Bastion with lent arms and beasts. Your own things are held safe until you return.', 'level');
    this.gp.say(p, 'Walk to a gate to wall it, or to a marked square to raise a tower, a brazier or a post. Then hold the Core.', 'game');
  }

  /** The yard as one defender's warband sees it. */
  private field(d: Defence, f: Defender): Battlefield {
    const world = this.engine.world, W = world.W, engine = this.engine;
    const foe = (m: Mob) => ({ id: m.id, x: m.x, y: m.y, hp: m.hp, onUs: m.on === f.id });
    return {
      get tick() { return engine.tick; },
      open: (x, y) => world.passable(x, y),
      path: (from, to) => (world.pathTo(from.x, from.y, to.x, to.y, 1500) ?? []).map((i) => ({ x: i % W, y: Math.floor(i / W) })),
      foes: () => [...d.mobs.values()].map(foe),
      foe: (id) => { const m = d.mobs.get(id); return m && foe(m); },
      strike: (u, target, damage) => {
        const m = d.mobs.get(target.id);
        if (!m) return;
        f.blows.push([u.id, m.id]);
        this.wound(d, m, damage, f);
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
    const f = this.defences.get(id)?.defenders.get(id);
    if (f) f.target = null;
  }

  /** A packet from a defender. Everything else they send is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const d = this.defences.get(p.id), f = d?.defenders.get(p.id);
    if (!d || !f) return;
    if (pk.t === 'bst' && pk.a === 'leave') return this.leave(d, f, 'quit');
    if (d.over || f.riseAt !== null) return;
    if (pk.t === 'attack') {
      if (!d.mobs.has(pk.npcId)) return;
      f.target = pk.npcId;
      p.path = [];
      return;
    }
    if (pk.t === 'wb') return this.order(d, f, pk);
    if (pk.t !== 'bst') return;
    if (pk.a === 'horn') {
      if (d.fighting) return;
      d.early++;
      d.nextAt = this.engine.tick;
      return this.all(d, `${p.name} sounds the war horn. The next wave comes now: +${Math.round(d.early * BASTION_PAY.early * 100)}% to what this defence pays.`, 'level');
    }
    if (pk.a === 'build') return this.build(d, f, (pk.what ?? 'barricade') as BuildableKind | 'repair');
    if (pk.a === 'scavenge') return this.scavenge(d, f);
  }

  private all(d: Defence, text: string, kind: 'game' | 'good' | 'bad' | 'level') {
    for (const f of d.defenders.values()) this.gp.say(f.p, text, kind);
  }

  private order(d: Defence, f: Defender, pk: Extract<ClientPacket, { t: 'wb' }>) {
    const squad = f.squad, p = f.p;
    if (pk.a === 'hold') return squad.hold(), this.gp.say(p, 'Your warband holds its ground.');
    if (pk.a === 'follow') return squad.follow(), this.gp.say(p, 'Your warband comes to heel.');
    if (pk.a === 'scatter') return squad.scatter(), this.gp.say(p, 'Your warband scatters.');
    if (pk.a === 'flank') return void this.gp.say(p, squad.flank() ? 'Your warband works round behind.' : 'They are not on anything to get behind.');
    if (pk.a === 'allin') return void this.gp.say(p, squad.allIn() ? 'All in!' : 'Your warband is still spent.');
    if (pk.a === 'stance') {
      const next = WARBAND_STANCES[(WARBAND_STANCES.indexOf(squad.stance) + 1) % WARBAND_STANCES.length]!;
      squad.setStance(next);
      return this.gp.say(p, `Your warband is now ${next.toLowerCase()}.`);
    }
    if (pk.a !== 'attack') return;
    // the foe named, or else the one you are fighting, or else the nearest
    const near = () => [...d.mobs.values()].sort((a, b) => far(a, p) - far(b, p) || a.id - b.id)[0]?.id;
    const id = (pk.n !== undefined && d.mobs.has(pk.n) ? pk.n : null) ?? f.target ?? near();
    if (id === undefined || !squad.attack(id)) this.gp.say(p, d.fighting ? 'There is nothing to set them on.' : 'Nothing has come down the lane yet.', 'bad');
  }

  /* ----- building ----- */

  /** The nearest gate, pad or heap of wreckage within reach of a square. */
  private spot(d: Defence, at: Point, reach = BASTION_REACH): { what: 'gate' | 'pad' | 'heap'; i: number } | null {
    const all = [
      ...d.plan.gates.map((g, i) => ({ what: 'gate' as const, i, far: Math.min(...g.map((t) => far(t, at))) })),
      ...d.plan.pads.map((t, i) => ({ what: 'pad' as const, i, far: far(t, at) })),
      ...d.plan.scavenge.map((t, i) => ({ what: 'heap' as const, i, far: far(t, at) })).filter((h) => !d.fighting && !d.searched.has(h.i)),
    ];
    return all.filter((s) => s.far <= reach).sort((a, b) => a.far - b.far)[0] ?? null;
  }

  private short(d: Defence, what: BuildableKind | 'repair', wall?: Wall): Partial<Materials> {
    if (what === 'repair') return wall!.iron ? { iron: 1 } : { timber: 2 };
    const b = BUILDABLES[what];
    return { timber: b.timber, iron: b.iron ?? 0, ash: b.ash ?? 0 };
  }
  private affords(d: Defence, cost: Partial<Materials>) {
    return (Object.entries(cost) as [keyof Materials, number][]).every(([k, n]) => d.mats[k] >= n);
  }
  private spend(d: Defence, cost: Partial<Materials>) {
    for (const [k, n] of Object.entries(cost) as [keyof Materials, number][]) d.mats[k] -= n;
  }
  private price(cost: Partial<Materials>) {
    return Object.entries(cost).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ');
  }

  /** What can be done from where this defender stands: [what, name, note, 1 = can]. */
  private offers(d: Defence, f: Defender): [string, string, string, number][] {
    const s = this.spot(d, f.p);
    if (!s || d.over || f.riseAt !== null) return [];
    const offer = (what: BuildableKind | 'repair', name: string, wall?: Wall): [string, string, string, number] => {
      const cost = this.short(d, what, wall);
      return [what, name, this.price(cost), this.affords(d, cost) ? 1 : 0];
    };
    if (s.what === 'heap') return [['scavenge', 'Search', 'wreckage', 1]];
    if (s.what === 'pad') {
      const pad = d.pads[s.i]!;
      if (pad && !(pad.kind === 'post' && !d.guards.some((g) => g.pad === s.i))) return [];
      return TOWERS.map((k) => offer(k, BUILDABLES[k].name));
    }
    const wall = d.walls[s.i]!;
    if (!wall.hp) return [offer('barricade', BUILDABLES.barricade.name)];
    return [...(wall.iron ? [] : [offer('ironwall', BUILDABLES.ironwall.name)]), ...(wall.hp < wall.max ? [offer('repair', 'Mend the wall', wall)] : [])];
  }

  private build(d: Defence, f: Defender, what: BuildableKind | 'repair') {
    const def = what === 'repair' ? null : BUILDABLES[what];
    if (what !== 'repair' && !def) return;
    const gate = what === 'repair' || def!.on === 'gate';
    // a wall can be thrown up from a little way back; the rest is built where you stand
    const s = this.spot(d, f.p, what === 'barricade' ? BASTION_REACH + 4 : BASTION_REACH);
    const i = gate
      ? d.plan.gates.map((g, k) => ({ k, far: Math.min(...g.map((t) => far(t, f.p))) })).filter((g) => g.far <= (what === 'barricade' ? BASTION_REACH + 4 : BASTION_REACH)).sort((a, b) => a.far - b.far)[0]?.k
      : s?.what === 'pad' ? s.i : undefined;
    if (i === undefined) return this.gp.say(f.p, gate ? 'Go to a gate to build that.' : 'Stand by a marked square to build that.', 'bad');
    const wall = gate ? d.walls[i]! : undefined;
    if (what === 'barricade' && wall!.hp) return this.gp.say(f.p, 'The barricade is standing.');
    if (what === 'ironwall' && (!wall!.hp || wall!.iron)) return this.gp.say(f.p, wall!.iron ? 'That wall is iron already.' : 'Throw up a barricade first.', 'bad');
    if (what === 'repair' && (!wall!.hp || wall!.hp >= wall!.max)) return;
    if (!gate && d.pads[i] && !(d.pads[i]!.kind === 'post' && !d.guards.some((g) => g.pad === i))) return this.gp.say(f.p, 'That square is taken.');
    const cost = this.short(d, what, wall);
    if (!this.affords(d, cost)) return this.gp.say(f.p, `That takes ${this.price(cost)}.`, 'bad');
    this.spend(d, cost);
    if (what === 'repair') wall!.hp = wall!.max;
    else if (gate) Object.assign(wall!, { hp: def!.hp!, max: def!.hp!, iron: what === 'ironwall' });
    else {
      d.pads[i] = { kind: what, wait: 0 };
      this.clearOf(d, d.plan.pads[i]!);
      if (what === 'post') {
        const at = d.plan.pads[i]!;
        for (const dx of [-1, 1]) d.guards.push({ id: this.nextMob++, x: at.x + dx, y: at.y, hp: BASTION_GUARD_HP, wait: 0, pad: i });
      }
    }
    this.all(d, `${f.p.name} ${what === 'repair' ? 'mends a wall' : `raises ${def!.name === 'Iron Wall' ? 'an' : 'a'} ${def!.name}`}.`, 'good');
  }

  /** Nobody is left standing inside what has just gone up: they step to the square beside it, towards the Core. */
  private clearOf(d: Defence, at: Point) {
    const world = this.engine.world, built = d.plan.pads.filter((_, i) => d.pads[i]);
    const beside = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      .map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy! }))
      .filter((s) => world.passable(s.x, s.y) && !built.some((b) => b.x === s.x && b.y === s.y))
      .sort((a, b) => far(a, d.plan.core) - far(b, d.plan.core));
    if (!beside.length) return;
    let n = 0;
    for (const f of d.defenders.values()) {
      if (f.p.x !== at.x || f.p.y !== at.y) continue;
      const to = beside[n++ % beside.length]!;
      this.engine.teleport(f.id, to.x, to.y);
    }
  }

  private scavenge(d: Defence, f: Defender) {
    if (d.fighting) return this.gp.say(f.p, 'Not while a wave is on you.', 'bad');
    const s = this.spot(d, f.p);
    if (s?.what !== 'heap') return;
    d.searched.add(s.i);
    const timber = 1 + (this.rand() < 0.5 ? 1 : 0), other = this.rand() < 0.5 ? 'iron' : 'ash';
    d.mats.timber += timber;
    d.mats[other]++;
    this.gp.say(f.p, `You pull ${timber} timber and 1 ${other} from the wreckage.`, 'good');
  }

  /* ----- blows ----- */

  private wound(d: Defence, m: Mob, damage: number, by?: Defender) {
    if (!d.mobs.has(m.id)) return;
    const taken = Math.min(m.hp, damage);
    m.hp -= taken;
    d.hits.push([0, m.id, taken, m.hp]);
    if (m.hp > 0) return;
    d.mobs.delete(m.id);
    if (by) by.kills++;
    for (const f of d.defenders.values()) if (f.target === m.id) f.target = null;
    if (m.boss) {
      d.slain = true;
      d.mats.iron += 3;
      d.mats.ash += 3;
      return this.all(d, 'The Siegebreaker is down!', 'level');
    }
    // what they drop goes into the company's store
    const r = this.rand();
    if (r < 0.2) d.mats.timber++;
    else if (r >= 0.8) d.mats[r >= 0.9 ? 'iron' : 'ash']++;
  }

  private hurt(d: Defence, f: Defender, damage: number) {
    if (f.riseAt !== null || damage <= 0) return;
    const taken = Math.min(f.hp, Math.round(damage * f.squad.shelter(f.p)));
    f.hp -= taken;
    d.hits.push([1, f.id, taken, f.hp]);
    if (f.hp > 0) return;
    f.riseAt = this.engine.tick + DOWN;
    f.target = null;
    f.p.path = [];
    this.gp.say(f.p, 'You are beaten down. Your beasts fall back to you.', 'bad');
  }

  /* ----- what comes down the lanes ----- */

  private callWave(d: Defence) {
    const waves = d.heroic ? HEROIC_WAVES : WAVES;
    const wave = waves[d.wave]!;
    d.wave++;
    d.fighting = true;
    d.spawnAt = this.engine.tick;
    // the first wave of a plain defence comes by the north alone; three or more defenders have both flanks to watch
    const open = d.total >= 3 ? [0, 1, 2] : [0, 1 + (d.wave % 2)];
    const lanes = d.wave === 1 && !d.heroic ? [0] : open;
    const more = 1 + 0.6 * (d.total - 1);
    const kinds = wave.flatMap(([k, n]) => Array<FoeKind>(Math.round(n * more)).fill(k));
    d.coming = kinds.map((kind, i) => ({ kind, lane: lanes[i % lanes.length]! }));
    const boss = d.wave === waves.length || (d.heroic && d.wave === 5);
    if (boss) d.coming.push({ kind: 'duskbear', lane: 0, boss: true });
    const from = lanes.map((l) => ['north', 'west', 'east'][l]).join(' and ');
    this.all(d, `Wave ${d.wave} of ${waves.length} comes from the ${from}.${boss ? ' The Siegebreaker walks with it.' : ''}`, 'bad');
  }

  private spawn(d: Defence) {
    const next = d.coming[0]!;
    const lane = d.plan.lanes[next.lane]!;
    const at = lane.find((s) => this.room(d, s)) ?? lane.find((s) => ![...d.mobs.values()].some((m) => this.tile(m) === this.tile(s)));
    if (!at) return;
    d.coming.shift();
    const id = this.nextMob++, kind = next.kind;
    const base = next.boss ? BOSS_HP * (1 + 0.7 * (d.total - 1)) : this.game.npcs.find((n) => n.key === kind)!.hitpoints!;
    const hp = Math.round(base * (d.heroic ? 1.3 : 1));
    d.mobs.set(id, { id, kind, x: at.x, y: at.y, hp, max: hp, wait: 2, stride: 0, on: 0, crowded: 0, slow: 0, boss: !!next.boss });
  }

  private mobTick(d: Defence, m: Mob) {
    const s = FOES[m.kind], world = this.engine.world, W = world.W;
    if (m.wait > 0) m.wait--;
    if (m.stride > 0) m.stride--;
    if (m.slow > 0) m.slow--;
    m.on = 0;
    const packs = [...d.defenders.values()];
    const units: [Unit, Defender][] = packs.flatMap((f) => f.squad.units.filter((u) => u.hp > 0).map((u) => [u, f] as [Unit, Defender]));
    const taunt = units.find(([u]) => WARBAND_UNITS[u.kind].archetype === 'VANGUARD' && far(u, m) <= TAUNT);
    const beast = taunt && far(taunt[0], m) <= 1 ? taunt : units.find(([u]) => far(u, m) <= 1);
    const guard = d.guards.find((g) => far(g, m) <= 1);
    const master = taunt && far(taunt[0], m) <= 1 ? undefined : packs.find((f) => f.riseAt === null && far(f.p, m) <= 1);
    const hitting = master ? 'master' : guard ? 'guard' : beast ? 'beast' : far(d.plan.core, m) <= 1 ? 'core' : null;
    if (hitting) {
      m.on = master?.id ?? beast?.[1].id ?? 0;
      if (m.wait) return;
      m.wait = s.speed;
      const dmg = Math.round(s.hit * (0.5 + this.rand() * 0.5) * (d.heroic ? 1.25 : 1));
      if (hitting === 'master') return d.swings.push([0, m.id, 1, master!.id]), this.hurt(d, master!, dmg);
      d.swings.push([0, m.id, 0, m.id]);
      if (hitting === 'guard') {
        guard!.hp -= dmg;
        if (guard!.hp <= 0) d.guards.splice(d.guards.indexOf(guard!), 1);
        return;
      }
      if (hitting === 'beast') return void beast![1].squad.hurt(beast![0], dmg);
      d.core = Math.max(0, d.core - dmg);
      return;
    }
    if (m.stride > 0) return;
    const goal: Point = taunt?.[0] ?? d.plan.core;
    const next = world.pathTo(m.x, m.y, goal.x, goal.y, 1500)?.[0];
    if (next === undefined) return;
    // a wall across the way is broken down, and its spikes are paid for
    const at = d.gates.get(next), wall = at === undefined ? undefined : d.walls[at]!;
    if (wall?.hp) {
      if (m.wait) return;
      m.wait = s.speed;
      d.swings.push([0, m.id, 0, m.id]);
      wall.hp = Math.max(0, wall.hp - s.hit * (m.boss ? 2 : 1));
      if (!wall.hp) this.all(d, `The ${['north', 'west', 'east'][at!]} wall is broken!`, 'bad');
      return this.wound(d, m, BUILDABLES[wall.iron ? 'ironwall' : 'barricade'].spikes!);
    }
    const to = this.step(d, m, goal, { x: next % W, y: Math.floor(next / W) });
    if (!to) return;
    m.x = to.x;
    m.y = to.y;
    m.stride = s.step + (m.slow ? 2 : 0);
  }

  /** Nothing else that came down a lane is on that square or touching it. */
  private room(d: Defence, at: Point, but?: Mob) {
    return ![...d.mobs.values()].some((o) => o !== but && far(o, at) <= 1);
  }

  /**
   * Soft collision: they would rather not touch one another, so one steps wide when that gets it no further from
   * where it is going. Where there is no room (a gate, a corner) they close up, but never share a square.
   */
  private step(d: Defence, m: Mob, goal: Point, next: Point): Point | undefined {
    const world = this.engine.world;
    const walled = (at: Point) => { const g = d.gates.get(this.tile(at)); return g !== undefined && d.walls[g]!.hp > 0; };
    const wide = [-1, 1].flatMap((side) => (next.x === m.x ? [{ x: m.x + side, y: next.y }, { x: m.x + side, y: m.y }] : next.y === m.y ? [{ x: next.x, y: m.y + side }, { x: m.x, y: m.y + side }] : []));
    const choices = [next, ...wide.filter((p) => world.passable(p.x, p.y) && far(p, goal) <= far(m, goal) && !walled(p))];
    // standing still is better than closing up, for a moment
    const clear = choices.find((p) => this.room(d, p, m));
    if (clear) return clear;
    if (++m.crowded < 4) return undefined;
    m.crowded = 0;
    return [...d.mobs.values()].some((o) => o !== m && this.tile(o) === this.tile(next)) ? undefined : next;
  }

  /* ----- what has been built ----- */

  private works(d: Defence) {
    d.pads.forEach((pad, i) => {
      if (!pad || pad.kind === 'post') return;
      if (pad.wait > 0) return void pad.wait--;
      const b = BUILDABLES[pad.kind], at = d.plan.pads[i]!;
      if (pad.kind === 'brazier') {
        let healed = false;
        for (const f of d.defenders.values()) {
          if (f.riseAt === null && f.hp < BASTION_HP && far(f.p, at) <= b.reach!) (f.hp = Math.min(BASTION_HP, f.hp + b.power!)), (healed = true);
          for (const u of f.squad.units) if (u.hp > 0 && u.hp < u.max && far(u, at) <= b.reach!) (u.hp = Math.min(u.max, u.hp + b.power! + 1)), (healed = true);
        }
        for (const g of d.guards) if (g.hp < BASTION_GUARD_HP && far(g, at) <= b.reach!) g.hp = Math.min(BASTION_GUARD_HP, g.hp + b.power!);
        if (healed) pad.wait = b.every!;
        return;
      }
      // a tower takes whatever is furthest on its way to the Core
      const near = [...d.mobs.values()].filter((m) => far(m, at) <= b.reach!).sort((a, z) => far(a, d.plan.core) - far(z, d.plan.core) || a.id - z.id);
      const first = near[0];
      if (!first) return;
      pad.wait = b.every!;
      const hit = pad.kind === 'storm' ? near.slice(0, 3) : pad.kind === 'fire' ? [first, ...[...d.mobs.values()].filter((m) => m !== first && far(m, first) <= 1)] : [first];
      for (const m of hit) {
        d.zaps.push([i, m.id]);
        if (pad.kind === 'frost') m.slow = 8;
        this.wound(d, m, pad.kind === 'fire' && m !== first ? Math.ceil(b.power! / 2) : b.power!);
      }
    });
    const b = BUILDABLES.post, world = this.engine.world, W = world.W;
    for (const g of d.guards) {
      if (g.wait > 0) g.wait--;
      const post = d.plan.pads[g.pad]!;
      const m = [...d.mobs.values()].filter((o) => far(o, post) <= b.reach!).sort((a, z) => far(a, g) - far(z, g) || a.id - z.id)[0];
      const goal: Point = m ?? post;
      if (far(g, goal) > 1) {
        const next = world.pathTo(g.x, g.y, goal.x, goal.y, 600)?.[0];
        if (next !== undefined && !d.gates.has(next)) (g.x = next % W), (g.y = Math.floor(next / W));
      } else if (m && !g.wait) {
        g.wait = b.every!;
        d.swings.push([0, m.id, 0, m.id]);
        this.wound(d, m, b.power!);
      }
    }
  }

  /* ----- the clock ----- */

  tick() {
    const now = this.engine.tick;
    for (const [id, p] of this.company) {
      const gone = this.engine.players.get(id) !== p;
      if (!gone && Math.max(Math.abs(p.x - this.camping.x), Math.abs(p.y - this.camping.y)) <= CAMP_REACH) continue;
      if (!gone) this.gp.say(p, 'You have wandered off and left the company.', 'bad');
      this.drop(id);
    }
    if (this.countdownAt !== null) {
      if (now >= this.countdownAt) {
        const who = [...this.company.values()];
        this.countdownAt = null;
        this.begin(who);
        this.company.clear();
        this.heroic = false;
        for (const p of who) p.send({ t: 'bstcamp', free: BASTION_YARDS - this.holders.size, yards: BASTION_YARDS, joined: false, company: [], countdown: 0 });
      } else if (now % 2 === 0) this.tellCompany();
    }
    for (const [id, s] of this.seats) this.waitFor(id, s);
    for (const d of new Set(this.defences.values())) this.run(d);
  }

  /* ----- a dropped signal ----- */

  private waitFor(id: number, s: Seat) {
    const p = this.engine.players.get(id);
    if (p && this.gp.data.has(id) && !this.moving.has(id)) {
      // a moment for the world they have just loaded to settle
      if (++s.back < SETTLE) return;
      this.seats.delete(id);
      return this.transit(id, () => this.comeBack(p, s));
    }
    s.back = 0;
    if (this.engine.tick < s.until) return;
    this.seats.delete(id);
    this.free(id);
  }

  private async comeBack(p: PlayerState, s: Seat) {
    const { d, f } = s, id = p.id;
    const data = this.gp.data.get(id);
    if (!data) return void this.seats.set(id, s);
    const paid = data.counters.get(this.dayKey()) ?? 0;
    // it ended while they were gone: they are told how, and paid for it here
    if (d.over) {
      this.free(id);
      f.p = p;
      f.paid = paid;
      const { reward, pays, how } = this.reckon(d, f, d.over.how);
      p.send({ t: 'bstend', how, waves: this.held(d), kills: f.kills, core: d.core, coins: reward.coins, xp: reward.xp, early: d.early });
      if (how === 'held' && f.veteran) this.trial.add(id);
      return this.reward(p, data, reward, pays, how !== 'quit' && d.slain, this.trial.delete(id));
    }
    const away = await this.keeping.takeAway(p);
    if (!away || this.engine.players.get(id) !== p) {
      if (away) await this.keeping.release(away);
      s.back = 0;
      return void this.seats.set(id, s);
    }
    if (!d.defenders.size) {
      const still = this.engine.tick - d.idleFrom;
      d.until += still;
      d.nextAt += still;
      d.spawnAt += still;
      if (f.riseAt !== null) f.riseAt += still;
    }
    this.engine.teleport(id, d.plan.start.x, d.plan.start.y);
    Object.assign(f, { p, away, paid, target: null, seen: new Map(), sent: '', squadSent: '', matesSent: new Map(), blows: [] });
    this.all(d, `${p.name} is back.`, 'good');
    d.defenders.set(id, f);
    d.total++;
    this.defences.set(id, d);
    this.dress(p);
    this.gp.say(p, 'You are back at your place in the Bastion.', 'level');
  }

  private run(d: Defence) {
    const now = this.engine.tick;
    // still crossing
    if (d.defenders.size < d.total) return;
    if (d.over) {
      if (now >= d.over.at) for (const f of [...d.defenders.values()]) this.leave(d, f, d.over.how);
      return;
    }
    if (now >= d.until) {
      this.all(d, 'The horn calls you home: this defence has gone on too long.', 'bad');
      d.over = { how: 'quit', at: now };
      for (const f of [...d.defenders.values()]) this.leave(d, f, 'quit');
      return;
    }
    for (const f of d.defenders.values()) if (f.riseAt !== null && now >= f.riseAt) {
      f.riseAt = null;
      f.hp = BASTION_HP;
      this.engine.teleport(f.id, d.plan.start.x, d.plan.start.y);
    }
    if (!d.fighting && now >= d.nextAt) this.callWave(d);
    if (d.coming.length && now >= d.spawnAt) this.spawn(d), (d.spawnAt = now + Math.max(1, 4 - d.total));
    for (const f of d.defenders.values()) this.strikeBack(d, f);
    this.works(d);
    for (const f of d.defenders.values()) f.squad.tick({ x: f.p.x, y: f.p.y, down: f.riseAt !== null });
    for (const m of [...d.mobs.values()]) if (d.mobs.has(m.id)) this.mobTick(d, m);
    const waves = d.heroic ? HEROIC_WAVES.length : WAVES.length;
    if (!d.core) this.over(d, 'core');
    else if (d.fighting && !d.coming.length && !d.mobs.size) {
      d.fighting = false;
      if (d.wave >= waves) this.over(d, 'held');
      else {
        d.nextAt = now + ticks(BASTION_LULL_S);
        d.searched.clear();
        this.all(d, `Wave ${d.wave} is seen off.`, 'good');
      }
    }
    this.tell(d);
  }

  private strikeBack(d: Defence, f: Defender) {
    if (f.wait > 0) f.wait--;
    const m = f.target === null ? undefined : d.mobs.get(f.target);
    if (!m || f.riseAt !== null) return;
    const p = f.p;
    if (far(p, m) > 1) {
      if (!p.path.length) p.path = this.engine.world.pathTo(p.x, p.y, m.x, m.y, 1500)?.slice(0, 2) ?? [];
      return;
    }
    p.path = [];
    if (f.wait) return;
    f.wait = SWORD.speed;
    d.swings.push([1, f.id, 0, m.id]);
    this.wound(d, m, Math.round(SWORD.min + this.rand() * (SWORD.max - SWORD.min)), f);
  }

  private over(d: Defence, how: BastionHow) {
    d.over = { how, at: this.engine.tick + AFTER };
    // the trial for a fourth place: hold the Bastion as a seasoned keeper of companions
    if (how === 'held') for (const f of d.defenders.values()) if (f.veteran) this.trial.add(f.id);
    this.all(d, how === 'held' ? 'The Bastion holds!' : 'The Wyrdstone Core is broken.', how === 'held' ? 'level' : 'bad');
  }

  private tell(d: Defence) {
    const now = this.engine.tick;
    const waves = d.heroic ? HEROIC_WAVES.length : WAVES.length;
    const packs = [...d.defenders.values()];
    for (const f of packs) {
      const p = f.p;
      const add: [number, string, number, number, number, number][] = [], move: [number, number, number][] = [];
      for (const m of d.mobs.values()) {
        const was = f.seen.get(m.id), at = `${m.x},${m.y}`;
        if (was === undefined) add.push([m.id, m.kind, m.x, m.y, m.hp, m.max]);
        else if (was !== at) move.push([m.id, m.x, m.y]);
        f.seen.set(m.id, at);
      }
      if (add.length || move.length) p.send({ t: 'npcs', add, move, gone: [] });
      if (d.swings.length) p.send({ t: 'swings', list: d.swings });
      if (d.hits.length) p.send({ t: 'hits', list: d.hits });
      // after the blows, so that the fallen are seen to fall
      const gone = [...f.seen.keys()].filter((id) => !d.mobs.has(id));
      if (gone.length) {
        for (const id of gone) f.seen.delete(id);
        p.send({ t: 'npcs', add: [], move: [], gone });
      }
      const squad: ServerPacket = {
        t: 'warband', rest: f.squad.rest > 0 ? 1 : 0, stance: f.squad.stance, target: f.squad.ordered ?? 0, blows: f.blows,
        units: f.squad.units.map((u) => [u.id, u.kind, u.x, u.y, u.hp, u.max, u.state, u.target ?? 0]),
      };
      const key = JSON.stringify(squad);
      if (key !== f.squadSent) (f.squadSent = key), p.send(squad);
      // the others' beasts are seen as anyone's are
      for (const o of packs) {
        if (o === f) continue;
        const units = o.squad.units.map((u): [number, string, number, number, number] => [u.id, u.kind, u.x, u.y, u.hp > 0 ? 1 : 0]);
        const k = JSON.stringify(units);
        if (f.matesSent.get(o.id) !== k) f.matesSent.set(o.id, k), p.send({ t: 'wbsee', id: o.id, units });
      }
      for (const id of f.matesSent.keys()) if (!d.defenders.has(id)) f.matesSent.delete(id), p.send({ t: 'wbsee', id, units: [] });
      const pk: ServerPacket = {
        t: 'bst', on: true, wave: d.wave, waves, wait: d.fighting ? 0 : Math.max(0, Math.ceil(((d.nextAt - now) * TICK_MS) / 1000)), left: d.coming.length + d.mobs.size,
        hp: f.hp, down: f.riseAt !== null, core: d.core, timber: d.mats.timber, iron: d.mats.iron, ash: d.mats.ash, wall: d.walls[0]!.hp,
        origin: [d.plan.core.x, d.plan.core.y], heroic: d.heroic, early: d.early,
        walls: d.walls.map((w) => [w.hp, w.max, w.iron ? 1 : 0]), pads: d.pads.map((q) => q?.kind ?? ''), guards: d.guards.map((g) => [g.id, g.x, g.y, g.hp]),
        mates: packs.filter((o) => o !== f).map((o) => [o.p.name, o.hp]), near: this.offers(d, f),
      };
      const state = JSON.stringify(pk);
      if (state !== f.sent || d.zaps.length) (f.sent = state), p.send(d.zaps.length ? { ...pk, zaps: d.zaps } : pk);
      f.blows = [];
    }
    d.hits = [];
    d.swings = [];
    d.zaps = [];
  }

  /* ----- going home ----- */

  /** Out of the yard and on the way home. Safe to call twice. */
  private leave(d: Defence, f: Defender, why: BastionHow) {
    if (!d.defenders.delete(f.id)) return;
    d.total--;
    this.defences.delete(f.id);
    // a defence that has ended stays ended, however they leave it
    const how = d.over?.how ?? why;
    const waves = this.held(d);
    const { reward, pays } = this.reckon(d, f, how);
    const p = f.p;
    p.send({ t: 'npcs', add: [], move: [], gone: [...f.seen.keys()] });
    p.send({ t: 'warband', stance: f.squad.stance, target: 0, blows: [], units: [] });
    for (const id of f.matesSent.keys()) p.send({ t: 'wbsee', id, units: [] });
    p.send({ t: 'bstend', how, waves, kills: f.kills, core: d.core, coins: reward.coins, xp: reward.xp, early: d.early });
    this.transit(f.id, () => this.goHome(f, reward, pays, how !== 'quit' && d.slain));
  }

  private held(d: Defence) {
    return Math.max(0, d.fighting ? d.wave - 1 : d.wave);
  }

  private reckon(d: Defence, f: Defender, how: BastionHow) {
    const waves = this.held(d);
    const pays = how !== 'quit' && waves > 0 && f.paid < BASTION_PAY.perDay;
    return { how, pays, reward: pays ? bastionReward(waves, d.heroic, d.early) : { coins: 0, xp: 0 } };
  }

  private dayKey() {
    return `bst_paid_${new Date().toISOString().slice(0, 10)}`;
  }

  private async goHome(f: Defender, reward: { coins: number; xp: number }, pays: boolean, slayer: boolean) {
    const p = f.p;
    if (this.engine.players.get(f.id) === p) p.send({ t: 'bst', on: false });
    const back = await this.keeping.bringBack(f.away);
    this.free(f.id);
    const passed = this.trial.delete(f.id);
    const data = this.gp.data.get(f.id);
    if (!back || !data) return;
    this.gp.say(p, 'You are back where you were, with your own things.', 'level');
    await this.reward(p, data, reward, pays, slayer, passed);
  }

  private async reward(p: PlayerState, data: PlayerData, reward: { coins: number; xp: number }, pays: boolean, slayer: boolean, passed: boolean) {
    if (pays) await this.pay(p, data, reward);
    if (slayer) {
      // the Warden Masters pay for a Siegebreaker, to those who carry their ledger
      if (await this.gp.wardenry?.award(p, data, BASTION_PAY.marks)) this.gp.say(p, `The Warden Masters mark the Siegebreaker to you: +${BASTION_PAY.marks} Bounty Marks.`, 'good');
      this.gp.awardXp(p, data, 'wardenry', BOSS_HP);
    }
    if (passed && !this.gp.beasts?.warband(p.id).trial) {
      this.gp.beasts?.setWarband(p, data, { trial: true });
      this.gp.say(p, 'You have passed the trial of the pack: a fourth beast will follow you.', 'level');
    }
  }

  private async pay(p: PlayerState, data: PlayerData, reward: { coins: number; xp: number }) {
    const key = this.dayKey();
    try {
      await this.gp.queue(p, data, async () => {
        await this.gp.pay(p, data, (c) => L.addToInventory(this.game, c, 'coins', reward.coins), key, 1);
        data.counters.set(key, (data.counters.get(key) ?? 0) + 1);
        this.gp.say(p, `The Castellan pays you ${reward.coins} coins.`, 'good');
      });
    } catch (err) {
      if (!(err instanceof L.ItemError)) throw err;
      this.gp.say(p, 'Your pack has no room for the Castellan’s coin, so it stays with him.', 'bad');
    }
    this.gp.awardXp(p, data, 'companion', reward.xp);
  }

  quit(id: number): Promise<void> | undefined {
    this.drop(id);
    this.gifts.delete(id);
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    // dropped again before they were taken back: the place is still theirs
    if (this.seats.has(id)) return;
    const d = this.defences.get(id), f = d?.defenders.get(id);
    // gone before they arrived: the place is free again
    if (!d || !f) return void this.free(id);
    d.defenders.delete(id);
    d.total--;
    this.defences.delete(id);
    // the yard and their place in it are kept; their own things are saved the ordinary way meanwhile
    this.seats.set(id, { d, f, until: this.engine.tick + ticks(BASTION_SEAT_S), back: 0 });
    if (!d.defenders.size) d.idleFrom = this.engine.tick;
    else this.all(d, `${f.p.name} has lost the line. Their place is held for two minutes.`, 'bad');
    await this.keeping.release(f.away).catch((err: unknown) => this.log(err, 'vault not released'));
  }
}
