/*
 * The Beast Triad: Taming, Riding and Companion. Every throw, tile ridden, stagger and fetched drop is decided here.
 * Items and the roster change in one transaction, so a beast is never both in a crate and in the kennel.
 */
import { CHARTER, CARGO_SLOTS, STABLE_SLOTS, STAMINA, TAME, levelForXp, kennelSlots, tameChance, type ClientPacket } from '@hollowmere/shared';
import { CALMING_ITEM, RELIC_DROPS, RELIC_ODDS, SPECIES_BY_ID, SPECIES_BY_NPC, TETHERS, crateKey, saddleTier, speciesOfCrate, type GameData, type Species } from '@hollowmere/game-data';
import { REGION, TILE, deepwildLevel, inSanctum } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { Tx } from '../db/client.js';
import type { Monster } from './combat.js';
import type { GameEngine, Pace, PlayerState } from './engine.js';
import { TELEPORT_COMBAT_TICKS, type Gameplay, type PlayerData } from './gameplay.js';
import { createMemoryBeasts, type BeastRow, type BeastStore } from './beastStore.js';

type Packet = Extract<ClientPacket, { t: 'beast' }>;
/** How near a boss's ground no mount will go. */
const ARENA = 10;
const ARENA_BOSSES = new Set(['stone_warden', 'pebblecross_wraith', 'deepwild_gloomdrake', 'void_ravager']);
/** Beasts below this combat level leave a Fernwick Stag alone on a road. */
const STAG_PASSES = 40;
const FETCH_EVERY = 3;
const FETCH_REACH = 5;
const STAGGER_ODDS = 0.08;
const SPARE_ODDS = 0.03;
const FOCUS_EVERY = 12;
const RIDE_XP_TILES = 20;
const RIDE_XP = 14;

interface Mine {
  row: BeastRow;
  mounted: boolean;
  /** Tiles ridden since Riding XP was last paid. */
  ridden: number;
  nextThrow: number;
  dirty: boolean;
  sent: string;
}
interface Window { until: number }

export class Beasts {
  private readonly mine = new Map<number, Mine>();
  private readonly windows = new Map<number, Window>();
  /** Beasts whose window has already run out: it opens once a fight. */
  private readonly spent = new Set<number>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly items: ItemService, private readonly game: GameData,
    private readonly store: BeastStore = createMemoryBeasts(), private readonly rand: () => number = Math.random) {}

  private level(d: PlayerData, skill: string) {
    return levelForXp(d.xp[skill] ?? 0);
  }
  private name(key: string) {
    return this.game.itemMap.get(key)?.name.toLowerCase() ?? key;
  }
  private species(m: Mine, id: number | null) {
    const b = m.row.list.find((x) => x.id === id);
    return b ? SPECIES_BY_ID.get(b.s) : undefined;
  }
  /** What they have chosen for their warband. Nothing until their beasts are read. */
  warband(playerId: number) {
    const m = this.mine.get(playerId);
    return { picked: m?.row.warband ?? [], trial: !!m?.row.trial };
  }
  setWarband(p: PlayerState, d: PlayerData, change: { picked?: string[]; trial?: boolean }) {
    const m = this.mine.get(p.id);
    if (!m) return;
    if (change.picked) m.row.warband = change.picked;
    if (change.trial) m.row.trial = true;
    this.edit(p, d, m);
  }
  /** The species ridden just now, or null on foot. */
  riding(playerId: number) {
    const m = this.mine.get(playerId);
    return m?.mounted ? this.species(m, m.row.mount) ?? null : null;
  }
  /** The species of the mount they have saddled up, ridden or not. */
  saddled(playerId: number): string | null {
    const m = this.mine.get(playerId);
    return m ? this.species(m, m.row.mount)?.speciesId ?? null : null;
  }
  private follower(playerId: number) {
    const m = this.mine.get(playerId);
    return m ? this.species(m, m.row.companion) ?? null : null;
  }

  async join(p: PlayerState, d: PlayerData) {
    const row = await this.store.load(d.characterId);
    this.mine.set(p.id, { row, mounted: false, ridden: 0, nextThrow: 0, dirty: false, sent: '' });
    this.send(p, d);
    this.show(p);
  }
  async leave(id: number, d: PlayerData) {
    const m = this.mine.get(id);
    this.mine.delete(id);
    if (m?.dirty) await this.store.save(d.characterId, m.row);
  }

  send(p: PlayerState, d: PlayerData) {
    const m = this.mine.get(p.id);
    if (!m) return;
    const saddle = d.inv.mount[0]?.item ?? null;
    const packet = {
      t: 'beasts' as const, list: m.row.list.map((b) => [b.id, b.s] as [number, string]), mount: m.row.mount, companion: m.row.companion, mounted: m.mounted,
      stamina: Math.ceil(m.row.stamina), saddle, cargo: d.inv.mount.slice(1).flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])),
      kennel: this.kennel(d), fetch: m.row.fetch,
    };
    const key = JSON.stringify(packet);
    if (key === m.sent) return;
    m.sent = key;
    p.send(packet);
  }
  /** Tells the rider and everyone watching what they are on and what follows. */
  private show(p: PlayerState) {
    const mount = this.riding(p.id)?.speciesId ?? null, pet = this.follower(p.id)?.speciesId ?? null;
    const next = mount || pet ? { mount, pet } : null;
    if ((p.steed?.mount ?? null) === mount && (p.steed?.pet ?? null) === pet) return;
    p.steed = next;
    const pk = { t: 'steed' as const, id: p.id, mount, pet };
    p.send(pk);
    for (const o of this.engine.players.values()) if (o.visible.has(p.id)) o.send(pk);
  }
  private refresh(p: PlayerState, d: PlayerData) {
    this.send(p, d);
    this.show(p);
  }
  private keep(p: PlayerState, d: PlayerData) {
    const m = this.mine.get(p.id)!;
    this.gp.bg(p, this.gp.queue(p, d, () => this.store.save(d.characterId, m.row)));
  }

  /* ----- riding ----- */

  /** Why a mount will not be ridden here, or null. */
  private noRiding(p: PlayerState, d: PlayerData) {
    const world = this.engine.world;
    if (inSanctum(p.x, p.y)) return 'No beast will carry you into the Shattered Sanctum.';
    if (world.tile(p.x, p.y) === TILE.FLOOR) return 'Not indoors.';
    for (const b of this.gp.combat.monsters.values()) {
      if ((b.def.quest || ARENA_BOSSES.has(b.def.key)) && Math.max(Math.abs(b.sx - p.x), Math.abs(b.sy - p.y)) <= ARENA) return `Your mount will not go near ${b.def.name}'s ground.`;
    }
    if (this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS || this.gp.pvp.inCombat(p.id)) return 'You cannot mount while someone is attacking you.';
    return null;
  }
  /** Ground that unnerves this mount, so that it tires twice as fast. */
  private harsh(s: Species, x: number, y: number) {
    const world = this.engine.world, region = world.data.region[y * world.W + x];
    if (region === REGION.ASHLANDS) return s.terrainPerk !== 'HEAT_RESIST';
    if (region === REGION.DEADWOOD || deepwildLevel(world, x, y) > 0) return s.terrainPerk !== 'DARK_RESIST';
    return false;
  }
  pace(p: PlayerState): Pace | null {
    const m = this.mine.get(p.id), s = this.riding(p.id);
    if (!m || !s || m.row.stamina <= 0) return null;
    // the speed is over a runner's: two tiles a tick, and the mount's share on top
    const d = this.gp.data.get(p.id);
    return { tiles: 2 * (1 + s.speedBonusPercent!) * (d && this.gp.has(d, 'swift_mount') ? 1.08 : 1), mudproof: s.terrainPerk === 'BOG_STRIDER' };
  }
  rode(p: PlayerState, tiles: number) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id), s = this.riding(p.id);
    if (!m || !d || !s) return;
    const spare = (1 - STAMINA.saddleSaving * Math.max(0, saddleTier(d.inv.mount[0]?.item) - 1)) * (1 - this.gp.perk(d, 'stamina') / 100) * (this.gp.has(d, 'wild_rider') ? 0.85 : 1);
    const before = m.row.stamina;
    m.row.stamina = Math.max(0, before - tiles * STAMINA.perTile * spare * (this.harsh(s, p.x, p.y) && !this.gp.has(d, 'sure_footed') ? STAMINA.harshDrain : 1));
    m.dirty = true;
    if (before > 0 && m.row.stamina === 0) this.gp.say(p, 'Your mount is spent. Rest it by a fire or a well, or eat.', 'bad');
    m.ridden += tiles;
    if (m.ridden >= RIDE_XP_TILES) {
      m.ridden -= RIDE_XP_TILES;
      this.gp.awardXp(p, d, 'riding', RIDE_XP);
      this.keep(p, d);
      m.dirty = false;
    }
  }
  private mount(p: PlayerState, d: PlayerData, m: Mine) {
    const s = this.species(m, m.row.mount);
    if (!s) return this.gp.say(p, 'Choose a mount from your stable first.', 'bad');
    if (this.gp.reach(d, 'riding') < s.ridingLevelReq!) return this.gp.say(p, this.gp.needs(d, 'riding', s.ridingLevelReq!), 'bad');
    if (saddleTier(d.inv.mount[0]?.item) < s.saddleTier!) return this.gp.say(p, `The ${s.name} needs ${this.saddleName(s)} or better.`, 'bad');
    const why = this.noRiding(p, d);
    if (why) return this.gp.say(p, why, 'bad');
    this.gp.cancelAction(p.id);
    this.gp.stopFighting(p.id);
    m.mounted = true;
    p.stride = 0;
    this.refresh(p, d);
    this.gp.say(p, `You swing up onto the ${s.name}.`, 'good');
  }
  private saddleName(s: Species) {
    const item = this.game.items.find((i) => saddleTier(i.key) === s.saddleTier);
    return `${/^[aeiou]/i.test(item!.name) ? 'an' : 'a'} ${item!.name.toLowerCase()}`;
  }
  dismount(p: PlayerState, why?: string) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m?.mounted || !d) return;
    m.mounted = false;
    this.refresh(p, d);
    if (why) this.gp.say(p, why);
    this.keep(p, d);
  }
  /** A stag's rider on a road is let by. */
  /** Whether their companion sheds light enough to see by (the scout moths). */
  lights(playerId: number) {
    return this.follower(playerId)?.companionRole === 'SCOUT_LIGHT';
  }
  slipsPast(p: PlayerState, beast: { def: { combatLevel: number } }) {
    if (this.riding(p.id)?.terrainPerk !== 'ROAD_SPEED' || beast.def.combatLevel > STAG_PASSES) return false;
    const t = this.engine.world.tile(p.x, p.y);
    return t === TILE.ROAD || t === TILE.PATH || t === TILE.BRIDGE || t === TILE.PAVING;
  }
  private calming(d: PlayerData) {
    let best: { item: string; bonus: number } | null = null;
    for (const s of d.inv.inventory) {
      if (!s) continue;
      const bonus = s.item === CALMING_ITEM ? TAME.calmBonus : this.game.itemMap.get(s.item)?.calm ?? 0;
      if (bonus > (best?.bonus ?? 0)) best = { item: s.item, bonus };
    }
    return best;
  }

  /** Why mount feed would be wasted now, or null. */
  cannotFeed(p: PlayerState) {
    const m = this.mine.get(p.id);
    if (!m || !this.species(m, m.row.mount)) return 'You have no mount to feed.';
    return m.row.stamina >= STAMINA.max ? 'Your mount is not tired.' : null;
  }
  feed(p: PlayerState, d: PlayerData, stamina: number) {
    const m = this.mine.get(p.id);
    if (!m) return;
    m.row.stamina = Math.min(STAMINA.max, m.row.stamina + stamina);
    m.dirty = true;
    this.send(p, d);
  }
  cannotTreat(p: PlayerState) {
    const s = this.follower(p.id);
    return !s ? 'You need your companion at your side for that.' : s.companionRole === 'PRESTIGE' ? 'A mote does not eat.' : null;
  }
  treat(p: PlayerState, d: PlayerData, xp: number) {
    this.assisted(p, d, xp * (this.gp.has(d, 'rich_treats') ? 1.5 : 1));
  }

  /** A meal puts heart back into the mount too. */
  ate(p: PlayerState) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d || !this.species(m, m.row.mount) || m.row.stamina >= STAMINA.max) return;
    m.row.stamina = Math.min(STAMINA.max, m.row.stamina + STAMINA.meal);
    m.dirty = true;
    this.send(p, d);
  }
  private nearHearth(p: PlayerState) {
    const world = this.engine.world;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = p.x + dx, y = p.y + dy;
      if (!world.inBounds(x, y)) continue;
      const o = world.object(x, y);
      if (this.gp.fires.has(y * world.W + x) || o?.t === 'range' || o?.t === 'well' || o?.t === 'fountain' || o?.t === 'hearth') return true;
    }
    return false;
  }

  /* ----- taming ----- */

  /** The wild species this creature is, if it can be tamed at all. */
  private wild(m: Monster) {
    return SPECIES_BY_NPC.get(m.def.key);
  }
  private tetherFor(d: PlayerData, s: Species) {
    return TETHERS.find((t) => t.tier >= s.tier && L.countOf(d.inv, t.key) > 0);
  }
  /** After a blow: opens the Tame Window on a beast brought low. */
  wounded(m: Monster) {
    const s = this.wild(m);
    if (!s || m.hp <= 0 || m.hp > m.def.hitpoints * s.tameHpThreshold || this.windows.has(m.id) || this.spent.has(m.id)) return;
    const patient = [...m.damage.keys()].some((id) => { const d = this.gp.data.get(id); return !!d && this.gp.has(d, 'long_window'); });
    const ticks = patient ? Math.round(TAME.windowTicks * 1.5) : TAME.windowTicks;
    this.windows.set(m.id, { until: this.engine.tick + ticks });
    this.tell(m, ticks);
  }
  private tell(m: Monster, ticks: number, caught = false) {
    for (const p of this.engine.playersWithin(m.x, m.y, 20)) p.send({ t: 'tamewindow', npc: m.id, ticks, caught });
  }
  /**
   * Whether this player holds their blow: they carry what it takes to catch a beast whose window is open, so
   * their own weapon should not kill it. Tapping it again strikes it as usual.
   */
  holds(p: PlayerState, d: PlayerData, m: Monster) {
    const s = this.wild(m);
    if (!s || !this.windows.has(m.id) || this.gp.reach(d, 'taming') < s.tamingLevelReq || !this.tetherFor(d, s)) return false;
    if (m.held?.has(p.id)) return false;
    (m.held ??= new Set()).add(p.id);
    this.gp.say(p, `The ${m.def.name.toLowerCase()} falters. Throw your tether now, or tap it again to finish it.`, 'level');
    return true;
  }
  private shut(m: Monster) {
    this.windows.delete(m.id);
    this.tell(m, 0);
  }

  private throwAt(p: PlayerState, d: PlayerData, m: Mine, target: number) {
    const beast = this.gp.combat.monsters.get(target), s = beast && this.wild(beast);
    if (!beast || beast.dead || !s) return this.gp.say(p, 'There is nothing there to tame.', 'bad');
    if (this.engine.tick < m.nextThrow) return;
    if (this.gp.reach(d, 'taming') < s.tamingLevelReq) return this.gp.say(p, this.gp.needs(d, 'taming', s.tamingLevelReq), 'bad');
    if (beast.hp > beast.def.hitpoints * s.tameHpThreshold) return this.gp.say(p, 'It is still too strong. Wear it down first.', 'bad');
    if (!this.windows.has(beast.id)) return this.gp.say(p, 'The moment has passed. It will not be taken now.', 'bad');
    if (Math.max(Math.abs(beast.x - p.x), Math.abs(beast.y - p.y)) > TAME.range + (this.gp.has(d, 'far_throw') ? 2 : 0)) return this.gp.say(p, 'Get closer to throw.', 'bad');
    const mine = beast.damage.get(p.id) ?? 0;
    if (!mine || [...beast.damage].some(([id, dmg]) => id !== p.id && dmg > mine)) return this.gp.say(p, 'Someone else has the better claim on it.', 'bad');
    const tether = this.tetherFor(d, s);
    if (!tether) {
      const need = TETHERS.find((t) => t.tier >= s.tier)!;
      return this.gp.say(p, `You need a ${need.name.toLowerCase()} or better.`, 'bad');
    }
    const baited = L.countOf(d.inv, s.preferredBaitItemId) > 0;
    // the strongest calming thing in the pack is the one used
    const calm = this.calming(d);
    if (!baited && s.tier >= 3) return this.gp.say(p, `The ${s.name} will not be taken without ${this.name(s.preferredBaitItemId)}.`, 'bad');
    const full = this.fullFor(d, m.row, s);
    if (full) return this.gp.say(p, full, 'bad');

    m.nextThrow = this.engine.tick + TAME.cooldown;
    this.gp.stopFighting(p.id);
    const chance = Math.min(TAME.maxChance, tameChance(this.level(d, 'taming'), s.tamingLevelReq, baited, false) + (calm?.bonus ?? 0) + this.gp.perk(d, 'tame') / 100);
    const held = this.rand() < chance;
    const kept = !held && this.gp.has(d, 'keep_tether') && this.rand() < 0.5;
    // Taken off the world at once, so that no blow or second throw can reach it while the pack is written.
    if (held) {
      this.windows.delete(beast.id);
      this.tell(beast, 0, true);
      this.gp.combat.release(beast);
    }
    this.gp.bg(p, this.change(p, d, (c) => {
      if (!kept) L.removeFromInventory(c, tether.key, 1);
      if (baited) L.removeFromInventory(c, s.preferredBaitItemId, 1);
      if (calm) L.removeFromInventory(c, calm.item, 1);
    }, held ? (row) => this.add(d, row, s) : undefined, async () => {
      if (!held) {
        this.gp.say(p, `The ${s.name} throws off your ${tether.name.toLowerCase()}.`, 'bad');
        this.gp.combat.hunt(p.id, beast.id);
        return;
      }
      this.gp.say(p, `You tame the ${s.name}! ${s.role === 'COMPANION' ? 'It waits in your kennel.' : 'It waits in your stable.'}`, 'good');
      await this.gp.earnXp(p, d, 'taming', s.xp);
    }));
  }

  /* ----- the roster ----- */

  /** Companions this player has room for. A Wayfarer has one place, or as many as were filled when the Charter opened. */
  private kennel(d: PlayerData) {
    const earned = kennelSlots(this.gp.renownOf(d));
    if (!d.charter) return earned;
    return this.gp.patron(d) ? earned + CHARTER.extraKennel : Math.max(1, d.charter.kept?.kennel ?? 0);
  }

  private stabled(row: BeastRow) {
    return row.list.filter((b) => SPECIES_BY_ID.get(b.s)?.role !== 'COMPANION').length;
  }
  private fullFor(d: PlayerData, row: BeastRow, s: Species) {
    if (s.role === 'COMPANION') {
      const slots = this.kennel(d);
      const more = !d.charter ? 'More room comes at 15, 60 and 150 Renown.' : this.gp.patron(d) ? 'Release a companion first.' : 'The Charter gives more room.';
      return row.list.length - this.stabled(row) >= slots ? `Your kennel is full (${slots}). ${more}` : null;
    }
    return this.stabled(row) >= STABLE_SLOTS ? `Your stable is full (${STABLE_SLOTS}). Crate or release a mount first.` : null;
  }
  private add(d: PlayerData, row: BeastRow, s: Species) {
    const full = this.fullFor(d, row, s);
    if (full) throw new L.ItemError('full', full);
    const id = row.nextId++;
    row.list.push({ id, s: s.speciesId });
    if (s.role === 'MOUNT') row.mount ??= id;
    else row.companion ??= id;
  }
  /**
   * A change to the pack and, with `roster`, to who is owned: one transaction, under the character's lock, so
   * that either both happen or neither does.
   */
  private change(p: PlayerState, d: PlayerData, items: (c: L.Containers) => void, roster?: (row: BeastRow) => void, after?: () => unknown) {
    return this.gp.queue(p, d, async () => {
      const m = this.mine.get(p.id);
      if (!m) return;
      const next = structuredClone(m.row);
      const { state } = await this.items.mutate(d.characterId, items, 'beast', roster && (async (tx: Tx) => {
        roster(next);
        await this.store.save(d.characterId, next, tx);
      }));
      d.inv = state;
      if (roster) m.row = next;
      this.gp.sendItems(p, d);
      await after?.();
      this.refresh(p, d);
    });
  }
  /** A roster change that moves no items. */
  private edit(p: PlayerState, d: PlayerData, m: Mine) {
    this.keep(p, d);
    this.refresh(p, d);
  }

  private owned(p: PlayerState, m: Mine, id: number | undefined) {
    const b = m.row.list.find((x) => x.id === id), s = b && SPECIES_BY_ID.get(b.s);
    if (!b || !s) return this.gp.say(p, 'You have no such beast.', 'bad'), null;
    return { b, s };
  }
  private laden(d: PlayerData) {
    return d.inv.mount.slice(1).some(Boolean);
  }
  /** Takes a beast out of the roster, for a crate or for the wild. */
  private drop(row: BeastRow, id: number) {
    const i = row.list.findIndex((x) => x.id === id);
    if (i < 0) throw new L.ItemError('gone', 'It is no longer yours.');
    row.list.splice(i, 1);
    if (row.mount === id) row.mount = null;
    if (row.companion === id) row.companion = null;
  }

  handle(p: PlayerState, d: PlayerData, pk: Packet) {
    const m = this.mine.get(p.id);
    if (!m) return;
    switch (pk.act) {
      case 'open': m.sent = ''; return this.send(p, d);
      case 'throw': return this.throwAt(p, d, m, pk.target ?? -1);
      case 'ride': return m.mounted ? this.dismount(p) : this.mount(p, d, m);
      case 'dismount': return this.dismount(p);
      case 'fetch':
        m.row.fetch = !m.row.fetch;
        return this.edit(p, d, m);
      case 'mount': {
        const it = this.owned(p, m, pk.id);
        if (!it) return;
        if (it.s.role === 'COMPANION') return this.gp.say(p, 'You cannot ride that.', 'bad');
        if (m.row.mount !== it.b.id && this.laden(d)) return this.gp.say(p, 'Empty the saddlebags first.', 'bad');
        if (m.row.mount !== it.b.id) m.mounted = false;
        m.row.mount = it.b.id;
        if (m.row.companion === it.b.id) m.row.companion = null;
        this.edit(p, d, m);
        return this.mount(p, d, m);
      }
      case 'summon': {
        const it = this.owned(p, m, pk.id);
        if (!it) return;
        if (it.s.role === 'MOUNT') return this.gp.say(p, 'That one is for riding.', 'bad');
        if (this.gp.reach(d, 'companion') < it.s.companionLevelReq!) return this.gp.say(p, this.gp.needs(d, 'companion', it.s.companionLevelReq!), 'bad');
        if (m.row.mount === it.b.id) {
          if (this.laden(d)) return this.gp.say(p, 'Empty the saddlebags first.', 'bad');
          m.row.mount = null;
          m.mounted = false;
        }
        m.row.companion = it.b.id;
        this.gp.say(p, `The ${it.s.name} comes to heel.`, 'good');
        return this.edit(p, d, m);
      }
      case 'dismiss':
        m.row.companion = null;
        return this.edit(p, d, m);
      case 'box': case 'release': {
        const it = this.owned(p, m, pk.id);
        if (!it) return;
        if (m.row.mount === it.b.id && this.laden(d)) return this.gp.say(p, 'Empty the saddlebags first.', 'bad');
        if (m.row.mount === it.b.id) m.mounted = false;
        const box = pk.act === 'box';
        return void this.gp.bg(p, this.change(p, d, (c) => { if (box) L.addToInventory(this.game, c, crateKey(it.s.speciesId), 1); }, (row) => this.drop(row, it.b.id),
          () => this.gp.say(p, box ? `You crate the ${it.s.name}. The crate can be traded.` : `You set the ${it.s.name} free.`, 'good')));
      }
      case 'unbox': {
        const item = d.inv.inventory[pk.slot ?? -1]?.item, s = item ? speciesOfCrate(item) : undefined;
        if (!item || !s) return this.gp.say(p, 'That is not a crated beast.', 'bad');
        const full = this.fullFor(d, m.row, s);
        if (full) return this.gp.say(p, full, 'bad');
        return void this.gp.bg(p, this.change(p, d, (c) => { L.holds(c, pk.slot!, item); L.takeSlot(c, pk.slot!); }, (row) => this.add(d, row, s),
          () => this.gp.say(p, `You open the crate. The ${s.name} is yours.`, 'good')));
      }
      case 'saddle': {
        const item = d.inv.inventory[pk.slot ?? -1]?.item;
        if (!item || !saddleTier(item)) return this.gp.say(p, 'That is not a saddle.', 'bad');
        const s = this.species(m, m.row.mount);
        if (m.mounted && s && saddleTier(item) < s.saddleTier!) return this.gp.say(p, 'Dismount first: that saddle will not hold on this one.', 'bad');
        return void this.gp.bg(p, this.change(p, d, (c) => {
          L.holds(c, pk.slot!, item);
          const old = c.mount[0];
          c.mount[0] = { item, qty: 1 };
          c.inventory[pk.slot!] = old ?? null;
        }, undefined, () => this.gp.say(p, `You set the ${this.name(item)} on your mount.`, 'good')));
      }
      case 'unsaddle': {
        const item = d.inv.mount[0]?.item;
        if (!item) return;
        m.mounted = false;
        return void this.gp.bg(p, this.change(p, d, (c) => {
          if (c.mount[0]?.item !== item) throw new L.ItemError('moved', 'That is no longer there.');
          c.mount[0] = null;
          L.addToInventory(this.game, c, item, 1);
        }));
      }
      case 'stow': {
        const item = d.inv.inventory[pk.slot ?? -1]?.item;
        if (!item) return this.gp.say(p, 'There is nothing there.', 'bad');
        if (this.species(m, m.row.mount)?.terrainPerk !== 'CARGO_SLOTS') return this.gp.say(p, 'Only a Pack Mule carries saddlebags.', 'bad');
        return void this.gp.bg(p, this.change(p, d, (c) => {
          L.holds(c, pk.slot!, item);
          const stacks = this.game.itemMap.get(item)!.stackable;
          let at = stacks ? c.mount.findIndex((x, i) => i > 0 && x?.item === item) : -1;
          if (at < 0) at = c.mount.findIndex((x, i) => i > 0 && i <= CARGO_SLOTS && !x);
          if (at < 0) throw new L.ItemError('full', 'The saddlebags are full.');
          const taken = L.takeSlot(c, pk.slot!);
          const sum = (c.mount[at]?.qty ?? 0) + taken.qty;
          if (sum > L.MAX_STACK) throw new L.ItemError('stack_full', 'That stack is full.');
          c.mount[at] = { item, qty: sum };
        }));
      }
      case 'take': {
        const at = (pk.slot ?? -1) + 1, has = at > 0 && at <= CARGO_SLOTS ? d.inv.mount[at] : null;
        if (!has) return this.gp.say(p, 'There is nothing there.', 'bad');
        return void this.gp.bg(p, this.change(p, d, (c) => {
          const s = c.mount[at];
          if (s?.item !== has.item) throw new L.ItemError('moved', 'That is no longer there.');
          L.addToInventory(this.game, c, s.item, s.qty);
          c.mount[at] = null;
        }));
      }
    }
  }

  /* ----- companions ----- */

  /** XP for the companion at your side while you work or fight. */
  assisted(p: PlayerState, d: PlayerData, amount: number) {
    const s = this.follower(p.id);
    if (s && s.companionRole !== 'PRESTIGE' && amount >= 1) this.gp.awardXp(p, d, 'companion', amount * (1 + this.gp.perk(d, 'bond') / 100));
  }
  /** A Combat Support beast may knock a foe off its stride. */
  stagger(playerId: number, m: Monster) {
    const d = this.gp.data.get(playerId);
    if (this.follower(playerId)?.companionRole === 'COMBAT_SUPPORT' && this.rand() < STAGGER_ODDS * (d && this.gp.has(d, 'old_pack') ? 2 : 1)) m.timer += 1;
  }
  /** By a fire, a Combat Support beast now and then saves the materials of what was just made. */
  spares(p: PlayerState) {
    return this.follower(p.id)?.companionRole === 'COMBAT_SUPPORT' && this.nearHearth(p) && this.rand() < SPARE_ODDS;
  }
  private fetch(p: PlayerState, d: PlayerData) {
    const reach = FETCH_REACH + (this.gp.has(d, 'far_fetch') ? 3 : 0);
    for (const g of this.gp.ground.values()) {
      // Only what your own kill dropped: never anything a player let fall or lost, which carries whose it was.
      if (g.owner !== p.id || g.kept !== undefined || Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)) > reach) continue;
      const stacked = this.game.itemMap.get(g.item)?.stackable && d.inv.inventory.some((s) => s?.item === g.item);
      if (!stacked && L.freeSlots(d.inv) === 0) continue;
      this.gp.collect(p, d, g);
      return;
    }
  }

  /** A boss of the Sanctum very rarely gives up a mote, crated. */
  spoils(m: Monster, winner: PlayerState) {
    const relic = RELIC_DROPS[m.def.key];
    if (relic && this.rand() < RELIC_ODDS) {
      this.gp.spawnGround(crateKey(relic), 1, m.x, m.y, winner.id);
      this.gp.say(winner, 'Something small and bright is left behind.', 'level');
    }
  }
  /** A creature that died or wandered off keeps no window. */
  forget(m: Monster) {
    if (this.windows.has(m.id)) this.shut(m);
    this.spent.delete(m.id);
    m.held = undefined;
  }

  tick() {
    const now = this.engine.tick;
    for (const [id, w] of this.windows) if (now >= w.until) {
      this.windows.delete(id);
      this.spent.add(id);
      const beast = this.gp.combat.monsters.get(id);
      if (beast) this.tell(beast, 0);
    }
    for (const p of this.engine.players.values()) {
      const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
      if (!m || !d || d.leaving) continue;
      if (m.mounted) {
        const why = d.action ? '' : this.noRiding(p, d);
        if (why !== null) this.dismount(p, why || undefined);
      }
      if (m.row.stamina < STAMINA.max && !(m.mounted && p.path.length)) {
        const before = Math.ceil(m.row.stamina);
        m.row.stamina = Math.min(STAMINA.max, m.row.stamina + (this.nearHearth(p) ? STAMINA.atHearth : STAMINA.resting) * (this.gp.has(d, 'second_wind') ? 3 : 1));
        m.dirty = true;
        // told in steps, so that resting does not send a packet every tick
        if (Math.ceil(m.row.stamina) !== before && (Math.ceil(m.row.stamina) % 5 === 0 || m.row.stamina === STAMINA.max)) this.send(p, d);
      } else if (m.mounted && p.path.length && now % 3 === 0) this.send(p, d);
      const pet = this.follower(p.id);
      if (!pet) continue;
      if (pet.companionRole === 'COMBAT_SUPPORT' && now % FOCUS_EVERY === 0) this.gp.magic?.restore(p, 1);
      if (pet.companionRole === 'PACK_RETRIEVER' && m.row.fetch && now % (this.gp.has(d, 'eager') ? FETCH_EVERY - 1 : FETCH_EVERY) === 0) this.fetch(p, d);
    }
  }
}
