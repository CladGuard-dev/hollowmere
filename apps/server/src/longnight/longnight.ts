// The Long Night: the company at Sexton Morrow's plot, the crossing to a ruined chapel, the waves out of the
// dark, the fires and the barred doors, and the way home. The server decides all of it.
//
// Safe-keeping is the Ashen Crucible's: while a player is in the chapel they are taken out of the ordinary
// game altogether (Gameplay.leave), so nothing of theirs is loaded and nothing of theirs can be lost. They
// fight with the chapel's own arms, which live here and die with the night.
import { randomUUID } from 'node:crypto';
import type { GameData } from '@hollowmere/game-data';
import {
  LONGNIGHT_DOORS, LONGNIGHT_DOOR_MAX, LONGNIGHT_FIRES, LONGNIGHT_FUEL_MAX, LONGNIGHT_HOURS, LONGNIGHT_HP, LONGNIGHT_MAX_PLAYERS, LONGNIGHT_NPC, LONGNIGHT_SHOP,
  LONGNIGHT_TIMBER_MAX, LONGNIGHT_WAVES, TICK_MS, longNightMarks, type ClientPacket, type ServerPacket,
} from '@hollowmere/shared';
import { planLongNight, type Chapel } from '@hollowmere/world';
import * as L from '../items/logic.js';
import { EQUIP_SLOTS } from '../items/logic.js';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { CrucibleStore, VaultReturn } from '../crucible/store.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const CAMP_REACH = 14;
const COUNTDOWN = ticks(10);
const FIRST_LULL = ticks(14), LULL = ticks(16);
const DARK_GRACE = ticks(20);
const BURN = 0.3, BURN_LULL = 0.12, LOG_FUEL = 35, LOG_BOARD = 40, START_FUEL = 70;
const SWORD = { min: 7, max: 13, speed: 3 }, BOW = { min: 4, max: 9, speed: 4, range: 8 };
const SPECIAL_REST = ticks(9), BANDAGE_HEAL = 40, START_BANDAGES = 2, MAX_BANDAGES = 3;
/** Ticks between one log and the next when feeding or boarding. */
const WORK = 2;
/** Monster numbers start well clear of the realm's own creatures. */
const MOB_BASE = 1_005_000_000;

export type MobKind = 'mudling' | 'thornwolf' | 'crypt_shambler' | 'cave_grub' | 'moss_sprite' | 'weavespider' | 'quarry_golem' | 'shadow_stalker' | 'wraith' | 'pebblecross_wraith';
interface MobStats { hit: number; speed: number; step: number; batter: number; snuffs?: boolean; boss?: boolean }
/** What each thing out of the dark does here. Its health and its look are the game's own. */
export const MOBS: Record<MobKind, MobStats> = {
  mudling: { hit: 4, speed: 5, step: 3, batter: 5 },
  thornwolf: { hit: 6, speed: 4, step: 1, batter: 4 },
  crypt_shambler: { hit: 8, speed: 5, step: 3, batter: 7 },
  cave_grub: { hit: 7, speed: 5, step: 3, batter: 9 },
  moss_sprite: { hit: 3, speed: 4, step: 2, batter: 4, snuffs: true },
  weavespider: { hit: 8, speed: 4, step: 2, batter: 6 },
  quarry_golem: { hit: 14, speed: 6, step: 4, batter: 18 },
  shadow_stalker: { hit: 11, speed: 4, step: 1, batter: 6 },
  wraith: { hit: 11, speed: 5, step: 2, batter: 7, snuffs: true },
  pebblecross_wraith: { hit: 16, speed: 6, step: 3, batter: 22, boss: true },
};
/** Each wave for one defender, and how many doors it comes at. */
export const WAVES: readonly { doors: number; of: readonly (readonly [MobKind, number])[] }[] = [
  { doors: 1, of: [['mudling', 4]] },
  { doors: 2, of: [['mudling', 3], ['thornwolf', 3]] },
  { doors: 2, of: [['crypt_shambler', 4], ['thornwolf', 2]] },
  { doors: 3, of: [['cave_grub', 4], ['moss_sprite', 2]] },
  { doors: 3, of: [['crypt_shambler', 3], ['weavespider', 2], ['thornwolf', 2]] },
  { doors: 4, of: [['quarry_golem', 1], ['crypt_shambler', 4], ['moss_sprite', 2]] },
  { doors: 4, of: [['shadow_stalker', 2], ['wraith', 1], ['thornwolf', 3]] },
  { doors: 4, of: [['pebblecross_wraith', 1], ['crypt_shambler', 4], ['quarry_golem', 1]] },
];
/** How many of a kind come for this many defenders. The great ones come alone. */
export const waveCount = (kind: MobKind, one: number, players: number) => (MOBS[kind].boss ? 1 : Math.max(1, Math.round(one * (0.55 + 0.45 * players))));

type Job = { t: 'take' } | { t: 'feed' | 'bar'; n: number } | { t: 'raise'; n: number };

interface Warden {
  p: PlayerState;
  id: number;
  characterId: number;
  name: string;
  mode: PlayerData['mode'];
  role: string;
  back: VaultReturn;
  boosts: [string, { amount: number; left: number }][];
  hp: number; down: boolean; riseAt: number; timber: number; bow: boolean; bandages: number; bandageAt: number;
  specialAt: number; wait: number; target: number | null; job: Job | null; workAt: number;
  kills: number; fed: number; barred: number; raised: number;
  seen: Map<number, string>;
  sent: string;
}

export interface Mob { id: number; kind: MobKind; x: number; y: number; hp: number; max: number; door: number; inside: boolean; wait: number; stride: number; dirgeAt: number }

export interface Night {
  slot: number;
  chapel: Chapel;
  wardens: Map<number, Warden>;
  mobs: Map<number, Mob>;
  /** The wave under way, or the last one seen off; 0 before the first. */
  wave: number; fighting: boolean; nextAt: number;
  coming: { kind: MobKind; door: number }[]; spawnAt: number;
  fires: number[]; doors: number[]; darkAt: number | null;
  /** A company of one is called back once. */
  lamp: boolean;
  total: number;
  over: boolean;
}

type How = 'dawn' | 'fallen' | 'dark' | 'quit';

export class LongNight {
  private readonly company = new Map<number, PlayerState>();
  private countdownAt: number | null = null;
  readonly nights: (Night | null)[];
  private readonly byPlayer = new Map<number, Night>();
  /** Players on their way over or back: they belong to the chapel until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  private readonly plan = planLongNight();
  private readonly camp: { x: number; y: number };
  private nextMob = MOB_BASE;
  private hits: [Night, [0 | 1, number, number, number]][] = [];
  private swings: [Night, [0 | 1, number, 0 | 1, number]][] = [];
  private shots: [Night, [0 | 1, number, 0 | 1, number, 'arrow']][] = [];

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly store: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number>; loadCounters(characterId: number): Promise<Map<string, number>> },
    private readonly rand: () => number = Math.random, private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.nights = this.plan.chapels.map(() => null);
    const W = engine.world.W;
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === LONGNIGHT_NPC.key);
    this.camp = { x: i % W, y: Math.floor(i / W) };
  }

  /** True while this player's packets are the chapel's to answer. */
  holds(id: number) {
    return this.byPlayer.has(id) || this.moving.has(id);
  }
  private atCamp(p: PlayerState, reach = CAMP_REACH) {
    return Math.max(Math.abs(p.x - this.camp.x), Math.abs(p.y - this.camp.y)) <= reach;
  }
  private freeSlot() {
    return this.nights.findIndex((n) => !n);
  }

  /* ----- the Sexton's plot ----- */

  talk(p: PlayerState, d: PlayerData) {
    this.sendCamp(p, d, true);
  }
  private sendCamp(p: PlayerState, d: PlayerData, open = false) {
    const c = (k: string) => d.counters.get(k) ?? 0;
    p.send({
      t: 'vigilcamp', ...(open ? { open } : {}), joined: this.company.has(p.id), company: [...this.company.values()].map((q) => q.name),
      countdown: this.countdownAt === null ? 0 : Math.ceil(((this.countdownAt - this.engine.tick) * TICK_MS) / 1000), full: this.freeSlot() < 0,
      marks: c('vigil_marks'), best: c('vigil_best'), dawns: c('vigil_dawns'), owned: LONGNIGHT_SHOP.filter((s) => c(`vigil_own:${s.id}`)).map((s) => s.id),
    });
  }
  private tellCompany() {
    for (const p of this.company.values()) {
      const d = this.gp.data.get(p.id);
      if (d) this.sendCamp(p, d);
    }
  }
  private drop(id: number) {
    if (!this.company.delete(id)) return;
    if (!this.company.size) this.countdownAt = null;
    this.tellCompany();
  }

  /** A packet from a player in the ordinary world. */
  handle(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'vigil' }>) {
    if (pk.a === 'open') return this.sendCamp(p, d);
    if (pk.a === 'leave') {
      this.drop(p.id);
      return this.sendCamp(p, d);
    }
    if (!this.atCamp(p)) return this.gp.say(p, `Find ${LONGNIGHT_NPC.name} just outside ${LONGNIGHT_NPC.hub}.`, 'bad');
    if (pk.a === 'buy') return this.gp.bg(p, this.buy(p, d, pk.arg ?? ''));
    if (pk.a !== 'join' && pk.a !== 'alone' && pk.a !== 'begin') return;
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    if (pk.a === 'join') {
      if (!this.company.has(p.id)) {
        if (this.company.size >= LONGNIGHT_MAX_PLAYERS) return this.gp.say(p, 'The company is full. Wait for them to set out.', 'bad');
        this.company.set(p.id, p);
        for (const q of this.company.values()) if (q !== p) this.gp.say(q, `${p.name} joins your company.`, 'good');
      }
      return this.tellCompany();
    }
    if (this.freeSlot() < 0) return this.gp.say(p, 'Every chapel is taken tonight. Wait a little.', 'bad');
    if (pk.a === 'alone') {
      this.drop(p.id);
      return this.begin([p]);
    }
    if (!this.company.has(p.id)) return this.gp.say(p, 'Join the company first.', 'bad');
    if (this.countdownAt === null) {
      this.countdownAt = this.engine.tick + COUNTDOWN;
      for (const q of this.company.values()) this.gp.say(q, 'The Sexton lights his lamp. You set out in 10 seconds.', 'level');
      this.tellCompany();
    }
  }

  private async buy(p: PlayerState, d: PlayerData, id: string) {
    const s = LONGNIGHT_SHOP.find((x) => x.id === id);
    if (!s) return;
    await this.gp.queue(p, d, async () => {
      const owned = !!d.counters.get(`vigil_own:${id}`);
      // something bought once and since lost is handed back for nothing
      const price = owned ? 0 : s.marks;
      if (this.gp.holds(d, id)) return this.gp.say(p, `You already carry the ${s.name}.`, 'bad');
      if ((d.counters.get('vigil_marks') ?? 0) < price) return this.gp.say(p, `${s.name} costs ${s.marks} Vigil Marks.`, 'bad');
      await this.gp.pay(p, d, (c) => {
        const at = c.inventory.indexOf(null);
        if (at < 0) throw new L.ItemError('inventory_full', 'Your pack is full.');
        c.inventory[at] = { item: id, qty: 1 };
      }, 'vigil_marks', -price);
      d.counters.set('vigil_marks', (d.counters.get('vigil_marks') ?? 0) - price);
      if (!owned) d.counters.set(`vigil_own:${id}`, await this.gp.addCounter(d, `vigil_own:${id}`, 1));
      this.gp.say(p, `${s.name} is yours.`, 'good');
      this.sendCamp(p, d);
    });
  }

  /* ----- crossing over ----- */

  private begin(who: PlayerState[]) {
    const slot = this.freeSlot();
    const going = who.filter((p) => this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && !this.holds(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id));
    if (slot < 0 || !going.length) return;
    const n: Night = {
      slot, chapel: this.plan.chapels[slot]!, wardens: new Map(), mobs: new Map(), wave: 0, fighting: false, nextAt: this.engine.tick + FIRST_LULL,
      coming: [], spawnAt: 0, fires: LONGNIGHT_FIRES.map(() => START_FUEL), doors: LONGNIGHT_DOORS.map(() => LONGNIGHT_DOOR_MAX), darkAt: null, lamp: going.length === 1, total: going.length, over: false,
    };
    this.nights[slot] = n;
    going.forEach((p, i) => {
      this.byPlayer.set(p.id, n);
      this.transit(p.id, () => this.cross(n, p, n.chapel.start[i % n.chapel.start.length]!));
    });
  }

  private transit(id: number, work: () => Promise<void>) {
    const run = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'long night crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }
  /** Resolves when nobody is on their way anywhere (tests, and a restart). */
  async settled() {
    while (this.moving.size) await Promise.all(this.moving.values());
  }

  private async cross(n: Night, p: PlayerState, to: { x: number; y: number }) {
    const d = this.gp.data.get(p.id);
    if (!d || d.leaving || this.engine.players.get(p.id) !== p) return this.givenUp(n, p.id);
    p.path = [];
    const back: VaultReturn = { x: p.x, y: p.y, hp: d.hp, energy: p.energy };
    try {
      await this.store.vault(d.characterId, { returnTo: back, snapshotId: randomUUID(), for: 'longnight' });
    } catch (err) {
      // nothing is written down, so nobody is taken anywhere
      this.givenUp(n, p.id);
      this.gp.say(p, 'The Sexton cannot enter your name in the parish book. You stay; try again.', 'bad');
      throw err;
    }
    // from here on only the plot is ever saved for them
    p.away = back;
    const w: Warden = {
      p, id: p.id, characterId: d.characterId, name: p.name, mode: d.mode, role: d.role, back, boosts: [...d.boosts].map(([k, b]) => [k, { amount: b.amount, left: b.until - this.engine.tick }]),
      hp: LONGNIGHT_HP, down: false, riseAt: 0, timber: 0, bow: false, bandages: START_BANDAGES, bandageAt: 0, specialAt: 0, wait: 0, target: null, job: null, workAt: 0,
      kills: 0, fed: 0, barred: 0, raised: 0, seen: new Map(), sent: '',
    };
    n.wardens.set(p.id, w);
    await this.gp.leave(p.id);
    if (this.engine.players.get(p.id) !== p) return;
    p.run = false;
    p.work = null;
    p.steed = null;
    p.rootUntil = p.slowUntil = 0;
    p.gait = p.strain = 1;
    p.easeUntil = p.warmUntil = 0;
    p.energy = 10_000;
    this.engine.teleport(p.id, to.x, to.y);
    this.dress(w);
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send({ t: 'steed', id: p.id, mount: null, pet: null }), o.send({ t: 'work', id: p.id, skill: null, tool: null, x: 0, y: 0 });
    this.gp.say(p, 'You stand in the Last Chapel as the light goes. Your own things are held safe until you return.', 'level');
    this.gp.say(p, 'Take timber from the woodpile. Tap a fire to feed it, or a door to board it up.', 'game');
  }
  /** Someone who never made it across. */
  private givenUp(n: Night, id: number) {
    this.byPlayer.delete(id);
    n.total--;
    n.lamp = n.total === 1;
    if (!n.total) this.nights[n.slot] = null;
  }

  /** The chapel's arms, drawn on the figure. */
  private dress(w: Warden) {
    const eq: (string | null)[] = Array(EQUIP_SLOTS.length).fill(null);
    const wear = (slot: (typeof EQUIP_SLOTS)[number], key: string) => { if (this.game.itemMap.has(key)) eq[EQUIP_SLOTS.indexOf(slot)] = key; };
    wear('weapon', w.bow ? 'oak_shortbow' : 'iron_longsword');
    wear('head', 'leather_heavy_coif');
    wear('body', 'leather_reinforced_body');
    wear('legs', 'leather_chaps');
    wear('feet', 'leather_boots');
    if (!w.bow) wear('offhand', 'tallow_lantern');
    w.p.gear = eq;
    for (const o of this.engine.players.values()) if (o === w.p || o.visible.has(w.id)) o.send({ t: 'gear', id: w.id, eq });
  }

  /* ----- in the chapel ----- */

  moved(id: number) {
    const w = this.byPlayer.get(id)?.wardens.get(id);
    if (!w) return;
    w.target = null;
    w.job = null;
  }

  /** A packet from a player who is in the chapel. Everything else they send is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const n = this.byPlayer.get(p.id), w = n?.wardens.get(p.id);
    if (!n || !w || n.over) return;
    if (pk.t === 'vigil' && pk.a === 'quit') return this.leaveNight(n, w, 'quit');
    if (w.down) return;
    if (pk.t === 'attack') {
      const m = n.mobs.get(pk.npcId);
      if (!m) return;
      w.target = m.id;
      w.job = null;
      p.path = [];
      return;
    }
    if (pk.t !== 'vigil') return;
    const now = this.engine.tick;
    if (pk.a === 'take') return this.task(n, w, { t: 'take' });
    if (pk.a === 'feed' && pk.n !== undefined && pk.n < n.fires.length) return this.task(n, w, { t: 'feed', n: pk.n });
    if (pk.a === 'bar' && pk.n !== undefined && pk.n < n.doors.length) return this.task(n, w, { t: 'bar', n: pk.n });
    if (pk.a === 'raise' && pk.n !== undefined && n.wardens.get(pk.n)?.down) return this.task(n, w, { t: 'raise', n: pk.n });
    if (pk.a === 'swap') {
      w.bow = !w.bow;
      w.wait = Math.max(w.wait, 1);
      return this.dress(w);
    }
    if (pk.a === 'bandage') {
      if (now < w.bandageAt) return;
      if (!w.bandages) return this.gp.say(p, 'No bandages left.', 'bad');
      if (w.hp >= LONGNIGHT_HP) return this.gp.say(p, 'You are unhurt.');
      w.bandages--;
      w.bandageAt = now + ticks(3);
      w.hp = Math.min(LONGNIGHT_HP, w.hp + BANDAGE_HEAL);
      w.wait = Math.max(w.wait, 2);
      return;
    }
    if (pk.a === 'special') {
      if (now < w.specialAt) return;
      const near = [...n.mobs.values()].filter((m) => this.reaches(w, m)).sort((a, b) => cheb(a, p) - cheb(b, p)).slice(0, w.bow ? 3 : 8);
      if (!near.length) return this.gp.say(p, w.bow ? 'Nothing is in range.' : 'Nothing is close enough to cleave.', 'bad');
      w.specialAt = now + SPECIAL_REST;
      w.wait = w.bow ? BOW.speed : SWORD.speed;
      for (const m of near) this.strike(n, w, m, 1.4, true);
    }
  }

  /** Sets a job going, and walks to it if need be. */
  private task(n: Night, w: Warden, job: Job) {
    const at = this.spotOf(n, job);
    if (!at) return;
    if ((job.t === 'feed' || job.t === 'bar') && !w.timber) return this.gp.say(w.p, 'You have no timber. Take some from the woodpile.', 'bad');
    w.job = job;
    w.target = null;
    w.workAt = this.engine.tick;
    w.p.path = [];
    if (cheb(w.p, at) > 1) this.walkBeside(w, at);
  }
  private spotOf(n: Night, job: Job): { x: number; y: number } | null {
    if (job.t === 'take') return n.chapel.wood;
    if (job.t === 'feed') return n.chapel.fires[job.n]!;
    if (job.t === 'bar') return n.chapel.doors[job.n]!;
    return n.wardens.get(job.n)?.p ?? null;
  }
  private walkBeside(w: Warden, at: { x: number; y: number }, reach = 1) {
    const spots: { x: number; y: number }[] = [];
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const s = { x: at.x + dx, y: at.y + dy };
      if ((dx || dy) && this.engine.world.passable(s.x, s.y)) spots.push(s);
    }
    spots.sort((a, b) => cheb(a, w.p) - cheb(b, w.p) || Math.abs(a.x - w.p.x) + Math.abs(a.y - w.p.y) - Math.abs(b.x - w.p.x) - Math.abs(b.y - w.p.y));
    for (const s of spots.slice(0, 4)) {
      const { target, job } = w;
      const ok = this.engine.queueMove(w.id, s.x, s.y, true);
      // queueMove tells the game they moved, which would drop what they are walking to do
      w.target = target;
      w.job = job;
      if (ok) return true;
    }
    return false;
  }

  private work(n: Night, w: Warden) {
    const job = w.job!, at = this.spotOf(n, job);
    if (!at) return void (w.job = null);
    if (cheb(w.p, at) > 1) {
      if (!w.p.path.length && !this.walkBeside(w, at)) w.job = null;
      return;
    }
    w.p.path = [];
    if (this.engine.tick < w.workAt) return;
    w.workAt = this.engine.tick + WORK;
    if (job.t === 'take') {
      w.timber = LONGNIGHT_TIMBER_MAX;
      w.job = null;
    } else if (job.t === 'raise') {
      const o = n.wardens.get(job.n);
      w.job = null;
      if (!o?.down) return;
      this.rise(o, 50);
      w.raised++;
      this.gp.say(o.p, `${w.name} hauls you to your feet.`, 'good');
    } else {
      const fire = job.t === 'feed';
      const level = fire ? n.fires : n.doors, max = fire ? LONGNIGHT_FUEL_MAX : LONGNIGHT_DOOR_MAX;
      if (!w.timber || level[job.n]! > max - 4) {
        if (level[job.n]! > max - 4) this.gp.say(w.p, fire ? 'That fire can take no more.' : 'That door is boarded as well as it can be.');
        return void (w.job = null);
      }
      w.timber--;
      level[job.n] = Math.min(max, level[job.n]! + (fire ? LOG_FUEL : LOG_BOARD));
      if (fire) w.fed++;
      else w.barred++;
      this.swings.push([n, [1, w.id, 1, w.id]]);
      if (!w.timber) w.job = null;
    }
  }

  private reaches(w: Warden, m: Mob) {
    const d = cheb(w.p, m);
    // a blade thrust between the boards reaches what is hammering at the door
    return w.bow ? d <= BOW.range : d <= (m.inside ? 1 : 2);
  }

  private strike(n: Night, w: Warden, m: Mob, times: number, sure: boolean) {
    const arm = w.bow ? BOW : SWORD;
    this.swings.push([n, [1, w.id, 0, m.id]]);
    if (w.bow) this.shots.push([n, [1, w.id, 0, m.id, 'arrow']]);
    let dmg = sure || this.rand() < 0.85 ? Math.round((arm.min + this.rand() * (arm.max - arm.min)) * times) : 0;
    // the great one takes less the more there are against it, so that it is never cut down in a breath
    if (MOBS[m.kind].boss && dmg) dmg = Math.max(1, Math.round(dmg / (0.6 + 0.4 * n.total)));
    dmg = Math.min(dmg, m.hp);
    m.hp -= dmg;
    this.hits.push([n, [0, m.id, dmg, m.hp]]);
    if (m.hp > 0) return;
    n.mobs.delete(m.id);
    w.kills++;
    for (const o of n.wardens.values()) if (o.target === m.id) o.target = null;
  }

  private hurt(n: Night, w: Warden, dmg: number) {
    if (w.down || dmg <= 0) return;
    const taken = Math.min(w.hp, dmg);
    w.hp -= taken;
    this.hits.push([n, [1, w.id, taken, w.hp]]);
    if (w.hp > 0) return;
    w.down = true;
    w.target = w.job = null;
    w.p.path = [];
    w.p.rootUntil = Number.MAX_SAFE_INTEGER;
    for (const o of n.wardens.values()) this.gp.say(o.p, o === w ? 'You are down.' : `${w.name} is down! Tap them, or the Raise button, to get them up.`, 'bad');
  }
  private rise(w: Warden, hp: number) {
    w.down = false;
    w.riseAt = 0;
    w.hp = hp;
    w.p.rootUntil = 0;
  }

  /* ----- what comes out of the dark ----- */

  private callWave(n: Night) {
    n.wave++;
    n.fighting = true;
    const def = WAVES[n.wave - 1]!;
    const doors = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [doors[i], doors[j]] = [doors[j]!, doors[i]!];
    }
    const open = doors.slice(0, def.doors);
    const all = def.of.flatMap(([kind, one]) => Array<MobKind>(waveCount(kind, one, n.total)).fill(kind));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    n.coming = all.map((kind, i) => ({ kind, door: open[i % open.length]! }));
    n.spawnAt = this.engine.tick;
    const from = open.map((d) => LONGNIGHT_DOORS[d]!.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
    for (const w of n.wardens.values()) this.gp.say(w.p, `${LONGNIGHT_HOURS[n.wave - 1]}. Something comes to the ${from} ${open.length > 1 ? 'doors' : 'door'}.`, 'bad');
    if (def.of.some(([k]) => MOBS[k].boss)) for (const w of n.wardens.values()) this.gp.say(w.p, 'Out in the dark the Grey Cantor begins to sing.', 'bad');
  }

  private spawn(n: Night) {
    const next = n.coming[0]!;
    const door = n.chapel.doors[next.door]!;
    const at = door.spawns.find((s) => ![...n.mobs.values()].some((m) => m.x === s.x && m.y === s.y));
    if (!at) return;
    n.coming.shift();
    const max = this.game.npcs.find((d) => d.key === next.kind)!.hitpoints;
    const m: Mob = { id: this.nextMob++, kind: next.kind, x: at.x, y: at.y, hp: max, max, door: next.door, inside: false, wait: 2, stride: 0, dirgeAt: this.engine.tick + ticks(10) };
    n.mobs.set(m.id, m);
  }

  private stepTo(n: Night, m: Mob, goals: { x: number; y: number }[]) {
    if (m.stride > 0) return;
    m.stride = MOBS[m.kind].step;
    const W = this.engine.world.W;
    const taken = new Set<number>();
    for (const o of n.mobs.values()) if (o !== m) taken.add(o.y * W + o.x);
    for (const w of n.wardens.values()) taken.add(w.p.y * W + w.p.x);
    for (const g of goals.filter((s) => !taken.has(s.y * W + s.x)).sort((a, b) => cheb(a, m) - cheb(b, m)).slice(0, 3)) {
      const to = this.engine.world.pathTo(m.x, m.y, g.x, g.y, 900)?.[0];
      if (to === undefined || taken.has(to)) continue;
      m.x = to % W;
      m.y = Math.floor(to / W);
      return;
    }
  }
  private around(at: { x: number; y: number }) {
    const out: { x: number; y: number }[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.engine.world.passable(at.x + dx, at.y + dy)) out.push({ x: at.x + dx, y: at.y + dy });
    return out;
  }

  private mobTick(n: Night, m: Mob) {
    const s = MOBS[m.kind], now = this.engine.tick;
    if (m.wait > 0) m.wait--;
    if (m.stride > 0) m.stride--;
    if (s.boss && now >= m.dirgeAt) {
      m.dirgeAt = now + ticks(12);
      n.fires = n.fires.map((f) => Math.max(0, f - 9));
      for (const w of n.wardens.values()) this.gp.say(w.p, 'The Cantor’s dirge beats the flames down.', 'bad');
    }
    if (!m.inside) {
      const door = n.chapel.doors[m.door]!;
      // beside the door on its outer side
      const atDoor = cheb(m, door) <= 1 && cheb(m, door.inside) === 2;
      if (!atDoor) return this.stepTo(n, m, [door.outside, ...this.around(door.outside).filter((q) => cheb(q, door) <= 1 && cheb(q, door.inside) === 2)]);
      if (n.doors[m.door]! > 0) {
        if (m.wait > 0) return;
        m.wait = s.speed;
        this.swings.push([n, [0, m.id, 0, m.id]]);
        n.doors[m.door] = Math.max(0, n.doors[m.door]! - s.batter);
        if (!n.doors[m.door]) for (const w of n.wardens.values()) this.gp.say(w.p, `The ${LONGNIGHT_DOORS[m.door]!.toLowerCase()} door is broken in!`, 'bad');
        return;
      }
      if (m.stride > 0) return;
      const inside = door.inside;
      if ([...n.mobs.values()].some((o) => o !== m && o.x === inside.x && o.y === inside.y)) return;
      m.x = inside.x;
      m.y = inside.y;
      m.inside = true;
      m.stride = s.step;
      return;
    }
    if (s.snuffs) {
      const lit = n.chapel.fires.map((f, i) => ({ f, i })).filter(({ i }) => n.fires[i]! > 0).sort((a, b) => cheb(a.f, m) - cheb(b.f, m))[0];
      if (lit) {
        if (cheb(m, lit.f) > 1) return this.stepTo(n, m, this.around(lit.f));
        if (m.wait > 0) return;
        m.wait = s.speed;
        this.swings.push([n, [0, m.id, 0, m.id]]);
        n.fires[lit.i] = Math.max(0, n.fires[lit.i]! - 5);
        return;
      }
    }
    const w = [...n.wardens.values()].filter((o) => !o.down).sort((a, b) => cheb(a.p, m) - cheb(b.p, m))[0];
    if (!w) return;
    if (cheb(m, w.p) > 1) return this.stepTo(n, m, this.around(w.p));
    if (m.wait > 0) return;
    m.wait = s.speed;
    this.swings.push([n, [0, m.id, 1, w.id]]);
    this.hurt(n, w, this.rand() < 0.75 ? Math.max(1, Math.round(s.hit * (0.5 + this.rand() * 0.5))) : 0);
  }

  /* ----- each tick ----- */

  tick() {
    const now = this.engine.tick;
    for (const [id, p] of this.company) if (this.engine.players.get(id) !== p || !this.atCamp(p)) {
      if (this.engine.players.get(id) === p) this.gp.say(p, 'You have wandered off and left the company.', 'bad');
      this.drop(id);
    }
    if (this.countdownAt !== null) {
      if (now >= this.countdownAt && this.freeSlot() >= 0) {
        const who = [...this.company.values()];
        this.company.clear();
        this.countdownAt = null;
        this.begin(who);
      } else if (now % 2 === 0) this.tellCompany();
    }
    for (const n of this.nights) if (n) this.nightTick(n);
    this.send();
  }

  private nightTick(n: Night) {
    const now = this.engine.tick;
    // still crossing
    if (n.wardens.size < n.total) return;
    if (!n.fighting) {
      if (now >= n.nextAt) this.callWave(n);
    } else if (n.coming.length && now >= n.spawnAt) {
      this.spawn(n);
      n.spawnAt = now + Math.max(2, 5 - n.total);
    }
    n.fires = n.fires.map((f) => Math.max(0, f - (n.fighting ? BURN : BURN_LULL)));
    const dark = n.fires.every((f) => f <= 0);
    if (!dark) n.darkAt = null;
    else if (n.darkAt === null) {
      n.darkAt = now + DARK_GRACE;
      for (const w of n.wardens.values()) this.gp.say(w.p, 'Every fire is out! Feed one before the dark takes the chapel.', 'bad');
    } else if (now >= n.darkAt) return this.end(n, 'dark');

    for (const w of n.wardens.values()) {
      if (w.wait > 0) w.wait--;
      if (w.down) {
        if (w.riseAt && now >= w.riseAt) this.rise(w, 50), this.gp.say(w.p, 'The Sexton’s lamp calls you back to your feet. It will not do so twice.', 'level');
        continue;
      }
      if (dark && now % 3 === 0) this.hurt(n, w, 3);
      else if (now % 3 === 0 && w.hp < LONGNIGHT_HP && n.chapel.fires.some((f, i) => n.fires[i]! > 0 && cheb(f, w.p) <= 2)) w.hp++;
      if (w.job) {
        this.work(n, w);
        continue;
      }
      let m = w.target === null ? undefined : n.mobs.get(w.target);
      if (!m) {
        w.target = null;
        // standing still, they turn on whatever comes within reach
        if (!w.p.path.length) m = [...n.mobs.values()].filter((o) => this.reaches(w, o)).sort((a, b) => cheb(a, w.p) - cheb(b, w.p))[0];
        if (!m) continue;
        w.target = m.id;
      }
      if (this.reaches(w, m)) {
        w.p.path = [];
        if (w.wait <= 0) {
          w.wait = w.bow ? BOW.speed : SWORD.speed;
          this.strike(n, w, m, 1, false);
        }
      } else if (!this.walkBeside(w, m, m.inside ? 1 : 2)) w.target = null;
    }

    for (const m of n.mobs.values()) this.mobTick(n, m);

    const standing = [...n.wardens.values()].filter((w) => !w.down);
    if (!standing.length) {
      const [only] = n.wardens.values();
      if (n.lamp && n.wardens.size === 1) {
        n.lamp = false;
        only!.riseAt = now + ticks(5);
      } else if (![...n.wardens.values()].some((w) => w.riseAt)) return this.end(n, 'fallen');
    }

    if (n.fighting && !n.coming.length && !n.mobs.size) {
      if (n.wave >= LONGNIGHT_WAVES) return this.end(n, 'dawn');
      n.fighting = false;
      n.nextAt = now + LULL;
      for (const w of n.wardens.values()) {
        if (w.down) this.rise(w, 50);
        w.bandages = Math.min(MAX_BANDAGES, w.bandages + 1);
        this.gp.say(w.p, `The dark draws back. Mend what you can before ${n.wave === LONGNIGHT_WAVES - 1 ? 'the last hour' : 'the next hour'}.`, 'good');
      }
    }
  }

  private send() {
    const now = this.engine.tick;
    const hits = this.hits, swings = this.swings, shots = this.shots;
    this.hits = []; this.swings = []; this.shots = [];
    const secs = (t: number) => Math.max(0, Math.ceil(((t - now) * TICK_MS) / 1000));
    for (const n of this.nights) {
      if (!n) continue;
      const fallen = [...n.wardens.values()].filter((w) => w.down).map((w): [number, string] => [w.id, w.name]);
      for (const w of n.wardens.values()) {
        const add: [number, string, number, number, number, number][] = [];
        const move: [number, number, number][] = [];
        for (const m of n.mobs.values()) {
          const was = w.seen.get(m.id), at = `${m.x},${m.y}`;
          if (was === undefined) add.push([m.id, m.kind, m.x, m.y, m.hp, m.max]);
          else if (was !== at) move.push([m.id, m.x, m.y]);
          w.seen.set(m.id, at);
        }
        if (add.length || move.length) w.p.send({ t: 'npcs', add, move, gone: [] });
        const mine = <T>(a: [Night, T][]) => a.filter(([o]) => o === n).map(([, v]) => v);
        const s = mine(swings), h = mine(hits), sh = mine(shots);
        if (s.length) w.p.send({ t: 'swings', list: s });
        if (sh.length) w.p.send({ t: 'shots', list: sh });
        if (h.length) w.p.send({ t: 'hits', list: h });
        // after the blows, so that the fallen are seen to fall
        const gone = [...w.seen.keys()].filter((id) => !n.mobs.has(id));
        if (gone.length) {
          for (const id of gone) w.seen.delete(id);
          w.p.send({ t: 'npcs', add: [], move: [], gone });
        }
        const pk: ServerPacket = {
          t: 'vigil', on: true, wave: n.wave, lull: n.fighting ? 0 : secs(n.nextAt), left: n.coming.length + n.mobs.size,
          hp: w.hp, timber: w.timber, bow: w.bow, specialS: secs(w.specialAt), bandages: w.bandages, down: w.down, kills: w.kills,
          fires: n.fires.map((f) => Math.ceil(f)), doors: n.doors.map((f) => Math.ceil(f)), dark: n.darkAt === null ? 0 : secs(n.darkAt),
          fallen, origin: [n.chapel.wood.x, n.chapel.wood.y],
        };
        const key = JSON.stringify(pk);
        if (key !== w.sent) (w.sent = key), w.p.send(pk);
      }
    }
  }

  /* ----- the end of the night ----- */

  private end(n: Night, how: How) {
    for (const w of [...n.wardens.values()]) this.leaveNight(n, w, how);
  }

  /** Out of the chapel for good, and on the way home. Safe to call twice. */
  private leaveNight(n: Night, w: Warden, how: How) {
    if (!n.wardens.delete(w.id)) return;
    n.total--;
    const held = how === 'dawn' ? LONGNIGHT_WAVES : Math.max(0, n.fighting ? n.wave - 1 : n.wave);
    const firesLit = n.fires.filter((f) => f > 0).length;
    const marks = longNightMarks(held, how === 'dawn', firesLit);
    w.p.send({ t: 'npcs', add: [], move: [], gone: [...w.seen.keys()] });
    w.p.send({ t: 'vigilend', how, waves: held, kills: w.kills, fed: w.fed, barred: w.barred, raised: w.raised, fires: firesLit, marks });
    this.transit(w.id, () => this.goHome(w, held, how, marks));
    if (!n.wardens.size) {
      n.over = true;
      if (this.nights[n.slot] === n) this.nights[n.slot] = null;
    }
  }

  private async goHome(w: Warden, held: number, how: How, marks: number) {
    const p = w.p;
    if (marks) await this.counters.addCounter(w.characterId, 'vigil_marks', marks);
    if (how === 'dawn') await this.counters.addCounter(w.characterId, 'vigil_dawns', 1);
    const best = (await this.counters.loadCounters(w.characterId)).get('vigil_best') ?? 0;
    if (held > best) await this.counters.addCounter(w.characterId, 'vigil_best', held - best);
    this.byPlayer.delete(w.id);
    // gone already: the engine saves the plot as their place, from `away`
    if (this.engine.players.get(w.id) !== p) return void (await this.store.release(w.characterId));
    p.send({ t: 'vigil', on: false });
    p.path = [];
    p.gear = null;
    p.rootUntil = p.slowUntil = 0;
    p.energy = w.back.energy;
    this.engine.teleport(w.id, w.back.x, w.back.y);
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send({ t: 'gear', id: p.id, eq: Array<null>(EQUIP_SLOTS.length).fill(null) });
    await this.gp.join(p, w.characterId, w.back.hp, w.mode, w.role, p.look ?? null);
    const d = this.gp.data.get(w.id);
    if (d) for (const [k, b] of w.boosts) if (b.left > 0) d.boosts.set(k as never, { amount: b.amount, until: this.engine.tick + b.left });
    if (d && w.boosts.length) this.gp.sendBoosts(p, d);
    p.away = null;
    p.dirty = true;
    await this.store.release(w.characterId);
    this.gp.say(p, marks ? `You are back with the Sexton, and your own things. ${marks} Vigil Marks are yours.` : 'You are back with the Sexton, and your own things.', 'level');
  }

  /** The engine is about to take this player out of the world: a logout, a lost signal, a restart. */
  quit(id: number): Promise<void> | undefined {
    this.drop(id);
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const n = this.byPlayer.get(id), w = n?.wardens.get(id);
    this.byPlayer.delete(id);
    if (!n || !w) return;
    n.wardens.delete(id);
    n.total--;
    if (!n.wardens.size && this.nights[n.slot] === n) this.nights[n.slot] = null;
    await this.store.release(w.characterId).catch((err: unknown) => this.log(err, 'vault not released'));
  }
}

function cheb(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
