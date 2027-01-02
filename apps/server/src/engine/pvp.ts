// Player fighting in the Deepwild: marks (skulls), the duel ward, what death costs, Spoil Keys, teleport
// channels, snares, anti-farm and the rotating hot ground. Who may fight whom is in @hollowmere/shared
// (deepwild.ts), where single- and multi-way ground lies is in @hollowmere/world (pvp.ts). The server decides all of it.
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { baseKey, type GameData } from '@hollowmere/game-data';
import { DUEL_WARD_SECONDS, TICK_MS, bracketOf, deepwildRange, depthTier, isWrit, type DepthTier, type PvpEncounterResult, type ServerPacket, type SkullState } from '@hollowmere/shared';
import { deepwildLevel, deepwildMode, inDeepwild, pvpSites, siteAt, type PvpSite } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { PlayerState, GameEngine } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { AttackProfile } from './combat.js';
import type { LootKeys, LootKeyRow } from './lootKeyStore.js';
import { Hotspots } from './hotspots.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const WARD_TICKS = ticks(DUEL_WARD_SECONDS);
/** Since the last blow given or taken: still "in a fight" for logging out and Red Oath. */
const FIGHT_TICKS = ticks(10);
export const SKULL_MS = 20 * 60_000;
export const KEY_LIFE_MS = 24 * 3600_000;
export const CHANNEL_TICKS = 6;
const SNARE_TICKS = ticks(2.4), SLOW_TICKS = ticks(6), STAGGER_TICKS = ticks(4), CLEANSE_REST_TICKS = ticks(30);
/** A mark with less than this left on it is fading. */
const FADING_MS = 3 * 60_000;
const STAGGERS = new Set(['storm', 'stormrune', 'sunder', 'lance', 'riftfang']);
const WHIPS = new Set(['bonespine', 'blightthorn', 'riftfang', 'stormrune']);
/** Death Grip: full is 100, one goes every other tick while held, one returns every fifth tick while not. */
const GRIT = 100, GRIT_DRAIN = 2, GRIT_REGEN = 5;
/** The anti-farm window and what counts as worth rewarding or looking at. Not for public pages. */
const REPEAT_MS = 30 * 60_000, REWARD_VALUE = 1_000, SUSPECT_VALUE = 250_000, SUSPECT_REPEAT = 50_000;
const FETCH_TICKS = ticks(600);
const PVP_MARKS = 5;
/** Draughts that also break a snare. */
const CLEANSERS = new Set(['gallows_ward']);
const HEAVY = 1.2;

interface Mine {
  aggressed: Map<number, number>; // who I attacked unprovoked → until tick
  attackers: Map<number, number>; // who has attacked me → until tick
  foe: number | null; foeAt: number; hitAt: number;
  wardUntil: number; staggerUntil: number;
  grip: boolean; grit: number;
  cleanseAt: number;
  channel: { at: number; go: () => void } | null;
  sent: string;
  seen: Map<number, string>;
}

/** What a fallen player loses, and what stays. Pure, so it can be tested on its own. */
export function deathDrops(game: GameData, c: L.Containers, keep: number): { dropped: L.Stack[]; bound: number; value: number } {
  const bound = (key: string) => game.itemMap.get(key)?.tradeable === false || isWrit(key);
  const worth = (key: string) => game.itemMap.get(key)?.value ?? 0;
  const places: { list: (L.Stack | null)[]; i: number }[] = [];
  for (const list of [c.equipment, c.inventory]) list.forEach((s, i) => s && places.push({ list, i }));
  // the saddle stays on the beast; the saddlebags spill
  c.mount.forEach((s, i) => i && s && places.push({ list: c.mount, i }));
  const boundCount = places.filter(({ list, i }) => bound(list[i]!.item)).length;
  const loose = places.filter(({ list, i }) => !bound(list[i]!.item));
  // what a quiver worn on the back saves of the ammunition and shards
  const quiver = c.equipment[7] ? game.itemMap.get(c.equipment[7].item)?.effect : undefined;
  const share = quiver === 'aether_quiver' ? 0.15 : quiver === 'reclaim_15' ? 0.15 : quiver === 'reclaim_10' ? 0.1 : 0;
  const floor = quiver === 'aether_quiver' ? 50 : 0;
  const saved = new Map<{ list: (L.Stack | null)[]; i: number }, number>();
  // the most valuable things, one unit at a time; coins and Spoil Keys are never held on to
  let left = keep;
  for (const at of [...loose].sort((a, b) => worth(b.list[b.i]!.item) - worth(a.list[a.i]!.item))) {
    const s = at.list[at.i]!;
    if (!left) break;
    if (s.item === 'coins' || baseKey(s.item) === 'spoil_key') continue;
    const n = Math.min(left, s.qty);
    saved.set(at, n);
    left -= n;
  }
  const dropped: L.Stack[] = [];
  let value = 0;
  for (const at of loose) {
    const s = at.list[at.i]!;
    let stays = saved.get(at) ?? 0;
    if (share && /(_arrows|_bolts|_shard)$/.test(s.item)) stays = Math.min(s.qty, Math.max(stays, Math.floor(s.qty * share), floor));
    const falls = s.qty - stays;
    if (!falls) continue;
    dropped.push({ item: s.item, qty: falls });
    value += falls * (s.item === 'coins' ? 1 : worth(s.item));
    at.list[at.i] = stays ? { item: s.item, qty: stays } : null;
  }
  return { dropped, bound: boundCount, value };
}

/** Into the bank, all of it or none. */
function intoBank(game: GameData, c: L.Containers, stacks: L.Stack[], cap: number) {
  for (const s of stacks) {
    const def = game.itemMap.get(s.item);
    if (!def) continue;
    const have = c.bank.find((x) => x?.item === s.item);
    if (have) { have.qty = Math.min(L.MAX_STACK, have.qty + s.qty); continue; }
    let slot = c.bank.findIndex((x) => !x);
    if (slot < 0) slot = c.bank.length;
    if (slot >= cap) throw new L.ItemError('bank_full', 'Your bank has no room for what this key holds. Make room and open it again.');
    c.bank[slot] = { item: s.item, qty: s.qty };
  }
}

export class Pvp {
  private readonly mine = new Map<number, Mine>();
  /** Anti-farm: pairs of characters and of address marks, until when. Memory only, kept briefly. */
  private readonly recent = new Map<string, number>();
  private readonly secret = randomBytes(32);
  private sweptAt = 0;
  readonly hot: Hotspots;
  /** Who has already had a word said to them at a fire. */
  private readonly barked = new Map<number, string>();
  /** The last few deaths, for tests and staff logs. */
  readonly results: PvpEncounterResult[] = [];
  /** Tests move the clock. */
  now = () => Date.now();

  constructor(private readonly gp: Gameplay, private readonly engine: GameEngine, private readonly items: ItemService, private readonly game: GameData, private readonly rand: () => number, readonly keys: LootKeys, private readonly audit: (action: string, actor: number, target: string | undefined, data: object) => Promise<void>) {
    this.hot = new Hotspots(gp, engine, game, rand, () => this.now());
  }

  markOf(ip: string) {
    return createHmac('sha256', this.secret).update(ip).digest('hex').slice(0, 24);
  }
  private of(id: number) {
    let m = this.mine.get(id);
    if (!m) this.mine.set(id, (m = { aggressed: new Map(), attackers: new Map(), foe: null, foeAt: -1e9, hitAt: -1e9, wardUntil: 0, staggerUntil: 0, grip: false, grit: GRIT, cleanseAt: 0, channel: null, sent: '', seen: new Map() }));
    return m;
  }
  leave(id: number) {
    this.mine.delete(id);
    this.barked.delete(id);
    for (const m of this.mine.values()) m.seen.delete(id);
  }

  /** Taken out of every fight without anyone having won it (an admin's scythe). Marks stay as they were. */
  release(p: PlayerState) {
    const m = this.mine.get(p.id);
    if (m) {
      m.foe = null; m.channel = null; m.grip = false; m.staggerUntil = 0; m.sent = '';
      m.attackers.clear(); m.aggressed.clear();
    }
    for (const other of this.mine.values()) if (other.foe === p.id) other.foe = null;
    p.rootUntil = p.slowUntil = 0;
    this.snared(p, 'free', 0);
  }

  /* ----- marks ----- */

  skullOf(d: PlayerData): SkullState {
    if (d.counters.get('pk_oath')) return 'RED_SKULLED';
    return (d.counters.get('pk_skull') ?? 0) * 1000 > this.now() ? 'SKULLED' : 'NONE';
  }
  private skullMs(d: PlayerData) {
    return Math.max(0, (d.counters.get('pk_skull') ?? 0) * 1000 - this.now());
  }
  private setCounter(p: PlayerState, d: PlayerData, key: string, to: number) {
    const by = to - (d.counters.get(key) ?? 0);
    if (!by) return;
    d.counters.set(key, to);
    this.gp.bg(p, this.gp.queue(p, d, () => this.gp.addCounter(d, key, by)));
  }

  /** Fought within the last few seconds, either way. */
  inCombat(id: number) {
    const m = this.mine.get(id);
    return !!m && this.engine.tick - m.hitAt < FIGHT_TICKS;
  }

  /* ----- who may start on whom ----- */

  /** Why `p` may not go at `o` now, beyond the level bracket; null if they may. */
  private modeAt(x: number, y: number) {
    const w = this.engine.world;
    return deepwildMode(w, x, y, depthTier(deepwildLevel(w, x, y)));
  }

  blocked(p: PlayerState, o: PlayerState): string | null {
    const a = this.gp.data.get(p.id)!;
    // Without a trade pass (10 Renown, or from before the gate) you pass through on your quest: no player may
    // touch you, and you may touch none.
    if (!a.trusted) return 'Without a trade pass (10 Renown) you cannot fight other players, and they cannot touch you.';
    if (!this.gp.data.get(o.id)?.trusted) return `${o.name} is only passing through, without a trade pass: no one may attack them.`;
    const now = this.engine.tick;
    if (this.modeAt(p.x, p.y) === 'MULTI_WAY' && this.modeAt(o.x, o.y) === 'MULTI_WAY') return null;
    const me = this.of(p.id), them = this.of(o.id);
    if (me.foe !== null && me.foe !== o.id && now - me.foeAt < WARD_TICKS) return 'This is duel ground: finish your own fight first.';
    if (them.foe !== null && them.foe !== p.id && now - them.foeAt < WARD_TICKS) return `${o.name} is already in a fight. This is duel ground.`;
    if (now < them.wardUntil && them.foe !== p.id) return `${o.name} is under the duel ward for a few more seconds.`;
    return null;
  }

  /** `p` swings at `o`: the mark, the duel, and both off their mounts. */
  engage(p: PlayerState, o: PlayerState) {
    const a = this.gp.data.get(p.id)!, me = this.of(p.id), them = this.of(o.id), now = this.engine.tick;
    // Striking back at whoever started on you never marks you.
    const answering = (me.attackers.get(o.id) ?? 0) > now;
    if (!answering) {
      const fresh = this.skullOf(a) === 'NONE';
      this.setCounter(p, a, 'pk_skull', Math.floor((this.now() + SKULL_MS) / 1000));
      me.aggressed.set(o.id, now + ticks(SKULL_MS / 1000));
      them.attackers.set(p.id, now + ticks(SKULL_MS / 1000));
      if (fresh) this.gp.say(p, 'You struck first: you wear the Blood-mark for 20 minutes, and will keep nothing but what you grip.', 'bad');
    }
    me.foe = o.id; them.foe = p.id;
    me.foeAt = them.foeAt = me.hitAt = them.hitAt = now;
    me.wardUntil = 0;
    this.cancel(p.id, 'You break off the teleport to fight.');
    this.gp.beasts?.dismount(p, 'You drop from the saddle to fight.');
    this.gp.beasts?.dismount(o, 'You are pulled from the saddle.');
  }

  /* ----- specials, snares, draughts ----- */

  /** An armed special spent on a player: a lighter blow than on a creature, and one bit of control. */
  strike(p: PlayerState, a: AttackProfile): { a: AttackProfile; after(o: PlayerState, dmg: number): void } | null {
    const kind = this.gp.sanctum?.spend(p);
    if (!kind) return null;
    const hold = (o: PlayerState, root: boolean, name: string) => {
      if (root) o.rootUntil = this.engine.tick + SNARE_TICKS, o.path = [];
      else o.slowUntil = this.engine.tick + SLOW_TICKS;
      this.snared(o, root ? 'root' : 'slow', root ? SNARE_TICKS : SLOW_TICKS);
      this.gp.say(o, root ? `${name}! You are pinned where you stand.` : `${name}! Your legs drag: you cannot run.`, 'bad');
    };
    const names: Record<string, string> = { sun: 'Solar Flare', shadow: 'Shadow Eclipse', storm: 'Thunderstrike', pinning: 'Pinning Volley', sunder: 'Sunder Bolt', lance: 'Tempest Lance', bonespine: 'Spine Lash', blightthorn: 'Sap Thirst', riftfang: 'Rift Rend', stormrune: 'Tempest Sweep' };
    return {
      a: { ...a, maxHit: Math.round(a.maxHit * HEAVY) },
      after: (o, dmg) => {
        this.gp.say(p, `${names[kind]}!`, 'good');
        if (WHIPS.has(kind)) this.gp.toWatchers(o, { t: 'specfx', kind: kind as 'bonespine', by: p.id, npc: o.id, also: [], player: true });
        if (!dmg) return;
        if (STAGGERS.has(kind)) this.stagger(o, names[kind]!);
        if (kind === 'pinning') hold(o, true, names[kind]!);
        if (kind === 'bonespine' || kind === 'storm' || kind === 'stormrune') hold(o, false, names[kind]!);
        if (kind === 'blightthorn' || kind === 'shadow') this.gp.combat.heal(p, Math.max(1, Math.round(dmg * 0.25)));
      },
    };
  }
  /** Shown over the one it lands on, to everyone who can see them. */
  private snared(o: PlayerState, kind: 'root' | 'slow' | 'stagger' | 'free', lasts: number) {
    this.gp.toWatchers(o, { t: 'snare', id: o.id, kind, ms: lasts * TICK_MS });
  }
  /** A heavy blow: whatever they were doing is lost, and no spell can be drawn for a moment. */
  private stagger(o: PlayerState, name: string) {
    this.of(o.id).staggerUntil = this.engine.tick + STAGGER_TICKS;
    this.cancel(o.id, 'The blow breaks your teleport.');
    this.gp.cancelAction(o.id);
    this.snared(o, 'stagger', STAGGER_TICKS);
    this.gp.say(o, `${name}! You reel.`, 'bad');
  }
  drank(p: PlayerState, item: string) {
    if (!CLEANSERS.has(item)) return;
    const m = this.of(p.id), now = this.engine.tick;
    if ((p.rootUntil ?? 0) <= now && (p.slowUntil ?? 0) <= now) return;
    if (now < m.cleanseAt) return this.gp.say(p, 'Your body cannot shake off another snare so soon.', 'bad');
    m.cleanseAt = now + CLEANSE_REST_TICKS;
    p.rootUntil = p.slowUntil = 0;
    this.snared(p, 'free', 0);
    this.gp.say(p, 'The ward runs through you and the snare lets go.', 'good');
  }

  /* ----- teleports ----- */

  /**
   * Every teleport goes through here. Shallow ground lets it go at once; from the Ruins inward it is a short
   * channel that any blow or step breaks; the Deep Core holds it except beside an exit shrine.
   * False if it is refused outright.
   */
  teleport(p: PlayerState, d: PlayerData, go: () => void): boolean {
    const w = this.engine.world, tier = depthTier(deepwildLevel(w, p.x, p.y));
    if (!tier) {
      if (this.gp.underAttack(p.id)) return this.gp.say(p, "You can't teleport while someone is attacking you. Get clear for a few seconds first.", 'bad'), false;
      return go(), true;
    }
    if (this.of(p.id).staggerUntil > this.engine.tick) return this.gp.say(p, 'You are reeling: gather yourself first.', 'bad'), false;
    const b = bracketOf(deepwildLevel(w, p.x, p.y))!;
    if (b.teleportFullyBlocked && !siteAt(pvpSites(w).shrines, p.x, p.y)) return this.gp.say(p, 'The Deep Core holds you. Reach an exit shrine, or run south.', 'bad'), false;
    if (!b.teleportInterruptsOnDamage) return go(), true;
    const m = this.of(p.id);
    if (m.channel) return true;
    m.channel = { at: this.engine.tick + CHANNEL_TICKS, go };
    p.path = [];
    this.gp.cancelAction(p.id);
    this.gp.combat.stop(p.id);
    this.gp.say(p, 'You begin to draw the spell. Stand still: a blow will break it.');
    return true;
  }
  channelling(id: number) {
    return !!this.mine.get(id)?.channel;
  }
  cancel(id: number, why: string) {
    const m = this.mine.get(id), p = this.engine.players.get(id);
    if (!m?.channel) return;
    m.channel = null;
    m.sent = '';
    if (p) this.gp.say(p, why, 'bad');
  }
  /** A blow has landed on this player, whoever threw it. */
  hurt(id: number) {
    this.cancel(id, 'The blow breaks your teleport.');
  }

  /* ----- the toggles ----- */

  set(p: PlayerState, d: PlayerData, grip?: boolean, oath?: boolean) {
    const m = this.of(p.id);
    if (grip !== undefined) {
      if (grip && m.grit <= 0) return this.gp.say(p, 'Your grip is spent. Let it recover.', 'bad');
      m.grip = grip;
      this.gp.say(p, grip ? 'Death Grip held: you will keep one more thing if you fall, while your grit lasts.' : 'You ease your grip.');
    }
    if (oath !== undefined && oath !== !!d.counters.get('pk_oath')) {
      if (inDeepwild(this.engine.world, p.x, p.y)) return this.gp.say(p, 'The Red Oath is sworn and lifted only outside the Deepwild.', 'bad');
      if (oath && !d.trusted) return this.gp.say(p, 'The Red Oath asks a trade pass (10 Renown).', 'bad');
      this.setCounter(p, d, 'pk_oath', oath ? 1 : 0);
      this.gp.say(p, oath ? 'Red Oath sworn: in the Deepwild you will keep nothing tradeable, and earn double Bounty Marks from players.' : 'The Red Oath is lifted.', oath ? 'bad' : 'good');
    }
  }

  /* ----- death ----- */

  /** The player who gets the credit for a death in the Deepwild: the killer, or whoever was on them just before. */
  slayer(p: PlayerState, killer: PlayerState | null): PlayerState | null {
    if (killer) return killer;
    const m = this.mine.get(p.id);
    if (!m || m.foe === null || this.engine.tick - m.hitAt >= FIGHT_TICKS) return null;
    return this.engine.players.get(m.foe) ?? null;
  }

  fall(p: PlayerState, d: PlayerData, killer: PlayerState, at: { x: number; y: number }) {
    const k = this.gp.data.get(killer.id);
    if (!k) return;
    const w = this.engine.world, level = deepwildLevel(w, at.x, at.y), tier = (depthTier(level) || 1) as DepthTier;
    const m = this.of(p.id), mk = this.of(killer.id), now = this.engine.tick;
    const skull = this.skullOf(d), grip = m.grip && m.grit > 0;
    const keep = skull === 'RED_SKULLED' ? 0 : (skull === 'SKULLED' ? 0 : 3) + (grip ? 1 : 0);
    const repeat = this.farmed(d, k, p, killer);
    const useKey = !repeat && (bracketOf(level)!.lootKeysEnabled || this.modeAt(at.x, at.y) === 'MULTI_WAY');
    // the fight is over for both
    m.grip = false; m.foe = null; m.channel = null; m.attackers.clear(); m.aggressed.clear();
    mk.foe = null; mk.wardUntil = now + WARD_TICKS; mk.attackers.delete(p.id);
    p.rootUntil = p.slowUntil = 0;
    m.staggerUntil = 0;
    this.snared(p, 'free', 0);
    this.setCounter(p, d, 'pk_skull', 0);
    this.setCounter(p, d, 'pk_streak', 0);
    this.gp.say(p, `${killer.name} struck you down in the Deepwild.`, 'bad');

    const result: PvpEncounterResult = { victimId: String(p.id), attackerIds: [String(killer.id)], depthTier: tier, droppedTradeableValueGp: 0, preservedAccountBoundCount: 0, repeatKillPenaltyApplied: repeat };
    this.results.push(result);
    if (this.results.length > 50) this.results.shift();

    this.gp.bg(p, this.gp.queue(p, d, async () => {
      let out: { dropped: L.Stack[]; bound: number; value: number } = { dropped: [], bound: 0, value: 0 };
      let keyId = 0, full = false;
      if (useKey) {
        keyId = randomInt(1, 2 ** 31 - 1);
        const made = this.now();
        const row = (): LootKeyRow => ({ id: keyId, ownerId: k.characterId, victimId: d.characterId, items: out.dropped, value: out.value, createdAt: new Date(made), expiresAt: new Date(made + KEY_LIFE_MS) });
        const done = await this.items.mutatePair(d.characterId, k.characterId, (mine, theirs) => {
          out = deathDrops(this.game, mine, keep);
          full = false;
          if (!out.dropped.length) return;
          const slot = theirs.inventory.indexOf(null);
          if (slot < 0) full = true;
          else theirs.inventory[slot] = { item: `spoil_key~${keyId}`, qty: 1 };
        }, 'fallen', async (tx) => { if (out.dropped.length) await this.keys.add(row(), tx); });
        d.inv = done.a;
        k.inv = done.b;
        this.gp.showStores(killer, k);
      } else {
        const done = await this.items.mutate(d.characterId, (c) => { out = deathDrops(this.game, c, keep); }, 'fallen');
        d.inv = done.state;
      }
      this.gp.showStores(p, d);
      result.droppedTradeableValueGp = out.value;
      result.preservedAccountBoundCount = out.bound;
      if (repeat) {
        // nothing for the winner: it lies where it fell, for its own owner alone to fetch back
        for (const s of out.dropped) this.gp.leaveFor(s.item, s.qty, at.x, at.y, p.id, FETCH_TICKS);
        if (out.dropped.length) this.gp.say(p, 'These two have met too lately: nothing goes to the victor. Your things lie where you fell, for you alone, for ten minutes.', 'good');
        this.gp.say(killer, `No spoils: you have beaten ${p.name} too lately.`, 'bad');
      } else if (useKey && out.dropped.length) {
        result.lootKeyId = String(keyId);
        if (full) this.gp.spawnGround(`spoil_key~${keyId}`, 1, at.x, at.y, killer.id, p.id);
        this.gp.say(p, 'Your things are sealed in a Spoil Key.', 'bad');
        killer.send({ t: 'dwcall', text: full ? `${p.name} falls. Your pack is full: the Spoil Key lies at your feet.` : `${p.name} falls. A Spoil Key is yours: take it to a bank to open it.`, value: out.value });
      } else {
        for (const s of out.dropped) this.gp.spawnGround(s.item, s.qty, at.x, at.y, killer.id, p.id);
        this.gp.say(killer, `You defeat ${p.name}. What they dropped is yours for 30 seconds.`, 'good');
      }
      if (!repeat && out.value >= REWARD_VALUE) await this.reward(killer, k, skull);
      if (out.value >= (repeat ? SUSPECT_REPEAT : SUSPECT_VALUE)) await this.audit('pvp.suspicious', k.characterId, String(d.characterId), { value: out.value, repeat, depth: tier });
    }));
  }

  /** Whether these two (by character or by address) are meeting too often for a kill to be worth anything. */
  private farmed(victim: PlayerData, killer: PlayerData, p: PlayerState, o: PlayerState) {
    const now = this.now();
    for (const [key, until] of this.recent) if (until <= now) this.recent.delete(key);
    const pair = (a: unknown, b: unknown) => [a, b].sort().join(':');
    const marks = p.ipMark && o.ipMark ? pair(p.ipMark, o.ipMark) : null;
    const same = !!p.ipMark && p.ipMark === o.ipMark;
    const chars = pair(victim.characterId, killer.characterId);
    const hit = same || this.recent.has(chars) || (marks !== null && this.recent.has(marks));
    this.recent.set(chars, now + REPEAT_MS);
    if (marks) this.recent.set(marks, now + REPEAT_MS);
    return hit;
  }

  private async reward(killer: PlayerState, k: PlayerData, victim: SkullState) {
    const streak = (k.counters.get('pk_streak') ?? 0) + 1;
    this.setCounter(killer, k, 'pk_streak', streak);
    const marks = PVP_MARKS * (this.skullOf(k) === 'RED_SKULLED' ? 2 : 1) * (victim === 'NONE' ? 1 : 2);
    if (await this.gp.wardenry?.award(killer, k, marks)) killer.send({ t: 'dwcall', text: `+${marks} Bounty Marks. Killing streak: ${streak}.` });
    if (streak >= 3) for (const q of this.engine.players.values()) if (q.id !== killer.id && inDeepwild(this.engine.world, q.x, q.y)) q.send({ t: 'dwcall', text: `${killer.name} has ${streak} kills without falling in the Deepwild.`, bounty: true });
  }

  /* ----- Spoil Keys ----- */

  /** Opens the key in this slot into the bank. Only outside the Deepwild, at a bank. */
  open(p: PlayerState, d: PlayerData, slot: number, key: string) {
    const id = Number(key.split('~')[1]);
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const row = id ? await this.keys.peek(id) : null;
      if (inDeepwild(this.engine.world, p.x, p.y) || !this.gp.atBank(p, d)) return void p.send({ t: 'dwcall', text: 'Carry the Spoil Key out of the Deepwild and open it at a bank.', ...(row ? { value: row.value } : {}) });
      if (!d.trusted) return this.gp.say(p, 'Opening a Spoil Key asks a trade pass (10 Renown).', 'bad');
      if (d.mode === 'lone_hearth' && row && row.ownerId !== d.characterId) return this.gp.say(p, 'A Lone Hearth only takes what they earned themselves.', 'bad');
      const dead = !row || row.expiresAt.getTime() <= this.now();
      const done = await this.items.mutate(d.characterId, (c) => {
        if (c.inventory[slot]?.item !== key) throw new L.ItemError('empty_slot', 'It is no longer there.');
        c.inventory[slot] = null;
        if (!dead) intoBank(this.game, c, row.items, c.bankCap ?? this.gp.bankRoomOf(d));
      }, dead ? 'key_crumbled' : 'key_opened', async (tx) => {
        // gone since we looked: undo the whole opening
        if (!dead && !(await this.keys.take(id, tx))) throw new L.ItemError('gone', 'That key has already been opened.');
      }, row && !dead ? { character: row.victimId } : undefined);
      d.inv = done.state;
      this.gp.showStores(p, d);
      if (dead) this.gp.say(p, 'The key has gone cold and crumbles to nothing.', 'bad');
      else p.send({ t: 'dwcall', text: 'The Spoil Key opens. What it held is in your bank.', value: row.value });
    }));
  }

  /* ----- each tick ----- */

  tick() {
    const now = this.engine.tick, w = this.engine.world;
    this.hot.tick();
    if (now % 10 === 0) this.camps();
    if (now - this.sweptAt > ticks(3600)) {
      this.sweptAt = now;
      this.gp.bg(null, this.keys.sweep(new Date(this.now())));
    }
    for (const p of this.engine.players.values()) {
      const d = this.gp.data.get(p.id);
      if (!d || d.leaving) continue;
      const level = deepwildLevel(w, p.x, p.y), skull = this.skullOf(d);
      let m = this.mine.get(p.id);
      if (!m && !level && skull === 'NONE') continue;
      m ??= this.of(p.id);
      if (m.grip && now % GRIT_DRAIN === 0 && level) {
        if (--m.grit <= 0) (m.grit = 0), (m.grip = false), this.gp.say(p, 'Your grip gives out.', 'bad');
      } else if (!m.grip && m.grit < GRIT && now % GRIT_REGEN === 0) m.grit++;
      if (m.channel && now >= m.channel.at) {
        const go = m.channel.go;
        m.channel = null;
        go();
      }
      this.send(p, d, m, deepwildLevel(w, p.x, p.y), skull);
      // marks over the heads of those in view
      for (const id of p.visible) {
        const o = this.gp.data.get(id);
        const s = o ? this.skullOf(o) : 'NONE', safe = !!o && !o.trusted;
        const k = safe ? `${s}!` : s;
        if ((m.seen.get(id) ?? 'NONE') !== k) m.seen.set(id, k), p.send({ t: 'skull', id, state: s, ...(safe ? { safe } : {}) });
      }
      for (const id of m.seen.keys()) if (!p.visible.has(id)) m.seen.delete(id);
    }
  }

  private send(p: PlayerState, d: PlayerData, m: Mine, level: number, skull: SkullState) {
    const w = this.engine.world, now = this.engine.tick;
    const range = deepwildRange(p.clevel ?? 3, level);
    const secs = (t: number) => Math.max(0, Math.ceil(((t - now) * TICK_MS) / 1000));
    const pk: Extract<ServerPacket, { t: 'dw' }> = {
      t: 'dw', tier: depthTier(level), multi: this.modeAt(p.x, p.y) === 'MULTI_WAY', min: range?.min ?? 0, max: range?.max ?? 0,
      skull, skullS: Math.ceil(this.skullMs(d) / 60_000) * 60, wardS: secs(m.wardUntil), fight: this.inCombat(p.id),
      grip: m.grip, grit: Math.ceil(m.grit / 5) * 5, oath: !!d.counters.get('pk_oath'), channelS: m.channel ? secs(m.channel.at) : 0,
      hot: level ? this.hot.ruin().name : '',
      vein: level ? (({ x, y }) => [x, y] as [number, number])(this.hot.vein() ?? { x: 0, y: 0 }) : [0, 0], safe: !d.trusted,
    };
    const key = JSON.stringify(pk);
    if (key !== m.sent) (m.sent = key), p.send(pk);
  }

  /** What the watch has to say of someone with a tale on them, if anything. */
  private tale(d: PlayerData, fire: boolean): string | null {
    const streak = d.counters.get('pk_streak') ?? 0;
    const marked = this.skullOf(d) !== 'NONE';
    if (d.inv.inventory.some((s) => s && baseKey(s.item) === 'spoil_key')) return fire ? 'Is that a dead man\'s key? Not by my fire for long.' : 'That is a dead man\'s key on your belt. Get it to a bank before someone takes it off you.';
    if (streak >= 3) return fire ? `${streak} dead, they say. Sit where I can see you.` : `${streak} dead behind you, is it? Sit by the fire, and keep your hands where I see them.`;
    if (marked && !d.counters.get('pk_oath') && this.skullMs(d) < FADING_MS) return fire ? 'That mark is nearly off you. Sit it out.' : 'Your mark is fading. Keep your blade down and it will be gone.';
    return marked ? (fire ? 'Blood-marked. Nobody start anything.' : 'Blood-marked. No trouble on this side of the line.') : null;
  }

  /** The line a border sentry shouts at someone coming back over with a tale to tell. */
  returned(p: PlayerState, d: PlayerData) {
    const bark = this.tale(d, false);
    if (!bark) return;
    for (const q of this.engine.playersWithin(p.x, p.y, 10)) q.send({ t: 'msg', text: q.id === p.id ? `Border sentry: "${bark}"` : `Border sentry to ${p.name}: "${bark}"`, kind: 'game' });
  }

  /** A Hearth camp notices the same things, once for each time you sit down at it. */
  private camps() {
    for (const p of this.engine.players.values()) {
      const d = this.gp.data.get(p.id);
      const at = d && !d.leaving ? this.gp.hearth.near(p) : null;
      if (!d || !at?.startsWith('fire:')) { this.barked.delete(p.id); continue; }
      if (this.barked.get(p.id) === at) continue;
      const bark = this.tale(d, true);
      if (!bark) continue;
      this.barked.set(p.id, at);
      for (const q of this.engine.playersWithin(p.x, p.y, 6)) q.send({ t: 'msg', text: q.id === p.id ? `Someone by the fire: "${bark}"` : `Someone by the fire, to ${p.name}: "${bark}"`, kind: 'game' });
    }
  }
}
