import { VIEW_DISTANCE, hitChance, maxHit, defenceRoll, round2, combatXp, hitpointsXp, TICK_MS, deepwildCanFight, levelForXp, swingScale, bracketOf, type ServerPacket } from '@hollowmere/shared';
import { PATROL } from './living.js';
import type { GameData, Npc } from '@hollowmere/game-data';
import { baseKey } from '@hollowmere/game-data';
import { ARENA } from './arena.js';
import { AGGRO_RANGE, EXPOSURE, CHASE_SEARCH, DIRS, LEASH_FROM_SPAWN, WANDER_RANGE, deepwildLevel, hallOf, inDeepwild, inHall, inReach, lineOfSight, spawnMonsters, spawnBeasts, onTownGround, isWayTile, type Hall, type World } from '@hollowmere/world';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import { BOSS_GOD } from './sanctum.js';

/** Monster ids start here so they never clash with player (account) ids in packets. */
export const NPC_ID_BASE = 1_000_000_000;
const UNARMED_SPEED = 4;
const LEASH_FROM_TARGET = 12;
/** Monsters are filed by squares of this many tiles. */
const CELL = 32;
/** Monsters with no player this close stand still; they cost nothing until somebody comes by. */
const ACTIVE_RANGE = 40;
const HP_REGEN_TICKS = 100;
/** Weapon traits that make each weapon type play differently. */
const CRIT = { dagger: 0.05 } as Record<string, number>;
const PIERCE = { mace: 0.15, crossbow: 0.2 } as Record<string, number>;
/** Thrown blades: how often one is recovered, how often a knife opens a wound, and the shards an Aether-Vane burns. */
export const THROWN_BACK = 0.6;
const KNIFE_BLEED = 0.15;
const SHARDS = [['tide_shard', 'water'], ['stone_shard', 'earth'], ['ember_shard', 'fire'], ['gale_shard', 'air']] as const;
/** A slower weapon lands a bigger blow, so that speed is a choice and not simply better. Tools used as weapons are left as they were. */
const weaponHit = (hit: number, type: string, speed: number) => (!type || type === 'axe' || type === 'pickaxe' ? hit : Math.round(hit * swingScale(speed)));
/** Elemental staves against a creature's weakness or resistance. */
export const ELEMENT_WEAK = 1.3;
export const ELEMENT_RESIST = 0.7;
/* Quest bosses: after this many attacks of one kind they learn it and defend it this much better; in the last
   quarter of their strength they hit this much harder (and a tick quicker). */
export const LEAN = 8;
export const GUARD_FACTOR = 1.25;
export const ENRAGE_HIT = 2;
/* Stagger. A boss, or a creature with a weakness, has poise: blows wear it down, the element it fears three times as
   fast, and when it gives way the creature reels: it cannot strike, any blow it was drawing up is lost, and it is
   easier to hurt. It then keeps its feet for a while. */
export const POISE = { boss: 0.35, other: 0.6, least: 10, counter: 3, relic: 1.5, ticks: 5, steady: 30, regain: 12, relicBonus: 1.35, bonus: 1.2, rift: 0.15 };
export const poiseOf = (def: Npc) => (def.slam || def.weakness ? Math.max(POISE.least, Math.round(def.hitpoints * (def.slam ? POISE.boss : POISE.other))) : 0);
/** A creature's weakness struck leaves it open to everyone for this long: its defence down a tenth. */
const EXPOSED_TICKS = 10;
/** A whip opens a wound now and then, up to this many at once, and drinks a little of what it takes. */
export const WHIP = { bleed: 0.2, stacks: 3, leech: 0.08 };
/** A boss takes a helper as having earned the kill who dealt this much of its strength. */
export const SHARE = 0.1;
/** How far a lane sweep reaches past the one it is aimed at. */
const LANE = 4;
const READS = {
  melee: 'reads your swing and turns it.',
  ranged: 'has the measure of your aim and comes for you.',
  magic: 'learns the shape of your casting and comes for you.',
};
type ShotLook = 'arrow' | 'bolt' | 'magic' | 'fire' | 'water' | 'air' | 'earth';
type Element = 'fire' | 'water' | 'air' | 'earth';
/** Everything needed to resolve one attack. */
export interface AttackProfile {
  style: 'melee' | 'ranged' | 'magic';
  range: number;
  speed: number;
  accuracy: number;
  maxHit: number;
  /** Skill that earns XP for the hit. */
  skill: string;
  crit: number;
  pierce: number;
  element?: Element;
  shot?: ShotLook;
  /** Player bows and crossbows need ammunition: which kind, and the stack this shot will use. */
  needsAmmo?: 'arrow' | 'bolt' | 'thrown';
  ammoItem?: string;
}

export type Style = 'attack' | 'strength' | 'defence';
export interface Monster {
  /** A boss's warned blow: who it is aimed at and the tiles it will fall on. */
  warned?: { id: number; tiles: [number, number][]; wide: boolean };
  /** Poise left (undefined is full), when it was last struck, and until when it reels, is open, or keeps its feet. */
  poise?: number;
  /** How much of its stance each player has worn away. */
  reeled?: Map<number, number>;
  struckAt?: number;
  staggerUntil?: number;
  steadyUntil?: number;
  exposedUntil?: number;
  swung?: number;
  /** A boss's warned blows so far (every other one is wide). */
  blows?: number;
  /** The style its target has been using, and for how many attacks running. */
  lean?: { style: AttackProfile['style']; n: number };
  /** The style it has learnt, and now turns aside. */
  guard?: AttackProfile['style'];
  /** A boss near the end of its strength. */
  enraged?: boolean;
  id: number;
  def: Npc;
  x: number;
  y: number;
  sx: number;
  sy: number;
  hp: number;
  dead: boolean;
  respawnAt: number;
  target: number | null;
  timer: number;
  /** Held to the spot (it can still strike) until this tick. */
  rootUntil?: number;
  /** Set by the Relicblades: stunned, or its guard broken, until these ticks. */
  stunUntil?: number;
  sunderUntil?: number;
  /** Drops of damage still to come from a bleeding torc. */
  bleed?: { left: number; at: number; deep?: number } | undefined;
  damage: Map<number, number>;
  /** A mutated creature gathering a great blast (engine/arena.ts): when it lands, and the harm that breaks it. */
  channel?: { at: number; left: number; tiles: [number, number][] } | undefined;
  /** Harm done to it by other creatures (the Sanctum's war), which counts against a player's claim. */
  strife?: number;
  /** Who has already held their blow for this beast's Tame Window (engine/beasts.ts). */
  held?: Set<number>;
  /** An Elder that answered a contract kill, or a creature summoned for an event: gone for good at this tick, or when it falls. */
  until?: number;
  /** Summoned for an event, and whether it leaves anything behind. */
  summoned?: { drops: boolean };
}
interface Fighter {
  target: number | null;
  timer: number;
  style: Style;
  /** Shots loosed, for the bows that do something every few. */
  loosed?: number;
  regenAt: number;
  seen: Map<number, [number, number]>;
}

export { hitChance };

/** How long an Elder waits to be fought before it wanders off. */
const ELDER_TICKS = 300;

export class Combat {
  readonly monsters = new Map<number, Monster>();
  /** Where each creature of the realm lives, leaving out whatever an event has called up. */
  *spawns() {
    for (const m of this.monsters.values()) if (!m.def.key.startsWith('event_')) yield { key: m.def.key, x: m.sx, y: m.sy };
  }
  readonly fighters = new Map<number, Fighter>();
  private readonly occupied = new Set<number>();
  /** Living monsters by the square they stand in, the fallen awaiting respawn, and those with a target. */
  private readonly cells = new Map<number, Set<Monster>>();
  private readonly dead = new Set<Monster>();
  private readonly engaged = new Set<Monster>();
  private readonly elders = new Set<number>();
  private nextElder = NPC_ID_BASE + 1_000_000;
  private hits: [0 | 1, number, number, number, number, number][] = [];
  private poises: [number, number, number, number, number, number][] = [];
  private swings: [0 | 1, number, 0 | 1, number, number, number][] = [];
  private shots: { from: [0 | 1, number]; to: [0 | 1, number]; look: ShotLook; x: number; y: number }[] = [];

  private readonly hall: Hall | null;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly rand: () => number = Math.random) {
    this.hall = hallOf(engine.world.data);
    const byKey = new Map(game.npcs.map((n) => [n.key, n]));
    const wild = spawnMonsters(this.world);
    // the tameable herds go on the end, so that no other creature's number changes
    [...wild, ...spawnBeasts(this.world, new Set(wild.map((s) => s.y * this.world.W + s.x)))].forEach((s, i) => {
      const def = byKey.get(s.kind);
      if (!def) return;
      const id = NPC_ID_BASE + i;
      const m: Monster = { id, def, x: s.x, y: s.y, sx: s.x, sy: s.y, hp: def.hitpoints, dead: false, respawnAt: 0, target: null, timer: 0, damage: new Map() };
      this.monsters.set(id, m);
      this.occupied.add(s.y * this.world.W + s.x);
      this.file(m);
    });
  }
  /** Puts an Elder of a creature down beside a square. False if there is no room. */
  spawnElder(kind: string, x: number, y: number) {
    const base = this.game.npcs.find((n) => n.key === kind);
    if (!base) return false;
    return !!this.place({
      ...base, key: `elder_${kind}`, name: `Elder ${base.name.toLowerCase()}`, combatLevel: Math.ceil(base.combatLevel * 1.3),
      hitpoints: Math.round(base.hitpoints * 2.5), attack: Math.round(base.attack * 1.2), defence: Math.round(base.defence * 1.2), maxHit: base.maxHit + 2, aggressive: false,
      drops: base.drops.map((e) => (e.item === 'coins' ? { ...e, min: e.min * 4, max: e.max * 4 } : { ...e, chance: Math.min(1, e.chance * 3) })),
    }, x, y, ELDER_TICKS);
  }
  /** A passing creature put down beside a spot: gone when it falls, or after `ticks` with nobody on it. */
  place(def: Npc, x: number, y: number, ticks: number): Monster | null {
    const beside = DIRS.find(([dx, dy]) => this.world.passable(x + dx, y + dy) && !this.occupied.has((y + dy) * this.world.W + x + dx) && !this.playerAt(x + dx, y + dy));
    if (!beside) return null;
    const id = this.nextElder++, i = x + beside[0], j = y + beside[1];
    const m: Monster = { id, def, x: i, y: j, sx: i, sy: j, hp: def.hitpoints, dead: false, respawnAt: 0, target: null, timer: 0, damage: new Map(), until: this.engine.tick + ticks };
    this.monsters.set(id, m);
    this.elders.add(id);
    this.occupied.add(j * this.world.W + i);
    this.file(m);
    return m;
  }
  /** Moves a placed creature's post and takes it a step that way (the Deepwild's patrol). */
  march(m: Monster, x: number, y: number) {
    if (!this.world.passable(x, y)) return;
    m.sx = x;
    m.sy = y;
    const to = this.world.pathTo(m.x, m.y, x, y, 900)?.[0];
    if (to === undefined) return;
    const tx = to % this.world.W, ty = Math.floor(to / this.world.W);
    if (!this.occupied.has(to) && !this.playerAt(tx, ty)) this.moveTo(m, tx, ty);
  }
  /** One creature's blow on another. */
  private clash(m: Monster, foe: Monster) {
    const a = this.monsterProfile(m);
    const dmg = this.roll1(a, this.monsterDefence(foe, a.style), foe.hp);
    this.swings.push([0, m.id, 0, foe.id, m.x, m.y]);
    foe.hp -= dmg;
    foe.strife = (foe.strife ?? 0) + dmg;
    this.hits.push([0, foe.id, dmg, foe.hp, foe.x, foe.y]);
    if (foe.hp <= 0) this.kill(foe);
  }
  /** A great blast from a creature lands on a player. */
  blast(p: PlayerState, dmg: number, from: number) {
    this.damagePlayer(p, dmg, from, null);
  }
  /** Creatures put down for an event, round a square. Returns how many found room. */
  summon(kind: string, x: number, y: number, count: number, opts: { minutes: number; drops: boolean; hostile: boolean }) {
    const base = this.game.npcs.find((n) => n.key === kind);
    if (!base) return 0;
    // its own key, so that it counts towards no quest and sets off nothing that belongs to the real one
    const def: Npc = { ...base, key: `event_${kind}`, aggressive: opts.hostile, quest: undefined };
    let put = 0;
    for (let r = 1; r <= 8 && put < count; r++) {
      for (let dy = -r; dy <= r && put < count; dy++) {
        for (let dx = -r; dx <= r && put < count; dx++) {
          const i = x + dx, j = y + dy;
          // every other square, so that they can be told apart and walked between
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % 2 || !this.world.passable(i, j) || this.occupied.has(j * this.world.W + i) || this.playerAt(i, j)) continue;
          const id = this.nextElder++;
          const m: Monster = { id, def, x: i, y: j, sx: i, sy: j, hp: def.hitpoints, dead: false, respawnAt: 0, target: null, timer: 0, damage: new Map(), until: this.engine.tick + Math.round((opts.minutes * 60_000) / TICK_MS), summoned: { drops: opts.drops } };
          this.monsters.set(id, m);
          this.elders.add(id);
          this.occupied.add(j * this.world.W + i);
          this.file(m);
          put++;
        }
      }
    }
    return put;
  }
  remove(m: Monster) {
    this.elders.delete(m.id);
    this.engaged.delete(m);
    this.occupied.delete(m.y * this.world.W + m.x);
    this.unfile(m);
    this.monsters.delete(m.id);
    for (const f of this.fighters.values()) if (f.target === m.id) f.target = null;
  }
  summonedCount() {
    return [...this.elders].filter((id) => this.monsters.get(id)?.summoned).length;
  }
  clearSummoned() {
    let n = 0;
    for (const id of this.elders) {
      const m = this.monsters.get(id);
      if (!m?.summoned) continue;
      this.gp.magic?.forget(id);
      this.remove(m);
      n++;
    }
    return n;
  }
  private get world(): World {
    return this.engine.world;
  }
  private cellOf(x: number, y: number) {
    return Math.floor(y / CELL) * 4096 + Math.floor(x / CELL);
  }
  private file(m: Monster) {
    const key = this.cellOf(m.x, m.y);
    let set = this.cells.get(key);
    if (!set) this.cells.set(key, (set = new Set()));
    set.add(m);
  }
  private unfile(m: Monster) {
    this.cells.get(this.cellOf(m.x, m.y))?.delete(m);
  }
  /** The keys of the squares that come within `range` of a spot. */
  private cellsAround(x: number, y: number, range: number, into: Set<number>) {
    for (let cy = Math.floor((y - range) / CELL); cy <= Math.floor((y + range) / CELL); cy++)
      for (let cx = Math.floor((x - range) / CELL); cx <= Math.floor((x + range) / CELL); cx++) into.add(cy * 4096 + cx);
    return into;
  }
  private cheb(ax: number, ay: number, bx: number, by: number) {
    return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
  }
  private roll(min: number, max: number) {
    return min + Math.floor(this.rand() * (max - min + 1));
  }

  join(p: PlayerState) {
    this.fighters.set(p.id, { target: null, timer: 0, style: 'attack', regenAt: this.engine.tick + HP_REGEN_TICKS, seen: new Map() });
  }
  /** The players who have this one as their target. */
  huntersOf(id: number) {
    return this.monsters.has(id) ? [] : [...this.fighters].filter(([, f]) => f.target === id).map(([hunter]) => hunter);
  }
  hunt(hunterId: number, targetId: number) {
    const f = this.fighters.get(hunterId);
    if (f) f.target = targetId;
  }
  leave(id: number) {
    this.fighters.delete(id);
    for (const m of this.engaged) if (m.target === id) this.giveUp(m, id);
  }
  /** Walking somewhere else stops the player attacking. */
  stop(id: number) {
    const f = this.fighters.get(id);
    if (f) f.target = null;
  }
  setStyle(id: number, style: Style) {
    const f = this.fighters.get(id);
    if (f) f.style = style;
  }
  attack(p: PlayerState, npcId: number) {
    const mine = this.gp.data.get(p.id);
    if (mine && this.gp.reaping(mine)) return this.reap(p, npcId);
    if (npcId < NPC_ID_BASE) return this.attackPlayer(p, npcId);
    const f = this.fighters.get(p.id);
    const m = this.monsters.get(npcId);
    if (!f || !m || m.dead) return this.gp.say(p, 'There is nothing to attack there.', 'bad');
    if (this.cheb(p.x, p.y, m.x, m.y) > VIEW_DISTANCE) return this.gp.say(p, "That's too far away.", 'bad');
    if (m.def.quest && !this.gp.data.get(p.id)?.deeds.has(m.def.quest)) return this.gp.say(p, `${m.def.name} takes no notice of you. You have no quarrel with it yet.`, 'bad');
    f.target = npcId;
    this.gp.beasts?.dismount(p, 'You drop from the saddle to fight.');
    this.gp.cancelAction(p.id);
  }

  /** Why `p` may not fight `o` right now, or null if they may. */
  pvpBlocked(p: PlayerState, o: PlayerState) {
    const a = this.gp.data.get(p.id), b = this.gp.data.get(o.id);
    if (!a || !b) return 'There is nobody there.';
    if (!inDeepwild(this.world, p.x, p.y)) return 'You can only fight other players in the Deepwild.';
    if (!inDeepwild(this.world, o.x, o.y)) return `${o.name} is safe outside the Deepwild.`;
    // The deeper you both stand, the wider the gap in combat levels that may fight; the shallower of the two decides.
    const mine = this.combatLevel(a.xp), theirs = this.combatLevel(b.xp);
    const myDepth = deepwildLevel(this.world, p.x, p.y), theirDepth = deepwildLevel(this.world, o.x, o.y);
    const reach = bracketOf(Math.min(myDepth, theirDepth))!.combatLevelDelta, gap = Math.abs(mine - theirs);
    if (!deepwildCanFight(mine, myDepth, theirs, theirDepth)) return `${o.name} is ${gap} combat levels from you, and this far in only ${reach} apart may fight. You must both move deeper into the Deepwild.`;
    return this.gp.pvp.blocked(p, o);
  }
  private attackPlayer(p: PlayerState, targetId: number) {
    const f = this.fighters.get(p.id);
    const o = this.engine.players.get(targetId);
    if (!f || !o || o.id === p.id) return this.gp.say(p, 'There is nobody there.', 'bad');
    const why = this.pvpBlocked(p, o);
    if (why) return this.gp.say(p, why, 'bad');
    f.target = o.id;
    this.gp.cancelAction(p.id);
  }

  /** Combat level, the same formula the game shows. */
  combatLevel(xp: Record<string, number>) {
    const l = (k: string) => levelForXp(xp[k] ?? 0);
    return Math.max(3, Math.floor(((l('attack') + l('strength') + l('defence') + l('hitpoints')) / 4) * 1.15));
  }
  private weapon(id: number) {
    const d = this.gp.data.get(id);
    const w = d?.inv.equipment[0];
    return w && this.gp.itemOpen(d!, w.item) ? this.game.itemMap.get(w.item)?.equip : undefined;
  }
  /** Sum of a stat across everything the player wears, weapon included. */
  bonus(id: number, stat: 'accuracy' | 'strength' | 'rangedAccuracy' | 'rangedStrength' | 'magicAccuracy' | 'magicDamage' | 'defence' | 'magicDefence') {
    const d = this.gp.data.get(id);
    let n = 0;
    for (const s of d?.inv.equipment ?? []) if (s && this.gp.itemOpen(d!, s.item)) n += this.game.itemMap.get(s.item)?.equip?.[stat] ?? 0;
    return round2(n);
  }
  /** How this player attacks right now, from their weapon, worn bonuses and levels. */
  profile(p: PlayerState, style: Style = 'attack'): AttackProfile {
    let a = this.bare(p, style);
    const d = this.gp.data.get(p.id)!, dull = this.gp.wear.factor(d, d.inv.equipment[0]?.item);
    if (dull !== 1) a = { ...a, accuracy: a.accuracy * dull, maxHit: Math.floor(a.maxHit * dull) };
    return this.gp.has(d, 'fury') ? { ...a, maxHit: Math.round(a.maxHit * 1.08) } : a;
  }
  private bare(p: PlayerState, style: Style): AttackProfile {
    const d = this.gp.data.get(p.id)!;
    const lv = (k: string) => levelForXp(d.xp[k] ?? 0);
    const boost = (e: Parameters<Gameplay['boost']>[1]) => this.gp.boost(p.id, e);
    const w = this.weapon(p.id);
    const kind = w?.style ?? 'melee';
    const type = w?.weaponType ?? '';
    const base = { speed: w?.speedTicks ?? UNARMED_SPEED, crit: CRIT[type] ?? 0, pierce: PIERCE[type] ?? 0 };
    if (kind === 'ranged') {
      // a thrown blade is its own ammunition, and has its strength already
      if (type === 'knife' || type === 'dart') {
        const held = d.inv.equipment[0]!.item;
        const left = d.inv.inventory.some((s) => s?.item === held);
        return { ...base, element: this.gp.magic?.dipElement(p.id, held), style: 'ranged', range: w!.range, skill: 'ranged', accuracy: lv('ranged') + boost('arcane') + boost('accuracy') + this.bonus(p.id, 'rangedAccuracy'), maxHit: weaponHit(maxHit(lv('ranged') + boost('arcane'), round2(this.bonus(p.id, 'rangedStrength'))), type, base.speed), shot: 'bolt', needsAmmo: 'thrown', ...(left ? { ammoItem: held } : {}) };
      }
      const need = type === 'crossbow' ? 'bolt' : 'arrow';
      let ammoItem: string | undefined;
      let ammoStr = -1;
      for (const s of d.inv.inventory) {
        const a = s ? this.game.itemMap.get(s.item)?.ammo : undefined;
        if (a && a.kind === need && a.level <= this.gp.reach(d, 'ranged') && a.rangedStrength >= ammoStr) { ammoItem = s!.item; ammoStr = a.rangedStrength; }
      }
      return { ...base, element: this.gp.magic?.dipElement(p.id, d.inv.equipment[0]!.item), style: 'ranged', range: w!.range, skill: 'ranged', accuracy: lv('ranged') + boost('arcane') + boost('accuracy') + this.bonus(p.id, 'rangedAccuracy'), maxHit: weaponHit(maxHit(lv('ranged') + boost('arcane'), round2(this.bonus(p.id, 'rangedStrength') + Math.max(0, ammoStr))), type, base.speed), shot: need, needsAmmo: need, ...(ammoItem ? { ammoItem } : {}) };
    }
    if (kind === 'magic') return { ...base, style: 'magic', range: w!.range, skill: 'magic', accuracy: lv('magic') + boost('arcane') + this.bonus(p.id, 'magicAccuracy'), maxHit: Math.round(maxHit(lv('magic') + boost('arcane'), this.bonus(p.id, 'magicDamage')) * Math.max(w!.element === 'fire' ? this.gp.fair?.fireBoost(p.id) ?? 1 : 1, this.gp.magic?.vialBoost(p.id, w!.element) ?? 1)), element: w!.element, shot: w!.element ?? 'magic' };
    /* a tube of wrapping paper hurts nobody */
    if (this.gp.data.get(p.id)?.inv.equipment[0]?.item === 'holly_tube') return { ...base, style: 'melee', range: 1, skill: style, accuracy: 0, maxHit: 0 };
    return { ...base, style: 'melee', range: 1, skill: style, accuracy: lv('attack') + boost('accuracy') + this.bonus(p.id, 'accuracy'), maxHit: weaponHit(maxHit(lv('strength') + boost('strength'), this.bonus(p.id, 'strength')), type, base.speed) };
  }
  private monsterProfile(m: Monster): AttackProfile {
    const style = m.def.attackStyle;
    return { style, range: m.def.range, speed: m.def.attackSpeedTicks, skill: '', accuracy: m.def.attack, maxHit: m.def.maxHit + (m.enraged ? ENRAGE_HIT : 0), crit: 0, pierce: 0, shot: style === 'ranged' ? 'arrow' : style === 'magic' ? 'magic' : undefined };
  }
  /** A player's defence against an attack style: magic leans on Magic and magical armour. */
  private playerDefence(id: number, style: AttackProfile['style']) {
    const d = this.gp.data.get(id)!;
    const lv = (k: string) => levelForXp(d.xp[k] ?? 0);
    return defenceRoll(lv('defence') + this.gp.boost(id, 'defence'), lv('magic'), this.bonus(id, 'defence'), this.bonus(id, 'magicDefence'), style);
  }
  /** Creatures defend less well against magic. */
  private monsterDefence(m: Monster, style: AttackProfile['style']) {
    const guard = m.sunderUntil! > this.engine.tick ? m.def.defence * 0.8 : m.def.defence;
    return (style === 'magic' ? guard * 0.8 : guard) * (m.guard === style ? GUARD_FACTOR : 1) * (m.exposedUntil! > this.engine.tick ? 0.9 : 1);
  }

  /* ----- what the Shattered Sanctum needs (engine/sanctum.ts) ----- */
  private guardianList: Monster[] | null = null;
  guardians() {
    return (this.guardianList ??= [...this.monsters.values()].filter((m) => BOSS_GOD[m.def.key]));
  }
  monster(id: number) {
    return this.monsters.get(id);
  }
  /** A blow that no roll softens. */
  hurt(p: PlayerState, dmg: number, npcId: number) {
    this.damagePlayer(p, dmg, npcId, null);
  }
  heal(p: PlayerState, hp: number) {
    const d = this.gp.data.get(p.id);
    if (!d) return;
    const max = levelForXp(d.xp.hitpoints ?? 0);
    d.hp = Math.min(max, d.hp + hp);
    p.send({ t: 'hp', hp: d.hp, max });
  }
  mend(m: Monster, hp: number) {
    m.hp = Math.min(m.def.hitpoints, m.hp + hp);
  }
  /** Up to `n` other creatures standing next to this one. */
  beside(of: Monster, n: number) {
    const out: Monster[] = [];
    for (const key of this.cellsAround(of.x, of.y, 1, new Set())) for (const m of this.cells.get(key) ?? []) if (m !== of && !m.dead && this.cheb(m.x, m.y, of.x, of.y) <= 1 && out.length < n) out.push(m);
    return out;
  }
  /** Damage a player does to a creature, with what it earns them. */
  splash(m: Monster, p: PlayerState, amount: number) {
    const d = this.gp.data.get(p.id), f = this.fighters.get(p.id);
    if (!d || !f || m.dead) return;
    const dmg = Math.min(m.hp, amount);
    if (m.target === null) this.engage(m, p.id);
    m.hp -= dmg;
    m.damage.set(p.id, (m.damage.get(p.id) ?? 0) + dmg);
    this.hits.push([0, m.id, dmg, m.hp, m.x, m.y]);
    // what the weapon in the hand trains: a bow's special is Ranged, whatever melee style is set
    void this.gp.awardXp(p, d, this.profile(p, f.style).skill, combatXp(dmg));
    void this.gp.awardXp(p, d, 'hitpoints', hitpointsXp(dmg));
    if (m.hp <= 0) return this.kill(m);
    // the last quarter of a boss: quicker, harder, and its warned blows come sooner
    if (m.def.slam && !m.enraged && m.hp <= m.def.hitpoints / 4) {
      m.enraged = true;
      for (const id of m.damage.keys()) {
        const q = this.engine.players.get(id);
        if (q && m.def.cry) this.gp.say(q, m.def.cry, 'bad');
      }
    }
  }
  /** Whether a straight shot from a to b is clear. */
  lineOfSight(ax: number, ay: number, bx: number, by: number) {
    return lineOfSight(this.world, ax, ay, bx, by);
  }
  /** Can an attacker at (ax, ay) with this range hit a target at (bx, by)? (The rule is shared with the client's ground markers.) */
  inReach(ax: number, ay: number, bx: number, by: number, range: number) {
    return inReach(this.world, ax, ay, bx, by, range);
  }
  /** Rolls one attack; returns the damage (0 for a miss). */
  private roll1(a: AttackProfile, defence: number, hpLeft: number, weakness?: string, resist?: string) {
    if (!a.maxHit || this.rand() >= hitChance(a.accuracy, defence * (1 - a.pierce))) return 0;
    let dmg = this.roll(1, a.maxHit);
    if (a.crit && this.rand() < a.crit) dmg *= 2;
    if (a.element && a.element === weakness) dmg = Math.round(dmg * ELEMENT_WEAK);
    else if (a.element && a.element === resist) dmg = Math.max(1, Math.round(dmg * ELEMENT_RESIST));
    return Math.min(hpLeft, dmg);
  }
  /** Moves `p` toward a spot it can attack the target from; false if there is none. */
  private approach(p: PlayerState, tx: number, ty: number, range: number) {
    if (p.path.length && this.engine.tick % 2) return true;
    const path = this.world.findPath(p.x, p.y, (x, y) => this.inReach(x, y, tx, ty, range), 3000);
    if (!path) return false;
    p.path = path;
    return true;
  }

  tick() {
    const now = this.engine.tick;
    for (const m of this.dead) {
      if (now >= m.respawnAt && !this.occupied.has(m.sy * this.world.W + m.sx)) {
        this.dead.delete(m);
        m.dead = false;
        m.hp = m.def.hitpoints;
        m.x = m.sx;
        m.y = m.sy;
        this.occupied.add(m.y * this.world.W + m.x);
        this.file(m);
      }
    }
    // Only monsters near a player act. They are gathered first, so one that wanders into the next square is not ticked twice.
    const near = new Set<number>();
    for (const p of this.engine.players.values()) this.cellsAround(p.x, p.y, ACTIVE_RANGE, near);
    for (const id of this.elders) {
      const m = this.monsters.get(id);
      if (m && (m.target !== null || now < m.until!)) continue;
      this.elders.delete(id);
      if (!m) continue;
      this.occupied.delete(m.y * this.world.W + m.x);
      this.unfile(m);
      this.monsters.delete(id);
    }
    const awake = new Set<Monster>(this.engaged);
    for (const key of near) for (const m of this.cells.get(key) ?? []) awake.add(m);
    for (const m of awake) if (!m.dead) this.monsterTick(m);
    for (const p of this.engine.players.values()) {
      const f = this.fighters.get(p.id);
      const d = this.gp.data.get(p.id);
      if (!f || !d) continue;
      if (now >= f.regenAt) {
        f.regenAt = now + Math.round((this.gp.atPeace(d) && (this.gp.has(d, 'mend') || this.gp.boost(p.id, 'mending') || (this.gp.has(d, 'hearth_warmth') && this.gp.byFire(p))) ? HP_REGEN_TICKS / 2 : HP_REGEN_TICKS) / this.gp.hearth.recovery(p.id));
        const max = levelForXp(d.xp.hitpoints ?? 0);
        if (d.hp < max) {
          d.hp++;
          p.send({ t: 'hp', hp: d.hp, max });
        }
      }
      if (f.timer > 0) f.timer--;
      if (f.target !== null) this.playerTick(p, f);
    }
    this.broadcast();
  }

  private moveTo(m: Monster, x: number, y: number) {
    this.occupied.delete(m.y * this.world.W + m.x);
    const moved = this.cellOf(x, y) !== this.cellOf(m.x, m.y);
    if (moved) this.unfile(m);
    m.x = x;
    m.y = y;
    if (moved) this.file(m);
    this.occupied.add(y * this.world.W + x);
  }
  private playerAt(x: number, y: number) {
    return this.engine.playersWithin(x, y, 0).length > 0;
  }
  /** A creature of the wild never steps into a town. Those put down inside one go where they like. */
  private barred(m: Monster, x: number, y: number) {
    return onTownGround(this.world, x, y) && !onTownGround(this.world, m.sx, m.sy);
  }
  /** Nothing starts a fight with someone in a town, or on a road short of the Deepwild. */
  private sheltered(m: Monster, p: PlayerState) {
    return this.barred(m, p.x, p.y) || (p.y >= this.world.data.deepwildY && isWayTile(this.world.tile(p.x, p.y)));
  }
  engage(m: Monster, id: number) {
    m.target = id;
    this.engaged.add(m);
  }
  private reset(m: Monster) {
    this.gp.magic?.forget(m.id);
    this.engaged.delete(m);
    m.stunUntil = 0;
    m.sunderUntil = 0;
    m.bleed = undefined;
    m.target = null;
    m.hp = m.def.hitpoints;
    m.strife = 0;
    this.calm(m);
    m.damage.clear();
    if (m.def.quest && !m.dead && !this.playerAt(m.sx, m.sy)) this.moveTo(m, m.sx, m.sy);
  }

  /**
   * The one it was after is gone. If someone else is still fighting it, it turns on them with its wounds;
   * with nobody left, it goes back to full health.
   */
  private giveUp(m: Monster, gone: number) {
    for (const [id, f] of this.fighters) {
      if (id === gone || f.target !== m.id) continue;
      const p = this.engine.players.get(id);
      if (!p || (this.gp.data.get(id)?.hp ?? 0) <= 0 || this.cheb(m.x, m.y, p.x, p.y) > LEASH_FROM_TARGET) continue;
      m.target = id;
      m.damage.delete(gone);
      m.warned = undefined;
      return;
    }
    this.reset(m);
  }

  /** Dressed or ringed as one of a Sanctum faction's own, so its zealots do not start on you. */
  private guised(d: PlayerData, key: string) {
    const faction = key === 'solari_zealot' ? 'sun_guise' : key === 'umbral_zealot' ? 'shadow_guise' : key === 'tempest_zealot' ? 'storm_guise' : null;
    return !!faction && (this.gp.has(d, faction) || this.gp.has(d, 'all_guise'));
  }
  /** Living creatures a warband may be told about: those within `range` of a spot. */
  near(x: number, y: number, range: number) {
    const found: Monster[] = [];
    for (const key of this.cellsAround(x, y, range, new Set())) for (const m of this.cells.get(key) ?? []) if (!m.dead && this.cheb(m.x, m.y, x, y) <= range) found.push(m);
    return found;
  }
  /** A warband beast's blow. It counts towards its master's claim on the kill and pays no XP. */
  beastBlow(p: PlayerState, m: Monster, dmg: number) {
    if (m.dead) return;
    if (m.target === null) {
      this.engage(m, p.id);
      m.timer = Math.max(m.timer, 2);
    }
    const n = Math.min(m.hp, dmg);
    m.hp -= n;
    m.damage.set(p.id, (m.damage.get(p.id) ?? 0) + n);
    this.hits.push([0, m.id, n, m.hp, m.x, m.y]);
    if (m.hp <= 0) this.kill(m);
  }

  /** Damage from jewellery: it gives no XP and no claim on the kill, and never finishes a beast by itself. */
  private nick(m: Monster, dmg: number) {
    const n = Math.min(m.hp - 1, dmg);
    if (n <= 0) return false;
    m.hp -= n;
    this.hits.push([0, m.id, n, m.hp, m.x, m.y]);
    return true;
  }

  private monsterTick(m: Monster) {
    if (m.bleed && this.engine.tick >= m.bleed.at) {
      this.nick(m, m.bleed.deep ?? 1);
      m.bleed = --m.bleed.left > 0 ? { ...m.bleed, at: this.engine.tick + 2 } : undefined;
    }
    const target = m.target === null ? undefined : this.engine.players.get(m.target);
    if (m.target !== null && !target) this.giveUp(m, m.target);
    if (!target) {
      const strayed = this.cheb(m.x, m.y, m.sx, m.sy);
      // Past its leash it can't hold a fight, so it picks none until it is back.
      if (m.def.aggressive && strayed <= LEASH_FROM_SPAWN) {
        for (const p of this.engine.playersWithin(m.x, m.y, AGGRO_RANGE + EXPOSURE.notice)) {
          // without a light in the dark they are noticed from further off
          if (this.cheb(m.x, m.y, p.x, p.y) > AGGRO_RANGE + this.gp.living.noticed(p.id)) continue;
          const d = this.gp.data.get(p.id);
          const unseen = d && this.combatLevel(d.xp) > m.def.combatLevel && this.gp.has(d, 'unseen');
          if (d && !unseen && !this.sheltered(m, p) && !this.guised(d, m.def.key) && this.combatLevel(d.xp) < m.def.combatLevel * 2 && !this.gp.beasts?.slipsPast(p, m)) {
            this.engage(m, p.id);
            m.timer = 1;
            return;
          }
        }
      }
      const foe = this.gp.arena.rival(m, ARENA.sight);
      if (foe && strayed <= LEASH_FROM_SPAWN) {
        if (m.stunUntil! > this.engine.tick) return;
        if (m.timer > 0) m.timer--;
        if (this.inReach(m.x, m.y, foe.x, foe.y, m.def.range)) {
          if (m.timer === 0) { m.timer = m.def.attackSpeedTicks; this.clash(m, foe); }
          return;
        }
        const to = this.world.findPath(m.x, m.y, (x, y) => this.inReach(x, y, foe.x, foe.y, m.def.range), CHASE_SEARCH)?.[0];
        if (to !== undefined && !this.occupied.has(to) && !this.playerAt(to % this.world.W, Math.floor(to / this.world.W))) this.moveTo(m, to % this.world.W, Math.floor(to / this.world.W));
        return;
      }
      if (strayed > WANDER_RANGE) return this.walkHome(m);
      // A quest boss waits in its lair, where the one sent for it can find it.
      if (!m.def.quest && this.rand() < 0.12) {
        const [dx, dy] = DIRS[Math.floor(this.rand() * 8)]!;
        const nx = m.x + dx, ny = m.y + dy;
        if (this.world.canStep(m.x, m.y, dx, dy) && this.cheb(nx, ny, m.sx, m.sy) <= WANDER_RANGE && !this.barred(m, nx, ny) && !inHall(this.hall, nx, ny, 1) && !this.occupied.has(ny * this.world.W + nx) && !this.playerAt(nx, ny)) this.moveTo(m, nx, ny);
      }
      return;
    }
    // stunned, or winding up a great blow: it stands where it is
    if (m.stunUntil! > this.engine.tick || this.gp.sanctum?.winding(m.id)) return;
    const dist = this.cheb(m.x, m.y, target.x, target.y);
    if (this.cheb(m.x, m.y, m.sx, m.sy) > LEASH_FROM_SPAWN || dist > LEASH_FROM_TARGET) {
      const f = this.fighters.get(target.id);
      if (f?.target === m.id) f.target = null;
      return this.giveUp(m, target.id);
    }
    const now = this.engine.tick, held = this.gp.magic?.held.get(m.id);
    // a sluggish creature loses every fourth beat of its attack timer
    if (m.timer > 0 && !(held && held.sluggish > now && now % 4 === 0)) m.timer--;
    if (this.inReach(m.x, m.y, target.x, target.y, m.def.range)) {
      if (m.timer === 0 && !(held && held.silenced > now && m.def.attackStyle === 'magic')) {
        m.timer = m.def.attackSpeedTicks - (m.enraged ? 1 : 0);
        const foe = this.gp.arena.rival(m, m.def.range);
        if (foe && this.rand() < ARENA.turn) this.clash(m, foe);
        else this.monsterHits(m, target);
      }
      return;
    }
    if (m.rootUntil! > now || (held && (held.rooted > now || (held.chilled > now && now % 2 === 0)))) return;
    const path = this.world.findPath(m.x, m.y, (x, y) => this.inReach(x, y, target.x, target.y, m.def.range), CHASE_SEARCH);
    const next = path?.[0];
    if (next === undefined) return;
    const nx = next % this.world.W, ny = Math.floor(next / this.world.W);
    // It will not follow into a town. It gives the fight up and heals, so nobody can shoot it from safety.
    if (this.barred(m, nx, ny)) {
      const f = this.fighters.get(target.id);
      if (f?.target === m.id) f.target = null;
      return this.giveUp(m, target.id);
    }
    if (!this.occupied.has(next) && !this.playerAt(nx, ny)) this.moveTo(m, nx, ny);
  }

  /** A creature led away from its ground walks back, or it could never be fought again. */
  private walkHome(m: Monster) {
    const next = this.world.findPath(m.x, m.y, (x, y) => this.cheb(x, y, m.sx, m.sy) <= WANDER_RANGE, CHASE_SEARCH)?.[0];
    let to = next ?? m.sy * this.world.W + m.sx;
    // if the only way back lies through a town, it goes straight home
    if (this.barred(m, to % this.world.W, Math.floor(to / this.world.W))) to = m.sy * this.world.W + m.sx;
    const x = to % this.world.W, y = Math.floor(to / this.world.W);
    if (!this.occupied.has(to) && !this.playerAt(x, y)) this.moveTo(m, x, y);
  }

  private monsterHits(m: Monster, p: PlayerState) {
    const d = this.gp.data.get(p.id);
    if (!d) return;
    const a = this.monsterProfile(m);
    if (a.shot) this.shots.push({ from: [0, m.id], to: [1, p.id], look: a.shot, x: m.x, y: m.y });
    this.swings.push([0, m.id, 1, p.id, m.x, m.y]);
    if (m.def.slam) {
      const warned = m.warned;
      if (warned && warned.id === p.id) {
        m.warned = undefined;
        // The warned blow lands on the marked ground. Still on it: a narrow blow takes twice the hardest ordinary
        // hit, a wide one half as much again. Gone: nothing.
        const braced = Math.max(this.gp.boost(p.id, 'braced'), this.gp.has(d, 'braced_wall') ? 30 : this.gp.has(d, 'steady') ? 10 : 0);
        const hit = warned.tiles.some(([x, y]) => p.x === x && p.y === y);
        if (hit && braced === 10 && this.gp.has(d, 'steady')) this.gp.wearOut(p, d, 'steady');
        if (hit) this.damagePlayer(p, Math.round(m.def.maxHit * (warned.wide ? 1.5 : 2) * (1 - braced / 100)), m.id, null);
        else this.gp.say(p, `${m.def.name} strikes ${warned.wide ? 'the ground all about where' : 'the ground where'} you stood.`, 'good');
        return;
      }
      m.swung = (m.swung ?? 0) + 1;
      if (m.swung > (m.enraged ? Math.max(2, m.def.slam - 1) : m.def.slam)) this.windUp(m, p);
    }
    // a vanguard beast beside it may take the blow in your place
    if (this.gp.warbands?.guards(p, m, () => this.roll(0, m.def.maxHit))) return;
    const aside = this.gp.has(d, 'turn_aside') && this.rand() < 0.1;
    if (aside) this.gp.wearOut(p, d, 'turn_aside');
    const taken = aside ? 0 : this.roll1(a, this.playerDefence(p.id, a.style), d.hp);
    this.damagePlayer(p, taken, m.id, null);
    if (taken <= 0 || !this.gp.atPeace(d)) return;
    if (a.style === 'melee' && this.gp.has(d, 'thornback') && this.nick(m, Math.max(1, Math.round(taken * 0.1)))) this.gp.wearOut(p, d, 'thornback');
    if (this.gp.has(d, 'thorns') && this.rand() < 0.15 && this.nick(m, 2)) this.gp.wearOut(p, d, 'thorns');
  }

  /** Marks the ground a warned blow will fall on, and gives the whole of an ordinary attack to get off it. */
  private windUp(m: Monster, p: PlayerState) {
    // in turn: a narrow blow, a wide sweep, and (from a distance) a lane driven along the ground
    const nth = (m.blows ?? 0) % 3, dx = Math.sign(p.x - m.x), dy = Math.sign(p.y - m.y);
    const lane = nth === 2 && (dx !== 0 || dy !== 0), wide = nth === 1, r = wide ? 1 : 0, ticks = m.def.attackSpeedTicks;
    m.blows = (m.blows ?? 0) + 1;
    m.swung = 0;
    const tiles: [number, number][] = [];
    if (lane) {
      // one unbroken line from under the creature, through its target and on past them, at whatever angle they stand
      const near = this.cheb(m.x, m.y, p.x, p.y), sx = (p.x - m.x) / near, sy = (p.y - m.y) / near;
      for (let i = 0; i <= near + LANE; i++) {
        const x = Math.round(m.x + sx * i), y = Math.round(m.y + sy * i);
        if (i === 0 || this.world.passable(x, y)) tiles.push([x, y]);
      }
    } else for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) if (this.world.passable(x, y)) tiles.push([x, y]);
    m.warned = { id: p.id, tiles, wide };
    m.timer = ticks;
    const name = lane ? 'Rending lane' : wide ? 'Ground sweep' : 'Heavy blow';
    p.send({ t: 'warn', npc: m.id, tiles, ticks, name });
    this.gp.say(p, lane ? `${m.def.name} takes aim along the ground. Step aside!` : wide ? `${m.def.name} rears back to sweep the ground. Get well clear!` : `${m.def.name} draws itself up. Move!`, 'bad');
  }

  /** A boss reads a player who keeps to one kind of attack: it turns that kind aside until they change, and closes on an archer or caster. */
  private read(m: Monster, p: PlayerState, style: AttackProfile['style']) {
    if (m.lean?.style !== style) {
      if (m.guard) this.gp.say(p, `You change your attack, and ${m.def.name} is caught out.`, 'good');
      m.guard = undefined;
      m.lean = { style, n: 1 };
      return;
    }
    if (++m.lean.n !== LEAN) return;
    m.guard = style;
    this.gp.say(p, `${m.def.name} ${READS[style]} Try another way.`, 'bad');
    if (style !== 'melee' && this.cheb(m.x, m.y, p.x, p.y) > 2) this.lunge(m, p);
  }

  private lunge(m: Monster, p: PlayerState) {
    for (const [dx, dy] of DIRS) {
      const x = p.x + dx, y = p.y + dy;
      if (!this.world.passable(x, y) || this.occupied.has(y * this.world.W + x) || this.playerAt(x, y) || inHall(this.hall, x, y, 1) || this.barred(m, x, y) || this.cheb(x, y, m.sx, m.sy) > LEASH_FROM_SPAWN) continue;
      return this.moveTo(m, x, y);
    }
  }

  private calm(m: Monster) {
    m.warned = undefined;
    m.swung = 0;
    m.blows = 0;
    m.lean = undefined;
    m.guard = undefined;
    m.enraged = false;
    m.poise = undefined;
    m.channel = undefined;
    m.staggerUntil = 0;
    m.steadyUntil = 0;
    m.exposedUntil = 0;
  }

  /** Wears a creature's poise down. When it gives way, the creature reels and whatever it was drawing up is lost. */
  unsteady(p: PlayerState, m: Monster, amount: number) {
    const max = poiseOf(m.def), now = this.engine.tick;
    if (!max || m.dead || amount <= 0 || m.steadyUntil! > now) return;
    if (m.poise === undefined || now - (m.struckAt ?? now) > POISE.regain) m.poise = max;
    m.struckAt = now;
    (m.reeled ??= new Map()).set(p.id, (m.reeled.get(p.id) ?? 0) + Math.min(m.poise, Math.round(amount)));
    m.poise = Math.max(0, m.poise - Math.round(amount));
    const broken = m.poise === 0;
    if (broken) {
      m.staggerUntil = now + POISE.ticks;
      m.steadyUntil = now + POISE.ticks + POISE.steady;
      m.stunUntil = Math.max(m.stunUntil ?? 0, m.staggerUntil);
      const cut = !!m.warned;
      m.warned = undefined;
      m.poise = undefined;
      this.gp.say(p, cut ? `You break ${m.def.name}'s stance: the blow never falls!` : `${m.def.name} staggers. Press the attack!`, 'good');
    }
    this.poises.push([m.id, broken ? 0 : m.poise!, max, broken ? POISE.ticks : 0, m.x, m.y]);
  }

  /** Applies damage to a player, makes an idle player fight back, and handles death. */
  private damagePlayer(p: PlayerState, dmg: number, attackerId: number, killer: PlayerState | null) {
    if (dmg > 0) this.gp.beasts?.dismount(p, 'You are knocked from the saddle.');
    const d = this.gp.data.get(p.id);
    if (!d) return;
    if (dmg > 0 && this.gp.has(d, 'fury')) dmg = Math.min(d.hp, Math.round(dmg * 1.12));
    dmg = this.gp.magic?.absorb(p.id, dmg) ?? dmg;
    if (dmg > 0) this.gp.pvp.hurt(p.id);
    d.hp -= dmg;
    this.hits.push([1, p.id, dmg, d.hp, p.x, p.y]);
    p.send({ t: 'hp', hp: d.hp, max: levelForXp(d.xp.hitpoints ?? 0) });
    if (!p.path.length) this.gp.stopSkilling(p.id);
    // Fight back automatically if the player is idle.
    const f = this.fighters.get(p.id);
    // not while drawing a teleport: swinging back would break it, when only a blow that lands should
    if (f && f.target === null && !p.path.length && !this.gp.pvp.channelling(p.id)) {
      f.target = attackerId;
      this.gp.cancelAction(p.id);
    }
    if (d.hp <= 0) {
      this.gp.tales?.note(d, 'fell', killer ? '' : this.monsters.get(attackerId)?.def.name ?? '');
      this.die(p, killer);
    }
  }

  /**
   * The admin's scythe: one touch and it is dead, creature or player, on any ground, from anywhere in sight.
   * It takes nothing and earns nothing: no XP, drops or quest count for the one who swings, and a player who is
   * reaped keeps every coin and thing. Only a touch does it; a blow struck back of its own accord never does.
   */
  private reap(p: PlayerState, id: number) {
    const f = this.fighters.get(p.id);
    if (!f) return;
    f.target = null;
    if (id < NPC_ID_BASE) {
      const o = this.engine.players.get(id), od = this.gp.data.get(id);
      if (!o || !od || o.id === p.id || od.leaving) return this.gp.say(p, 'There is nobody there.', 'bad');
      // a match has its own life and death, and brings them back itself
      if (o.away || this.gp.minigames.of(o.id)) return this.gp.say(p, `${o.name} is in a match: the scythe cannot reach them there.`, 'bad');
      if (this.cheb(p.x, p.y, o.x, o.y) > VIEW_DISTANCE) return this.gp.say(p, "That's too far away.", 'bad');
      this.swings.push([1, p.id, 1, o.id, p.x, p.y]);
      this.hits.push([1, o.id, od.hp, 0, o.x, o.y]);
      this.disengage(o);
      this.gp.pvp.release(o);
      this.gp.beasts?.dismount(o, 'You are thrown from the saddle.');
      od.hp = levelForXp(od.xp.hitpoints ?? 0);
      const wake = this.gp.wakeAt(o.id);
      this.engine.teleport(o.id, wake.x, wake.y);
      this.gp.cancelAction(o.id);
      o.send({ t: 'hp', hp: od.hp, max: od.hp });
      o.send({ t: 'died', x: wake.x, y: wake.y, dropped: 0 });
      this.gp.say(o, `${p.name}'s scythe takes you. You wake with everything you carried.`, 'bad');
      this.gp.say(p, `You reap ${o.name}.`, 'good');
      return this.gp.reaped(p, o);
    }
    const m = this.monsters.get(id);
    if (!m || m.dead) return this.gp.say(p, 'There is nothing to attack there.', 'bad');
    if (this.cheb(p.x, p.y, m.x, m.y) > VIEW_DISTANCE) return this.gp.say(p, "That's too far away.", 'bad');
    this.swings.push([1, p.id, 0, m.id, p.x, p.y]);
    this.hits.push([0, m.id, m.hp, 0, m.x, m.y]);
    // anyone else who was fighting it keeps their claim on it
    m.damage.delete(p.id);
    m.reeled?.delete(p.id);
    m.hp = 0;
    this.gp.say(p, `You reap the ${m.def.name.toLowerCase().replace(/^the /, '')}.`, 'good');
    this.kill(m);
  }
  /** Everything fighting someone who has just fallen lets go of them, and they of it. */
  private disengage(p: PlayerState) {
    const f = this.fighters.get(p.id);
    if (f) f.target = null;
    for (const m of this.engaged) if (m.target === p.id) this.giveUp(m, p.id);
    for (const other of this.fighters.values()) if (other.target === p.id) other.target = null;
  }

  private playerTick(p: PlayerState, f: Fighter) {
    const armed = this.gp.data.get(p.id);
    if (armed && this.gp.reaping(armed)) return void (f.target = null);
    if (f.target! < NPC_ID_BASE) return this.duelTick(p, f);
    const m = this.monsters.get(f.target!);
    if (!m || m.dead) return void (f.target = null);
    const a = this.profile(p, f.style);
    if (!this.inReach(p.x, p.y, m.x, m.y, a.range)) {
      if (this.cheb(p.x, p.y, m.x, m.y) > VIEW_DISTANCE + 4) {
        f.target = null;
        return this.gp.say(p, 'It got away.', 'bad');
      }
      if (!this.approach(p, m.x, m.y, a.range)) {
        f.target = null;
        return this.gp.say(p, "You can't reach that.", 'bad');
      }
      return;
    }
    p.path = [];
    if (f.timer > 0) return;
    f.timer = a.speed;
    if (m.target === null) {
      this.engage(m, p.id);
      m.timer = Math.max(m.timer, 2);
    }
    const d = this.gp.data.get(p.id)!;
    if (this.gp.beasts?.holds(p, d, m)) return void (f.target = null);
    this.gp.wear.use(p, d, d.inv.equipment[0]?.item);
    if (a.needsAmmo) {
      if (!a.ammoItem) { f.target = null; return this.gp.say(p, this.noAmmo(a), 'bad'); }
      // PvE only: the other call, against a player, always spends the shot
      /* the best reclaim worn counts; they never add up */
      const back = this.gp.has(d, 'keen_quiver') ? 0.2 : this.gp.has(d, 'reclaim_15') || this.gp.has(d, 'aether_quiver') ? 0.15 : this.gp.has(d, 'reclaim_10') || this.gp.has(d, 'arrow_luck') ? 0.1 : 0;
      // gale-feather darts come back oftener still
      const thrown = a.needsAmmo === 'thrown' ? THROWN_BACK + (a.ammoItem === 'gale_feather_darts' ? 0.2 : 0) : 0;
      if (!(Math.max(back, thrown) && this.rand() < Math.max(back, thrown))) this.gp.consumeAmmo(p, d, a.ammoItem);
      else if (back === 0.1) this.gp.wearOut(p, d, 'reclaim_10', 'arrow_luck');
    }
    const cast = a.style === 'magic' ? this.gp.magic?.cast(p, d, a) ?? null : null;
    let atk = cast ? { ...cast.profile, accuracy: this.gp.magic!.accuracy(cast, m) } : a;
    const visor = this.gp.wardenry?.visor(p.id, d, m.def.key) ?? 1;
    if (visor > 1) atk = { ...atk, accuracy: atk.accuracy * visor, maxHit: Math.round(atk.maxHit * visor) };
    const dim = this.gp.living.aim(p.id);
    if (dim !== 1) atk = { ...atk, accuracy: atk.accuracy * dim };
    if (atk.style === 'ranged' && this.gp.has(d, 'long_shot')) atk = { ...atk, accuracy: atk.accuracy * 1.08 };
    if (this.gp.has(d, 'mercy') && m.hp < m.def.hitpoints / 4) atk = { ...atk, accuracy: atk.accuracy * 1.15 };
    if (atk.maxHit && this.gp.has(d, 'grave_blow') && m.def.slam) atk = { ...atk, maxHit: atk.maxHit + 2 };
    if (atk.maxHit && this.gp.has(d, 'hooked') && this.gp.wardenry?.onWarrant(p.id, m.def.key)) atk = { ...atk, maxHit: atk.maxHit + 1 };
    const max = levelForXp(d.xp.hitpoints ?? 0);
    if (this.gp.has(d, 'first_strike') && m.hp === m.def.hitpoints) this.gp.wearOut(p, d, 'first_strike');
    const aim = (this.gp.has(d, 'first_strike') && m.hp === m.def.hitpoints ? 1.12 : 1) * (this.gp.has(d, 'last_stand') && d.hp < max / 3 ? 1.15 : 1)
      * (this.gp.has(d, 'giant_slayer') && m.def.combatLevel > this.combatLevel(d.xp) ? 1.12 : 1) * (atk.style === 'ranged' && this.gp.has(d, 'marksman') && this.cheb(p.x, p.y, m.x, m.y) >= 4 ? 1.12 : 1);
    if (aim !== 1) atk = { ...atk, accuracy: atk.accuracy * aim };
    if (atk.maxHit && this.gp.has(d, 'red_oath') && d.hp < max / 2) atk = { ...atk, maxHit: atk.maxHit + 1 };
    if (atk.maxHit && this.gp.has(d, 'finisher') && m.hp < m.def.hitpoints / 4) atk = { ...atk, maxHit: atk.maxHit + 2 };
    if (atk.maxHit && this.gp.has(d, 'wardens_edge') && this.gp.wardenry?.onWarrant(p.id, m.def.key)) atk = { ...atk, maxHit: Math.round(atk.maxHit * 1.1) };
    if (atk.style === 'magic' && this.gp.has(d, 'hollow_eye')) atk = { ...atk, pierce: 1 - (1 - atk.pierce) * 0.9 };
    if (cast) f.timer = atk.speed;
    if (m.def.slam && m.target === p.id) this.read(m, p, atk.style);
    if (atk.shot) this.shots.push({ from: [1, p.id], to: [0, m.id], look: atk.shot, x: p.x, y: p.y });
    this.swings.push([1, p.id, 0, m.id, p.x, p.y]);
    const bow = baseKey(d.inv.equipment[0]?.item ?? '');
    if (bow === 'gale_string_longbow' || bow === 'aether_vane_arbalest') f.loosed = (f.loosed ?? 0) + 1;
    if (bow === 'gale_string_longbow' && f.loosed! % 3 === 0) f.timer = Math.max(1, f.timer - 1);
    // every fourth bolt of an Aether-Vane takes a shard from the pack, and the creature's weakness first
    if (bow === 'aether_vane_arbalest' && f.loosed! % 4 === 0) {
      const have = SHARDS.filter(([item]) => d.inv.inventory.some((s) => s?.item === item));
      const shard = have.find(([, element]) => element === m.def.weakness) ?? have[0];
      if (shard) {
        this.gp.consumeAmmo(p, d, shard[0]);
        atk = { ...atk, element: shard[1], shot: shard[1], pierce: 0.35 };
      }
    }
    if (bow === 'cinder_coil_crossbow') atk = { ...atk, pierce: 0.3 };
    const special = this.gp.sanctum?.strike(p, atk);
    const struck = special?.a ?? atk, held = baseKey(d.inv.equipment[0]?.item ?? '');
    const relic = held.endsWith('_relicblade'), whip = atk.style === 'melee' && this.weapon(p.id)?.weaponType === 'whip';
    const reeling = m.staggerUntil! > this.engine.tick ? (relic ? POISE.relicBonus : POISE.bonus) : 1;
    const edge = this.gp.edge(p.id) * reeling;
    const blow = edge > 1 ? { ...struck, maxHit: Math.round(struck.maxHit * edge) } : struck;
    const dmg = this.strike(blow, m);
    if (dmg && a.crit && dmg > blow.maxHit) this.gp.say(p, 'Critical hit!', 'good');
    if (dmg && atk.element && atk.element === m.def.weakness) this.gp.say(p, `The ${m.def.name.toLowerCase()} reels from the ${atk.element}!`, 'good');
    const countered = !!atk.element && atk.element === m.def.weakness;
    this.wound(p, d, m, dmg, atk.skill);
    if (dmg && !m.dead) {
      // what each way of fighting is for: the right element opens a creature up, a Relicblade breaks it, a whip bleeds it and feeds
      if (countered) m.exposedUntil = this.engine.tick + EXPOSED_TICKS;
      this.unsteady(p, m, dmg * (countered ? POISE.counter : relic || held === 'aether_needle_darts' ? POISE.relic : 1) + (special && held === 'riftfang_whip' ? poiseOf(m.def) * POISE.rift : 0));
      const knife = this.weapon(p.id)?.weaponType === 'knife' && this.rand() < (held === 'cinder_edge_knives' ? KNIFE_BLEED * 2 : KNIFE_BLEED);
      if (knife || (whip && this.rand() < WHIP.bleed)) m.bleed = { left: 3, at: this.engine.tick + 2, deep: Math.min(WHIP.stacks, (m.bleed?.deep ?? 0) + 1) };
    }
    const sip = whip && this.gp.atPeace(d) ? Math.floor(dmg * WHIP.leech) : 0;
    if (sip) this.heal(p, sip);
    if (cast) this.gp.magic!.landed(p, m, dmg, cast);
    special?.after(m, dmg);
  }

  private noAmmo(a: AttackProfile) {
    return a.needsAmmo === 'thrown' ? 'That is the last one, and it stays in your hand. Carry more in your pack.' : `You have no ${a.needsAmmo === 'bolt' ? 'bolts' : 'arrows'} for your weapon.`;
  }

  /** The living creatures standing in the line a shot would carry on along, past its target. */
  behind(m: Monster, from: PlayerState, far: number) {
    const dx = Math.sign(m.x - from.x), dy = Math.sign(m.y - from.y);
    return this.around(m, far).filter((o) => {
      const k = Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y));
      return o.x === m.x + dx * k && o.y === m.y + dy * k;
    });
  }

  /** Rolls one player's attack against a creature, without applying it. */
  strike(a: AttackProfile, m: Monster) {
    return this.roll1(a, this.monsterDefence(m, a.style) * (this.gp.magic?.defenceFactor(m.id) ?? 1), m.hp, m.def.weakness, m.def.resist);
  }
  private wound(p: PlayerState, d: PlayerData, m: Monster, dmg: number, skill: string) {
    m.hp -= dmg;
    m.damage.set(p.id, (m.damage.get(p.id) ?? 0) + dmg);
    this.hits.push([0, m.id, dmg, m.hp, m.x, m.y]);
    if (m.channel && (m.channel.left -= dmg) <= 0 && m.hp > 0) {
      m.channel = undefined;
      m.stunUntil = this.engine.tick + 4;
      this.gp.say(p, `You break ${m.def.name}'s channel!`, 'good');
    }
    if (dmg > 0) {
      void this.gp.awardXp(p, d, skill, combatXp(dmg));
      void this.gp.awardXp(p, d, 'hitpoints', hitpointsXp(dmg));
    }
    if (m.hp <= 0) return this.kill(m);
    if (dmg > 0) (this.gp.beasts?.wounded(m), this.gp.beasts?.stagger(p.id, m));
    if (dmg > 0 && !m.bleed && this.gp.has(d, 'bleed') && this.rand() < 0.1) {
      m.bleed = { left: 3, at: this.engine.tick + 2 };
      this.gp.wearOut(p, d, 'bleed');
    }
    if (dmg > 0 && m.def.slam && m.swung && this.gp.has(d, 'slam_delay') && this.rand() < 0.15) {
      m.swung--;
      this.gp.wearOut(p, d, 'slam_delay');
    }
    // the last quarter of a boss: quicker, harder, and its warned blows come sooner
    if (m.def.slam && !m.enraged && m.hp <= m.def.hitpoints / 4) {
      m.enraged = true;
      for (const id of m.damage.keys()) {
        const q = this.engine.players.get(id);
        if (q && m.def.cry) this.gp.say(q, m.def.cry, 'bad');
      }
    }
  }
  /** Spell damage on a creature that was not being swung at: a splash, a chain or a burn. `look` draws it arriving. */
  harm(p: PlayerState, m: Monster, dmg: number, look?: ShotLook) {
    const d = this.gp.data.get(p.id);
    if (!d || m.dead || dmg <= 0) return;
    if (m.target === null) {
      this.engage(m, p.id);
      m.timer = Math.max(m.timer, 2);
    }
    if (look) this.shots.push({ from: [1, p.id], to: [0, m.id], look, x: p.x, y: p.y });
    this.wound(p, d, m, Math.min(m.hp, dmg), 'magic');
  }
  /** Living creatures within `range` tiles of another, nearest first. */
  around(of: Monster, range: number) {
    const found: Monster[] = [];
    for (const key of this.cellsAround(of.x, of.y, range, new Set())) for (const m of this.cells.get(key) ?? []) if (m !== of && !m.dead && this.cheb(m.x, m.y, of.x, of.y) <= range) found.push(m);
    return found.sort((a, b) => this.cheb(a.x, a.y, of.x, of.y) - this.cheb(b.x, b.y, of.x, of.y));
  }

  /** One tick of a player fighting another player in the Deepwild, with any weapon. */
  private duelTick(p: PlayerState, f: Fighter) {
    const o = this.engine.players.get(f.target!);
    if (!o || !this.gp.data.get(o.id)) return void (f.target = null);
    const why = this.pvpBlocked(p, o);
    if (why) {
      f.target = null;
      return this.gp.say(p, why, 'bad');
    }
    const a = this.profile(p, f.style);
    if (!this.inReach(p.x, p.y, o.x, o.y, a.range)) {
      if (!this.approach(p, o.x, o.y, a.range)) {
        f.target = null;
        return this.gp.say(p, "You can't reach them.", 'bad');
      }
      return;
    }
    p.path = [];
    if (f.timer > 0) return;
    f.timer = a.speed;
    const d = this.gp.data.get(p.id)!;
    const od = this.gp.data.get(o.id)!;
    if (a.needsAmmo) {
      if (!a.ammoItem) { f.target = null; return this.gp.say(p, this.noAmmo(a), 'bad'); }
      this.gp.consumeAmmo(p, d, a.ammoItem);
    }
    this.gp.pvp.engage(p, o);
    od.pvpAt = this.engine.tick;
    const cast = (a.style === 'magic' ? this.gp.magic?.cast(p, d, a)?.profile : undefined) ?? a;
    const special = this.gp.pvp.strike(p, cast), atk = special?.a ?? cast;
    f.timer = atk.speed;
    if (atk.shot) this.shots.push({ from: [1, p.id], to: [1, o.id], look: atk.shot, x: p.x, y: p.y });
    this.swings.push([1, p.id, 1, o.id, p.x, p.y]);
    const dmg = this.roll1(atk, this.playerDefence(o.id, atk.style), od.hp);
    // Player targets pay no combat XP (John's call, 2026-12-22): two accounts must not
    // be able to train off each other risk-free. The fight itself is unchanged.
    this.gp.wear.use(p, d, d.inv.equipment[0]?.item);
    special?.after(o, dmg);
    this.damagePlayer(o, dmg, p.id, p);
  }

  private kill(m: Monster) {
    let best = -1, bestDmg = -1;
    for (const [id, dmg] of m.damage) if (dmg > bestDmg && this.engine.players.has(id)) (best = id), (bestDmg = dmg);
    this.gp.magic?.forget(m.id);
    this.gp.beasts?.forget(m);
    // a zealot mostly cut down by its rivals is nobody's kill, unless players did a quarter of the work
    const ours = [...m.damage.values()].reduce((a, b) => a + b, 0), theirs = m.strife ?? 0;
    if (theirs && ours < (ours + theirs) * SHARE) (best = -1), m.damage.clear();
    const helpers = [...m.damage].filter(([, dmg]) => dmg >= (ours + theirs) * SHARE).map(([id]) => id);
    m.strife = 0;
    m.dead = true;
    m.respawnAt = this.engine.tick + m.def.respawnTicks;
    this.occupied.delete(m.y * this.world.W + m.x);
    this.unfile(m);
    if (m.until === undefined) this.dead.add(m);
    else this.monsters.delete(m.id);
    this.engaged.delete(m);
    for (const f of this.fighters.values()) if (f.target === m.id) f.target = null;
    m.target = null;
    // A boss counts for everyone who helped bring it down, so a stronger stranger cannot take the kill from a quest.
    // Whoever did a fair share of the work also has a roll of their own at what it leaves.
    const sharers: PlayerState[] = [];
    // A ward alert's raiders are shared the same way, and stance worn away counts as well as blood drawn.
    const raider = m.def.key.startsWith('patrol_'), thanked: PlayerState[] = [];
    if (m.def.quest || m.def.slam || raider) for (const id of new Set([...m.damage.keys(), ...(m.reeled?.keys() ?? [])])) {
      const who = this.engine.players.get(id);
      if (!who) continue;
      const earned = (m.damage.get(id) ?? 0) >= m.def.hitpoints * SHARE || (m.reeled?.get(id) ?? 0) >= Math.max(1, poiseOf(m.def)) * PATROL.stagger;
      if (raider && earned) thanked.push(who);
      if (id === best) continue;
      if (m.def.quest || earned) this.gp.onKill(who, m);
      if (earned && (m.def.slam || raider)) sharers.push(who);
    }
    for (const who of thanked) { const wd2 = this.gp.data.get(who.id); if (wd2) this.gp.living.helped(who, wd2, m); }
    m.damage.clear();
    m.reeled = undefined;
    this.calm(m);
    const winner = this.engine.players.get(best);
    if (!winner) return;
    const wd = this.gp.data.get(winner.id), heal = this.gp.boost(winner.id, 'bloodlust') + (wd && this.gp.has(wd, 'blood_price') ? 1 : 0);
    if (heal && wd && wd.hp > 0 && this.gp.atPeace(wd)) {
      const max = levelForXp(wd.xp.hitpoints ?? 0);
      // the chain is spent only when its point of health was one that was missing
      if (max - wd.hp > this.gp.boost(winner.id, 'bloodlust') && this.gp.has(wd, 'blood_price')) this.gp.wearOut(winner, wd, 'blood_price');
      wd.hp = Math.max(wd.hp, Math.min(max, wd.hp + heal));
      winner.send({ t: 'hp', hp: wd.hp, max });
    }
    this.gp.say(winner, `You defeat the ${m.def.name.toLowerCase().replace(/^the /, '')}.`, 'good');
    this.gp.onKill(winner, m);
    for (const id of new Set([winner.id, ...helpers])) { const q = this.engine.players.get(id); if (q) this.gp.arena.fallen(m, q); }
    if (m.summoned && !m.summoned.drops) return;
    const rolls = this.gp.events?.dropRolls() ?? 1;
    // the Ember Hour's better odds are not laid on top of the owner's double drops
    const odds = (item: string, chance: number) => (rolls > 1 ? chance : this.gp.ember?.dropChance(item, chance) ?? chance);
    for (const to of [winner, ...sharers]) for (let n = rolls; n > 0; n--) for (const drop of m.def.drops) if (this.rand() < odds(drop.item, drop.chance)) this.gp.spawnGround(drop.item, drop.item === 'coins' ? this.gp.coins(to, this.roll(drop.min, drop.max)) : this.roll(drop.min, drop.max), m.x, m.y, to.id);
    for (const q of sharers) this.gp.say(q, `You earned your share of ${m.def.name}. Your own spoils lie where it fell.`, 'good');
    this.gp.sanctum?.spoils(m, winner);
    this.gp.beasts?.spoils(m, winner);
  }

  /** A beast that has been tamed leaves the wild: no kill and no drops, and another comes in time. */
  release(m: Monster) {
    m.damage.clear();
    m.hp = 0;
    this.kill(m);
  }

  /**
   * Death in Hollowmere: you wake by the village well with full health, keeping what you wear.
   * - Anywhere else: half your coins fall where you died.
   * - In the Deepwild: your whole pack falls (keepsakes aside). If another player killed you, it is theirs first.
   * Fallen items are private for 30 seconds, then anyone's for a minute.
   * An emberbound character's ember goes out on their first death and they carry on as a wayfarer.
   */
  private die(p: PlayerState, killer: PlayerState | null) {
    const d = this.gp.data.get(p.id)!;
    this.disengage(p);
    const at = { x: p.x, y: p.y };
    const deep = inDeepwild(this.world, at.x, at.y);
    const coins = d.inv.inventory.reduce((n, s) => n + (s?.item === 'coins' ? s.qty : 0), 0);
    const lost = Math.floor(coins / 2);
    // a player's doing, even if a creature struck the last blow
    const slayer = deep ? this.gp.pvp.slayer(p, killer) : null;
    d.hp = levelForXp(d.xp.hitpoints ?? 0);
    const spawn = this.gp.wakeAt(p.id);
    this.engine.teleport(p.id, spawn.x, spawn.y);
    this.gp.cancelAction(p.id);
    p.send({ t: 'hp', hp: d.hp, max: d.hp });
    p.send({ t: 'died', x: spawn.x, y: spawn.y, dropped: deep ? coins : lost });
    if (slayer) this.gp.pvp.fall(p, d, slayer, at);
    else if (deep) {
      this.gp.say(p, 'You fell in the Deepwild. Your pack lies where you died.', 'bad');
      void this.gp.dropPack(p, d, at.x, at.y, p.id);
    } else {
      this.gp.say(p, lost ? `You have fallen. ${lost} coins fell where you died. Hurry back for them.` : 'You have fallen. You wake in Hollowmere.', 'bad');
      if (lost) void this.gp.loseCoins(p, d, lost, at.x, at.y);
    }
    if (d.mode === 'emberbound') {
      d.mode = 'wayfarer';
      p.send({ t: 'mode', mode: 'wayfarer' });
      this.gp.say(p, 'Your ember has gone out. You carry on as a wayfarer.', 'level');
      const lvl = this.combatLevel(d.xp);
      for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name}'s ember has gone out at combat level ${lvl}.` });
      this.gp.modes.emberOut(d.characterId).catch(() => {});
    }
  }

  /** Sends each player the monsters in view and the damage it can see. */
  private broadcast() {
    const hits = this.hits;
    this.hits = [];
    const swings = this.swings;
    this.swings = [];
    const shots = this.shots;
    this.shots = [];
    const poises = this.poises;
    this.poises = [];
    for (const p of this.engine.players.values()) {
      const f = this.fighters.get(p.id);
      if (!f) continue;
      const add: [number, string, number, number, number, number][] = [];
      const move: [number, number, number][] = [];
      const gone: number[] = [];
      const now = new Set<number>();
      for (const key of this.cellsAround(p.x, p.y, VIEW_DISTANCE, new Set())) for (const m of this.cells.get(key) ?? []) {
        if (this.cheb(m.x, m.y, p.x, p.y) > VIEW_DISTANCE) continue;
        now.add(m.id);
        const was = f.seen.get(m.id);
        // Written only on a change: this runs for every creature in view of every player, every tick.
        if (!was) {
          add.push([m.id, m.def.key, m.x, m.y, m.hp, m.def.hitpoints]);
          f.seen.set(m.id, [m.x, m.y]);
        } else if (was[0] !== m.x || was[1] !== m.y) {
          move.push([m.id, m.x, m.y]);
          was[0] = m.x;
          was[1] = m.y;
        }
      }
      for (const id of f.seen.keys()) if (!now.has(id)) {
        gone.push(id);
        f.seen.delete(id);
      }
      if (add.length || move.length || gone.length) p.send({ t: 'npcs', add, move, gone });
      const seenSwings = swings.filter((x) => this.cheb(x[4], x[5], p.x, p.y) <= VIEW_DISTANCE).map((x) => [x[0], x[1], x[2], x[3]] as [0 | 1, number, 0 | 1, number]);
      if (seenSwings.length) p.send({ t: 'swings', list: seenSwings } satisfies ServerPacket);
      const mine = hits.filter((h) => this.cheb(h[4], h[5], p.x, p.y) <= VIEW_DISTANCE).map((h) => [h[0], h[1], h[2], h[3]] as [0 | 1, number, number, number]);
      if (mine.length) p.send({ t: 'hits', list: mine } satisfies ServerPacket);
      const seenPoise = poises.filter((h) => this.cheb(h[4], h[5], p.x, p.y) <= VIEW_DISTANCE).map((h) => [h[0], h[1], h[2], h[3]] as [number, number, number, number]);
      if (seenPoise.length) p.send({ t: 'poise', list: seenPoise } satisfies ServerPacket);
      const seenShots = shots.filter((x) => this.cheb(x.x, x.y, p.x, p.y) <= VIEW_DISTANCE).map((x) => [x.from[0], x.from[1], x.to[0], x.to[1], x.look] as [0 | 1, number, 0 | 1, number, ShotLook]);
      if (seenShots.length) p.send({ t: 'shots', list: seenShots });
    }
  }
}
