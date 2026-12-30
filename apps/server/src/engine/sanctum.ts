// The Shattered Sanctum: the breaches down into it, the wards and warded doors, the three god-guardians
// and their wound-up blows, and the special attacks of the Relicblades and the four whips. The plan of the place is in the world
// package (sanctum.ts); everything that happens in it is decided here.
import { baseKey } from '@hollowmere/game-data';
import { WINGS, inRect, inSanctum, isSkirmisher, type God, type WorldObject } from '@hollowmere/world';
import type { PlayerState, GameEngine } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import { poiseOf, type AttackProfile, type Monster } from './combat.js';

/** The long quests that open the breaches: take on any one and all three will let you down. */
export const SANCTUM_DEEDS = ['S06', 'S07', 'S08'];
/** Special energy: full is 100, a special costs half, and a tenth comes back every thirty seconds. */
/** How often a felled skirmisher of the crossfire drops a Sanctum Key. */
export const KEY_CHANCE = 1 / 40;
export const SPECIAL_COST = 50, REGEN_TICKS = 50, REGEN_AMOUNT = 10;
/** The saga that leads to each inner vault. */
const VAULT_DEEDS: Record<God, string> = { sun: 'S06', shadow: 'S07', storm: 'S08' };
export const RELICBLADES: Record<string, God> = { sun_relicblade: 'sun', shadow_relicblade: 'shadow', storm_relicblade: 'storm' };
/** The three great bows' specials. */
export type BowSpecial = 'pinning' | 'sunder' | 'lance';
export const BOW_SPECIALS: Record<string, BowSpecial> = { gale_string_longbow: 'pinning', cinder_coil_crossbow: 'sunder', aether_vane_arbalest: 'lance' };
/** What a special spends: the lance takes a little more than the rest. */
const costOf = (kind: string) => (kind === 'lance' ? 55 : SPECIAL_COST);
/** The four whips' specials, one for each of a whip's roles: bleeding, leeching, tempo and crowd control. */
export type WhipSpecial = 'bonespine' | 'blightthorn' | 'riftfang' | 'stormrune';
export const WHIP_SPECIALS: Record<string, WhipSpecial> = { bonespine_whip: 'bonespine', blightthorn_whip: 'blightthorn', riftfang_whip: 'riftfang', stormrune_whip: 'stormrune' };
export const BOSS_GOD: Record<string, God> = { aurelia: 'sun', vaelen: 'shadow', caelor: 'storm' };
/** How long a guardian winds up, and how long from one wind-up to the next, in ticks of 600 ms. */
export const WIND_TICKS = 4, BETWEEN_TICKS = 11;

type Tiles = [number, number][];
interface Wind { tiles: Tiles; at: number; move: 'sunfall' | 'cleave' | 'reap' | 'eclipse' | 'gale' | 'storm' }
interface Boss { next: number; turn: number; wind: Wind | null }
interface Visitor { lit: Set<number>; pending: number | null; sent: string; spec: string; armed: boolean; keyAt?: number | null }

/** What each wind-up does when it lands: damage from and to, and the line the player reads. */
const BLOWS: Record<Wind['move'], { dmg: [number, number]; say: string }> = {
  sunfall: { dmg: [22, 30], say: 'A pillar of sunfire falls on you.' },
  cleave: { dmg: [24, 32], say: 'The Dawn-Warden\'s cleave catches you.' },
  reap: { dmg: [22, 30], say: 'The Eclipse-Keeper reaps you and drinks.' },
  eclipse: { dmg: [20, 28], say: 'The eclipse closes on you, and feeds its keeper.' },
  gale: { dmg: [18, 26], say: 'A lance of wind throws you across the stone.' },
  storm: { dmg: [22, 30], say: 'Lightning finds you.' },
};

export class Sanctum {
  private bosses = new Map<number, Boss>();
  private visitors = new Map<number, Visitor>();
  /** Kept by character, so logging out and back in does not refill it. */
  private energy = new Map<number, { value: number; at: number }>();
  private burns: { npc: number; by: number; dmg: number; left: number; bleed?: boolean }[] = [];

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly rand: () => number = Math.random) {}

  private get world() {
    return this.engine.world;
  }
  private visitor(id: number) {
    let v = this.visitors.get(id);
    if (!v) this.visitors.set(id, (v = { lit: new Set(), pending: null, sent: '', spec: '', armed: false }));
    return v;
  }
  private tile(s: { x: number; y: number }) {
    return s.y * this.world.W + s.x;
  }
  private roll(min: number, max: number) {
    return min + Math.floor(this.rand() * (max - min + 1));
  }

  join(p: PlayerState) {
    this.visitors.delete(p.id);
  }
  leave(id: number) {
    this.visitors.delete(id);
  }
  /** Walking off drops whatever you had tapped. */
  onMove(id: number) {
    const v = this.visitors.get(id);
    if (v) v.pending = null;
  }

  /* ----- breaches, wards, doors, forges ----- */

  interact(p: PlayerState, d: PlayerData, tile: number, o: WorldObject): boolean {
    if (o.t !== 'sanct') return false;
    if (!['breach', 'ascend', 'ward', 'door', 'forge'].includes(o.k!)) {
      this.gp.say(p, 'Old stone. It has nothing for you.');
      return true;
    }
    this.gp.cancelAction(p.id);
    this.gp.stopFighting(p.id);
    if (!this.gp.walkNextTo(p, tile)) {
      this.gp.say(p, "You can't reach that.", 'bad');
      return true;
    }
    this.visitor(p.id).pending = tile;
    if (!p.path.length) this.arrive(p, d);
    return true;
  }

  /** The player has walked up to what they tapped. */
  private arrive(p: PlayerState, d: PlayerData) {
    const v = this.visitor(p.id);
    const tile = v.pending;
    v.pending = null;
    if (tile === null) return;
    const o = this.world.data.obj[tile];
    const x = tile % this.world.W, y = (tile - x) / this.world.W;
    if (o?.t !== 'sanct' || Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > 1) return;
    const god = o.home as God, wing = WINGS[god];
    if (!wing) return;
    if (o.k === 'breach') {
      // with the Charter on, a Wayfarer may walk the outer halls: only the vaults are shut to them
      if (!SANCTUM_DEEDS.some((id) => d.deeds.has(id)) && !(d.charter && !this.gp.patron(d))) return this.gp.say(p, 'The breach is sealed. Take on one of the three Relic sagas to pass: ask the reeve of Embervale or Duskwater, or the captain of Kestrelgate.', 'bad');
      this.go(p, wing.arrive);
      return this.gp.say(p, 'You climb down into the Shattered Sanctum.', 'level');
    }
    if (o.k === 'ascend') {
      const up = this.breachOf(god);
      if (up) this.go(p, up);
      return this.gp.say(p, `You climb back up into the air above ${wing.town}.`);
    }
    if (o.k === 'ward') {
      if (v.lit.has(tile)) return this.gp.say(p, 'This ward already burns for you.');
      v.lit.add(tile);
      void this.gp.bump(p, d, `ward_${god}`);
      const n = wing.wards.filter((s) => v.lit.has(this.tile(s))).length;
      return this.gp.say(p, n < 3 ? `The ward takes light. ${n} of 3.` : 'The third ward takes light. The great door will open to you.', n < 3 ? 'good' : 'level');
    }
    if (o.k === 'door') {
      // the side you stand on says which way you are going
      const within = (p.x - wing.door.x) * (wing.inside.x - wing.door.x) + (p.y - wing.door.y) * (wing.inside.y - wing.door.y) > 0;
      if (within) return this.go(p, wing.outside);
      // the inner vaults are the Charter's, and stay open to whoever had taken up their saga before it
      if (d.charter && !this.gp.patron(d) && !d.charter.kept?.deeds.includes(VAULT_DEEDS[god])) return this.gp.say(p, 'The inner vault opens only to those who hold the Charter.', 'bad');
      const n = wing.wards.filter((s) => v.lit.has(this.tile(s))).length;
      if (n < 3) return this.useKey(p, d, v, tile, wing.inside, n);
      this.go(p, wing.inside);
      return this.gp.say(p, 'The door grinds open, and shuts behind you.', 'level');
    }
    if (o.k === 'forge') return this.gp.make(p, d, `forge_${god}_relicblade`);
  }

  /** A key is rare and can be sold, so it takes a second tap on the door to spend one. */
  private useKey(p: PlayerState, d: PlayerData, v: Visitor, door: number, inside: { x: number; y: number }, lit: number) {
    if (!d.inv.inventory.some((s) => s?.item === 'sanctum_key')) return this.gp.say(p, `The door is warded. Light the three wards of this hall (${lit} of 3), or bring a Sanctum Key.`, 'bad');
    if (v.keyAt !== door) {
      v.keyAt = door;
      return this.gp.say(p, 'The door is warded. Tap it again to spend a Sanctum Key.');
    }
    v.keyAt = null;
    void this.gp.spend(p, d, 'sanctum_key', 1).then((spent) => {
      if (!spent) return;
      this.go(p, inside);
      this.gp.say(p, 'The key crumbles to ash. The door grinds open, and shuts behind you.', 'level');
    });
  }

  private breachOf(god: God) {
    const obj = this.world.data.obj, W = this.world.W;
    const i = obj.findIndex((o) => o?.t === 'sanct' && o.k === 'breach' && o.home === god);
    if (i < 0) return null;
    const x = i % W, y = (i - x) / W;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]] as const) if (this.world.passable(x + dx, y + dy)) return { x: x + dx, y: y + dy };
    return null;
  }
  private go(p: PlayerState, to: { x: number; y: number }) {
    this.gp.cancelAction(p.id);
    this.gp.stopFighting(p.id);
    this.engine.teleport(p.id, to.x, to.y);
  }

  /** A guardian has fallen to this player: their wards in that wing go out. */
  onKill(p: PlayerState, kind: string) {
    const god = BOSS_GOD[kind];
    const v = this.visitors.get(p.id);
    if (god && v) for (const s of WINGS[god].wards) v.lit.delete(this.tile(s));
  }

  /** A skirmisher of the crossfire now and then drops a Sanctum Key, on top of what its kind drops. */
  spoils(m: Monster, winner: PlayerState) {
    if (isSkirmisher(m.sx, m.sy) && this.rand() < KEY_CHANCE) this.gp.spawnGround('sanctum_key', 1, m.x, m.y, winner.id);
  }

  /* ----- the guardians' wind-ups ----- */

  /** A guardian stands still while it winds up. */
  winding(npcId: number) {
    return !!this.bosses.get(npcId)?.wind;
  }

  private shape(boss: Monster, target: PlayerState, move: Wind['move']): Tiles {
    const wing = WINGS[BOSS_GOD[boss.def.key]!], a = wing.arena;
    const seen = new Set<number>(), out: Tiles = [];
    const add = (x: number, y: number) => {
      const i = y * this.world.W + x;
      if (inRect(a, x, y) && !seen.has(i) && this.world.passable(x, y)) { seen.add(i); out.push([x, y]); }
    };
    const square = (cx: number, cy: number, r: number) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) add(cx + x, cy + y); };
    const anywhere = () => [this.roll(a.x0 + 1, a.x1 - 1), this.roll(a.y0 + 1, a.y1 - 1)] as const;
    if (move === 'sunfall') {
      square(target.x, target.y, 1);
      for (let n = 0; n < 4; n++) square(...anywhere(), 1);
    } else if (move === 'cleave') {
      // three tiles wide, from the guardian out past its target
      const dx = target.x - boss.x, dy = target.y - boss.y;
      const [ux, uy] = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
      for (let k = 1; k <= 9; k++) for (let s = -1; s <= 1; s++) add(boss.x + ux * k + uy * s, boss.y + uy * k + ux * s);
    } else if (move === 'reap') {
      square(boss.x, boss.y, 2);
    } else if (move === 'eclipse') {
      // a ring: safe at his side, or well away
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.max(Math.abs(x), Math.abs(y)) >= 2) add(boss.x + x, boss.y + y);
    } else if (move === 'gale') {
      for (let x = a.x0; x <= a.x1; x++) add(x, target.y);
      for (let y = a.y0; y <= a.y1; y++) add(target.x, y);
    } else {
      square(target.x, target.y, 1);
      for (let n = 0; n < 14; n++) add(...anywhere());
    }
    return out;
  }

  private bossTick(boss: Monster) {
    const now = this.engine.tick;
    let b = this.bosses.get(boss.id);
    if (!b) this.bosses.set(boss.id, (b = { next: 0, turn: 0, wind: null }));
    const target = boss.target === null ? undefined : this.engine.players.get(boss.target);
    if (boss.dead || !target) {
      b.wind = null;
      b.next = 0;
      return;
    }
    if (b.wind) {
      if (now >= b.wind.at) this.land(boss, b.wind), (b.wind = null);
      return;
    }
    if (!b.next) b.next = now + 5; // a breath before the first
    if (now < b.next || boss.stunUntil! > now) return;
    const god = BOSS_GOD[boss.def.key]!;
    const moves: Wind['move'][] = god === 'sun' ? ['sunfall', 'cleave'] : god === 'shadow' ? ['reap', 'eclipse'] : ['gale', 'storm'];
    const move = moves[b.turn++ % moves.length]!;
    const tiles = this.shape(boss, target, move);
    b.wind = { tiles, at: now + WIND_TICKS, move };
    b.next = now + BETWEEN_TICKS;
    for (const p of this.engine.playersWithin(boss.x, boss.y, 24)) p.send({ t: 'warn', npc: boss.id, tiles, ticks: WIND_TICKS });
  }

  private land(boss: Monster, w: Wind) {
    const marked = new Set(w.tiles.map(([x, y]) => `${x},${y}`));
    const { dmg, say } = BLOWS[w.move];
    for (const p of this.engine.playersWithin(boss.x, boss.y, 24)) {
      if (!marked.has(`${p.x},${p.y}`)) continue;
      const hit = this.roll(...dmg);
      this.gp.say(p, say, 'bad');
      if (w.move === 'gale') this.hurl(p, boss);
      // the Eclipse-Keeper feeds on what he takes
      if (w.move === 'reap' || w.move === 'eclipse') this.gp.combat.mend(boss, hit);
      this.gp.combat.hurt(p, hit, boss.id);
    }
  }

  /** Two tiles straight away from the guardian, stopping at whatever is in the way. */
  private hurl(p: PlayerState, from: Monster) {
    const dx = Math.sign(p.x - from.x), dy = Math.sign(p.y - from.y);
    let x = p.x, y = p.y;
    for (let k = 0; k < 2 && (dx || dy) && this.world.canStep(x, y, dx, dy); k++) x += dx, y += dy;
    if (x !== p.x || y !== p.y) this.engine.teleport(p.id, x, y);
  }

  /* ----- special attacks ----- */

  private energyOf(characterId: number) {
    const now = this.engine.tick;
    let e = this.energy.get(characterId);
    if (!e) this.energy.set(characterId, (e = { value: 100, at: now }));
    if (e.value >= 100) e.at = now;
    else while (now - e.at >= REGEN_TICKS && e.value < 100) e.value = Math.min(100, e.value + REGEN_AMOUNT), (e.at += REGEN_TICKS);
    return e;
  }
  private blade(d: PlayerData): God | WhipSpecial | BowSpecial | null {
    const worn = baseKey(d.inv.equipment[0]?.item ?? '');
    return this.gp.itemOpen(d, worn) ? RELICBLADES[worn] ?? WHIP_SPECIALS[worn] ?? BOW_SPECIALS[worn] ?? null : null;
  }
  /** The player tapped the special attack button. */
  arm(p: PlayerState, d: PlayerData) {
    const kind = this.blade(d);
    if (!kind) return this.gp.say(p, 'The weapon in your hands has no special attack.', 'bad');
    const v = this.visitor(p.id);
    if (!v.armed && this.energyOf(d.characterId).value < costOf(kind)) return this.gp.say(p, `You need ${costOf(kind)}% energy for that.`, 'bad');
    v.armed = !v.armed;
  }

  /** Takes the energy for an armed special and says which it was; null if none is armed or there is not enough. */
  spend(p: PlayerState) {
    const v = this.visitors.get(p.id), d = this.gp.data.get(p.id);
    if (!v?.armed || !d) return null;
    const kind = this.blade(d), e = this.energyOf(d.characterId);
    v.armed = false;
    if (!kind || e.value < costOf(kind)) return null;
    e.value -= costOf(kind);
    return kind;
  }

  /** Called as a player strikes a creature: changes the blow if a special is armed. */
  strike(p: PlayerState, a: AttackProfile): { a: AttackProfile; after(m: Monster, dmg: number): void } | null {
    const v = this.visitors.get(p.id), d = this.gp.data.get(p.id);
    if (!v?.armed || !d) return null;
    const god = this.blade(d), e = this.energyOf(d.characterId);
    v.armed = false;
    if (!god || e.value < costOf(god)) return null;
    e.value -= costOf(god);
    const now = this.engine.tick;
    if (god === 'sun') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.35) },
      after: (m, dmg) => {
        if (!dmg) return;
        m.sunderUntil = now + 50; // Defence down a fifth for thirty seconds
        this.burns = this.burns.filter((b) => b.npc !== m.id || b.bleed);
        this.burns.push({ npc: m.id, by: p.id, dmg: Math.max(2, Math.round(dmg * 0.12)), left: 4 });
        this.gp.say(p, 'Solar Flare! Your foe burns, and its guard buckles.', 'good');
      },
    };
    if (god === 'shadow') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.3), pierce: 1 },
      after: (_m, dmg) => {
        if (!dmg) return;
        const drunk = Math.max(1, Math.round(dmg * 0.25));
        this.gp.combat.heal(p, drunk);
        this.gp.magic?.restore(p, drunk);
        this.gp.say(p, 'Shadow Eclipse! The blade drinks, and you mend.', 'good');
      },
    };
    if (god === 'pinning' || god === 'sunder' || god === 'lance') return this.volley(god, p, a, now);
    if (god !== 'storm') return this.lash(god, p, a, now);
    return {
      a,
      after: (m, dmg) => {
        if (!dmg) return;
        m.stunUntil = now + 5; // three seconds
        for (const o of this.gp.combat.beside(m, 2)) this.gp.combat.splash(o, p, Math.max(1, Math.round(dmg * 0.15)));
        this.gp.say(p, 'Thunderstrike! Your foe is stunned and the shock leaps on.', 'good');
      },
    };
  }

  /** A great bow's special. */
  private volley(kind: BowSpecial, p: PlayerState, a: AttackProfile, now: number): { a: AttackProfile; after(m: Monster, dmg: number): void } {
    if (kind === 'pinning') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.2) },
      after: (m) => {
        if (m.dead) return;
        this.gp.combat.splash(m, p, this.gp.combat.strike({ ...a, maxHit: Math.round(a.maxHit * 1.2) }, m));
        if (!m.def.slam) m.rootUntil = now + 4; // two and a half seconds
        this.gp.say(p, 'Pinning Volley! Two arrows, one breath.', 'good');
      },
    };
    if (kind === 'sunder') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.3), pierce: 0.35 },
      after: (m, dmg) => {
        if (!dmg || m.dead) return;
        this.gp.combat.unsteady(p, m, poiseOf(m.def) * 0.25);
        this.gp.say(p, 'Sunder Bolt! Its armour splits and it rocks back.', 'good');
      },
    };
    return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.4) },
      after: (m, dmg) => {
        if (!dmg) return;
        m.warned = undefined; // whatever it was drawing up is lost
        for (const o of this.gp.combat.behind(m, p, 4)) this.gp.combat.splash(o, p, Math.max(1, Math.round(dmg * 0.15)));
        this.gp.say(p, 'Tempest Lance! It goes clean through.', 'good');
      },
    };
  }

  /** A whip's special. They are lighter than a Relicblade's: the whip itself already strikes faster. */
  private lash(kind: WhipSpecial, p: PlayerState, a: AttackProfile, now: number): { a: AttackProfile; after(m: Monster, dmg: number): void } {
    const show = (m: Monster, also: Monster[] = []) => {
      for (const q of this.engine.playersWithin(m.x, m.y, 24)) q.send({ t: 'specfx', kind, by: p.id, npc: m.id, also: also.map((o) => o.id) });
    };
    if (kind === 'bonespine') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.2) },
      after: (m, dmg) => {
        show(m);
        if (!dmg) return;
        // bleeds stack: a second rake opens a second wound
        this.burns.push({ npc: m.id, by: p.id, dmg: Math.max(2, Math.round(dmg * 0.08)), left: 6, bleed: true });
        this.gp.say(p, 'Marrow Rake! The wound stays open.', 'good');
      },
    };
    if (kind === 'blightthorn') return {
      a: { ...a, maxHit: Math.round(a.maxHit * 1.25) },
      after: (m, dmg) => {
        show(m);
        if (!dmg) return;
        this.gp.combat.heal(p, Math.max(1, Math.round(dmg * 0.4)));
        this.gp.say(p, 'Sap Thirst! The thorns drink, and you mend.', 'good');
      },
    };
    if (kind === 'riftfang') return {
      a,
      after: (m) => {
        show(m);
        // two more lashes, each with its own chance to land
        for (let k = 0; k < 2 && !m.dead; k++) this.gp.combat.splash(m, p, this.gp.combat.strike({ ...a, maxHit: Math.max(1, Math.round(a.maxHit * 0.5)) }, m));
        this.gp.say(p, 'Rift Flurry! The lash comes back twice.', 'good');
      },
    };
    return {
      a,
      after: (m, dmg) => {
        const caught = this.gp.combat.beside(m, 3);
        show(m, caught);
        if (!dmg) return;
        m.stunUntil = now + 3; // under two seconds, but it catches more than the Storm blade
        for (const o of caught) {
          o.stunUntil = now + 3;
          this.gp.combat.splash(o, p, Math.max(1, Math.round(dmg * 0.3)));
        }
        this.gp.say(p, 'Tempest Sweep! Everything close is struck still.', 'good');
      },
    };
  }

  /* ----- each tick ----- */

  tick() {
    for (const boss of this.gp.combat.guardians()) this.bossTick(boss);
    this.burns = this.burns.filter((b) => {
      const m = this.gp.combat.monster(b.npc), by = this.engine.players.get(b.by);
      if (!m || m.dead || !by || m.target === null) return false;
      this.gp.combat.splash(m, by, b.dmg);
      return --b.left > 0;
    });
    for (const p of this.engine.players.values()) {
      const d = this.gp.data.get(p.id);
      if (!d) continue;
      const god = this.blade(d);
      let v = this.visitors.get(p.id);
      if (!v && (god || inSanctum(p.x, p.y))) v = this.visitor(p.id);
      if (!v) continue;
      if (v.pending !== null && !p.path.length) this.arrive(p, d);
      // leaving the Sanctum puts your wards out
      if (v.lit.size && !inSanctum(p.x, p.y)) v.lit.clear();
      const lit = [...v.lit].join();
      if (lit !== v.sent) v.sent = lit, p.send({ t: 'sanctum', lit: [...v.lit] });
      if (!god) v.armed = false;
      const energy = god ? this.energyOf(d.characterId).value : 0;
      const spec = god ? `${god}:${energy}:${v.armed}` : '';
      if (spec !== v.spec) v.spec = spec, p.send({ t: 'spec', blade: god, energy, armed: v.armed });
    }
  }
}

