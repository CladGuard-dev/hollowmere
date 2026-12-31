// The Deepwild's moving risks: a hot ruin with Sigil Blank caches and a mutated bounty elite, a Sanctum patrol
// walking another, and a rich Gloomstone vein. All three move every twenty minutes. Only those with a trade
// pass draw anything from them, and whoever goes in with a Gloomstone Lantern-Torc or a lit Soul Wick draws more.
import { baseKey, type GameData } from '@hollowmere/game-data';
import { TICK_MS } from '@hollowmere/shared';
import { deepwildLevel, inDeepwild, pvpSites, resourceNodeKey, siteAt, type PvpSite } from '@hollowmere/world';
import type { Monster } from './combat.js';
import type { PlayerState, GameEngine } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

const HOT_MS = 20 * 60_000;
const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const CACHE_EVERY = ticks(300);
const NEAR = 28, VEIN_R = 14;
const DROPS: [string, number][] = [['gloomstone_ore', 0.12], ['sigil_blank', 0.12], ['sanctum_key', 0.004]];
const PATROL: [number, number][] = [[6, 0], [0, 6], [-6, 0], [0, -6]];

export class Hotspots {
  /** Ground things that only a trade pass may lift. */
  readonly spoils = new Set<number>();
  private slot = -1;
  private cacheAt = -CACHE_EVERY;
  private cache: number | null = null;
  private elite: number | null = null;
  private eliteSlot = -1;
  private patrol: Monster[] = [];
  private patrolSlot = -1;
  private veins: { x: number; y: number }[] | null = null;

  constructor(private readonly gp: Gameplay, private readonly engine: GameEngine, private readonly game: GameData, private readonly rand: () => number, private readonly now: () => number) {}

  private moved = 0;
  private turn() {
    return Math.floor(this.now() / HOT_MS) + this.moved;
  }
  /** Moves the hot ground on at once, ahead of its clock. */
  rotate() {
    this.moved++;
  }
  ruin(back = 0): PvpSite {
    const ruins = pvpSites(this.engine.world).ruins;
    return ruins[(this.turn() + back) % ruins.length]!;
  }
  private patrolRuin() {
    return this.ruin(2);
  }
  /** Clusters of Gloomstone rock in the Deepwild, found once from the map. */
  private clusters() {
    if (this.veins) return this.veins;
    const w = this.engine.world, found: { x: number; y: number; n: number }[] = [];
    w.data.obj.forEach((o, i) => {
      if (!o || resourceNodeKey(o) !== 'gloomstone_rock') return;
      const x = i % w.W, y = (i - x) / w.W;
      if (!inDeepwild(w, x, y)) return;
      const c = found.find((q) => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) <= VEIN_R);
      if (c) c.n++;
      else found.push({ x, y, n: 1 });
    });
    return (this.veins = found.sort((a, b) => b.n - a.n).slice(0, 6));
  }
  vein(): { x: number; y: number } | null {
    const v = this.clusters();
    return v.length ? v[this.turn() % v.length]! : null;
  }
  private lit(p: PlayerState, d: PlayerData) {
    return d.inv.equipment.some((s) => s && baseKey(s.item) === 'gloomstone_lantern_torc') || this.gp.wickAlight(p.id);
  }
  private drop(item: string, qty: number, x: number, y: number, owner: number) {
    const id = this.gp.spawnGround(item, qty, x, y, owner);
    this.spoils.add(id);
    return id;
  }

  /** A second lump from the rich vein. */
  veinBonus(p: PlayerState, d: PlayerData, node: string) {
    const v = node === 'gloomstone_rock' && d.trusted ? this.vein() : null;
    return !!v && Math.max(Math.abs(p.x - v.x), Math.abs(p.y - v.y)) <= VEIN_R && this.rand() < (this.lit(p, d) ? 0.75 : 0.5);
  }

  /** A creature falls: more lies with it on the hot ground, and the bounty elite pays in marks. */
  onKill(p: PlayerState, m: Monster) {
    const d = this.gp.data.get(p.id);
    if (m.id === this.elite) {
      this.elite = null;
      for (const id of new Set([p.id, ...m.damage.keys()])) {
        const q = this.engine.players.get(id), e = this.gp.data.get(id);
        if (!q || !e?.trusted) continue;
        this.drop('sigil_blank', this.lit(q, e) ? 3 : 2, m.x, m.y, id);
        if (this.rand() < 0.05) this.drop('sanctum_key', 1, m.x, m.y, id);
        void this.gp.wardenry?.award(q, e, 3).then((ok) => ok && q.send({ t: 'dwcall', text: 'The bounty on the mutated beast is yours: +3 Bounty Marks.' }));
      }
      return;
    }
    if (!d?.trusted || !siteAt([this.ruin()], m.x, m.y)) return;
    const more = this.lit(p, d) ? 2 : 1;
    for (const [item, chance] of DROPS) if (this.game.itemMap.has(item) && this.rand() < (this.gp.ember?.dropChance(item, chance * more) ?? chance * more)) this.drop(item, 1, m.x, m.y, p.id);
  }

  private visitors(at: PvpSite) {
    return this.engine.playersWithin(at.x, at.y, NEAR).filter((q) => this.gp.data.get(q.id)?.trusted);
  }
  private tell(at: PvpSite, text: string) {
    for (const q of this.engine.playersWithin(at.x, at.y, NEAR)) q.send({ t: 'dwcall', text });
  }

  private layCache(at: PvpSite) {
    if (this.engine.tick - this.cacheAt < CACHE_EVERY || (this.cache !== null && this.gp.onGround(this.cache))) return;
    const [first] = this.visitors(at);
    if (!first) return;
    for (let i = 0; i < 20; i++) {
      // the ruin itself is open ground, should nothing round it be
      const off = () => (i < 19 ? Math.floor(this.rand() * 11) - 5 : 0);
      const x = at.x + off(), y = at.y + off();
      if (!this.engine.world.passable(x, y)) continue;
      this.cacheAt = this.engine.tick;
      this.cache = this.drop('sigil_blank', this.lit(first, this.gp.data.get(first.id)!) ? 6 : 4, x, y, first.id);
      this.tell(at, `A cache of blank sigils has worked loose at ${at.name}.`);
      return;
    }
  }

  /** The mutated bounty: whatever hunts that ground, come back changed. */
  private raiseElite(at: PvpSite) {
    if (this.eliteSlot === this.turn() || !this.visitors(at).length) return;
    let base: Monster | null = null, best = Infinity;
    for (const m of this.gp.combat.monsters.values()) {
      if (m.def.slam || m.def.quest || /^(mutant|champion|event|patrol)_/.test(m.def.key)) continue;
      const k = Math.max(Math.abs(m.sx - at.x), Math.abs(m.sy - at.y));
      if (k < best) (best = k), (base = m);
    }
    if (!base) return;
    const m = this.gp.arena.raise(base.def, at.x, at.y, ticks(HOT_MS / 1000), true);
    if (!m) return;
    this.eliteSlot = this.turn();
    this.elite = m.id;
    this.tell(at, `A bounty is called: a ${m.def.name.toLowerCase()} stalks ${at.name}.`);
  }

  private walkPatrol(at: PvpSite) {
    if (this.patrolSlot !== this.turn() && this.visitors(at).length) {
      const zealot = this.game.npcs.find((n) => n.key === ['solari_zealot', 'umbral_zealot', 'tempest_zealot'][this.turn() % 3]);
      if (zealot) {
        this.patrol = [this.gp.arena.championDef(zealot), zealot, zealot].map((def) => this.gp.combat.place(def, at.x + 6, at.y, ticks(HOT_MS / 1000))).filter((m): m is Monster => !!m);
        if (this.patrol.length) {
          this.patrolSlot = this.turn();
          this.tell(at, `A Sanctum patrol walks ${at.name}, carrying shards of a key.`);
        }
      }
    }
    // their post moves round the ring, and the idle walk back to it
    const [dx, dy] = PATROL[Math.floor(this.engine.tick / ticks(20)) % PATROL.length]!;
    this.patrol = this.patrol.filter((m) => !m.dead && this.gp.combat.monsters.has(m.id));
    for (const m of this.patrol) if (m.target === null) this.gp.combat.march(m, at.x + dx, at.y + dy);
  }

  tick() {
    const slot = this.turn();
    if (slot !== this.slot) {
      const first = this.slot < 0;
      this.slot = slot;
      this.cacheAt = -CACHE_EVERY;
      const v = this.vein();
      if (!first) for (const q of this.engine.players.values()) if (inDeepwild(this.engine.world, q.x, q.y))
        q.send({ t: 'dwcall', text: `The hot ground has moved to ${this.ruin().name}. A patrol walks ${this.patrolRuin().name}.${v ? ` A rich vein shows at Deepwild level ${deepwildLevel(this.engine.world, v.x, v.y)}.` : ''}`, bounty: true });
    }
    if (this.engine.tick % 3) return;
    for (const id of this.spoils) if (!this.gp.onGround(id)) this.spoils.delete(id);
    this.layCache(this.ruin());
    this.raiseElite(this.ruin());
    this.walkPatrol(this.patrolRuin());
  }
}
