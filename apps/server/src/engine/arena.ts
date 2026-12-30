/**
 * Phase 5: the Sanctum's factions at each other's throats, the tally that builds a Sanctum Key, champions that
 * walk into the fighting, and Warden contracts whose creature comes back mutated (docs/LIVING_WORLD.md).
 */
import { masterOf, type GameData, type Npc } from '@hollowmere/game-data';
import { CROSSFIRE, SANCTUM_SPAWNS } from '@hollowmere/world';
import type { Combat, Monster } from './combat.js';
import type { PlayerState, GameEngine } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

export const ARENA = {
  /** How far a zealot looks for one of another faction. */
  sight: 9,
  /** How often one chasing a player turns on a rival in reach instead. */
  turn: 0.4,
  /** Sanctum tally: this many build a key, and a champion counts for several. */
  tally: 25, champion: 5,
  /** Ticks between champions, and how long one stays. */
  championEvery: 500, championStays: 600,
  /** The chance a kill on a hard contract brings a mutated one, and the masters whose work is hard. */
  mutant: 1 / 12, masters: ['orin', 'vex'] as readonly string[],
  wardTicks: 17, channelEvery: 24, channelTicks: 10, channelBreak: 0.1,
};

const FACTION: Record<string, string> = { solari_zealot: 'Solari', umbral_zealot: 'Umbral', tempest_zealot: 'Tempest' };
/** Which side of the Sanctum's war a creature is on, if any. */
export const factionOf = (key: string) => FACTION[key.replace(/^champion_/, '')];
const WARDS = ['melee', 'ranged', 'magic'] as const;
const WARD_WORD = { melee: 'blades', ranged: 'arrows', magic: 'spells' };

interface Mutant { m: Monster; kind: 'ward' | 'channel'; next: number; turn: number }

export class Arena {
  private readonly mutants = new Map<number, Mutant>();
  private champion: number | null = null;
  private lastChampion = -ARENA.championEvery;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly rand: () => number) {}

  private get combat(): Combat {
    return this.gp.combat;
  }
  private near(x: number, y: number, far: number) {
    return this.engine.playersWithin(x, y, far);
  }

  /** A creature of another faction within `far` tiles, the nearest first. */
  rival(m: Monster, far: number): Monster | null {
    const mine = factionOf(m.def.key);
    if (!mine) return null;
    let best: Monster | null = null, dist = far + 1;
    for (const o of this.combat.around(m, far)) {
      const theirs = factionOf(o.def.key);
      if (!theirs || theirs === mine || o.dead) continue;
      const k = Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y));
      if (k < dist) (best = o), (dist = k);
    }
    return best;
  }

  /** One who helped fell a zealot: it counts towards a Sanctum Key. */
  fallen(m: Monster, p: PlayerState) {
    if (!factionOf(m.def.key)) return;
    const d = this.gp.data.get(p.id);
    if (!d) return;
    const had = d.counters.get('zealot_tally') ?? 0;
    let now = had + (m.def.key.startsWith('champion_') ? ARENA.champion : 1);
    const key = now >= ARENA.tally;
    if (key) now -= ARENA.tally;
    d.counters.set('zealot_tally', now);
    this.gp.bg(p, this.gp.queue(p, d, () => this.gp.addCounter(d, 'zealot_tally', now - had)));
    if (key) {
      this.gp.spawnGround('sanctum_key', 1, m.x, m.y, p.id);
      this.gp.say(p, `Your tally reaches ${ARENA.tally}: a Sanctum Key lies where the last one fell.`, 'level');
    } else if (Math.floor(now / 5) > Math.floor(had / 5)) this.gp.say(p, `Sanctum tally: ${now} of ${ARENA.tally}.`, 'good');
  }

  championDef(base: Npc): Npc {
    return {
      ...base, key: `champion_${base.key}`, name: `${FACTION[base.key]} Champion`, combatLevel: Math.ceil(base.combatLevel * 1.3), hitpoints: base.hitpoints * 3,
      attack: Math.round(base.attack * 1.2), defence: Math.round(base.defence * 1.2), maxHit: base.maxHit + 3, aggressive: true,
      drops: base.drops.map((e) => (e.item === 'coins' ? { ...e, min: e.min * 5, max: e.max * 5 } : e)),
    };
  }
  private calls() {
    if (this.champion !== null && this.combat.monsters.has(this.champion)) return;
    this.champion = null;
    if (this.engine.tick - this.lastChampion < ARENA.championEvery) return;
    const here = this.near(CROSSFIRE.x, CROSSFIRE.y, 16);
    if (!here.length) return;
    const kinds = Object.keys(FACTION), base = this.game.npcs.find((n) => n.key === kinds[Math.min(2, Math.floor(this.rand() * 3))])!;
    // it walks in at one of its own side's posts in the chamber
    const post = SANCTUM_SPAWNS.find((s) => s.crossfire && s.kind === base.key)!;
    const m = this.combat.place(this.championDef(base), post.x, post.y, ARENA.championStays);
    if (!m) return;
    this.champion = m.id;
    this.lastChampion = this.engine.tick;
    for (const p of here) this.gp.say(p, `A ${m.def.name} strides into the fighting.`, 'level');
  }

  /** A kill on a hard contract now and then brings the same creature back, changed. */
  mutate(p: PlayerState, kind: string, master: string, x: number, y: number) {
    if (!ARENA.masters.includes(master) || !masterOf(master) || this.rand() >= ARENA.mutant) return false;
    const base = this.game.npcs.find((n) => n.key === kind);
    if (!base || base.slam || base.quest) return false;
    const m = this.raise(base, x, y, 300);
    if (!m) return false;
    const how = this.mutants.get(m.id)!.kind;
    this.gp.say(p, how === 'ward' ? `A ${m.def.name.toLowerCase()} rises. Its ward shifts: change weapons with it.` : `A ${m.def.name.toLowerCase()} rises. Break its channel, or get clear of it.`, 'level');
    return true;
  }

  /** A mutated creature of this kind, warded or channelling. Used by contracts and the Deepwild's bounty elites. */
  raise(base: Npc, x: number, y: number, ticks: number, aggressive = false): Monster | null {
    const how = this.rand() < 0.5 ? 'ward' : 'channel';
    const m = this.combat.place({
      ...base, key: `mutant_${base.key}`, name: `Mutated ${base.name.toLowerCase()}`, combatLevel: Math.ceil(base.combatLevel * 1.2), hitpoints: Math.round(base.hitpoints * 2.5),
      maxHit: base.maxHit + 1, aggressive,
    }, x, y, ticks);
    if (m) this.mutants.set(m.id, { m, kind: how, next: this.engine.tick + (how === 'ward' ? 1 : ARENA.channelEvery / 2), turn: 0 });
    return m;
  }

  private around(m: Monster, far: number) {
    const out: [number, number][] = [];
    for (let y = m.y - far; y <= m.y + far; y++) for (let x = m.x - far; x <= m.x + far; x++) if (this.engine.world.passable(x, y)) out.push([x, y]);
    return out;
  }
  private ward(u: Mutant) {
    const style = WARDS[u.turn++ % WARDS.length]!;
    u.m.guard = style;
    for (const p of this.near(u.m.x, u.m.y, 10)) p.send({ t: 'warn', npc: u.m.id, tiles: [], ticks: ARENA.wardTicks, name: `Turns aside ${WARD_WORD[style]}`, calm: true });
  }
  private channel(u: Mutant) {
    const m = u.m;
    if (m.target === null) return;
    const tiles = this.around(m, 2);
    m.channel = { at: this.engine.tick + ARENA.channelTicks, left: Math.max(1, Math.round(m.def.hitpoints * ARENA.channelBreak)), tiles };
    m.stunUntil = m.channel.at;
    for (const p of this.near(m.x, m.y, 10)) {
      p.send({ t: 'warn', npc: m.id, tiles, ticks: ARENA.channelTicks, name: 'Channelled blast' });
      this.gp.say(p, `${m.def.name} gathers a great blast. Strike hard, or get clear!`, 'bad');
    }
  }

  tick() {
    const now = this.engine.tick;
    for (const [id, u] of this.mutants) {
      const m = u.m;
      if (m.dead || !this.combat.monsters.has(id)) { this.mutants.delete(id); continue; }
      if (m.channel && now >= m.channel.at) {
        const { tiles } = m.channel;
        m.channel = undefined;
        for (const p of this.near(m.x, m.y, 2)) if (tiles.some(([x, y]) => p.x === x && p.y === y)) this.combat.blast(p, m.def.maxHit * 2, m.id);
        m.hp = Math.min(m.def.hitpoints, m.hp + Math.round(m.def.hitpoints / 10));
      }
      if (now < u.next) continue;
      u.next = now + (u.kind === 'ward' ? ARENA.wardTicks : ARENA.channelEvery);
      if (u.kind === 'ward') this.ward(u);
      else this.channel(u);
    }
    if (now % 10 === 0) this.calls();
  }
}
