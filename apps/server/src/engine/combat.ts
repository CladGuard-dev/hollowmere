import { VIEW_DISTANCE, levelForXp, type ServerPacket } from '@hollowmere/shared';
import type { GameData, Npc } from '@hollowmere/game-data';
import { DIRS, inDeepwild, spawnMonsters, type World } from '@hollowmere/world';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay } from './gameplay.js';

/** Monster ids start here so they never clash with player (account) ids in packets. */
export const NPC_ID_BASE = 1_000_000_000;
/** In the Deepwild, players can only fight others within this many combat levels. */
export const PVP_LEVEL_RANGE = 10;
const UNARMED_SPEED = 4;
const AGGRO_RANGE = 3;
const LEASH_FROM_SPAWN = 9;
const LEASH_FROM_TARGET = 12;
const WANDER_RANGE = 4;
const HP_REGEN_TICKS = 100;
/** Weapon traits that make each weapon type play differently. */
const CRIT = { dagger: 0.15 } as Record<string, number>;
const PIERCE = { mace: 0.35 } as Record<string, number>;

export type Style = 'attack' | 'strength' | 'defence';
export interface Monster {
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
  damage: Map<number, number>;
}
interface Fighter {
  target: number | null;
  timer: number;
  style: Style;
  regenAt: number;
  seen: Map<number, [number, number]>;
}

export const hitChance = (accuracy: number, defence: number) => (accuracy + 10) / (accuracy + defence + 20);

export class Combat {
  readonly monsters = new Map<number, Monster>();
  readonly fighters = new Map<number, Fighter>();
  private readonly occupied = new Set<number>();
  private hits: [0 | 1, number, number, number, number, number][] = [];

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly rand: () => number = Math.random) {
    const byKey = new Map(game.npcs.map((n) => [n.key, n]));
    spawnMonsters(this.world).forEach((s, i) => {
      const def = byKey.get(s.kind);
      if (!def) return;
      const id = NPC_ID_BASE + i;
      this.monsters.set(id, { id, def, x: s.x, y: s.y, sx: s.x, sy: s.y, hp: def.hitpoints, dead: false, respawnAt: 0, target: null, timer: 0, damage: new Map() });
      this.occupied.add(s.y * this.world.W + s.x);
    });
  }
  private get world(): World {
    return this.engine.world;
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
  leave(id: number) {
    this.fighters.delete(id);
    for (const m of this.monsters.values()) if (m.target === id) this.reset(m);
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
    if (npcId < NPC_ID_BASE) return this.attackPlayer(p, npcId);
    const f = this.fighters.get(p.id);
    const m = this.monsters.get(npcId);
    if (!f || !m || m.dead) return this.gp.say(p, 'There is nothing to attack there.', 'bad');
    if (this.cheb(p.x, p.y, m.x, m.y) > VIEW_DISTANCE) return this.gp.say(p, "That's too far away.", 'bad');
    f.target = npcId;
    this.gp.cancelAction(p.id);
  }

  /** Why `p` may not fight `o` right now, or null if they may. */
  pvpBlocked(p: PlayerState, o: PlayerState) {
    const a = this.gp.data.get(p.id), b = this.gp.data.get(o.id);
    if (!a || !b) return 'There is nobody there.';
    if (!inDeepwild(this.world, p.x, p.y)) return 'You can only fight other players in the Deepwild.';
    if (!inDeepwild(this.world, o.x, o.y)) return `${o.name} is safe outside the Deepwild.`;
    if (Math.abs(this.combatLevel(a.xp) - this.combatLevel(b.xp)) > PVP_LEVEL_RANGE) return `${o.name} is too far from your combat level to fight.`;
    return null;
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
    return w ? this.game.itemMap.get(w.item)?.equip : undefined;
  }
  private armour(id: number) {
    const d = this.gp.data.get(id);
    let n = 0;
    for (const s of d?.inv.equipment.slice(1) ?? []) if (s) n += this.game.itemMap.get(s.item)?.equip?.defence ?? 0;
    return n;
  }

  tick() {
    const now = this.engine.tick;
    for (const m of this.monsters.values()) {
      if (m.dead) {
        if (now >= m.respawnAt && !this.occupied.has(m.sy * this.world.W + m.sx)) {
          m.dead = false;
          m.hp = m.def.hitpoints;
          this.moveTo(m, m.sx, m.sy);
        }
        continue;
      }
      this.monsterTick(m);
    }
    for (const p of this.engine.players.values()) {
      const f = this.fighters.get(p.id);
      const d = this.gp.data.get(p.id);
      if (!f || !d) continue;
      if (now >= f.regenAt) {
        f.regenAt = now + HP_REGEN_TICKS;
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
    m.x = x;
    m.y = y;
    this.occupied.add(y * this.world.W + x);
  }
  private playerAt(x: number, y: number) {
    for (const p of this.engine.players.values()) if (p.x === x && p.y === y) return true;
    return false;
  }
  private reset(m: Monster) {
    m.target = null;
    m.hp = m.def.hitpoints;
    m.damage.clear();
  }

  private monsterTick(m: Monster) {
    const target = m.target === null ? undefined : this.engine.players.get(m.target);
    if (m.target !== null && !target) this.reset(m);
    if (!target) {
      if (m.def.aggressive) {
        for (const p of this.engine.players.values()) {
          const d = this.gp.data.get(p.id);
          if (d && this.cheb(m.x, m.y, p.x, p.y) <= AGGRO_RANGE && this.combatLevel(d.xp) < m.def.combatLevel * 2) {
            m.target = p.id;
            m.timer = 1;
            return;
          }
        }
      }
      if (this.rand() < 0.12) {
        const [dx, dy] = DIRS[Math.floor(this.rand() * 8)]!;
        const nx = m.x + dx, ny = m.y + dy;
        if (this.world.canStep(m.x, m.y, dx, dy) && this.cheb(nx, ny, m.sx, m.sy) <= WANDER_RANGE && !this.occupied.has(ny * this.world.W + nx) && !this.playerAt(nx, ny)) this.moveTo(m, nx, ny);
      }
      return;
    }
    const dist = this.cheb(m.x, m.y, target.x, target.y);
    if (this.cheb(m.x, m.y, m.sx, m.sy) > LEASH_FROM_SPAWN || dist > LEASH_FROM_TARGET) {
      const f = this.fighters.get(target.id);
      if (f?.target === m.id) f.target = null;
      return this.reset(m);
    }
    if (m.timer > 0) m.timer--;
    if (dist === 1) {
      if (m.timer === 0) {
        m.timer = m.def.attackSpeedTicks;
        this.monsterHits(m, target);
      }
      return;
    }
    const path = this.world.findPath(m.x, m.y, (x, y) => this.cheb(x, y, target.x, target.y) === 1 && !(x === target.x && y === target.y), 900);
    const next = path?.[0];
    if (next !== undefined && !this.occupied.has(next) && !this.playerAt(next % this.world.W, Math.floor(next / this.world.W))) this.moveTo(m, next % this.world.W, Math.floor(next / this.world.W));
  }

  private monsterHits(m: Monster, p: PlayerState) {
    const d = this.gp.data.get(p.id);
    if (!d) return;
    const def = levelForXp(d.xp.defence ?? 0) + this.armour(p.id);
    let dmg = 0;
    if (this.rand() < hitChance(m.def.attack, def)) dmg = Math.min(d.hp, this.roll(1, m.def.maxHit));
    this.damagePlayer(p, dmg, m.id, null);
  }

  /** Applies damage to a player, makes an idle player fight back, and handles death. */
  private damagePlayer(p: PlayerState, dmg: number, attackerId: number, killer: PlayerState | null) {
    const d = this.gp.data.get(p.id);
    if (!d) return;
    d.hp -= dmg;
    this.hits.push([1, p.id, dmg, d.hp, p.x, p.y]);
    p.send({ t: 'hp', hp: d.hp, max: levelForXp(d.xp.hitpoints ?? 0) });
    // Fight back automatically if the player is idle.
    const f = this.fighters.get(p.id);
    if (f && f.target === null && !p.path.length) {
      f.target = attackerId;
      this.gp.cancelAction(p.id);
    }
    if (d.hp <= 0) this.die(p, killer);
  }

  private playerTick(p: PlayerState, f: Fighter) {
    if (f.target! < NPC_ID_BASE) return this.duelTick(p, f);
    const m = this.monsters.get(f.target!);
    if (!m || m.dead) return void (f.target = null);
    const dist = this.cheb(p.x, p.y, m.x, m.y);
    if (dist !== 1 || (p.x === m.x && p.y === m.y)) {
      if (dist > VIEW_DISTANCE + 4) {
        f.target = null;
        return this.gp.say(p, 'It got away.', 'bad');
      }
      if (!p.path.length || this.engine.tick % 2 === 0) {
        const path = this.world.findPath(p.x, p.y, (x, y) => this.cheb(x, y, m.x, m.y) === 1, 3000);
        if (!path) {
          f.target = null;
          return this.gp.say(p, "You can't reach that.", 'bad');
        }
        p.path = path;
      }
      return;
    }
    p.path = [];
    if (f.timer > 0) return;
    const w = this.weapon(p.id);
    f.timer = w?.speedTicks ?? UNARMED_SPEED;
    if (m.target === null) {
      m.target = p.id;
      m.timer = Math.max(m.timer, 2);
    }
    const d = this.gp.data.get(p.id)!;
    const lv = (k: string) => levelForXp(d.xp[k] ?? 0);
    const type = w?.weaponType ?? '';
    const pierce = PIERCE[type] ?? 0;
    let dmg = 0;
    if (this.rand() < hitChance(lv('attack') + (w?.accuracy ?? 0), m.def.defence * (1 - pierce))) {
      dmg = this.roll(1, 1 + Math.floor((lv('strength') + (w?.strength ?? 0)) / 4));
      if (CRIT[type] && this.rand() < CRIT[type]!) {
        dmg *= 2;
        this.gp.say(p, 'Critical hit!', 'good');
      }
      dmg = Math.min(m.hp, dmg);
    }
    m.hp -= dmg;
    m.damage.set(p.id, (m.damage.get(p.id) ?? 0) + dmg);
    this.hits.push([0, m.id, dmg, m.hp, m.x, m.y]);
    if (dmg > 0) {
      void this.gp.awardXp(p, d, f.style, dmg * 4);
      void this.gp.awardXp(p, d, 'hitpoints', Math.ceil(dmg * 1.4));
    }
    if (m.hp <= 0) this.kill(m);
  }

  /** One tick of a player fighting another player in the Deepwild. */
  private duelTick(p: PlayerState, f: Fighter) {
    const o = this.engine.players.get(f.target!);
    if (!o || !this.gp.data.get(o.id)) return void (f.target = null);
    const why = this.pvpBlocked(p, o);
    if (why) {
      f.target = null;
      return this.gp.say(p, why, 'bad');
    }
    const dist = this.cheb(p.x, p.y, o.x, o.y);
    if (dist !== 1 || (p.x === o.x && p.y === o.y)) {
      if (!p.path.length || this.engine.tick % 2 === 0) {
        const path = this.world.findPath(p.x, p.y, (x, y) => this.cheb(x, y, o.x, o.y) === 1, 3000);
        if (!path) {
          f.target = null;
          return this.gp.say(p, "You can't reach them.", 'bad');
        }
        p.path = path;
      }
      return;
    }
    p.path = [];
    if (f.timer > 0) return;
    const w = this.weapon(p.id);
    f.timer = w?.speedTicks ?? UNARMED_SPEED;
    const d = this.gp.data.get(p.id)!;
    const od = this.gp.data.get(o.id)!;
    const lv = (k: string) => levelForXp(d.xp[k] ?? 0);
    const type = w?.weaponType ?? '';
    const def = (levelForXp(od.xp.defence ?? 0) + this.armour(o.id)) * (1 - (PIERCE[type] ?? 0));
    let dmg = 0;
    if (this.rand() < hitChance(lv('attack') + (w?.accuracy ?? 0), def)) {
      dmg = this.roll(1, 1 + Math.floor((lv('strength') + (w?.strength ?? 0)) / 4));
      if (CRIT[type] && this.rand() < CRIT[type]!) dmg *= 2;
      dmg = Math.min(od.hp, dmg);
    }
    if (dmg > 0) {
      void this.gp.awardXp(p, d, f.style, dmg * 4);
      void this.gp.awardXp(p, d, 'hitpoints', Math.ceil(dmg * 1.4));
    }
    this.damagePlayer(o, dmg, p.id, p);
  }

  private kill(m: Monster) {
    let best = -1, bestDmg = -1;
    for (const [id, dmg] of m.damage) if (dmg > bestDmg && this.engine.players.has(id)) (best = id), (bestDmg = dmg);
    m.dead = true;
    m.respawnAt = this.engine.tick + m.def.respawnTicks;
    this.occupied.delete(m.y * this.world.W + m.x);
    for (const f of this.fighters.values()) if (f.target === m.id) f.target = null;
    m.target = null;
    m.damage.clear();
    const winner = this.engine.players.get(best);
    if (!winner) return;
    this.gp.say(winner, `You defeat the ${m.def.name.toLowerCase()}.`, 'good');
    for (const drop of m.def.drops) if (this.rand() < drop.chance) this.gp.spawnGround(drop.item, this.roll(drop.min, drop.max), m.x, m.y, winner.id);
  }

  /**
   * Death in Hollowmere: you wake by the village well with full health, keeping what you wear.
   * - Anywhere else: half your coins fall where you died.
   * - In the Deepwild: your whole pack falls (keepsakes aside). If another player killed you, it is theirs first.
   * Fallen items are private for a minute, then anyone's for a minute.
   * An emberbound character's ember goes out on their first death and they carry on as a wayfarer.
   */
  private die(p: PlayerState, killer: PlayerState | null) {
    const d = this.gp.data.get(p.id)!;
    const f = this.fighters.get(p.id);
    if (f) f.target = null;
    for (const m of this.monsters.values()) if (m.target === p.id) this.reset(m);
    for (const of of this.fighters.values()) if (of.target === p.id) of.target = null;
    const at = { x: p.x, y: p.y };
    const deep = inDeepwild(this.world, at.x, at.y);
    const coins = d.inv.inventory.reduce((n, s) => n + (s?.item === 'coins' ? s.qty : 0), 0);
    const lost = Math.floor(coins / 2);
    d.hp = levelForXp(d.xp.hitpoints ?? 0);
    const spawn = this.world.spawn;
    this.engine.teleport(p.id, spawn.x, spawn.y);
    this.gp.cancelAction(p.id);
    p.send({ t: 'hp', hp: d.hp, max: d.hp });
    p.send({ t: 'died', x: spawn.x, y: spawn.y, dropped: deep ? coins : lost });
    if (deep) {
      this.gp.say(p, killer ? `${killer.name} struck you down in the Deepwild. Your pack fell where you died.` : 'You fell in the Deepwild. Your pack lies where you died.', 'bad');
      if (killer) this.gp.say(killer, `You defeat ${p.name}. Their pack is yours for a minute.`, 'good');
      void this.gp.dropPack(p, d, at.x, at.y, killer?.id ?? p.id);
    } else {
      this.gp.say(p, lost ? `Oh dear, you are dead! ${lost} coins fell where you died. Hurry back for them.` : 'Oh dear, you are dead! You wake in Hollowmere.', 'bad');
      if (lost) void this.gp.loseCoins(p, d, lost, at.x, at.y);
    }
    if (d.mode === 'emberbound') {
      d.mode = 'wayfarer';
      p.send({ t: 'mode', mode: 'wayfarer' });
      this.gp.say(p, 'Your ember has gone out. You carry on as a wayfarer.', 'level');
      const lvl = this.combatLevel(d.xp);
      for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Vael', channel: 'system', text: `${p.name}'s ember has gone out at combat level ${lvl}.` });
      this.gp.modes.emberOut(d.characterId).catch(() => {});
    }
  }

  /** Sends each player the monsters in view and the damage it can see. */
  private broadcast() {
    const hits = this.hits;
    this.hits = [];
    for (const p of this.engine.players.values()) {
      const f = this.fighters.get(p.id);
      if (!f) continue;
      const add: [number, string, number, number, number, number][] = [];
      const move: [number, number, number][] = [];
      const gone: number[] = [];
      const now = new Set<number>();
      for (const m of this.monsters.values()) {
        if (m.dead || this.cheb(m.x, m.y, p.x, p.y) > VIEW_DISTANCE) continue;
        now.add(m.id);
        const was = f.seen.get(m.id);
        if (!was) add.push([m.id, m.def.key, m.x, m.y, m.hp, m.def.hitpoints]);
        else if (was[0] !== m.x || was[1] !== m.y) move.push([m.id, m.x, m.y]);
        f.seen.set(m.id, [m.x, m.y]);
      }
      for (const id of f.seen.keys()) if (!now.has(id)) {
        gone.push(id);
        f.seen.delete(id);
      }
      if (add.length || move.length || gone.length) p.send({ t: 'npcs', add, move, gone });
      const mine = hits.filter((h) => this.cheb(h[4], h[5], p.x, p.y) <= VIEW_DISTANCE).map((h) => [h[0], h[1], h[2], h[3]] as [0 | 1, number, number, number]);
      if (mine.length) p.send({ t: 'hits', list: mine } satisfies ServerPacket);
    }
  }
}
