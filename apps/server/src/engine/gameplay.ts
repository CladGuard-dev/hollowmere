import { Pvp } from './pvp.js';
import { createMemoryLootKeys, type LootKeys } from './lootKeyStore.js';
import { Emotes } from './emotes.js';
import { Minigames } from '../minigame/registry.js';
import { CRUCIBLE_NPC } from '@hollowmere/shared';
import { CHARTER, WRIT_TRADE_RENOWN, depthTier, BANK_SLOTS, isWrit, waxSealFee, staffRole, writOf, isPatron, levelOpenTo, type Entitlement, VIEW_DISTANCE, beltSlots, gatherChance, lightChance, burnChance, teleportXp, TELEPORT_XP_MS, plantXp, GATHER_TICKS, STATION_TICKS, LIGHT_TICKS, levelForXp, xpForLevel, teleportTable, BALANCE, xpRate, merchantPays, merchantShare, purseFull, patronRank, HONE, ECONOMY_LIMITS, LISTING_SLOTS, SINK, exchangeTaxBp, presetSlots, RENOWN_AT, assemblyFee, TICK_MS, RUN_ENERGY_MAX, type ClientPacket, type Look, type ServerPacket, INN, WELL, tomeXp, TRAVEL_HOME, TRAVEL_REST_MS, HEARTH } from '@hollowmere/shared';
import type { FirstSteps } from './firstSteps.js';
import { deedOpen, itemOpen, levelsOpen, COURT_DEED, COURT_GUIDE, COURT_HINTS, RENOWN_BY_TIER, deedNeeds, masterOf, bulkHandOver, rawGoods, WORK_SETS, FINDS, PERK_CAPS, type PerkKind, potionText, BOOST_MINUTES, standingRule, unlockMap, UNLOCKS, type Deed, type GameData, type PotionEffect, type Unlock, JEWEL_USES, baseKey, keyWithUses, partUsed, usesLeft, REAPER_SCYTHE } from '@hollowmere/game-data';
import type { AccountMode } from '@hollowmere/shared';
import { SOVEREIGN_NAME, DEEPWILD_NAME, DIRS, courtyardOf, deepwildLevel, inDeepwild, inCourtyard, inHaven, resourceNodeKey, wardedGround, wardName, WARDED, type Courtyard, type WardName, type World, type WorldObject, HIDDEN } from '@hollowmere/world';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import type { Revel } from './revel.js';
import { RELICBLADES, type Sanctum } from './sanctum.js';
import type { Fair } from './fair.js';
import type { WorldEvents } from './events.js';
import type { KindledWatchScheduler } from './ember.js';
import type { Wardenry } from './wardenry.js';
import type { Magic } from './magic.js';
import type { Beasts } from './beasts.js';
import type { Finale } from './finale.js';
import { Living } from './living.js';
import { Wear } from './wear.js';
import { Arena } from './arena.js';
import { Hearth } from './hearth.js';
import { Boat } from './boat.js';
import { ISLAND_CLOSED, mayLand, onIsland, type IslandAccess } from './island.js';
import type { Tales } from './tales.js';
import type { News } from './news.js';
import type { Errands } from './errands.js';
import { createMemoryProgress, type ProgressService } from './progress.js';
import { createMemoryFarming, type FarmingService } from './farming.js';
import { createMemoryDeeds, type DeedRow, type DeedService } from './deeds.js';
import { createMemoryQuests, type QuestService, type StoryState, type TaskRow } from './quests.js';
import type { With } from '../items/service.js';
import { createMemoryListings, type ListingsService } from './listings.js';
import type { GameEngine, PlayerState } from './engine.js';
import { BID_RATE, DRIFT_MAX, DRIFT_MIN, Market, type MarketEntry } from './market.js';
import { createTradeLog, type TradeLog } from './trades.js';
import type { Tx } from '../db/client.js';
import type { WorldStore } from './worldStore.js';
import { makeSentry } from './sentry.js';
import { createMemoryReports, type ReportsService } from '../forum/reports.js';
import type { Control } from '../control/control.js';
import type { Social } from '../social/social.js';
import { Combat, type Style, type Monster } from './combat.js';
import { WorldWarbands } from '../warband/world.js';
import { beltTools } from './belt.js';
import { checkedFilter, createMemoryPrefs, type PrefsService } from './prefs.js';
import * as Perks from './perks.js';
import { PAID_STORY, RENOWN_MINUS, RENOWN_PLUS, STAFF_RENOWN_MAX, STAFF_STORY, STORY_ID, paidMark, questRenown, staffMark, totalRenown } from './staff-marks.js';
import type { CharterService } from './charter.js';
import type { Writs } from './writs.js';
import type { Payments } from './payments.js';
import { createMemoryStanding, type StandingService } from './standing.js';
import { createPace, createTax, priceCeiling, runSink } from './economy.js';
import { applyPreset, presetName, snapshot, type Missing, type Preset } from '../items/presets.js';

/** Ground items stay private to whoever dropped them for 60 s, then everyone can see them for 60 s, then they vanish. */
export const GROUND_PRIVATE_TICKS = 50; // 30 seconds at the 600ms tick: only the dropper can pick it up
export const GROUND_PUBLIC_TICKS = 100; // then 60 seconds where anyone can, then it vanishes
const BANK_REACH = 2;
/** How long after another player attacks you before you can teleport away (about 10 seconds). */
export const TELEPORT_COMBAT_TICKS = 17;
/** The largest quantity a shop packet can carry (see the protocol schema). */
const MAX_SHOP_QTY = 10_000;
/** One click gathers for this long, then the hands drop: nothing farms a fishing spot unattended all night. */
export const GATHER_LIMIT_TICKS = Math.round((ECONOMY_LIMITS.gatherMinutes * 60_000) / TICK_MS);
const SINK_TICKS = Math.round((SINK.everyMinutes * 60_000) / TICK_MS);

/**
 * Skilling repeats until something stops it. `busy` means an attempt is still being written. `started` is reset
 * when the player arrives (`there`), so the walk over never counts as work done.
 */
type Action = { there?: boolean } & (
  | { kind: 'make'; recipe: string; started: number; busy?: boolean }
  | { kind: 'gather'; tile: number; node: string; started: number; announced?: boolean; busy?: boolean; focused?: boolean }
  | { kind: 'cook'; tile: number; started: number; busy?: boolean }
  | { kind: 'smelt'; tile: number; started: number; busy?: boolean }
  | { kind: 'light'; slot: number; started: number });
export interface PlayerData {
  characterId: number;
  mode: AccountMode;
  role: string;
  /** Holds a membership (see Gameplay.membership). */
  member: boolean;
  /** Past the new-account limits. Once true it stays true. */
  trusted: boolean;
  /** The account's Charter, or null while the Charter is switched off. */
  charter?: Entitlement | null;
  /** From payments: a returned payment left this account short, and whether it pays monthly. */
  writsBarred?: boolean;
  subscribed?: boolean;
  danger: boolean;
  /** The Deepwild level last told to the client (0 outside). */
  zoneLevel: number;
  /** The tick another player last attacked this one. */
  pvpAt: number;
  inv: L.Containers;
  xp: Record<string, number>;
  hp: number;
  action: Action | null;
  bankTile: number | null;
  bankPending: boolean;
  /** The courtyard gate, while walking up to it. */
  gateTile?: number | null;
  shopTile: number | null;
  shopKey: string | null;
  shopPending: boolean;
  listTile: number | null;
  listPending: boolean;
  /** When teleport XP last paid out (casts are free; the XP is throttled to once a minute). */
  lastTpXp: number;
  patchTile: number | null;
  patchPending: boolean;
  story: StoryState;
  deeds: Map<string, DeedRow>;
  tasks: TaskRow[];
  inEval: boolean;
  counters: Map<string, number>;
  ach: Set<string>;
  /** Tool kind -> the belt item that serves as it. Every tool check looks here as well as in the pack. */
  belt: ReadonlyMap<string, string>;
  /** The settlement the player is currently inside, so discovery pays on entering a new one, not on spawning. */
  atSett: string | null;
  groundSeen: Set<number>;
  chain: Promise<unknown>;
  /** Until when the account counts as new, for the Ember Hour. */
  newUntil?: number;
  /** Set once the player is on the way out: no new actions, but queued work still finishes. */
  leaving: boolean;
  /** Draughts at work: how much each lifts, and the tick it wears off. Not kept past logging out. */
  boosts: Map<PotionEffect, { amount: number; until: number }>;
}
/** What the courtyard guide lends a new arrival. */
const LENT_TOOLS = [['axe', 'tin_axe'], ['pickaxe', 'tin_pickaxe'], ['net', 'small_net'], ['tinderbox', 'tinderbox'], ['hammer', 'hammer'], ['tongs', 'tongs']] as const;
const LENT = new Set<string>(LENT_TOOLS.map(([, item]) => item));
interface GroundItem { id: number; item: string; qty: number; x: number; y: number; owner: number; publicAt: number; goneAt: number; /** Whose own things these are, if anyone's: their loot filter must never hide them. */ kept?: number }
/** An open trade between two players. Offered items are out of both packs, and recorded in trade_held, until the trade settles or is cancelled. */
interface TradeSession { a: number; b: number; offerA: L.Stack[]; offerB: L.Stack[]; confA: boolean; confB: boolean;
  /** Counts changes to either offer. A confirm names the one it saw. */
  rev: number;
  /** No confirming before this time: something was just taken back. */
  holdUntil: number }
/** How long both sides must wait to confirm after anything is taken back from an offer. */
const TRADE_HOLD_MS = 3_000;

/** Which resource node each world object is: the world places every tier, named by its kind. */
/** Mining sometimes turns up a rough gem as well, the start of every orb. */
const GEM_CHANCE = 1 / 60;
const PART_USED = 'Only a full piece can be sold. That one is part used or worn.';
const SPARED = 'Your companion noses the offcuts back to you: nothing was used up.';
const TOOL_NAME: Record<string, string> = { axe: 'an axe', pickaxe: 'a pickaxe', harpoon: 'a harpoon', net: 'a small net', rod: 'a fishing rod', hammer: 'a hammer', knife: 'a fletching knife', needle: 'a needle and thread', tinderbox: 'a tinderbox', neck_mould: 'a necklace mould', ring_mould: 'a ring mould', chisel: 'a chisel', tongs: 'forge tongs', sickle: 'a farming sickle' };
const SKILL_OF_TOOL: Record<string, string> = { axe: 'woodcutting', pickaxe: 'mining', harpoon: 'fishing', rod: 'fishing' };

/** Gathering and fighting: what a companion learns from, and how much of it. */
const COMPANY_SKILLS: ReadonlySet<string> = new Set(['woodcutting', 'mining', 'fishing', 'draughtcraft', 'farming', 'hitpoints']);
const COMPANY_SHARE = 0.2;
const rankOf = (role: string | undefined) => (role === 'admin' ? 2 : role === 'moderator' ? 1 : 0);

export class Gameplay {
  readonly data = new Map<number, PlayerData>();
  readonly ground = new Map<number, GroundItem>();
  readonly trades = new Map<number, TradeSession>();
  readonly tradeRequests = new Map<number, { from: number; at: number }>();
  readonly depleted = new Map<number, number>();
  readonly fires = new Map<number, number>();
  private groundSeq = 1;
  readonly combat: Combat;
  readonly warbands: WorldWarbands;
  /** The Revel Hall (engine/revel.ts), where the server has one. */
  revel: Revel | null = null;
  /** The Shattered Sanctum (engine/sanctum.ts). */
  sanctum: Sanctum | null = null;
  /** The Warden Masters (engine/wardenry.ts), where the server has them. */
  wardenry?: Wardenry;
  /** The Solstice Fair (engine/fair.ts), where the server has one. */
  fair: Fair | null = null;
  /** What the owner has switched on (engine/events.ts). */
  events: WorldEvents | null = null;
  /** The Ember Hour (engine/ember.ts). Unset, there is none. */
  ember?: KindledWatchScheduler;
  /** Spells, Focus and the rest of the magic (engine/magic.ts), where the server has it. */
  magic: Magic | null = null;
  /** Taming, Riding and Companion (engine/beasts.ts), where the server has them. */
  beasts: Beasts | null = null;
  /** The last quest's hall and cape (engine/finale.ts), once every other quest is in the game. */
  finale: Finale | null = null;
  /** Town rushes and alerts, the dark and the weather, wagons and ferries (engine/living.ts). */
  private livingRuns: Living | null = null;
  get living() {
    return (this.livingRuns ??= new Living(this.engine, this, this.game));
  }
  private wearRuns: Wear | null = null;
  get wear() {
    return (this.wearRuns ??= new Wear(this, this.game));
  }
  private arenaRuns: Arena | null = null;
  get arena() {
    return (this.arenaRuns ??= new Arena(this.engine, this, this.game, this.rand));
  }
  private hearthRuns: Hearth | null = null;
  get hearth() {
    return (this.hearthRuns ??= new Hearth(this.engine, this));
  }
  /** Whether they may use an anvil from where they stand. */
  atAnvil(p: PlayerState, d: PlayerData) {
    return this.nearbyObject(p, 'anvil') !== null || (this.has(d, 'field_anvil') && this.byFire(p)) || !!this.standIn(p, d, 'anvil');
  }
  /** Whether a piece is on them: worn, packed or on the tool belt. */
  holds(d: PlayerData, key: string) {
    return d.inv.equipment.some((s) => s?.item === key) || d.inv.inventory.some((s) => s?.item === key) || [...d.belt.values()].includes(key);
  }
  /** A change to the pack and, if given, to one of their counters in the same transaction. */
  async pay(p: PlayerState, d: PlayerData, change: (c: L.Containers) => void, counter?: string, by = 0, also?: (tx: Tx) => Promise<unknown>) {
    const within = counter || also ? async (tx: Tx) => {
      if (counter) await this.progress.addCounter(d.characterId, counter, by, tx);
      await also?.(tx);
    } : undefined;
    const { state } = await this.items.mutate(d.characterId, change, 'care', within);
    d.inv = state;
    this.sendItems(p, d);
  }
  addCounter(d: PlayerData, key: string, n: number) {
    return this.progress.addCounter(d.characterId, key, n);
  }
  wickAlight(id: number) {
    return !!this.fair?.wickLit(id) || !!this.magic?.wickBurning(id);
  }
  private care(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'care' }>) {
    if (pk.a === 'repair') return pk.item ? this.wear.repair(p, d, pk.item) : undefined;
    return pk.tile === undefined ? undefined : this.hearth.tend(p, d, pk.tile);
  }
  /** The boat to Palehythe (engine/boat.ts). */
  private boatRuns: Boat | null = null;
  private get boat() {
    return (this.boatRuns ??= new Boat(this.engine, this));
  }
  /** Your Tale (engine/tales.ts). Null in tests that do not need it. */
  tales: Tales | null = null;
  /** Where new arrivals have got to, and when, for the admin page (engine/firstSteps.ts). */
  firstSteps: FirstSteps | null = null;
  /** The town crier (engine/news.ts). Null in tests that do not need it. */
  news: News | null = null;
  /** The Kinship Ledger, Ward List and Missives (social/). Unset in tests that do not need them. */
  social?: Social;
  /** The Deepwild's sites and supply wagon, where they are run. */
  control?: Control;
  /** The minigames (minigame/registry.ts). Empty in tests that do not need one. */
  readonly minigames = new Minigames();
  /** The daily errands (engine/errands.ts). */
  errands: Errands | null = null;
  /** Keeps the ground and the brokers through a restart. Null in tests and offline tooling. */
  worldStore: WorldStore | null = null;
  private pending = new Set<Promise<unknown>>();

  constructor(private readonly engine: GameEngine, private readonly items: ItemService, private readonly game: GameData, private readonly rand: () => number = Math.random, readonly modes: { emberOut(characterId: number): Promise<void>; takeLandShift?(characterId: number): boolean } = { emberOut: async () => {} }, private readonly progress: ProgressService = createMemoryProgress(), private readonly farming: FarmingService = createMemoryFarming(), private readonly quests: QuestService = createMemoryQuests(), private readonly listings: ListingsService = createMemoryListings(), private readonly reports: ReportsService = createMemoryReports(), private readonly audit: (action: string, actor: number, target: string | undefined, data: object) => Promise<void> = async () => {}, private readonly prefs: PrefsService = createMemoryPrefs(), private readonly deedStore: DeedService = createMemoryDeeds(), private readonly standing: StandingService = createMemoryStanding()) {
    this.combat = new Combat(engine, this, game, rand);
    this.warbands = new WorldWarbands(engine, this, rand);
    engine.barred = (id, x, y) => {
      const d = this.data.get(id);
      return d && onIsland(x, y) && this.islandShut(d) ? this.boat.mainland : null;
    };
    this.market = new Market(game);
    this.pvp = new Pvp(this, engine, items, game, rand, createMemoryLootKeys(), audit);
    this.raw = rawGoods(game);
    this.rule = standingRule(game);
  }

  /** Player fighting (engine/pvp.ts). */
  readonly pvp: Pvp;
  /** Kept in the database in the running game; in memory in tests that do not ask. */
  set lootKeys(store: LootKeys) {
    Object.assign(this.pvp, { keys: store });
  }

  private readonly emotes = new Emotes({
    tick: () => this.engine.tick,
    level: (d, skill) => this.level(d, skill),
    renown: (d) => this.renownOf(d),
    contracts: (id) => this.wardenry?.contracts(id) ?? 0,
    solsticeDone: (id) => !!this.fair?.finished(id),
    wickAlight: (id) => !!this.fair?.wickLit(id) || !!this.magic?.wickBurning(id),
    fighting: (id) => this.combat.huntersOf(id).length > 0 || this.underAttack(id),
    say: (p, text, kind) => this.say(p, text, kind),
    show: (p, pk) => this.toWatchers(p, pk),
  });

  /** Unworked goods: what a new account may not sell or pass on. */
  private readonly raw: ReadonlySet<string>;
  private readonly rule: ReturnType<typeof standingRule>;
  private readonly tax = createTax();
  private readonly pace = createPace();
  /** Tax taken and not yet spent by the item sink. In memory: what a restart loses has simply left the world. */
  sinkFund = 0;
  private sinkAt = SINK_TICKS;

  private get world(): World {
    return this.engine.world;
  }
  /** The Exchange's share of a sale, a quarter point less under the merchant's seal. */
  private taxBp(renown: number, d?: PlayerData) {
    return exchangeTaxBp(renown) - (d && this.has(d, 'merchant') ? 25 : 0);
  }
  /** Coins a beast leaves, with the coin band's twentieth more: the odd part is left to chance. */
  coins(p: PlayerState, qty: number) {
    const d = this.data.get(p.id);
    if (!d || !this.has(d, 'coin_gleaner')) return qty;
    const paid = Math.floor(qty * 1.05 + this.rand());
    if (paid > qty) this.wearOut(p, d, 'coin_gleaner');
    return paid;
  }
  /**
   * One use of a limited piece (uses.ts), called only when its effect has just happened. Nothing is spent while
   * something that never runs out gives the same effect.
   */
  wearOut(p: PlayerState, d: PlayerData, ...effects: string[]) {
    const gives = d.inv.equipment.flatMap((s, i) => {
      const effect = s && this.game.itemMap.get(s.item)?.effect;
      return effect && effects.includes(effect) ? [{ i, key: baseKey(s.item) }] : [];
    });
    if (gives.some((g) => !JEWEL_USES[g.key])) return;
    if (gives[0]) this.useUp(p, d, gives[0].i, gives[0].key);
  }
  private useUp(p: PlayerState, d: PlayerData, at: number, base: string) {
    // counted down inside the change itself, so uses that land together are each taken off what is really there
    this.bg(p, this.mutate(p, d, (c) => {
      const s = c.equipment[at];
      if (!s || baseKey(s.item) !== base) return null;
      const left = usesLeft(s.item)! - 1;
      if (left < 0) return null;
      if (left === 0 && !JEWEL_USES[base]!.recharge) c.equipment[at] = null;
      else s.item = keyWithUses(base, left);
      return left;
    }, (left) => {
      if (left === null) return;
      const name = this.game.itemMap.get(base)!.name, u = JEWEL_USES[base]!;
      if (left === 0) this.say(p, u.recharge ? `Your ${name} has gone dull. Recharge it at a furnace.` : `Your ${name} is used up, and breaks.`, 'bad');
      else if (left === Math.ceil(u.uses / 10)) this.say(p, `Your ${name} is running low: ${left} uses left.`, 'bad');
    }));
  }
  say(p: PlayerState, text: string, kind: 'game' | 'good' | 'bad' | 'level' = 'game') {
    p.send({ t: 'msg', text, kind });
  }
  /** Whether something worn, or a whole work set, gives this effect (wares.ts). */
  has(d: PlayerData, effect: string) {
    const worn: Record<string, number> = {};
    for (const s of d.inv.equipment) {
      const def = s && this.game.itemMap.get(s.item);
      if (def?.effect === effect) return true;
      if (def?.set) worn[def.set] = (worn[def.set] ?? 0) + 1;
    }
    return WORK_SETS.some((w) => w.effect === effect && worn[w.id] === 4);
  }
  /** Whether nobody has been at this player lately: what would tip a fight between players waits for this. */
  atPeace(d: PlayerData) {
    return this.engine.tick - d.pvpAt >= TELEPORT_COMBAT_TICKS;
  }
  /** What the work clothes being worn add, in percent (wares.ts). */
  perk(d: PlayerData, kind: PerkKind, skill?: string) {
    let n = 0;
    for (const s of d.inv.equipment) {
      const perk = s && this.game.itemMap.get(s.item)?.perk;
      if (perk && perk.kind === kind && (!skill || perk.skill === skill)) n += perk.amount;
    }
    return Math.min(PERK_CAPS[kind], n);
  }
  /** Whether a worn outfit keeps the materials this once. Never where anything going in is dear. */
  private keeps(p: PlayerState, d: PlayerData, r: { skill: string; station: string; inputs: { item: string }[] }) {
    const odds = this.perk(d, 'spare', r.skill);
    if (!odds || r.station === 'relicforge' || unlockMap.has(r.station)) return false;
    if (r.inputs.some((i) => (this.game.itemMap.get(i.item)?.value ?? 0) >= 1000)) return false;
    const roll = this.rand() * 100;
    if (roll >= odds) return false;
    // a limited ring's share of the chance is the bottom of the roll
    const at = d.inv.equipment.findIndex((s) => !!s && !!JEWEL_USES[baseKey(s.item)] && this.game.itemMap.get(s.item)?.perk?.kind === 'spare' && this.game.itemMap.get(s.item)?.perk?.skill === r.skill);
    if (at >= 0 && roll < this.game.itemMap.get(d.inv.equipment[at]!.item)!.perk!.amount) this.useUp(p, d, at, baseKey(d.inv.equipment[at]!.item));
    return true;
  }
  /** A by-product turned up while gathering, or none. `from` is the level of what was being worked. */
  private findFor(d: PlayerData, skill: string, from: number) {
    const lv = this.level(d, skill);
    const twice = this.has(d, `finds_${skill}`) || (d.boosts.get('luck')?.until ?? 0) > this.engine.tick ? 2 : 1;
    return FINDS.find((f) => f.skill === skill && lv >= f.level && from >= Math.floor(f.level / 2) && this.rand() < f.chance * twice)?.item ?? null;
  }
  private level(d: PlayerData, skill: string) {
    return levelForXp(d.xp[skill] ?? 0);
  }
  sendItems(p: PlayerState, d: PlayerData) {
    p.send({ t: 'items', inv: d.inv.inventory.flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])), equip: d.inv.equipment.flatMap((s, i) => (s ? [[i, s.item] as [number, string]] : [])) });
    this.showGear(p, d);
  }
  /** A role given or taken while they are playing: theirs, and the badge everyone in view sees. */
  /** Who may go to Palehythe; app.ts sets it from PALEHYTHE_ACCESS. */
  islandAccess: IslandAccess = 'open';
  /** Whether an account holds a membership. There is none to hold until the Charter is merged and plugs in here. */
  membership: (accountId: number) => Promise<boolean> = async () => false;

  /** What to tell someone the crossing is closed to, or null if they may go. */
  islandShut(d: PlayerData) {
    return this.islandAccess === 'open' || mayLand(this.islandAccess, d.role, d.member) ? null : ISLAND_CLOSED[this.islandAccess];
  }
  /** The island's own door: whoever is on it and may not be is put down on the mainland. */
  private offIsland(id: number) {
    const p = this.engine.players.get(id), d = this.data.get(id);
    if (!p || !d || !onIsland(p.x, p.y)) return;
    const shut = this.islandShut(d);
    if (!shut) return;
    this.engine.teleport(id, this.boat.mainland.x, this.boat.mainland.y);
    this.say(p, shut, 'bad');
  }

  setRole(accountId: number, role: string) {
    const d = this.data.get(accountId), p = this.engine.players.get(accountId);
    if (d) d.role = role;
    // during the preview a role decides which Charter is theirs, so it is read again at once
    if (d) void this.charterChanged(accountId).catch(() => {});
    if (!p) return;
    p.staff = staffRole(role);
    const packet = { t: 'staff' as const, id: p.id, role: p.staff };
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send(packet);
    this.offIsland(accountId);
  }

  /** Every change to what is worn goes through sendItems, so this is where others learn of it. */
  private showGear(p: PlayerState, d: PlayerData) {
    p.gait = this.has(d, 'light_step') ? 0.85 : this.has(d, 'wayfarer_stride') ? 0.95 : 1;
    const eq = d.inv.equipment.map((s) => s?.item ?? null);
    const next = eq.some(Boolean) ? this.fair?.dress(p.id, eq) ?? eq : null;
    if (String(next) === String(p.gear ?? null)) return;
    p.gear = next;
    for (const o of this.engine.players.values()) if (o.visible.has(p.id)) o.send({ t: 'gear', id: p.id, eq });
  }
  /** Tells the player and everyone watching when they get to work, change what they are at, or stop. */
  private showWork(p: PlayerState, d: PlayerData) {
    const a = p.path.length ? null : d.action;
    let next: PlayerState['work'] = null;
    // making things from the pack has no tile to turn to, so it has no pose
    if (a?.there && a.kind !== 'make') {
      const tile = 'tile' in a ? a.tile : p.y * this.world.W + p.x, x = tile % this.world.W, y = (tile - x) / this.world.W;
      const node = a.kind === 'gather' ? this.game.nodes.find((n) => n.key === a.node)! : null;
      const skill = node ? node.skill : a.kind === 'cook' ? 'cooking' : a.kind === 'smelt' ? 'smithing' : 'firemaking';
      next = { skill, tool: node && node.tool !== 'hands' ? this.toolInUse(d, node.tool) : null, x, y };
    }
    const was = p.work ?? null;
    if (next === was || (next && was && next.skill === was.skill && next.tool === was.tool && next.x === was.x && next.y === was.y)) return;
    p.work = next;
    this.toWatchers(p, { t: 'work', id: p.id, ...(next ?? { skill: null, tool: null, x: 0, y: 0 }) });
  }
  toWatchers(p: PlayerState, pk: ServerPacket) {
    p.send(pk);
    for (const o of this.engine.players.values()) if (o.visible.has(p.id)) o.send(pk);
  }
  /** `open` brings the bank screen up; without it this only refreshes a screen the player still has open. */
  private sendBank(p: PlayerState, d: PlayerData, open = false) {
    p.send({ t: 'bank', ...(open ? { open } : {}), slots: d.inv.bank.flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])) });
  }
  get gameData() {
    return this.game;
  }
  /** Someone in the world, by character rather than by account. */
  present(characterId: number) {
    for (const [id, d] of this.data) {
      const p = d.characterId === characterId ? this.engine.players.get(id) : undefined;
      if (p) return { p, d };
    }
    return null;
  }
  /** Pack, gear and any open bank, sent again. */
  showStores(p: PlayerState, d: PlayerData) {
    this.sendItems(p, d);
    if (d.bankTile !== null) this.sendBank(p, d);
  }
  /** Runs item work for one player strictly in order, and tracks it so tests and shutdown can wait for it. */
  queue<T>(p: PlayerState, d: PlayerData, work: () => Promise<T>) {
    const run = d.chain.then(work).catch((err: unknown) => {
      if (err instanceof L.ItemError) this.say(p, err.message, 'bad');
      else throw err;
    });
    d.chain = run.catch(() => {});
    this.pending.add(run);
    run.finally(() => this.pending.delete(run)).catch(() => {});
    return run;
  }
  /**
   * Every promise nobody awaits goes through here. A rejection that escapes (the database
   * dropping, say) would otherwise take the whole server down: log it, tell the player,
   * carry on. Tracked in `pending`, so idle() waits for this work too.
   */
  bg(p: PlayerState | null, work: unknown) {
    if (!(work instanceof Promise)) return;
    const safe: Promise<unknown> = work.catch((err: unknown) => {
      if (p && err instanceof L.ItemError && err.code === 'frozen') return this.say(p, err.message, 'bad');
      this.engine.log.error({ err, player: p?.id }, 'background work failed');
      if (p) this.say(p, 'Something went wrong. Try that again in a moment.', 'bad');
    }).finally(() => this.pending.delete(safe));
    this.pending.add(safe);
  }
  /** For compensating writes: if even the undo fails, leave staff enough in the log to put it right by hand. */
  private async salvage(what: object, undo: () => Promise<unknown>) {
    try {
      await undo();
    } catch (err) {
      this.engine.log.error({ err, ...what }, 'could not undo a half-finished action');
    }
  }
  private mutate<T>(p: PlayerState, d: PlayerData, change: (c: L.Containers, xp: Record<string, number>) => T, after?: (r: T) => unknown, reason = 'item') {
    return this.queue(p, d, async () => {
      const { result, state } = await this.items.mutate(d.characterId, change, reason);
      d.inv = state;
      this.sendItems(p, d);
      if (d.bankTile !== null) this.sendBank(p, d);
      await after?.(result);
      return result;
    });
  }
  /**
   * Like mutate, but reports failure: resolves to the change's result, or null when the
   * change was refused (the refusal message is sent here). For flows that must know
   * whether the pack actually changed before they commit something outside the pack —
   * escrow, reservations, proceeds — where mutate's fire-and-forget shape would lose
   * or duplicate things.
   */
  private async tryMutate<T>(p: PlayerState, d: PlayerData, change: (c: L.Containers, xp: Record<string, number>) => T, within?: (tx: Tx) => Promise<unknown>, reason = 'item', other?: With): Promise<T | null> {
    const r = await this.queue(p, d, async () => {
      try {
        const { result, state } = await this.items.mutate(d.characterId, change, reason, within, other);
        d.inv = state;
        this.sendItems(p, d);
        if (d.bankTile !== null) this.sendBank(p, d);
        return result;
      } catch (err) {
        if (err instanceof L.ItemError) { this.say(p, err.message, 'bad'); return null; }
        throw err;
      }
    });
    return (r ?? null) as T | null;
  }
  async grantXp(p: PlayerState, d: PlayerData, skill: string, gained: number) {
    const before = this.level(d, skill);
    gained = this.xpRoom(d, skill, gained);
    if (!gained) return this.evaluate(p, d);
    const total = await this.items.addXp(d.characterId, skill, gained);
    d.xp[skill] = total;
    p.send({ t: 'xp', skill, gained, total });
    this.levelled(p, d, skill, before);
    await this.evaluate(p, d);
  }
  /** XP for something done: scaled by level (balance.ts), with fractions carried so that small blows still count. */
  async earnXp(p: PlayerState, d: PlayerData, skill: string, amount: number) {
    const key = `${d.characterId}:${skill}`;
    const due = (this.xpOwed.get(key) ?? 0) + amount * xpRate(skill, this.level(d, skill)) * Math.max(this.events?.xpTimes() ?? 1, this.ember?.xpTimes(d) ?? 1) // the two bonuses never stack
      * (this.control?.boost(p.id, skill) ?? 1);
    const whole = Math.floor(due + 1e-9);
    this.xpOwed.set(key, due - whole);
    if (COMPANY_SKILLS.has(skill)) this.beasts?.assisted(p, d, amount * COMPANY_SHARE);
    if (whole > 0) return this.grantXp(p, d, skill, whole);
    await this.evaluate(p, d);
  }
  private readonly xpOwed = new Map<string, number>();
  /** Combat level follows the four melee skills; keep the state and everyone else's nameplate current. */
  refreshClevel(p: PlayerState, d: PlayerData) {
    const lvl = this.combat.combatLevel(d.xp);
    if (p.clevel === lvl) return;
    p.clevel = lvl;
    for (const o of this.engine.players.values()) o.send({ t: 'clevel', id: p.id, lvl });
  }
  /** Resolves when every queued item change has finished. */
  async idle() {
    while (this.pending.size) await Promise.allSettled([...this.pending]);
  }

  /** Puts back what was on the ground and on the brokers' shelves when the server last stopped. */
  async restoreWorld() {
    if (!this.worldStore) return;
    const brokers = await this.worldStore.loadBrokers();
    for (const [item, e] of brokers.entries) if (this.market.deals(item)) this.market.entries.set(item, e);
    this.sinkFund += brokers.fund;
    const now = this.engine.tick;
    for (const g of await this.worldStore.takeGround()) {
      if (!this.game.itemMap.has(g.item)) continue;
      const id = this.groundSeq++;
      this.ground.set(id, { id, item: g.item, qty: g.qty, x: g.x, y: g.y, owner: g.owner, publicAt: g.publicIn === null ? Infinity : now + g.publicIn, goneAt: now + g.goneIn, ...(g.kept === null ? {} : { kept: g.kept }) });
    }
  }
  async saveBrokers() {
    await this.worldStore?.saveBrokers({ entries: [...this.market.entries], fund: this.sinkFund });
  }
  /** Only for shutdown, once nobody is left to pick anything up. */
  async saveWorld() {
    if (!this.worldStore) return;
    const now = this.engine.tick;
    await this.worldStore.saveGround([...this.ground.values()].map((g) => ({ item: g.item, qty: g.qty, x: g.x, y: g.y, owner: g.owner, kept: g.kept ?? null, publicIn: g.publicAt === Infinity ? null : Math.max(0, g.publicAt - now), goneIn: Math.max(1, g.goneAt - now) })));
    this.ground.clear();
    await this.saveBrokers();
  }

  /** A player saved a new appearance: remember it on their state and tell everyone online. */
  lookChanged(id: number, look: Look) {
    const p = this.engine.players.get(id);
    if (p) p.look = look;
    for (const o of this.engine.players.values()) o.send({ t: 'look', id, look });
  }

  async join(p: PlayerState, characterId: number, hp: number, mode: AccountMode = 'wayfarer', role = 'player', look: Look | null = null) {
    p.look = look;
    const trusted = role !== 'player' || await this.standing.has(p.id);
    // Goods offered in a trade that never finished (the server stopped under it) come home first.
    const home = await this.items.unhold(characterId, 'all');
    for (const s of home.full) this.spawnGround(s.item, s.qty, p.x, p.y, p.id, p.id);
    const [inv, xp, counters, ach, storyRow, taskRows, prefs, presets, deedRows] = await Promise.all([this.items.load(characterId), this.items.xp(characterId), this.progress.loadCounters(characterId), this.progress.loadAchievements(characterId), this.quests.loadStory(characterId), this.quests.loadTasks(characterId), this.prefs.load(characterId), this.prefs.presets(characterId), this.deedStore.load(characterId)]);
    const story: StoryState = storyRow ?? { quest: 'hollowmere_story', step: 0, base: 0, done: false };
    if (!storyRow) await this.quests.saveStory(characterId, story);
    const d: PlayerData = { characterId, mode, role, member: await this.membership(p.id), trusted, danger: false, zoneLevel: 0, pvpAt: -TELEPORT_COMBAT_TICKS, inv, xp, hp: Math.max(1, Math.min(hp, levelForXp(xp.hitpoints ?? 0))), action: null, bankTile: null, bankPending: false, shopTile: null, shopKey: null, shopPending: false, listTile: null, listPending: false, lastTpXp: 0, patchTile: null, patchPending: false, story, tasks: taskRows, deeds: new Map(deedRows.map((r) => [r.deed, r])), inEval: false, counters, ach, belt: beltTools(this.game, prefs.belt), atSett: this.world.settlementAt(p.x, p.y)?.name ?? null, groundSeen: new Set(), chain: Promise.resolve(), leaving: false, boosts: new Map() };
    d.charter = this.charter ? await this.charter.of(p.id) : null;
    if (d.charter) await this.payState(p.id, d);
    await this.ember?.arrive(p, d);
    this.data.set(p.id, d);
    this.offIsland(p.id);
    if (this.arrival(d) && !inCourtyard(this.court, p.x, p.y)) this.engine.teleport(p.id, this.court.spawn.x, this.court.spawn.y);
    if (this.arrival(d)) await this.firstSteps?.mark(characterId, 'in');
    p.clevel = this.combat.combatLevel(d.xp);
    this.combat.join(p);
    if (this.modes.takeLandShift?.(characterId)) this.say(p, 'The land has shifted beneath your feet. You wake in Hollowmere, and any crops you had growing are back in your bank as seed.', 'level');
    this.sendItems(p, d);
    this.sendCharter(p, d);
    p.send({ t: 'belt', slots: beltSlots(prefs.belt).map((s) => s.id) });
    p.send({ t: 'prefs', quickbar: prefs.quickbar, filter: prefs.filter });
    p.send({ t: 'presets', list: presets });
    this.sendAchievements(p, d);
    this.bg(p, this.sendPatches(p, d));
    if (d.tasks.length < 3) {
      for (let slot = 0; slot < 3; slot++) if (!d.tasks.some((t) => t.slot === slot)) {
        const t = this.rollTask(d, slot);
        d.tasks.push(t);
        await this.quests.saveTask(characterId, t);
      }
      d.tasks.sort((a, b) => a.slot - b.slot);
    }
    // Boards rolled before levels were checked: swap out, free, anything impossible and not yet started.
    for (const t of d.tasks.filter((x) => !this.canTask(d, x.stat) && (d.counters.get(x.stat) ?? 0) <= x.base)) {
      const fresh = this.rollTask(d, t.slot);
      d.tasks = d.tasks.map((x) => (x.slot === t.slot ? fresh : x));
      await this.quests.saveTask(characterId, fresh);
    }
    this.sendQuests(p, d);
    p.send({ t: 'skills', xp: Object.fromEntries(Object.entries(xp).map(([k, v]) => [k, Math.floor(v)])), hp: d.hp });
    const changes: [number, 'depleted' | 'fire'][] = [...[...this.depleted.keys()].map((k) => [k, 'depleted'] as [number, 'depleted']), ...[...this.fires.keys()].map((k) => [k, 'fire'] as [number, 'fire'])];
    if (changes.length) p.send({ t: 'objects', changes });
    this.hearth.join(p);
    await this.checkStanding(p, d);
    this.sendStanding(p, d);
    this.sendPerks(p, d);
    await this.fair?.join(p, d);
    await this.wardenry?.join(p, d);
    await this.magic?.join(p, d);
    await this.beasts?.join(p, d);
    this.sendTravel(p, d);
    await this.finale?.join(p, d);
    this.emotes.send(p, d);
    await this.news?.join(p, d);
    await this.ember?.join(p, d);
    // friends are worth having, not worth refusing a login over
    await this.social?.join(p).catch((err: unknown) => this.engine.log.error({ err, player: p.id }, 'the ledger could not be read'));
  }
  /** Money (engine/payments.ts). Unset without test keys: nothing is for sale. */
  payments?: Payments;
  /** Something outside the game changed what a character holds: show it, if they are here. */
  async storesChanged(characterId: number, note: string) {
    const there = this.present(characterId);
    if (!there) return;
    await this.queue(there.p, there.d, async () => {
      there.d.inv = await this.items.load(characterId);
      this.showStores(there.p, there.d);
      this.say(there.p, note, 'good');
    });
  }
  /** Royal Writs (engine/writs.ts). Unset while the Charter is off. */
  writs?: Writs;
  /** Set when the Charter is switched on (config CHARTER). Unset, everyone has everything. */
  get charter() {
    return this.charterService;
  }
  set charter(service: CharterService | undefined) {
    this.charterService = service;
    this.items.bankRoom = (characterId) => {
      for (const d of this.data.values()) if (d.characterId === characterId) return this.patron(d) ? CHARTER.bankSlots.patron : undefined;
      return undefined;
    };
  }
  private charterService?: CharterService;
  /** The preview (config CHARTER=staff): staff try the paid Charter, and everyone else keeps the free one. */
  charterStaffOnly = false;
  /** The free Charter (config CHARTER=free): everyone holds it and nothing can be bought. */
  charterFree = false;
  /** After days are added, by whatever means: the player, if here, has them at once. */
  async charterChanged(accountId: number) {
    const d = this.data.get(accountId);
    if (!d || !this.charter) return;
    d.charter = await this.charter.of(accountId);
    d.member = isPatron(d.charter);
    await this.payState(accountId, d);
    const p = this.engine.players.get(accountId);
    if (p) this.sendCharter(p, d);
  }
  private async payState(accountId: number, d: PlayerData) {
    if (!this.payments || d.charter?.free) return;
    d.writsBarred = await this.payments.barred(accountId);
    d.subscribed = !!(await this.payments.subscription(accountId));
  }
  private sendCharter(p: PlayerState, d: PlayerData) {
    if (d.charter) p.send({ t: 'charter', until: d.charter.until, listingSlots: this.listingSlots(d), bankSlots: this.patron(d) ? CHARTER.bankSlots.patron : CHARTER.bankSlots.free, pay: !!this.payments && !d.charter.free, free: !!d.charter.free, subscribed: !!d.subscribed });
  }
  /** Places on the Exchange board. */
  private listingSlots(d: PlayerData) {
    // while the Charter is free nobody gets fewer board places than before it
    if (!d.charter || d.charter.free) return d.trusted ? LISTING_SLOTS.trusted : LISTING_SLOTS.fresh;
    if (!d.trusted) return CHARTER.listingSlots.free;
    return Math.max(d.charter.kept?.places ?? 0, this.patron(d) ? CHARTER.listingSlots.patron : CHARTER.listingSlots.free);
  }
  /** The level that counts for using content: the player's own, held at what their account may use. */
  reach(d: PlayerData, skill: string) {
    const own = this.level(d, skill);
    return d.charter ? Math.min(own, levelOpenTo(d.charter, skill)) : own;
  }
  /** Why something asking this level is shut: too low, or the Charter's. */
  needs(d: PlayerData, skill: string, level: number) {
    const name = `${skill[0]!.toUpperCase()}${skill.slice(1)}`;
    return this.level(d, skill) >= level ? `That asks ${name} ${level}, which is Charter work.` : `You need ${name} level ${level}.`;
  }
  /** XP that may still be paid: a Wayfarer stops at the top of the free level. Nothing already earned is taken. */
  private xpRoom(d: PlayerData, skill: string, gained: number) {
    if (!d.charter || isPatron(d.charter)) return gained;
    return Math.max(0, Math.min(gained, xpForLevel(CHARTER.freeLevel + 1) - 1 - (d.xp[skill] ?? 0)));
  }
  /** Whether this player may use what asks for these levels. */
  levelsOpen(d: PlayerData, requires: readonly { skill: string; level: number }[]) {
    return !d.charter || levelsOpen(d.charter, requires);
  }
  /** Holding the reaper's scythe as an admin. The role is asked every time, so a demoted account's does nothing. */
  reaping(d: PlayerData) {
    return d.role === 'admin' && d.inv.equipment[0]?.item === REAPER_SCYTHE;
  }
  /** Every soul the scythe takes is written down. */
  reaped(p: PlayerState, o: PlayerState) {
    this.record(p, 'staff.reap', o.id, { name: o.name });
  }
  itemOpen(d: PlayerData, key: string) {
    if (key === REAPER_SCYTHE) return d.role === 'admin';
    const item = this.game.itemMap.get(key);
    return !d.charter || !item || itemOpen(d.charter, item);
  }
  deedOpen(d: PlayerData, id: string) {
    return !d.charter || deedOpen(d.charter, id);
  }
  /** Whether this player has a member's extras (more slots and room), which nobody is owed. */
  patron(d: PlayerData) {
    return !!d.charter && isPatron(d.charter);
  }
  /** Whether another player has hit this one in the last few seconds. */
  underAttack(id: number) {
    const d = this.data.get(id);
    return !!d && !d.leaving && this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS;
  }
  /** A character left standing keeps no trade open: there is nobody to read it. */
  dropTrade(id: number) {
    this.cancelTrade(id, true);
  }
  /** What a reconnecting player walks back into, to be restored once they have rejoined. */
  fightOf(id: number) {
    return this.underAttack(id) ? { pvpAt: this.data.get(id)!.pvpAt, hunters: this.combat.huntersOf(id) } : null;
  }
  resumeFight(id: number, fight: NonNullable<ReturnType<Gameplay['fightOf']>>) {
    const d = this.data.get(id);
    if (!d) return;
    d.pvpAt = fight.pvpAt;
    for (const hunter of fight.hunters) this.combat.hunt(hunter, id);
  }

  async leave(id: number) {
    this.pvp.leave(id);
    this.living.leave(id);
    this.hearth.leave(id);
    const leaving = this.data.get(id);
    // not waited for: everything else about leaving has to happen at once
    if (leaving) this.bg(null, this.wear.flush(leaving));
    this.cancelTrade(id, true);
    this.social?.leave(id);
    this.control?.leave(id);
    const d = this.data.get(id);
    if (d) {
      d.leaving = true;
      d.action = null;
      this.combat.leave(id);
      this.revel?.leave(id);
      this.sanctum?.leave(id);
      this.fair?.leave(id);
      this.wardenry?.leave(id);
      this.finale?.leave(id);
      this.boat.leave(id);
      this.emotes.leave(id);
      // Queued work can queue more (a reward awards XP), so wait until the chain stops growing.
      for (let last: Promise<unknown> | null = null; last !== d.chain;) await (last = d.chain);
      await this.magic?.leave(id, d);
      this.warbands.dismiss(id);
      this.warbands.forget(id);
      await this.beasts?.leave(id, d);
    }
    this.data.delete(id);
    return d;
  }
  hpOf(id: number) {
    return this.data.get(id)?.hp;
  }
  onMove(id: number) {
    this.pvp.cancel(id, 'You move, and the spell is lost.');
    this.living.onMove(id);
    this.combat.stop(id);
    this.revel?.onMove(id);
    this.sanctum?.onMove(id);
    this.fair?.onMove(id);
    this.magic?.onMove(id);
    this.finale?.onMove(id);
    this.boat.onMove(id);
    if (this.trades.has(id)) this.cancelTrade(id);
    const d = this.data.get(id);
    if (d) {
      d.action = null;
      d.bankTile = null;
      d.bankPending = false;
      d.shopTile = null;
      d.shopKey = null;
      d.shopPending = false;
      d.listTile = null;
      d.listPending = false;
      d.patchTile = null;
      d.patchPending = false;
    }
  }

  private objectAt(tile: number): WorldObject | null {
    return this.world.data.obj[tile] ?? null;
  }
  private adjacent(p: PlayerState, tile: number, reach = 1) {
    const x = tile % this.world.W;
    const y = (tile - x) / this.world.W;
    return Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= reach && !(p.x === x && p.y === y);
  }
  walkNextTo(p: PlayerState, tile: number) {
    if (this.adjacent(p, tile)) return true;
    const x = tile % this.world.W;
    const y = (tile - x) / this.world.W;
    const path = this.world.findPath(p.x, p.y, (a, b) => Math.max(Math.abs(a - x), Math.abs(b - y)) === 1, 20_000);
    if (!path) return false;
    p.path = path;
    return true;
  }
  /** The best tier of `kind` the player carries (or wields) and has the level to use, or -1. */
  private hasTool(d: PlayerData, kind: string) {
    const key = this.toolInUse(d, kind);
    return key === null ? -1 : this.game.itemMap.get(key)!.tool!.tier;
  }
  /** Which one that is: the best, and of equals the one in hand. */
  private toolInUse(d: PlayerData, kind: string) {
    let best = -1, key: string | null = null;
    const skill = SKILL_OF_TOOL[kind];
    for (const s of [d.inv.equipment[0], ...d.inv.inventory]) {
      const t = s && this.game.itemMap.get(s.item)?.tool;
      if (t && t.kind === kind && (!skill || this.reach(d, skill) >= t.level) && this.itemOpen(d, s!.item) && t.tier > best) { best = t.tier; key = s!.item; }
    }
    return key ?? d.belt.get(kind) ?? null;
  }
  /** A tool the player carries but is not yet skilled enough to use, for a helpful message. */
  private toolTooHard(d: PlayerData, kind: string) {
    const skill = SKILL_OF_TOOL[kind];
    for (const s of d.inv.inventory) {
      const t = s && this.game.itemMap.get(s.item)?.tool;
      if (t && t.kind === kind && skill && this.reach(d, skill) < t.level) return { name: this.game.itemMap.get(s!.item)!.name, skill, level: t.level };
    }
    return null;
  }
  private broadcastObject(tile: number, state: 'depleted' | 'ready' | 'fire' | 'none') {
    const x = tile % this.world.W;
    const y = (tile - x) / this.world.W;
    for (const p of this.engine.players.values()) if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= VIEW_DISTANCE + 8) p.send({ t: 'objects', changes: [[tile, state]] });
  }

  handle(p: PlayerState, pk: ClientPacket) {
    const d = this.data.get(p.id);
    if (!d || d.leaving) return;
    switch (pk.t) {
      case 'interact': return this.interact(p, d, pk.objectId);
      case 'item': return this.itemAction(p, d, pk.slot, pk.action);
      case 'teleport': return this.teleportTo(p, d, pk.to);
      case 'unequip': return this.bg(p, this.mutate(p, d, (c) => L.unequip(this.game, c, pk.slot)));
      case 'swap': return this.bg(p, this.mutate(p, d, (c) => L.moveSlot(c, pk.from, pk.to)));
      case 'bank': return this.bank(p, d, pk.action, pk.slot, pk.qty);
      case 'shop': return this.shop(p, d, pk);
      case 'market': return this.bg(p, this.marketAction(p, d, pk));
      case 'writ': return this.writs && d.charter && !d.charter.free ? this.bg(p, this.writs.act(p, d, pk)) : undefined;
      case 'plant': return this.plantSeed(p, d, pk.objectId, pk.seed);
      case 'talk': return this.talkTo(p, d, pk.npc, pk.home);
      case 'inn': return this.inn(p, d, pk.action);
      case 'deed': {
        if (!pk.id && this.onCourtDeed(d)) this.bg(p, this.bump(p, d, 'journal_reads'));
        return this.bg(p, this.queue(p, d, async () => (pk.id ? this.deedTalk(p, d, pk.id) : this.sendDeeds(p, d))));
      }
      // off the player's queue: a page can take a while, and nothing else should wait for it
      case 'tale': return void (this.tales && this.bg(p, this.tales.open(p, d)));
      case 'errands': return this.errands ? this.bg(p, this.queue(p, d, () => pk.hand === undefined ? this.errands!.send(p, d) : this.errands!.hand(p, d, pk.day ?? 0, pk.hand))) : undefined;
      case 'crier': return this.news ? this.bg(p, this.queue(p, d, () => this.news!.setQuiet(p, d, pk.quiet))) : undefined;
      case 'renown': return this.bg(p, this.queue(p, d, async () => {
        await Perks.renownAction(this.perkHost(p, d), p, pk.action);
        this.sendPerks(p, d);
      }));
      case 'taskswap': return this.bg(p, this.swapTask(p, d, pk.slot));
      case 'trade': return this.trade(p, d, pk);
      case 'emote': return this.emotes.handle(p, d, pk);
      case 'fair': return this.fair?.handle(p, d, pk);
      case 'warden': return this.wardenry?.handle(p, d, pk);
      case 'living': return this.living.handle(p, d, pk);
      case 'cru': case 'vigil': return void this.minigames.handle(p, d, pk);
      case 'magic': return this.magic?.handle(p, d, pk);
      case 'beast': return this.beasts?.handle(p, d, pk);
      case 'wb': return this.warbands.handle(p, d, pk);
      case 'revel':
      case 'cracker': return this.revel?.handle(p, d, pk);
      case 'pickup': return this.pickup(p, d, pk.groundId);
      case 'make': return this.make(p, d, pk.recipe);
      case 'care': return this.care(p, d, pk);
      case 'special': return this.sanctum?.arm(p, d);
      case 'ctl': return void this.control?.handle(p, d, pk);
      case 'dwset': return this.pvp.set(p, d, pk.grip, pk.oath);
      case 'attack': return this.combat.attack(p, pk.npcId);
      case 'style': return this.combat.setStyle(p.id, pk.style as Style);
      case 'preset': return this.preset(p, d, pk);
      case 'prefs': return this.savePrefs(p, d, pk);
      default: return void this.minigames.handle(p, d, pk); // a minigame may own it
    }
  }

  /** Teleport spells: one per settlement, each gated on its own Magic level. The deep Deepwild blocks them, as does a fight. */
  private travelRest(d: PlayerData) {
    return Math.max(0, (d.counters.get('travel_ready') ?? 0) * 1000 - Date.now());
  }
  private sendTravel(p: PlayerState, d: PlayerData) {
    const seen = this.world.data.settlements.map((s) => s.name).filter((n) => n === TRAVEL_HOME || d.counters.has(`seen:${n}`));
    p.send({ t: 'travel', seen, ms: this.travelRest(d) });
  }
  private teleportTo(p: PlayerState, d: PlayerData, to: string) {
    const cape = !!this.finale?.wearsCape(d);
    const hall = cape && to === SOVEREIGN_NAME && this.finale!.mayEnter(d) ? { name: SOVEREIGN_NAME, ...this.finale!.hall.inside } : null;
    const s = hall ?? this.world.data.settlements.find((x) => x.name === to);
    if (!s) return;
    const req = teleportTable(this.world.data.settlements).find((x) => x.name === to)?.level ?? 1;
    const able = this.level(d, 'magic') >= req;
    let free = able || cape || Perks.teleportWaived(this.renownOf(d), s.name);
    /* the Waystone ring: five a day to anywhere, when the player has no free way of their own */
    const today = `waystone_${Math.floor(Date.now() / 86_400_000)}`;
    const ring = !free && s.name !== TRAVEL_HOME && this.has(d, 'waystone') && (d.counters.get(today) ?? 0) < 5;
    if (ring) free = true;
    // Anyone may walk the old roads home, or back to a place they have stood in, then must rest.
    if (!free && s.name !== TRAVEL_HOME && !d.counters.has(`seen:${s.name}`)) return this.say(p, `You need Magic level ${req} to cast the ${s.name} teleport, or walk there once and take the road back.`, 'bad');
    const rest = free ? 0 : this.travelRest(d);
    if (rest > 0) return this.say(p, `The road is still resting: ${Math.ceil(rest / 60_000)} min.`, 'bad');
    if (this.arrival(d)) return this.say(p, 'The spell will not take hold here. Finish with Wren first.', 'bad');
    let tx = s.x, ty = s.y;
    if (!this.world.passable(tx, ty)) {
      let found = false;
      for (let r = 1; r <= 4 && !found; r++) for (let dx = -r; dx <= r && !found; dx++) for (let dy = -r; dy <= r; dy++)
        if (this.world.passable(s.x + dx, s.y + dy)) { tx = s.x + dx; ty = s.y + dy; found = true; break; }
      if (!found) return this.say(p, 'The spell fizzles — there is nowhere to land.', 'bad');
    }
    if (this.sentryStops(p, d, tx, ty)) return;
    this.pvp.teleport(p, d, () => this.arriveBySpell(p, d, s.name, tx, ty, { free, ring: !!ring, today, able, req }));
  }
  private arriveBySpell(p: PlayerState, d: PlayerData, name: string, tx: number, ty: number, { free, ring, today, able, req }: { free: boolean; ring: boolean; today: string; able: boolean; req: number }) {
    this.magic?.leftFrom(p);
    this.combat.stop(p.id);
    d.action = null;
    this.engine.teleport(p.id, tx, ty);
    if (ring) {
      this.wearOut(p, d, 'waystone');
      d.counters.set(today, (d.counters.get(today) ?? 0) + 1);
      this.bg(p, this.queue(p, d, async () => { await this.progress.addCounter(d.characterId, today, 1); }));
    }
    this.say(p, free ? `You cast the ${name} teleport.` : `You take the old road to ${name}. It rests for ${TRAVEL_REST_MS / 60_000} minutes.`, 'good');
    if (!free) this.bg(p, this.queue(p, d, async () => {
      const next = Math.ceil((Date.now() + TRAVEL_REST_MS * (this.has(d, 'merchant') ? 0.5 : 1)) / 1000);
      d.counters.set('travel_ready', await this.progress.addCounter(d.characterId, 'travel_ready', next - (d.counters.get('travel_ready') ?? 0)));
      this.sendTravel(p, d);
    }));
    // Teleports stay free to cast, but the Magic XP pays at most once a minute —
    // otherwise two-way teleport spam is the fastest training method in the game.
    // no Magic XP from a spell that is beyond you: waystones and the cape only move you
    if (able && Date.now() - d.lastTpXp >= TELEPORT_XP_MS) {
      d.lastTpXp = Date.now();
      this.bg(p, this.queue(p, d, () => this.earnXp(p, d, 'magic', teleportXp(req))));
    }
  }

  private interact(p: PlayerState, d: PlayerData, tile: number) {
    if (tile < 0 || tile >= this.world.W * this.world.H) return;
    const o = this.objectAt(tile);
    const fire = this.fires.has(tile);
    if (!o && !fire) return this.say(p, 'There is nothing there.', 'bad');
    if (o && this.revel?.interact(p, d, tile, o)) return;
    if (o && this.sanctum?.interact(p, d, tile, o)) return;
    if (o && this.finale?.interact(p, d, tile, o)) return;
    if (o && this.boat.interact(p, d, tile, o)) return;
    if (o && this.living.interact(p, d, tile, o)) return;
    const rich = o && !d.trusted && (o.t === 'tree' || o.t === 'rock') ? this.game.nodes.find((n) => n.key === resourceNodeKey(o)) : undefined;
    if (rich && rich.level >= WARDED.minLevel && wardedGround(this.world.data, tile % this.world.W, Math.floor(tile / this.world.W))) {
      return this.say(p, `A border warden bars your way: this ground is not for new arrivals. You need ${this.standingNeeded(d)}.`, 'bad');
    }
    if (!this.walkNextTo(p, tile)) return this.say(p, "You can't reach that.", 'bad');
    const now = this.engine.tick;
    if (fire || o?.t === 'range') d.action = { kind: 'cook', tile, started: now };
    else if (o?.t === 'furnace') d.action = { kind: 'smelt', tile, started: now };
    else if (o?.t === 'chest' || o?.t === 'pavilion' || (o?.t === 'npc' && o.k === 'banker')) {
      d.bankTile = tile;
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.openBank(p, d);
      else d.bankPending = true;
    }
    else if (o?.t === 'npc' && o.k === 'trader') {
      d.shopTile = tile;
      d.shopKey = 'general_store';
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.openShop(p, d);
      else d.shopPending = true;
    }
    else if ((o?.t === 'npc' && o.k === 'broker') || o?.t === 'booth') {
      d.shopTile = tile;
      d.shopKey = 'exchange';
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.openShop(p, d);
      else d.shopPending = true;
    }
    else if (o?.t === 'gate') {
      d.action = null;
      d.gateTile = tile;
      if (this.adjacent(p, tile) && !p.path.length) { d.gateTile = null; this.useTile(p, d, tile); }
    }
    else if (o?.t === 'works') {
      d.action = null;
      d.gateTile = tile;
      if (this.adjacent(p, tile) && !p.path.length) { d.gateTile = null; this.useTile(p, d, tile); }
    }
    else if (o?.t === 'well') {
      d.action = null;
      d.gateTile = tile;
      if (this.adjacent(p, tile) && !p.path.length) { d.gateTile = null; this.useTile(p, d, tile); }
    }
    else if (o?.t === 'board') {
      d.listTile = tile;
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.bg(p, this.openListings(p, d));
      else d.listPending = true;
    }
    else if (o?.t === 'patch') {
      d.patchTile = tile;
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.bg(p, this.openPatch(p, d));
      else d.patchPending = true;
    }
    else if (o && resourceNodeKey(o) && this.game.nodes.some((n) => n.key === resourceNodeKey(o))) d.action = { kind: 'gather', tile, node: resourceNodeKey(o)!, started: now };
    else if (o?.t === 'anvil') this.say(p, 'Choose something to forge.');
    else if (o?.t === 'altar') this.say(p, 'Choose a staff and an orb to socket together.');
    else if (o?.t === 'loom') this.say(p, 'Choose a thread to weave into cloth.');
    else if (o?.t === 'shrine') this.say(p, `The ${o.k} shrine hums. Bring a blank orb to charge it.`);
    else this.say(p, 'Nothing comes of it.');
  }

  private openBank(p: PlayerState, d: PlayerData) {
    this.sendBank(p, d, true);
  }

  /* The Exchange: a living market kept by the brokers of Varnholt. Stock is
     finite, prices move with every unit traded and ease back toward par over time (the
     rules are in market.ts). State is in-memory, so a restart re-seeds the floor. */
  readonly market: Market;
  private courtyard: Courtyard | null = null;
  private get court() {
    return (this.courtyard ??= courtyardOf(this.world.data));
  }
  /** What things last traded at; the app gives it a database. */
  tradeLog: TradeLog = createTradeLog();

  private openShop(p: PlayerState, d: PlayerData) {
    if (d.shopKey === 'exchange') return this.openExchange(p, d);
    const shop = this.game.shops.find((s) => s.key === d.shopKey);
    if (!shop) return;
    p.send({ t: 'shop', shop: shop.key, name: shop.name, stock: this.priced(p, shop).stock.map((e) => [e.item, e.price] as [string, number]), purse: this.purse(d), buyRate: shop.buyRate });
  }

  /** A shop's prices where it stands: a town with a rush on sells a little cheaper. */
  private priced<S extends GameData['shops'][number]>(p: PlayerState, shop: S): S {
    const town = this.world.settlementAt(p.x, p.y)?.name ?? null;
    return shop.key === 'general_store' ? { ...shop, stock: shop.stock.map((e) => ({ ...e, price: this.living.price(town, e.item, e.price, shop.buyRate) })) } : shop;
  }

  /** The brokers' stock and, for everything in the pack, what they would pay for it right now. */
  /* ----- The merchants' purse: brokers, general stores and gilding pay less once a day's sales are large. ----- */
  private today() { return Math.floor(Date.now() / 86_400_000); }
  soldToday(d: PlayerData) { return d.counters.get('purse_day') === this.today() ? d.counters.get('purse_sold') ?? 0 : 0; }
  fullPurse(d: PlayerData) { return purseFull(this.totalLevel(d)); }
  private purse(d: PlayerData) {
    const sold = this.soldToday(d), full = this.fullPurse(d);
    return { left: Math.max(0, full - sold), share: merchantShare(sold, full) };
  }
  /** What a sale worth `gross` pays. The day's total is noted at once, so that the next sale in line sees it. */
  merchantSale(d: PlayerData, gross: number) {
    const old = [d.counters.get('purse_day') ?? 0, d.counters.get('purse_sold') ?? 0] as const;
    const sold = this.soldToday(d);
    d.counters.set('purse_day', this.today());
    d.counters.set('purse_sold', sold + gross);
    return {
      paid: merchantPays(sold, gross, this.fullPurse(d)),
      undo: () => { d.counters.set('purse_day', old[0]); d.counters.set('purse_sold', old[1]); },
      save: async (tx: Tx) => {
        await this.progress.addCounter(d.characterId, 'purse_day', this.today() - old[0], tx);
        await this.progress.addCounter(d.characterId, 'purse_sold', sold + gross - old[1], tx);
      },
    };
  }

  /* ----- Coins that leave the world by choice: gifts to the realm, and honing a great weapon. ----- */
  /** The level a wielded weapon asks, if it is great enough to be honed. */
  private honeable(d: PlayerData) {
    const key = d.inv.equipment[0]?.item;
    const level = Math.max(0, ...(key ? this.game.itemMap.get(key)?.equip?.requires.map((r) => r.level) ?? [] : []));
    return level >= HONE.minLevel ? level : null;
  }
  private honedMinutes(d: PlayerData) { return Math.max(0, (d.counters.get('honed_until') ?? 0) - Math.floor(Date.now() / 60_000)); }
  /** The bonus to blows against creatures from a honed edge. */
  edge(id: number) {
    const d = this.data.get(id);
    return d && this.honeable(d) !== null && this.honedMinutes(d) > 0 ? 1 + HONE.bonus : 1;
  }
  private give(p: PlayerState, d: PlayerData, coins: number) {
    if (coins < 1000) return this.say(p, 'The stewards take gifts of 1,000 coins or more.', 'bad');
    if (L.countOf(d.inv, 'coins') < coins) return this.say(p, "You don't carry that many coins.", 'bad');
    const before = patronRank(d.counters.get('patron_given') ?? 0).name;
    let total = 0;
    return this.queue(p, d, async () => {
      await this.takeCoins(p, d, coins, 'patron_given', coins, (v) => (total = v));
      d.counters.set('patron_given', total);
      const rank = patronRank(total).name;
      this.say(p, `You give ${coins.toLocaleString('en-GB')} coins to the upkeep of the realm.`, 'good');
      if (rank && rank !== before) for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name} is now known as ${rank} for their gifts to the realm.` });
      this.openShop(p, d);
    });
  }
  /** Takes coins out of the world and records what they bought, in one transaction. */
  private async takeCoins(p: PlayerState, d: PlayerData, coins: number, counter: string, by: number, total: (v: number) => void) {
    const { state } = await this.items.mutate(d.characterId, (c) => L.removeFromInventory(c, 'coins', coins), 'spend', async (tx) => total(await this.progress.addCounter(d.characterId, counter, by, tx)));
    d.inv = state;
    this.sendItems(p, d);
  }
  private hone(p: PlayerState, d: PlayerData) {
    const level = this.honeable(d);
    if (level === null) return this.say(p, `Only a weapon that asks level ${HONE.minLevel} or more can be honed. Wield one first.`, 'bad');
    if (this.honedMinutes(d) > 0) return this.say(p, 'Your edge is still keen.', 'bad');
    const cost = HONE.cost(level);
    if (L.countOf(d.inv, 'coins') < cost) return this.say(p, `Honing that costs ${cost.toLocaleString('en-GB')} coins.`, 'bad');
    return this.queue(p, d, async () => {
      const until = Math.floor(Date.now() / 60_000) + HONE.minutes, old = d.counters.get('honed_until') ?? 0;
      if (this.honedMinutes(d) > 0) return;
      await this.takeCoins(p, d, cost, 'honed_until', until - old, () => {});
      d.counters.set('honed_until', until);
      this.say(p, `The cutler hones your weapon: blows against creatures land ${HONE.bonus * 100}% harder for ${HONE.minutes} minutes.`, 'good');
      this.openShop(p, d);
    });
  }

  private patronOf(d: PlayerData) {
    const given = d.counters.get('patron_given') ?? 0, r = patronRank(given);
    return { given, rank: r.name, next: r.next };
  }
  private openExchange(p: PlayerState, d: PlayerData) {
    this.market.decay();
    const lone = d.mode === 'lone_hearth';
    const rows = lone ? [] : [...this.market.entries].filter(([, e]) => e.stock > 0).sort((a, b) => b[1].stock - a[1].stock).slice(0, 24);
    const stock = rows.map(([item, e]) => [item, this.market.ask(item, e.drift)] as [string, number]);
    const buy10 = Object.fromEntries(rows.map(([item, e]) => [item, this.market.quoteBuy(item, e.drift, Math.min(10, e.stock)).cost]));
    const sell: Record<string, [number, number]> = {};
    for (const s of d.inv.inventory) {
      if (!s || !this.market.deals(s.item)) continue;
      const lot = Math.min(s.qty, MAX_SHOP_QTY); // the most one sale can move
      const drift = this.market.entries.get(s.item)?.drift ?? 1;
      // Keyed by item and stack size: "sell all" sells one slot.
      const sold = this.soldToday(d);
      const full = this.fullPurse(d);
      sell[`${s.item}:${s.qty}`] = [merchantPays(sold, this.market.quoteSell(s.item, drift, 1).gain, full), merchantPays(sold, this.market.quoteSell(s.item, drift, lot).gain, full)];
    }
    const last = this.tradeLog.of([...rows.map(([item]) => item), ...d.inv.inventory.flatMap((s) => (s ? [s.item] : []))]);
    p.send({ t: 'shop', shop: 'exchange', name: 'The Exchange', stock, buyRate: BID_RATE, quote: { buy10, sell }, last, purse: this.purse(d), patron: this.patronOf(d), ...(this.honeable(d) === null ? {} : { hone: { cost: HONE.cost(this.honeable(d)!), minutes: this.honedMinutes(d) } }) });
    if (lone) this.say(p, 'The brokers will buy what you have made. Their own stock has passed through other hands, and a Lone Hearth wants none of it.');
  }

  /**
   * Buying and selling at the Exchange. The price is worked out and the market moved in the
   * same synchronous step, inside the item transaction, so no two trades can share a price.
   * If the write then fails, the market is put back.
   */
  private async exchangeShop(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'shop' }>) {
    if (d.shopTile === null || !this.adjacent(p, d.shopTile, BANK_REACH)) return this.say(p, 'You need to be at the Exchange.', 'bad');
    this.market.decay();
    if (this.tooFast(p, d, 'deals')) return;
    if (pk.action === 'give') return void (await this.give(p, d, pk.coins ?? 0));
    if (pk.action === 'hone') return void (await this.hone(p, d));
    if (pk.action === 'buy') {
      if (!pk.item) return;
      const item = pk.item;
      const qty = pk.qty ?? 1;
      if (d.mode === 'lone_hearth') return this.say(p, 'A Lone Hearth buys nothing that has passed through other hands. The brokers will still buy from you.', 'bad');
      if (!this.market.deals(item)) return this.say(p, 'The brokers do not deal in that.', 'bad');
      let moved: { e: MarketEntry; from: number; to: number } | null = null;
      let paid: number | null;
      try {
        paid = await this.tryMutate(p, d, (c) => {
          const e = this.market.entries.get(item);
          if (!e || e.stock < qty) throw new L.ItemError('no_stock', 'The Exchange is out of stock of that.');
          const q = this.market.quoteBuy(item, e.drift, qty);
          L.buyFor(this.game, c, item, qty, q.cost);
          moved = { e, from: e.drift, to: q.drift };
          e.stock -= qty;
          e.drift = q.drift;
          return q.cost;
        }, undefined, 'broker');
      } catch (err) {
        const m = moved as { e: MarketEntry; from: number; to: number } | null;
        if (m) { m.e.stock += qty; m.e.drift = Math.max(DRIFT_MIN, m.e.drift * (m.from / m.to)); }
        throw err;
      }
      if (paid === null) return;
      this.bg(p, this.tradeLog.record(item, Math.round(paid / qty), 'bought'));
      const rose = moved as { to: number } | null;
      if (rose) this.news?.bought(item, rose.to);
      const name = this.game.itemMap.get(item)?.name.toLowerCase();
      this.say(p, qty > 1 ? `You buy ${qty} × ${name} for ${paid} coins.` : `You buy a ${name} for ${paid} coins.`, 'good');
      this.openShop(p, d);
      return;
    }
    if (pk.action === 'sell') {
      if (pk.slot === undefined) return;
      const slot = pk.slot;
      const offered = d.inv.inventory[slot];
      if (!offered) return this.say(p, 'There is nothing there.', 'bad');
      if (this.rawHeldBack(p, d, offered.item, 'sell the brokers')) return;
      const wantQty = pk.qty ?? 1;
      type Sold = { item: string; qty: number; gain: number; tax: number; e: MarketEntry; from: number; to: number };
      let moved: Sold | null = null;
      let sold: Sold | null;
      let purse: ReturnType<Gameplay['merchantSale']> | null = null;
      try {
        // Priced on what the sale actually moves at execution time, never on a stale look at the pack.
        sold = await this.tryMutate(p, d, (c) => {
          const st = c.inventory[slot];
          if (!st) throw new L.ItemError('empty_slot', 'There is nothing there.');
          const item = st.item;
          // Checked again on what actually moves, in case the pack was rearranged since.
          if (!d.trusted && this.raw.has(item)) throw new L.ItemError('not_sellable', 'New arrivals cannot sell the brokers raw goods yet.');
          if (partUsed(item)) throw new L.ItemError('not_sellable', PART_USED);
          const e = this.market.entry(item);
          if (!e) throw new L.ItemError('not_sellable', "The brokers won't buy that.");
          const n = Math.min(wantQty, st.qty);
          const q = this.market.quoteSell(item, e.drift, n);
          if (q.gain <= 0) throw new L.ItemError('not_sellable', 'The brokers will not pay a single coin for that.');
          purse = this.merchantSale(d, q.gain);
          if (purse.paid <= 0) throw new L.ItemError('not_sellable', 'Your purse for today is spent: sell a larger stack at once to get a coin for it.');
          const tax = this.tax.take(d.characterId, purse.paid, this.taxBp(this.renownOf(d), d));
          L.sellFor(this.game, c, slot, n, purse.paid - tax);
          moved = { item, qty: n, gain: purse.paid, tax, e, from: e.drift, to: q.drift };
          e.drift = q.drift;
          return moved;
        }, async (tx) => (purse as ReturnType<Gameplay['merchantSale']> | null)?.save(tx), 'broker');
      } catch (err) {
        const m = moved as Sold | null;
        if (m) m.e.drift = Math.min(DRIFT_MAX, m.e.drift * (m.from / m.to));
        (purse as ReturnType<Gameplay['merchantSale']> | null)?.undo();
        throw err;
      }
      if (!sold) (purse as ReturnType<Gameplay['merchantSale']> | null)?.undo();
      if (sold) {
        // Stock goes on the floor only once the goods have really left the pack.
        sold.e.stock += sold.qty;
        this.sinkFund += sold.tax;
        this.bg(p, this.tradeLog.record(sold.item, Math.round(sold.gain / sold.qty), 'sold'));
        const name = this.game.itemMap.get(sold.item)?.name.toLowerCase();
        this.say(p, `You sell ${sold.qty > 1 ? `${sold.qty} × ` : ''}${name} for ${sold.gain - sold.tax} coins${sold.tax ? ` (the Exchange keeps ${sold.tax} in tax)` : ''}.${this.purse(d).share < 1 ? ` Your purse for today is spent, so merchants now pay ${this.purse(d).share * 100}% of the price.` : ''}`, 'good');
        this.openShop(p, d);
      }
      await this.poke(p, d);
    }
  }

  /* Player listings on the Exchange board. Items are escrowed into the listings store
     when listed and come back out on a sale or a cancellation; sale coins wait as
     pending proceeds until the seller collects them at the board. Every action
     re-checks the player is still standing at the board, and every pack change is
     validated against the live pack first, so the escrow moves cannot half-apply. */

  private async openListings(p: PlayerState, d: PlayerData) {
    const rows = await this.listings.open(60);
    const mine = await this.listings.mine(d.characterId);
    const pending = await this.listings.pendingOf(d.characterId);
    const pack = (r: { id: number; item: string; qty: number; price: number; sellerName: string }) => [r.id, r.item, r.qty, r.price, r.sellerName] as [number, string, number, number, string];
    const last = this.tradeLog.of([...rows, ...mine].map((r) => r.item).concat(d.inv.inventory.flatMap((s) => (s ? [s.item] : []))));
    p.send({ t: 'listings', listings: rows.map(pack), mine: mine.map(pack), pending, last });
  }

  private listing = new Map<number, Promise<unknown>>();
  private listingTurn(characterId: number, run: () => Promise<unknown>) {
    const next = (this.listing.get(characterId) ?? Promise.resolve()).then(run);
    const settled: Promise<unknown> = next.catch(() => {}).then(() => this.listing.get(characterId) === settled && this.listing.delete(characterId));
    this.listing.set(characterId, settled);
    return next;
  }

  private async marketAction(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'market' }>) {
    if (d.listTile === null || !this.adjacent(p, d.listTile, BANK_REACH)) return this.say(p, 'You need to be at the Exchange board.', 'bad');
    // Taking your own goods down and collecting stay open, so nothing is ever stranded.
    if (d.mode === 'lone_hearth' && (pk.action === 'list' || pk.action === 'buy')) return this.say(p, 'A Lone Hearth does not deal at the board. What you have, you keep or sell to the brokers.', 'bad');
    if (pk.action !== 'collect' && this.tooFast(p, d, pk.action === 'buy' ? 'deals' : 'listings')) return;
    if (pk.action === 'list') {
      if (pk.slot === undefined || pk.qty === undefined || pk.price === undefined) return;
      const held = d.inv.inventory[pk.slot];
      if (!held) return this.say(p, 'There is nothing there.', 'bad');
      if (held.item === 'coins') return this.say(p, 'You cannot list coins.', 'bad');
      const def = this.game.itemMap.get(held.item);
      if (!def || def.tradeable === false) return this.say(p, 'That cannot be traded.', 'bad');
      if (pk.qty > held.qty) return this.say(p, `You only have ${held.qty} of those.`, 'bad');
      if (this.rawHeldBack(p, d, held.item, 'list') || this.writHeldBack(p, d, held.item)) return;
      const ceiling = isWrit(held.item) ? ECONOMY_LIMITS.writCeiling : priceCeiling(def.value);
      if (pk.price > ceiling) return this.say(p, `The board will not take more than ${ceiling} coins each for that.`, 'bad');
      if (pk.price * pk.qty > L.MAX_STACK) return this.say(p, 'That comes to more coins than anyone can carry.', 'bad');
      const slot = pk.slot, qty = pk.qty, price = pk.price;
      // One at a time for each character, so each listing counts the places the last one left.
      return this.listingTurn(d.characterId, async () => {
      const mine = await this.listings.mine(d.characterId);
      // the Charter sets its own number of places, and never past the new-account gate
      const slots = this.listingSlots(d);
      if (mine.length >= slots) return this.say(p, `You already have ${slots} listings on the board. Take one down first.${d.trusted ? '' : ' New arrivals get fewer places until they have made their name.'}`, 'bad');
      // One transaction: the items leave the pack and the listing appears, or neither happens.
      let moving: L.Stack | null = null;
      const taken = await this.tryMutate(p, d, (c) => {
        L.holds(c, slot, held.item);
        const st = c.inventory[slot];
        if (st && !d.trusted && this.raw.has(st.item)) throw new L.ItemError('not_sellable', 'New arrivals cannot list raw goods yet.');
        if (st && partUsed(st.item)) throw new L.ItemError('not_sellable', PART_USED);
        moving = L.takeQty(c, slot, qty);
        return moving;
      }, (tx) => this.listings.create(d.characterId, p.name, moving!.item, moving!.qty, price, tx), 'exchange_list');
      if (!taken) return;
      this.say(p, `You list ${taken.qty > 1 ? `${taken.qty} × ` : ''}${def.name.toLowerCase()} at ${price} coins each.`, 'good');
      return this.openListings(p, d);
      });
    }
    if (pk.action === 'buy') {
      if (pk.id === undefined) return;
      const row = await this.listings.get(pk.id);
      if (!row) { this.say(p, 'That listing has gone.', 'bad'); return this.openListings(p, d); }
      if (row.sellerId === d.characterId) return this.say(p, 'That is your own listing — take it down if you want it back.', 'bad');
      if (this.writHeldBack(p, d, row.item)) return;
      // or else a new account could hand its coins on by buying junk at a silly price
      if (!d.trusted && row.price > Math.max(10, (this.game.itemMap.get(row.item)?.value ?? 0) * 3)) return void this.say(p, `New arrivals cannot pay more than three times an item's worth. You need ${this.standingNeeded(d)}.`, 'bad');
      const taken = Math.min(pk.qty ?? row.qty, row.qty);
      const cost = taken * row.price;
      const name = this.game.itemMap.get(row.item)?.name.toLowerCase() ?? 'item';
      if (L.countOf(d.inv, 'coins') < cost) return this.say(p, `You need ${cost} coins for ${taken > 1 ? `${taken} × ` : ''}${name}.`, 'bad');
      try {
        const clone = structuredClone(d.inv);
        L.addToInventory(this.game, clone, row.item, taken);
      } catch {
        return this.say(p, 'Your pack cannot hold that.', 'bad');
      }
      // the seller's own rate, whether or not they are here to see it
      // a Writ's sale pays the wax seal in place of the tax, and those coins are gone for good
      const seal = isWrit(row.item) ? waxSealFee(cost) : 0;
      const tax = seal || this.tax.take(row.sellerId, cost, this.taxBp(await this.renownOfCharacter(row.sellerId), [...this.data.values()].find((s) => s.characterId === row.sellerId)));
      // The buyer's coins and goods, the listing and the seller's takings all move in one transaction.
      const paid = await this.tryMutate(p, d, (c) => { L.removeFromInventory(c, 'coins', cost); L.addToInventory(this.game, c, row.item, taken); return cost; }, async (tx) => {
        if ((await this.listings.take(row.id, taken, tx)) !== taken) throw new L.ItemError('gone', 'That listing has just gone.');
        // nothing leaves a frozen seller either
        if (await this.items.isFrozen(row.sellerId, tx)) throw new L.ItemError('gone', 'That listing is not for sale just now.');
        await this.listings.addProceeds(row.sellerId, cost - tax, tx);
      }, 'exchange_buy', { character: row.sellerId });
      if (paid === null) return this.openListings(p, d);
      if (!seal) this.sinkFund += tax;
      this.bg(p, this.tradeLog.record(row.item, row.price, 'board'));
      this.say(p, `You buy ${taken > 1 ? `${taken} × ` : ''}${name} for ${cost} coins.`, 'good');
      return this.openListings(p, d);
    }
    if (pk.action === 'cancel') {
      if (pk.id === undefined) return;
      const row = (await this.listings.mine(d.characterId)).find((r) => r.id === pk.id);
      if (!row) { this.say(p, 'That listing is not yours, or has already gone.', 'bad'); return this.openListings(p, d); }
      try {
        const clone = structuredClone(d.inv);
        L.addToInventory(this.game, clone, row.item, row.qty);
      } catch {
        return this.say(p, 'Your pack is too full to take that back. Make room first.', 'bad');
      }
      // Off the board and into the pack together. A sale landing first changes the count, and then nothing moves.
      const back = await this.tryMutate(p, d, (c) => { L.addToInventory(this.game, c, row.item, row.qty); return true; }, async (tx) => {
        const gone = await this.listings.remove(row.id, d.characterId, tx);
        if (gone?.qty !== row.qty) throw new L.ItemError('gone', 'That listing has just changed. Try again.');
      }, 'exchange_cancel');
      if (back === null) return this.openListings(p, d);
      const name = this.game.itemMap.get(row.item)?.name.toLowerCase() ?? 'item';
      this.say(p, `You take down your listing and recover ${row.qty > 1 ? `${row.qty} × ` : ''}${name}.`, 'good');
      return this.openListings(p, d);
    }
    if (pk.action === 'collect') {
      // A coin stack has a limit, so take only what fits and leave the rest waiting.
      const stack = d.inv.inventory.find((s) => s?.item === 'coins');
      const room = stack ? L.MAX_STACK - stack.qty : L.freeSlots(d.inv) ? L.MAX_STACK : 0;
      if (!(await this.listings.pendingOf(d.characterId))) return this.say(p, 'No coins are waiting for you at the board.', 'bad');
      if (room <= 0) return this.say(p, stack ? 'You cannot carry any more coins. Bank some first.' : 'Make room in your pack for the coins first.', 'bad');
      const n = Math.min(await this.listings.pendingOf(d.characterId), room);
      const got = await this.tryMutate(p, d, (c) => { L.addToInventory(this.game, c, 'coins', n); return true; }, async (tx) => {
        if ((await this.listings.takeProceeds(d.characterId, n, tx)) !== n) throw new L.ItemError('changed', 'Your takings changed. Try again.');
      }, 'exchange_takings');
      if (got === null) return this.openListings(p, d);
      const left = await this.listings.pendingOf(d.characterId);
      this.say(p, `You collect ${n} coins from your Exchange sales.${left ? ` ${left} more are still waiting.` : ''}`, 'good');
      return this.openListings(p, d);
    }
  }

  /**
   * Shops are server-run: the general store opens at a trader, the arcane emporium at an altar.
   * Buying and selling re-check that the player is still beside the shop's anchor tile.
   */
  private shop(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'shop' }>) {
    if (d.shopKey === 'exchange') return this.bg(p, this.exchangeShop(p, d, pk));
    if (pk.action === 'open') {
      if (pk.shop !== 'arcane_emporium') return this.say(p, 'There is no shop here.', 'bad');
      const at = this.nearbyObject(p, 'altar');
      if (at === null) return this.say(p, 'You need to be at an arcane altar.', 'bad');
      d.shopTile = at;
      d.shopKey = 'arcane_emporium';
      return this.openShop(p, d);
    }
    const shop = this.game.shops.find((s) => s.key === d.shopKey);
    if (!shop || d.shopTile === null || !this.adjacent(p, d.shopTile, BANK_REACH)) return this.say(p, 'You need to be at the shop.', 'bad');
    if (pk.action === 'buy') {
      if (!pk.item) return;
      const item = pk.item;
      const qty = pk.qty ?? 1;
      return this.bg(p, this.mutate(p, d, (c) => L.buyFromShop(this.game, c, this.priced(p, shop), item, qty), () => {
        const name = this.game.itemMap.get(item)?.name.toLowerCase();
        this.say(p, qty > 1 ? `You buy ${qty} × ${name}.` : `You buy a ${name}.`, 'good');
      }));
    }
    if (pk.slot === undefined) return;
    const slot = pk.slot;
    const held = d.inv.inventory[slot];
    if (!held) return this.say(p, 'There is nothing there.', 'bad');
    const qty = Math.min(pk.qty ?? 1, held.qty);
    this.bg(p, this.queue(p, d, async () => {
      let purse: ReturnType<Gameplay['merchantSale']> | null = null;
      const done = await this.items.mutate(d.characterId, (c) => L.sellToShop(this.game, c, shop, slot, pk.qty ?? 1, (gross) => (purse = this.merchantSale(d, gross)).paid), 'shop_sell',
        async (tx) => (purse as ReturnType<Gameplay['merchantSale']> | null)?.save(tx)).catch((err: unknown) => {
        (purse as ReturnType<Gameplay['merchantSale']> | null)?.undo();
        throw err;
      });
      d.inv = done.state;
      this.sendItems(p, d);
      if (d.bankTile !== null) this.sendBank(p, d);
      const name = this.game.itemMap.get(held.item)?.name.toLowerCase();
      this.say(p, `You sell ${qty > 1 ? `${qty} × ` : ''}${name} for ${done.result} coins.`, 'good');
    }));
    this.bg(p, this.poke(p, d)); // a sale can push the player over a coin achievement
  }

  private readonly drank = new Map<number, number>();
  private drinkAtWell(p: PlayerState, d: PlayerData) {
    const max = this.level(d, 'hitpoints');
    const wait = WELL.everyMs - (Date.now() - (this.drank.get(d.characterId) ?? 0));
    if (d.hp >= max || wait > 0) return this.say(p, 'Cool, clear water. You feel refreshed.');
    this.drank.set(d.characterId, Date.now());
    d.hp = Math.min(max, d.hp + WELL.heal);
    p.send({ t: 'hp', hp: d.hp, max });
    this.say(p, 'Cool, clear water. You feel a little better.', 'good');
  }

  /** The innkeeper's counter. Coins, Favour and goods change in one step, or not at all. */
  private inn(p: PlayerState, d: PlayerData, action: Extract<ClientPacket, { t: 'inn' }>['action']) {
    let near = false;
    for (let y = p.y - 4; y <= p.y + 4 && !near; y++) for (let x = p.x - 4; x <= p.x + 4; x++) {
      const o = this.world.object(x, y);
      if (o?.t === 'npc' && o.k === 'inn') { near = true; break; }
    }
    if (!near) return this.say(p, 'You need to be at an inn.', 'bad');
    if (this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS || this.combat.huntersOf(p.id).length) return this.say(p, 'Not while something is after you.', 'bad');
    return this.bg(p, this.queue(p, d, async () => {
      const charge = (coins: number) => (c: L.Containers) => { if (L.countOf(c, 'coins') < coins) throw new L.ItemError('broke', "You can't afford that."); L.removeFromInventory(c, 'coins', coins); };
      const sorry = (err: unknown) => { if (!(err instanceof L.ItemError)) throw err; this.say(p, err.message, 'bad'); return null; };
      if (action === 'rest' || action === 'minnow' || action === 'pike') {
        const max = this.level(d, 'hitpoints');
        if (action === 'rest' && d.hp >= max) return this.say(p, 'You are rested already.');
        const price = action === 'rest' ? INN.restCoins : this.game.shops.find((s) => s.key === 'general_store')!.stock.find((s) => s.item === action)!.price;
        const out = await this.items.mutate(d.characterId, (c) => {
          charge(price)(c);
          if (action !== 'rest') L.addToInventory(this.game, c, action, 1);
        }, 'inn').catch(sorry);
        if (!out) return;
        d.inv = out.state;
        this.sendItems(p, d);
        if (action !== 'rest') return this.say(p, `You buy a ${this.game.itemMap.get(action)!.name.toLowerCase()}.`, 'good');
        d.hp = max;
        p.send({ t: 'hp', hp: d.hp, max });
        return this.say(p, 'You rest by the fire and feel restored.', 'good');
      }
      const cost = action === 'hearthstone' ? INN.hearthstoneFavour : INN.tomeFavour;
      if (this.favour(d) < cost) return this.say(p, `You need ${cost} Favour.`, 'bad');
      let skill = '';
      const xp: [string, number][] = [];
      if (action === 'tome') {
        skill = this.game.skills.map((s) => s.id).sort((a, b) => (d.xp[a] ?? 0) - (d.xp[b] ?? 0))[0]!;
        const level = this.level(d, skill);
        xp.push([skill, Math.max(1, Math.round(tomeXp(level) * xpRate(skill, level)))]);
      } else {
        if (L.countStored(d.inv, 'hearthstone') > 0) return this.say(p, 'You have a hearthstone already.');
        if (!L.freeSlots(d.inv)) return this.say(p, 'Your pack is full.', 'bad');
      }
      const paid = await this.settle(p, d, { coins: 0, items: action === 'hearthstone' ? [['hearthstone', 1]] : [], xp, favour: -cost, reason: 'inn' });
      this.sendAchievements(p, d);
      this.sendQuests(p, d);
      if (action === 'hearthstone') return this.say(p, 'The innkeeper hands you a warm, dark stone.', 'good');
      this.say(p, `You study the tome: +${paid[0]!.gained} ${skill} xp.`, 'level');
      await this.announceXp(p, d, paid);
    }));
  }

  /** Snapping a hearthstone carries you home, where you would wake after a fall. */
  private snapHearthstone(p: PlayerState, d: PlayerData, slot: number) {
    if (this.arrival(d)) return this.say(p, 'The stone stays cold here. Finish with Wren first.', 'bad');
    return void this.pvp.teleport(p, d, () => this.breakStone(p, d, slot));
  }
  private breakStone(p: PlayerState, d: PlayerData, slot: number) {
    this.bg(p, this.mutate(p, d, (c) => (L.holds(c, slot, 'hearthstone'), L.takeSlot(c, slot)), () => {
      const home = this.wakeAt(p.id);
      this.magic?.leftFrom(p);
      this.combat.stop(p.id);
      d.action = null;
      this.engine.teleport(p.id, home.x, home.y);
      this.say(p, 'The hearthstone flares, and you are home.', 'good');
    }));
  }

  private itemAction(p: PlayerState, d: PlayerData, slot: number, action: 'eat' | 'equip' | 'drop' | 'light') {
    const s = d.inv.inventory[slot];
    if (!s) return this.say(p, 'There is nothing there.', 'bad');
    if ((action === 'eat' || action === 'equip') && !this.itemOpen(d, s.item)) return this.say(p, s.item === REAPER_SCYTHE ? 'The scythe will not be lifted by you.' : `The ${this.game.itemMap.get(s.item)!.name.toLowerCase()} is Charter gear. You can keep or sell it.`, 'bad');
    if (action === 'eat') {
      if (s.item === 'hearthstone') return this.snapHearthstone(p, d, slot);
      if (baseKey(s.item) === 'spoil_key') return this.pvp.open(p, d, slot, s.item);
      const def = this.game.itemMap.get(s.item);
      if (def?.potion) return this.drink(p, d, slot, s.item, def.name, def.potion);
      if (def?.feed || def?.treat) return this.giveBeast(p, d, slot, s.item, def);
      const max = this.level(d, 'hitpoints');
      if (d.hp >= max) return this.say(p, "You're not hungry.");
      const calm = this.atPeace(d), hearty = calm && this.has(d, 'hearty') ? 3 : 0;
      const again = calm && !!def?.heal && this.has(d, 'second_helping') && this.rand() < 0.05;
      return this.bg(p, this.mutate(p, d, (c) => {
        L.holds(c, slot, s.item);
        const healed = again ? def!.heal! : L.eat(this.game, c, slot);
        if (s.item === 'mince_pie') L.addToInventory(this.game, c, 'half_mince_pie', 1);
        return healed;
      }, (heal) => {
        this.fair?.ate(p, s.item);
        this.beasts?.ate(p);
        d.hp = Math.min(max, d.hp + heal + hearty);
        p.send({ t: 'hp', hp: d.hp, max });
        if (again) this.say(p, 'There is enough left for another helping.', 'good');
        this.say(p, `You ${def?.look?.piece === 'potion' ? 'drink' : 'eat'} the ${def?.name.toLowerCase()}.`, 'good');
      }));
    }
    if (action === 'equip') return this.bg(p, this.mutate(p, d, (c, xp) => L.equip(this.game, c, slot, xp, this.renownOf(d)), () => { if (this.onCourtDeed(d)) this.bg(p, this.poke(p, d)); }));
    if (action === 'drop') {
      const def = this.game.itemMap.get(s.item);
      if (def && (!def.tradeable || isWrit(s.item) || (LENT.has(s.item) && this.arrival(d)))) return this.say(p, 'You should keep that.', 'bad');
      const at = { x: p.x, y: p.y };
      return this.bg(p, this.mutate(p, d, (c) => (L.holds(c, slot, s.item), L.takeSlot(c, slot)), (stack) => {
        this.spawnGround(stack.item, stack.qty, at.x, at.y, p.id, p.id);
      }, 'drop'));
    }
    if (action === 'light') {
      if (!this.game.recipes.some((r) => r.station === 'ground' && r.inputs[0]!.item === s.item)) return this.say(p, "You can't light that.", 'bad');
      if (this.hasTool(d, 'tinderbox') < 0) return this.say(p, 'You need a tinderbox to light a fire.', 'bad');
      const here = p.y * this.world.W + p.x;
      if (this.objectAt(here) || this.fires.has(here)) return this.say(p, "You can't light a fire here.", 'bad');
      p.path = [];
      d.action = { kind: 'light', slot, started: this.engine.tick };
      this.say(p, 'You try to light the logs.');
    }
  }

  /** How much a draught is lifting this just now; 0 if none is. */
  boost(playerId: number, effect: PotionEffect) {
    const b = this.data.get(playerId)?.boosts.get(effect);
    return b && b.until > this.engine.tick ? b.amount : 0;
  }
  /** The 10-Renown rule for Writs: the Renown itself, not a pass from before the gate. */
  private writHeldBack(p: PlayerState, d: PlayerData, item: string) {
    if (!writOf(item)) return false;
    // the board is open to everyone, so nothing of the preview goes on it
    if (this.charterStaffOnly) {
      this.say(p, 'Writs cannot be bought or sold during the preview.', 'bad');
      return true;
    }
    if (d.writsBarred) {
      this.say(p, 'A payment on this account was returned: you cannot deal in Writs. Write to support.', 'bad');
      return true;
    }
    if (this.renownOf(d) >= WRIT_TRADE_RENOWN) return false;
    this.say(p, `Dealing in Royal Writs needs ${WRIT_TRADE_RENOWN} Renown.`, 'bad');
    return true;
  }
  sendEmotes(p: PlayerState, d: PlayerData) {
    this.emotes.send(p, d);
  }
  sendBoosts(p: PlayerState, d: PlayerData) {
    p.send({ t: 'boosts', list: [...d.boosts].map(([effect, b]) => [effect, b.amount, Math.ceil(((b.until - this.engine.tick) * TICK_MS) / 1000)]) });
  }
  private giveBeast(p: PlayerState, d: PlayerData, slot: number, item: string, def: { name: string; feed?: number | undefined; treat?: number | undefined }) {
    const why = def.feed ? this.beasts?.cannotFeed(p) : this.beasts?.cannotTreat(p);
    if (!this.beasts || why) return this.say(p, why ?? 'You have no beast to give that to.', 'bad');
    return this.bg(p, this.mutate(p, d, (c) => (L.holds(c, slot, item), L.takeQty(c, slot, 1)), () => {
      if (def.feed) this.beasts!.feed(p, d, def.feed);
      else this.beasts!.treat(p, d, def.treat!);
      this.say(p, `You give your ${def.feed ? 'mount' : 'companion'} the ${def.name.toLowerCase()}.`, 'good');
    }));
  }
  private drink(p: PlayerState, d: PlayerData, slot: number, item: string, name: string, potion: { effect: PotionEffect; amount: number }) {
    const spared = this.atPeace(d) && this.has(d, 'deep_sip') && this.rand() < 0.1;
    if (spared) this.wearOut(p, d, 'deep_sip');
    return this.bg(p, this.mutate(p, d, (c) => (L.holds(c, slot, item), spared ? undefined : L.takeSlot(c, slot)), () => {
      // A second draught of a kind starts its ten minutes again; they never add up.
      if (potion.effect === 'breath') p.energy = Math.min(RUN_ENERGY_MAX, p.energy + Math.round((RUN_ENERGY_MAX * potion.amount) / 100));
      else if (potion.effect === 'focus') this.magic?.restore(p, 100_000);
      else {
        const until = this.engine.tick + Math.ceil((BOOST_MINUTES * (this.has(d, 'long_draught') ? 1.5 : 1) * 60_000) / TICK_MS);
        d.boosts.set(potion.effect, { amount: potion.amount, until });
        if (potion.effect === 'tireless') p.easeUntil = until;
        this.sendBoosts(p, d);
      }
      if (this.has(d, 'sweet_draught') && this.atPeace(d)) {
        const max = this.level(d, 'hitpoints');
        d.hp = Math.min(max, d.hp + 6);
        p.send({ t: 'hp', hp: d.hp, max });
      }
      this.say(p, `You drink the ${name.toLowerCase()}: ${potionText(potion)}.`, 'good');
      this.pvp.drank(p, item);
    }));
  }

  private bank(p: PlayerState, d: PlayerData, action: 'open' | 'deposit' | 'withdraw' | 'deposit_all', slot?: number, qty?: number | 'all') {
    if (d.bankTile === null || !this.adjacent(p, d.bankTile, BANK_REACH)) return this.say(p, 'You need to be at a bank.', 'bad');
    if (action === 'open') return this.openBank(p, d);
    if (action === 'deposit_all') return this.bg(p, this.mutate(p, d, (c) => {
      for (let i = 0; i < c.inventory.length; i++) if (c.inventory[i]) L.deposit(this.game, c, i, 'all');
    }, () => this.deposited(p, d)));
    if (slot === undefined) return;
    if (action === 'deposit') return this.bg(p, this.mutate(p, d, (c) => L.deposit(this.game, c, slot, qty ?? 1), () => this.deposited(p, d)));
    this.bg(p, this.mutate(p, d, (c) => L.withdraw(this.game, c, slot, qty ?? 1)));
  }

  /* ----- Loadouts and settings ----- */

  /** Deposits are only counted on the courtyard deed: it is the one thing that asks. */
  private deposited(p: PlayerState, d: PlayerData) {
    if (this.onCourtDeed(d)) this.bg(p, this.bump(p, d, 'deposits'));
  }

  private savePrefs(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'prefs' }>) {
    const change = { ...(pk.quickbar === undefined ? {} : { quickbar: pk.quickbar }), ...(pk.filter === undefined ? {} : { filter: checkedFilter(pk.filter) }) };
    if (!Object.keys(change).length) return;
    this.bg(p, this.queue(p, d, () => this.prefs.save(d.characterId, change)));
  }

  /**
   * Loadouts, at a bank only. A swap is one item transaction (put everything away, take out what the
   * loadout wants), so it either happens whole or not at all, and never beside another change.
   */
  private preset(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'preset' }>) {
    if (d.bankTile === null || !this.adjacent(p, d.bankTile, BANK_REACH)) return this.say(p, 'You need to be at a bank.', 'bad');
    const { action, slot } = pk;
    if (slot >= presetSlots(this.renownOf(d)) && action !== 'delete') return this.say(p, `More than five loadouts takes ${RENOWN_AT.seasoned} Renown.`, 'bad');
    if (action === 'swap') { d.action = null; this.combat.stop(p.id); }
    this.bg(p, this.queue(p, d, async () => {
      const send = async (extra: { swapped?: number; missing?: Missing[] } = {}) => p.send({ t: 'presets', list: await this.prefs.presets(d.characterId), ...extra });
      const list = await this.prefs.presets(d.characterId);
      const saved: Preset | undefined = list.find((x) => x.slot === slot);
      if (action === 'save') {
        const name = presetName(pk.name ?? saved?.name, slot);
        await this.prefs.savePreset(d.characterId, snapshot(await this.items.load(d.characterId), slot, name));
        this.say(p, `Loadout saved: ${name}.`, 'good');
        return send();
      }
      if (!saved) return this.say(p, 'That loadout is empty.', 'bad');
      if (action === 'rename') {
        await this.prefs.renamePreset(d.characterId, slot, presetName(pk.name, slot));
        return send();
      }
      if (action === 'delete') {
        await this.prefs.deletePreset(d.characterId, slot);
        this.say(p, `Loadout deleted: ${saved.name}. Your items are untouched.`);
        return send();
      }
      if (this.trades.has(p.id)) return this.say(p, 'Finish your trade before changing loadout.', 'bad');
      const { result: missing, state } = await this.items.mutate(d.characterId, (c, xp) => applyPreset(this.game, c, xp, saved, this.renownOf(d), (key) => this.itemOpen(d, key)), 'preset');
      d.inv = state;
      this.sendItems(p, d);
      this.sendBank(p, d);
      this.say(p, missing.length ? `${saved.name} on, with some things left out.` : `${saved.name} on.`, 'good');
      await send({ swapped: slot, missing });
    }));
  }

  /** Uses one piece of ammunition from the pack (called by combat as each shot is fired). */
  consumeAmmo(p: PlayerState, d: PlayerData, item: string) {
    if (!d.inv.inventory.some((s) => s?.item === item)) return;
    // By kind, not by slot: it is used up wherever it now sits in the pack.
    this.bg(p, this.mutate(p, d, (c) => L.removeFromInventory(c, item, 1)));
  }

  /* ----- Story quests and the task board: the server judges both from lifetime counters. ----- */

  private countHeld(d: PlayerData, item: string) {
    return [...d.inv.inventory, ...d.inv.bank].reduce((a, s) => a + (s?.item === item ? s.qty : 0), 0);
  }

  /** The starter courtyard's deed while it is still running, else null. */
  private onCourtDeed(d: PlayerData) {
    const r = d.deeds.get(COURT_DEED);
    return r && !r.done ? r : null;
  }

  /**
   * The same, but only for a new character, who is kept in the yard until it is done. An older
   * character who chose to take it up (counter `court_visit`) comes and goes as they please.
   */
  private arrival(d: PlayerData) {
    return d.counters.get('court_visit') ? null : this.onCourtDeed(d);
  }

  /** Whether this is a new character who has not yet left the courtyard. */
  newArrival(d: PlayerData) {
    return !!this.arrival(d);
  }

  /** Where this character wakes after a death: a new arrival never leaves the courtyard that way. */
  wakeAt(id: number) {
    const d = this.data.get(id);
    if (d && this.arrival(d)) return this.court.spawn;
    return (d && Perks.homeOf({ data: d, renown: this.renownOf(d), width: this.world.W, passable: (x, y) => this.world.passable(x, y) })) ?? this.world.spawn;
  }

  /** While new, the story tracker shows the courtyard's current step and where to go for it. */
  private courtStory(d: PlayerData, row: DeedRow) {
    const def = this.game.deedMap.get(COURT_DEED)!;
    const step = def.steps[row.step]!;
    const c = step.check;
    const m = this.court.marks;
    const at = c.kind === 'talk' || c.kind === 'deliver' ? m.guide : c.kind !== 'stat' ? null
      : ({ gather_ash_tree: m.tree, fires: null, gather_minnow_shoal: m.pond, cook_minnow: m.fire, gather_tin_rock: m.rock, smelt_tin_bar: m.furnace, make_forge_tin_dagger: m.anvil, kill_courtyard_rat: m.pen, deposits: m.chest, journal_reads: null } as Record<string, [number, number] | null>)[c.stat] ?? null;
    const talk = c.kind === 'talk' ? c.npc : null;
    return { name: def.name, chapter: this.court.name, text: step.text, c: 0, n: 1, done: false, talk, lines: talk ? step.lines : [`Wren: ${COURT_HINTS[row.step]}`], past: def.steps.slice(0, row.step).map((s) => s.text), court: { at } };
  }

  private async courtTalk(p: PlayerState, d: PlayerData) {
    await this.lendTools(p, d);
    await this.deedTalk(p, d, COURT_DEED);
  }

  /** The guide hands out any tool gone missing, so that nobody can be stuck behind the gate. */
  private async lendTools(p: PlayerState, d: PlayerData) {
    // One put away in the chest, or lying where it fell, is not missing.
    const stored = (item: string) => [...d.inv.inventory, ...d.inv.bank, ...d.inv.equipment, ...d.inv.mount].some((s) => s?.item === item) || [...this.ground.values()].some((g) => g.kept === p.id && g.item === item);
    const lost = LENT_TOOLS.filter(([kind, item]) => this.hasTool(d, kind) < 0 && !stored(item));
    if (lost.length) {
      const { state } = await this.items.mutate(d.characterId, (cc) => { for (const [, item] of lost) if (L.freeSlots(cc) > 0) L.addToInventory(this.game, cc, item, 1); }, 'deed');
      d.inv = state;
      this.sendItems(p, d);
      this.say(p, 'Wren presses the tools you are missing into your hands.', 'good');
    }
  }

  /** Once through the courtyard, the village story carries on from where its prologue would have ended. */
  private async graduate(p: PlayerState, d: PlayerData) {
    const q = this.game.questMap.get(d.story.quest);
    const next = q?.steps.findIndex((s) => s.chapter?.startsWith('Chapter 1')) ?? -1;
    if (next > d.story.step) {
      d.story = { quest: d.story.quest, step: next, base: 0, done: false };
      await this.quests.saveStory(d.characterId, d.story);
    }
    await this.addFavour(d, 1);
    this.say(p, 'The gate is open to you. Tap it to step out towards Hollowmere.', 'level');
    this.sendQuests(p, d);
  }

  /** New arrivals are let out once they are done; older characters are let in until they are. */
  private useGate(p: PlayerState, d: PlayerData) {
    const inside = inCourtyard(this.court, p.x, p.y);
    if (inside && this.arrival(d)) return this.say(p, 'The gate is shut fast. Wren will open it when you are ready.', 'bad');
    if (!inside && d.deeds.get(COURT_DEED)?.done) return this.say(p, 'The gate is barred. Wren has nothing left to teach you.');
    this.combat.stop(p.id);
    d.action = null;
    const to = inside ? this.court.outside : { x: this.court.gate.x, y: this.court.gate.y + 1 };
    this.engine.teleport(p.id, to.x, to.y);
    // a new arrival stepping out for the first time, not an older character visiting
    if (inside && !d.counters.get('court_visit')) this.bg(p, this.firstSteps?.mark(d.characterId, 'left'));
    this.say(p, inside ? 'The gate swings shut behind you. Hollowmere lies to the north.' : "The gate grinds open and you step into Wayfarer's Reach. Tap it again to leave.", 'good');
  }

  /* ----- What finished quests open (game-data unlocks.ts). ----- */

  /** Why this thing is shut to them, or null if their deed has opened it. */
  private shut(d: PlayerData, u: Unlock) {
    return d.deeds.get(u.deed)?.done ? null : `${u.label} is not yours to use. Finish ${this.game.deedMap.get(u.deed)!.name} first.`;
  }

  /** Something they have walked up to: the courtyard gate, or a workplace a quest opens. */
  private useTile(p: PlayerState, d: PlayerData, tile: number) {
    const o = this.objectAt(tile);
    if (o?.t === 'gate') return this.useGate(p, d);
    if (o?.t === 'well') return this.drinkAtWell(p, d);
    const u = o?.t === 'works' ? unlockMap.get(o.k!) : undefined;
    if (!u || u.kind === 'belt') return; // a belt tool stands nowhere
    const why = this.shut(d, u);
    if (why) return this.say(p, why, 'bad');
    if (u.kind === 'station') return this.say(p, 'Choose what to make.');
    if (u.kind === 'bank') { d.bankTile = tile; return this.openBank(p, d); }
    if (u.kind === 'passage') return this.usePassage(p, d, u);
    return this.bg(p, this.queue(p, d, () => this.claim(p, d, u)));
  }

  private usePassage(p: PlayerState, d: PlayerData, u: Unlock & { kind: 'passage' }) {
    if (this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS) return this.say(p, "You can't slip away while someone is attacking you.", 'bad');
    if (this.trades.has(p.id)) return this.say(p, 'Finish your trade first.', 'bad');
    const to = this.worksAt(u.to);
    const beside = to && DIRS.map(([dx, dy]) => ({ x: to.x + dx, y: to.y + dy })).find((t) => this.world.passable(t.x, t.y));
    if (!beside) return this.say(p, 'The way is blocked.', 'bad');
    this.combat.stop(p.id);
    this.onMove(p.id);
    this.engine.teleport(p.id, beside.x, beside.y);
    this.say(p, u.arrive, 'good');
  }

  private works: Map<string, { x: number; y: number }> | null = null;
  /** Where each workplace stands, read from the world once. */
  private worksAt(key: string) {
    if (!this.works) {
      this.works = new Map();
      this.world.data.obj.forEach((o, i) => { if (o?.t === 'works') this.works!.set(o.k!, { x: i % this.world.W, y: Math.floor(i / this.world.W) }); });
    }
    return this.works.get(key);
  }

  /** Once a day (UTC). The goods and the day are written together. */
  private async claim(p: PlayerState, d: PlayerData, u: Unlock & { kind: 'claim' }) {
    const stat = `claim_${u.key}`;
    const today = Math.floor(Date.now() / 86_400_000);
    if ((d.counters.get(stat) ?? 0) >= today) return this.say(p, 'You have had today\'s share. Come back after midnight.', 'bad');
    let day = today;
    const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, u.item, u.qty), 'deed', async (tx) => {
      day = await this.progress.addCounter(d.characterId, stat, today - (d.counters.get(stat) ?? 0), tx);
    });
    d.inv = state;
    d.counters.set(stat, day);
    this.sendItems(p, d);
    this.say(p, `You take ${u.qty} × ${this.game.itemMap.get(u.item)?.name.toLowerCase()}.`, 'good');
  }

  private sendQuests(p: PlayerState, d: PlayerData) {
    const q = this.game.questMap.get(d.story.quest);
    let story: Extract<ServerPacket, { t: 'quests' }>['story'] = null;
    const arriving = this.arrival(d);
    if (arriving) story = this.courtStory(d, arriving);
    else if (q) {
      const past = q.steps.slice(0, d.story.step).map((s) => s.text);
      const step = q.steps[d.story.step];
      if (d.story.done || !step) story = { name: q.name, chapter: 'Epilogue', text: 'More names are fading: Journal, then Quests.', c: 1, n: 1, done: true, talk: null, lines: [], past };
      else {
        const c = step.check;
        const prog = c.kind === 'stat' ? Math.min(c.gte, Math.max(0, (d.counters.get(c.stat) ?? 0) - d.story.base)) : c.kind === 'have' ? Math.min(c.qty, this.countHeld(d, c.item)) : 0;
        let chapter = '';
        for (let i = 0; i <= d.story.step; i++) if (q.steps[i]?.chapter) chapter = q.steps[i]!.chapter!;
        story = { name: q.name, chapter, text: step.text, c: prog, n: c.kind === 'stat' ? c.gte : c.kind === 'have' ? c.qty : 1, done: false, talk: c.kind === 'talk' || c.kind === 'deliver' ? c.npc : null, lines: step.lines, ...(c.kind === 'deliver' ? { need: c.items.map((i) => ({ item: i.item, qty: i.qty })) } : {}), past };
      }
    }
    p.send({ t: 'quests', story, tasks: d.tasks.map((t) => ({ text: t.text, c: Math.min(t.n, Math.max(0, (d.counters.get(t.stat) ?? 0) - t.base)), n: t.n, coins: t.coins, xp: t.xp, skill: t.skill, favour: t.renown })), tasksDone: d.counters.get('tasks_done') ?? 0, favour: this.favour(d) });
    this.sendDeeds(p, d);
  }

  private async payReward(p: PlayerState, d: PlayerData, r: { coins: number; xp: number; skill?: string; favour: number; items: [string, number][] } | undefined, what: string, progress?: (tx: Tx) => Promise<unknown>, announce?: () => void) {
    // A task is work like any other, scaled by level; a story step's lesson is paid once, like a quest.
    let gained = 0, carry: [string, number] | null = null;
    if (r && r.xp > 0 && r.skill) {
      if (what === 'Task reward') {
        const key = `${d.characterId}:${r.skill}`, due = (this.xpOwed.get(key) ?? 0) + r.xp * xpRate(r.skill, this.level(d, r.skill));
        gained = Math.floor(due + 1e-9);
        carry = [key, due - gained];
      } else gained = Math.round(r.xp * BALANCE.questXpRate);
    }
    const xp: [string, number][] = gained > 0 ? [[r!.skill!, gained]] : [];
    const paid = await this.settle(p, d, { coins: r?.coins ?? 0, items: r?.items ?? [], xp, favour: r?.favour ?? 0, reason: 'quest' }, progress);
    if (carry) this.xpOwed.set(...carry);
    announce?.();
    if (!r) return;
    await this.announceXp(p, d, paid);
    const bits = [r.coins ? `${r.coins} coins` : '', gained ? `${gained} ${r.skill} xp` : '', r.favour ? `${r.favour} Favour` : '', ...r.items.map(([i, qty]) => `${qty} × ${this.game.itemMap.get(i)?.name.toLowerCase()}`)].filter(Boolean);
    if (bits.length) this.say(p, `${what}: +${bits.join(', +')}.`, 'level');
  }
  /**
   * The one way a reward is paid. The progress that earned it, anything handed over, the goods, the xp
   * and the Favour are one transaction, so a crash leaves all of it done or none of it. Goods that do
   * not fit in the pack go on the ground, which is kept through a restart.
   * Writes to the item service directly: callers are often already inside the per-player queue.
   */
  private async settle(p: PlayerState, d: PlayerData, r: { coins: number; items: [string, number][]; xp: [string, number][]; favour: number; reason: string; handOver?: (c: L.Containers) => void }, progress?: (tx: Tx) => Promise<unknown>) {
    let totals: { skill: string; gained: number; total: number; before: number }[] = [];
    let favour: number | null = null;
    const rest = async (tx: Tx) => {
      totals = [];
      await progress?.(tx);
      if (r.favour) favour = await this.progress.addCounter(d.characterId, 'renown', r.favour, tx);
      for (const [skill, full] of r.xp) {
        const gained = this.xpRoom(d, skill, full);
        if (gained) totals.push({ skill, gained, total: await this.items.addXp(d.characterId, skill, gained, tx), before: this.level(d, skill) });
      }
    };
    const goods = (c: L.Containers) => {
      if (r.coins > 0) L.addToInventory(this.game, c, 'coins', r.coins);
      for (const [item, qty] of r.items) L.addToInventory(this.game, c, item, qty);
    };
    let fits = true;
    const run = (give: boolean) => this.items.mutate(d.characterId, (c) => { r.handOver?.(c); if (give) goods(c); }, r.reason, rest);
    let out;
    try {
      out = await run(true);
    } catch (err) {
      if (!(err instanceof L.ItemError)) throw err;
      fits = false;
      out = await run(false);
    }
    d.inv = out.state;
    if (r.handOver || r.coins > 0 || r.items.length) this.sendItems(p, d);
    if (!fits) {
      if (r.coins > 0) this.spawnGround('coins', r.coins, p.x, p.y, p.id, p.id);
      for (const [item, qty] of r.items) this.spawnGround(item, qty, p.x, p.y, p.id, p.id);
    }
    if (favour !== null) d.counters.set('renown', Math.max(0, favour));
    for (const t of totals) d.xp[t.skill] = t.total;
    return totals;
  }
  /** Tells a player about xp that is already saved, and anything it has opened up. */
  private async announceXp(p: PlayerState, d: PlayerData, totals: { skill: string; gained: number; total: number; before: number }[]) {
    for (const t of totals) {
      p.send({ t: 'xp', skill: t.skill, gained: t.gained, total: t.total });
      this.levelled(p, d, t.skill, t.before);
    }
    if (totals.length) await this.evaluate(p, d);
  }
  private levelled(p: PlayerState, d: PlayerData, skill: string, before: number) {
    const after = this.level(d, skill);
    if (after <= before) return;
    this.say(p, `Your ${skill} level is now ${after}.`, 'level');
    this.tales?.levelled(d, skill, before, after);
    if (['attack', 'strength', 'defence', 'hitpoints'].includes(skill)) this.refreshClevel(p, d);
  }

  private async completeStep(p: PlayerState, d: PlayerData) {
    const q = this.game.questMap.get(d.story.quest);
    if (!q || d.story.done) return;
    const step = q.steps[d.story.step];
    if (!step) return;
    const next = d.story.step + 1;
    const done = next >= q.steps.length;
    const nstep = q.steps[next];
    const before = d.story;
    const after = { quest: d.story.quest, step: next, base: nstep?.check.kind === 'stat' ? (d.counters.get(nstep.check.stat) ?? 0) : 0, done };
    d.story = after;
    try {
      const paid = next <= (d.counters.get(PAID_STORY) ?? 0);
      await this.payReward(p, d, paid ? undefined : step.reward, 'Quest reward', (tx) => this.quests.saveStory(d.characterId, after, tx), () => {
        this.say(p, done ? `Quest complete: ${q.name}!` : `Objective complete: ${step.text}`, 'level');
        if (!done && nstep) this.say(p, `New objective: ${nstep.text}`, 'level');
      });
    } catch (err) {
      d.story = before;
      throw err;
    }
    this.sendQuests(p, d);
  }

  private async evalStory(p: PlayerState, d: PlayerData) {
    const q = this.game.questMap.get(d.story.quest);
    if (!q || d.story.done || this.arrival(d)) return;
    const step = q.steps[d.story.step];
    if (!step) return;
    const c = step.check;
    if (c.kind === 'stat' && (d.counters.get(c.stat) ?? 0) - d.story.base >= c.gte) return this.completeStep(p, d);
    if (c.kind === 'have' && this.countHeld(d, c.item) >= c.qty) return this.completeStep(p, d);
  }

  private canTask(d: PlayerData, stat: string): boolean {
    const has = (skill: string, level: number) => this.reach(d, skill) >= level;
    if (stat.startsWith('kill_')) {
      const npc = this.game.npcs.find((n) => `kill_${n.key}` === stat);
      return !npc || npc.combatLevel <= this.combat.combatLevel(d.xp) * 2;
    }
    const node = this.game.nodes.find((n) => `gather_${n.key}` === stat);
    if (node) return has(node.skill, node.level);
    const recipe = this.game.recipes.find((r) => r.key === stat);
    // Including whatever has to be gathered to make it.
    return !recipe || (has(recipe.skill, recipe.level) && recipe.inputs.every((i) => this.game.nodes.filter((n) => n.product === i.item).every((n) => has(n.skill, n.level))));
  }

  private rollTask(d: PlayerData, slot: number): TaskRow {
    const avoid = new Set(d.tasks.filter((t) => t.slot !== slot).map((t) => t.stat));
    // Only work this character can do today: a swap costs Favour, so an impossible task would sit for good.
    const pool = this.game.taskTemplates.filter((t) => !avoid.has(t.stat) && this.canTask(d, t.stat));
    const tpl = pool[Math.floor(this.rand() * pool.length)] ?? this.game.taskTemplates[0]!;
    const n = tpl.min + Math.floor(this.rand() * (tpl.max - tpl.min + 1));
    return { slot, stat: tpl.stat, n, base: d.counters.get(tpl.stat) ?? 0, text: tpl.text.replace('{n}', String(n)), coins: tpl.coinsPer * n, xp: tpl.xpPer * n, skill: tpl.skill, renown: tpl.favour };
  }

  private async evalTasks(p: PlayerState, d: PlayerData) {
    for (const t of [...d.tasks]) {
      if ((d.counters.get(t.stat) ?? 0) - t.base < t.n) continue;
      const fresh = this.rollTask(d, t.slot);
      const before = d.tasks;
      d.tasks = d.tasks.map((x) => (x.slot === t.slot ? fresh : x));
      let done = 0;
      try {
        await this.payReward(p, d, { coins: t.coins, xp: t.xp, skill: t.skill, favour: t.renown, items: [] }, 'Task reward', async (tx) => {
          await this.quests.saveTask(d.characterId, fresh, tx);
          done = await this.progress.addCounter(d.characterId, 'tasks_done', 1, tx);
        }, () => { d.counters.set('tasks_done', done); this.say(p, `Task complete: ${t.text}!`, 'level'); });
      } catch (err) {
        d.tasks = before;
        throw err;
      }
      this.sendQuests(p, d);
    }
  }

  private talkTo(p: PlayerState, d: PlayerData, npc: string, home?: string) {
    if (this.minigames.talk(p, d, npc, home)) return;
    if (this.arrival(d)) {
      if (npc === COURT_GUIDE.npc && this.npcBeside(p, npc, COURT_GUIDE.home)) this.bg(p, this.queue(p, d, () => this.courtTalk(p, d)));
      return;
    }
    // An older character in the middle of the courtyard deed can ask Wren what comes next.
    if (npc === COURT_GUIDE.npc && home === COURT_GUIDE.home) {
      const row = this.onCourtDeed(d);
      if (this.npcBeside(p, npc, COURT_GUIDE.home)) this.say(p, `Wren: ${row ? COURT_HINTS[row.step] || 'Ready when you are.' : 'You know your way round my yard.'}`);
      return;
    }
    const q = this.game.questMap.get(d.story.quest);
    if (!q || d.story.done) return;
    const step = q.steps[d.story.step];
    if (!step || (step.check.kind !== 'talk' && step.check.kind !== 'deliver')) return;
    const c = step.check;
    if (c.npc !== npc) return;
    if (c.home && home && c.home !== home) return;
    // The one spoken to must be close by: look only at the tiles around the player.
    let near = false;
    for (let y = p.y - 4; y <= p.y + 4 && !near; y++) for (let x = p.x - 4; x <= p.x + 4; x++) {
      const o = this.world.object(x, y);
      if (o?.t === 'npc' && o.k === npc) { near = true; break; }
    }
    if (!near) return;
    if (c.kind === 'deliver') {
      for (const i of c.items) if (L.countOf(d.inv, i.item) < i.qty) return this.say(p, `You need ${i.qty} × ${this.game.itemMap.get(i.item)?.name.toLowerCase()}.`, 'bad');
      const at = d.story.step;
      return this.bg(p, this.mutate(p, d, (cc) => {
        // Asked twice before the first was done: the goods are taken once.
        if (d.story.step !== at) return false;
        for (const i of c.items) L.removeFromInventory(cc, i.item, i.qty);
        return true;
      }, (taken) => taken && this.bg(p, this.completeStep(p, d).catch(async (err) => {
        // The step was not recorded, so the delivery did not happen: hand the goods back.
        if (d.story.step === at) await this.giveBack(p, d, c.items.map((i) => ({ item: i.item, qty: i.qty })), 'delivery_failed');
        throw err;
      }))));
    }
    this.bg(p, this.completeStep(p, d));
  }

  /* ----- Favour and Renown. ----- */

  /**
   * Favour: the points from tasks, discoveries, achievements and the story. It was called Renown before
   * deeds existed, and its counter keeps that key so that nobody's total moves.
   */
  private favour(d: PlayerData) {
    return d.counters.get('renown') ?? 0;
  }
  private async addFavour(d: PlayerData, n: number) {
    d.counters.set('renown', Math.max(0, await this.progress.addCounter(d.characterId, 'renown', n)));
  }
  /** Renown comes from finished deeds, so it is added up from them and never stored, plus whatever staff have added or taken. */
  renownOf(d: PlayerData) {
    return totalRenown(this.game, d.deeds.values(), d.counters);
  }
  /** Renown the player's own quests brought: what staff tick or add does not count, so it can never pay out items. */
  earnedRenown(d: PlayerData) {
    return questRenown(this.game, [...d.deeds.values()].filter((r) => !d.counters.get(staffMark(r.deed))));
  }

  async renownOfCharacter(characterId: number) {
    for (const d of this.data.values()) if (d.characterId === characterId) return this.renownOf(d);
    const [rows, counters] = await Promise.all([this.deedStore.load(characterId), this.progress.loadCounters(characterId)]);
    return totalRenown(this.game, rows, counters);
  }

  /* ----- Staff: quests and Renown. The rules are in docs/RENOWN.md. ----- */

  /** One character's quests and Renown, as staff see them. */
  async staffProgressView(accountId: number, characterId: number) {
    return this.staffProgress(accountId, characterId, async (s) => {
      const q = this.game.questMap.get(s.story.quest);
      return {
        renown: totalRenown(this.game, s.deeds.values(), s.counters),
        fromQuests: questRenown(this.game, [...s.deeds.values()]),
        story: q ? { id: STORY_ID, name: q.name, done: s.story.done, step: s.story.step, of: q.steps.length } : null,
        deeds: this.game.deeds.map((def) => {
          const r = s.deeds.get(def.id);
          return { id: def.id, name: def.name, tier: def.tier, renown: RENOWN_BY_TIER[def.tier], done: !!r?.done, started: !!r, step: r?.step ?? 0, of: def.steps.length, byStaff: !!s.counters.get(staffMark(def.id)) };
        }),
      };
    });
  }

  /**
   * Ticks a quest (a deed, or STORY_ID for the main story) complete or not. No XP, coins or items are paid either way.
   * Unticking a staff tick puts them back where they were; unticking a quest they finished themselves starts it
   * over, and it never pays its reward again.
   */
  async staffQuest(accountId: number, characterId: number, id: string, done: boolean, log: (tx: Tx, change: { quest: string; from: string; to: string }) => Promise<unknown>) {
    const def = this.game.deedMap.get(id);
    if (!def && id !== STORY_ID) throw new L.ItemError('no_quest', 'No such quest.');
    return this.staffProgress(accountId, characterId, async (s) => {
      const q = this.game.questMap.get(s.story.quest)!;
      const row = s.deeds.get(id);
      const isDone = def ? !!row?.done : s.story.done;
      const name = def?.name ?? q.name;
      if (isDone === done) throw new L.ItemError('unchanged', `${name} is already ${done ? 'complete' : 'not complete'}.`);
      const words = (complete: boolean, step: number | null) => (complete ? 'complete' : step === null ? 'not started' : `on step ${step + 1}`);
      const counts = new Map<string, number>();
      const mark = (key: string, value: number) => counts.set(key, value);
      let next: DeedRow | null = null, story: StoryState | null = null;
      let change: { quest: string; from: string; to: string };
      const stepBase = (check: { kind: string; stat?: string } | undefined) => (check?.kind === 'stat' ? (s.counters.get(check.stat!) ?? 0) : 0);
      if (def) {
        if (done) {
          // 1: had not taken it up. 2 and up: was on step (mark - 2).
          mark(staffMark(id), row ? row.step + 2 : 1);
          next = { deed: id, step: def.steps.length, base: 0, done: true };
        } else {
          const was = s.counters.get(staffMark(id)) ?? 0;
          if (!was) mark(paidMark(id), 1);
          mark(staffMark(id), 0);
          if (was >= 2) next = { deed: id, step: was - 2, base: stepBase(def.steps[was - 2]?.check), done: false };
        }
        change = { quest: name, from: words(!!row?.done, row ? row.step : null), to: words(!!next?.done, next ? next.step : null) };
      } else {
        const was = s.counters.get(STAFF_STORY) ?? 0;
        if (done) {
          mark(STAFF_STORY, s.story.step + 1);
          story = { quest: q.key, step: q.steps.length, base: 0, done: true };
        } else {
          if (!was) mark(PAID_STORY, q.steps.length);
          mark(STAFF_STORY, 0);
          const step = was ? was - 1 : 0;
          story = { quest: q.key, step, base: stepBase(q.steps[step]?.check), done: false };
        }
        change = { quest: name, from: words(s.story.done, s.story.step), to: words(story.done, story.step) };
      }
      // Wren's yard: a new arrival ticked through it is moved on to the village story, as if they had walked out.
      if (id === COURT_DEED && done && !s.counters.get('court_visit')) {
        const chapter = q.steps.findIndex((x) => x.chapter?.startsWith('Chapter 1'));
        if (chapter > s.story.step) story = { quest: q.key, step: chapter, base: 0, done: false };
      }
      const set = new Map<string, number>();
      await this.items.mutate(characterId, () => {}, 'staff_quest', async (tx) => {
        for (const [key, value] of counts) set.set(key, await this.progress.addCounter(characterId, key, value - (s.counters.get(key) ?? 0), tx));
        if (def) await (next ? this.deedStore.save(characterId, next, tx) : this.deedStore.remove(characterId, id, tx));
        if (story) await this.quests.saveStory(characterId, story, tx);
        await log(tx, change);
      });
      for (const [key, value] of set) s.counters.set(key, value);
      if (def) { if (next) s.deeds.set(id, next); else s.deeds.delete(id); }
      if (story) Object.assign(s.story, story);
      return change;
    }, `Staff have changed your quests.`);
  }

  /** Adds Renown, or takes it away with a negative number. It never goes below nothing. */
  async staffRenown(accountId: number, characterId: number, change: number, log: (tx: Tx, change: { from: number; to: number }) => Promise<unknown>) {
    return this.staffProgress(accountId, characterId, async (s) => {
      const from = totalRenown(this.game, s.deeds.values(), s.counters);
      const to = Math.max(0, Math.min(STAFF_RENOWN_MAX, from + change));
      if (to === from) throw new L.ItemError('unchanged', from ? `Renown cannot go above ${STAFF_RENOWN_MAX}.` : 'They have no Renown to take.');
      const net = to - questRenown(this.game, [...s.deeds.values()]);
      const set = new Map<string, number>();
      await this.items.mutate(characterId, () => {}, 'staff_renown', async (tx) => {
        for (const [key, value] of [[RENOWN_PLUS, Math.max(0, net)], [RENOWN_MINUS, Math.max(0, -net)]] as const) {
          set.set(key, await this.progress.addCounter(characterId, key, value - (s.counters.get(key) ?? 0), tx));
        }
        await log(tx, { from, to });
      });
      for (const [key, value] of set) s.counters.set(key, value);
      return { from, to };
    }, `Staff have changed your Renown.`);
  }

  /**
   * Runs staff work on a character's quests and counters. For someone in the world it takes its turn with their own
   * progress and works on what the server holds for them, so neither can undo the other; otherwise on what is saved.
   */
  private async staffProgress<T>(accountId: number, characterId: number, work: (s: { deeds: Map<string, DeedRow>; counters: Map<string, number>; story: StoryState }) => Promise<T>, said?: string): Promise<T> {
    const saved = async () => {
      const [rows, counters, story] = await Promise.all([this.deedStore.load(characterId), this.progress.loadCounters(characterId), this.quests.loadStory(characterId)]);
      return { deeds: new Map(rows.map((r) => [r.deed, r])), counters, story: story ?? { quest: 'hollowmere_story', step: 0, base: 0, done: false } };
    };
    const p = this.engine.players.get(accountId), d = this.data.get(accountId);
    if (p && d && d.characterId === characterId) {
      let out: T | undefined, no: L.ItemError | undefined;
      await this.queue(p, d, async () => {
        try { out = await work(d); } catch (err) {
          if (!(err instanceof L.ItemError)) throw err;
          no = err; // for the staff member to read, not the player
          return;
        }
        if (said) await this.showProgress(p, d, said);
      });
      if (no) throw no;
      return out as T;
    }
    const out = await work(await saved());
    // they came in while it was being written: read it again for them
    const late = this.engine.players.get(accountId), held = this.data.get(accountId);
    if (said && late && held) await this.queue(late, held, async () => {
      const now = await saved();
      held.deeds = now.deeds;
      held.story = now.story;
      for (const [key, value] of now.counters) held.counters.set(key, value);
      await this.showProgress(late, held, said);
    });
    return out;
  }

  /** After staff change quests or Renown: the journal, unlocks and doors are brought up to date. Nothing is paid. */
  private async showProgress(p: PlayerState, d: PlayerData, said: string) {
    // an unticked quest can shut a door they are standing behind
    if (this.arrival(d) && !inCourtyard(this.court, p.x, p.y)) this.engine.teleport(p.id, this.court.spawn.x, this.court.spawn.y);
    this.finale?.expel(p, d);
    this.sendQuests(p, d);
    await this.checkStanding(p, d);
    this.sendStanding(p, d);
    this.sendPerks(p, d);
    this.say(p, said, 'good');
  }

  private perkHost(p: PlayerState, d: PlayerData): Perks.PerkHost {
    const { W } = this.world;
    return {
      game: this.game, data: d, renown: this.renownOf(d), width: W,
      say: (text, kind) => this.say(p, text, kind),
      level: (skill) => this.level(d, skill),
      count: async (key, n) => void d.counters.set(key, await this.progress.addCounter(d.characterId, key, n)),
      grantXp: (skill, xp) => this.grantXp(p, d, skill, xp),
      settlementAt: (x, y) => this.world.settlementAt(x, y)?.name ?? null,
      passable: (x, y) => this.world.passable(x, y),
      nearShrine: (x, y, reach) => {
        for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) if (this.world.object(x + i, y + j)?.t === 'elderspire') return true;
        return false;
      },
    };
  }
  private sendPerks(p: PlayerState, d: PlayerData) {
    const at = Perks.homeOf({ data: d, renown: this.renownOf(d), width: this.world.W, passable: (x, y) => this.world.passable(x, y) });
    p.send(Perks.perksPacket(this.game, d, this.renownOf(d), at ? this.world.settlementAt(at.x, at.y)?.name ?? null : null));
  }

  /* ----- New accounts. Until one has shown a little progress it cannot pass raw goods to anyone or work rich ground. ----- */

  private totalLevel(d: PlayerData) {
    return this.game.skills.reduce((n, s) => n + this.level(d, s.id), 0);
  }
  private sendStanding(p: PlayerState, d: PlayerData) {
    p.send({ t: 'standing', trusted: d.trusted, renown: this.renownOf(d), total: this.totalLevel(d) });
  }
  /** Lifts the limits, once and for good, when the milestone is reached. */
  private async checkStanding(p: PlayerState, d: PlayerData) {
    if (d.charter && !d.charter.free) await this.writs?.renownShards(p, d);
    if (d.trusted || this.renownOf(d) < this.rule.renown || this.totalLevel(d) < this.rule.totalLevel) return;
    d.trusted = true;
    await this.standing.grant(p.id);
    this.sendStanding(p, d);
    this.sendPerks(p, d);
    this.say(p, 'You have made your name. The wardens will let you work the rich ground, the Exchange takes your raw goods, and you may trade them freely.', 'level');
  }
  standingNeeded(d: PlayerData) {
    const renown = `${this.rule.renown} Renown (you have ${this.renownOf(d)})`;
    return this.rule.totalLevel ? `${renown} and total level ${this.rule.totalLevel} (you have ${this.totalLevel(d)})` : renown;
  }
  /** Says why, and answers true, when this is raw goods in the hands of a new account. */
  private rawHeldBack(p: PlayerState, d: PlayerData, item: string, what: string) {
    if (d.trusted || !this.raw.has(item)) return false;
    this.say(p, `New arrivals cannot ${what} raw goods yet. You need ${this.standingNeeded(d)}. The general store still buys them.`, 'bad');
    return true;
  }
  /** Too many of one thing in a minute. */
  tooFast(p: PlayerState, d: PlayerData, what: 'listings' | 'deals' | 'requests') {
    const max = what === 'listings' ? ECONOMY_LIMITS.listingsPerMinute : what === 'deals' ? ECONOMY_LIMITS.dealsPerMinute : ECONOMY_LIMITS.tradeRequestsPerMinute;
    if (this.pace(`${what}:${d.characterId}`, max)) return false;
    this.say(p, 'Slow down. Try that again in a moment.', 'bad');
    return true;
  }

  /* ----- Border sentries. Anyone without a trade pass is turned back from Mossbank, Stonereach and the Deepwild,
     unless something of theirs leads there. Only the way in is held: whoever is inside moves and leaves freely. ----- */

  private sentryRules: ReturnType<typeof makeSentry> | null = null;
  private sentryWarned = new Map<number, number>();
  private get sentry() {
    return (this.sentryRules ??= makeSentry(this.game, this.world, () => this.combat.spawns()));
  }
  /** Whether a quest, the story, a task or a contract of theirs takes this player into that place. */
  private hasBusiness(p: PlayerState, d: PlayerData, zone: WardName) {
    const s = this.sentry;
    const standing = { level: (skill: string) => this.level(d, skill), combat: this.combat.combatLevel(d.xp), renown: this.renownOf(d), done: (q: string) => !!d.deeds.get(q)?.done };
    for (const q of this.game.deeds) {
      const row = d.deeds.get(q.id);
      if (row?.done) continue;
      if (row) { if (s.deedZones(q).has(zone)) return true; }
      // not taken yet: they may go to whoever offers it, once they are ready for it
      else if (s.homeZone(q.giver.home) === zone && this.deedOpen(d, q.id) && deedNeeds(q, standing).every((n) => n.met)) return true;
    }
    const step = d.story.done ? undefined : this.game.questMap.get(d.story.quest)?.steps[d.story.step];
    if (step && s.stepZones(step.check).includes(zone)) return true;
    if (d.tasks.some((t) => s.statZones(t.stat).includes(zone))) return true;
    const c = this.wardenry?.contractOf(p.id);
    return !!c && (s.creatureZones(c.key).includes(zone) || s.homeZone(masterOf(c.master)?.home) === zone);
  }
  /** Turns them back, saying why, if this square is past a sentry they may not pass. */
  private sentryStops(p: PlayerState, d: PlayerData, x: number, y: number) {
    const zone = wardName(this.world.data, x, y);
    if (!zone || d.trusted || zone === wardName(this.world.data, p.x, p.y) || this.hasBusiness(p, d, zone)) return false;
    if (this.engine.tick - (this.sentryWarned.get(p.id) ?? -1000) >= 8) {
      this.sentryWarned.set(p.id, this.engine.tick);
      const place = zone === 'Deepwild' ? 'the Deepwild' : zone;
      this.say(p, `A sentry halts you at the border of ${place}. Pass with a quest that leads there, or earn ${this.standingNeeded(d)}.`, 'bad');
    }
    return true;
  }
  halts(p: PlayerState, x: number, y: number) {
    const d = this.data.get(p.id);
    if (!d || !this.sentryStops(p, d, x, y)) return false;
    // somebody to see, where the message is new
    if (this.sentryWarned.get(p.id) === this.engine.tick) p.send({ t: 'sentry', x, y });
    // or whatever they were doing would walk them back into the sentry every tick
    d.action = null;
    this.combat.stop(p.id);
    return true;
  }

  /* ----- Deeds: the server decides when one starts, moves on and pays. All of it runs on the player's queue. ----- */

  /** Whether a sentry would let them into wherever (x, y) is: asked without saying anything. */
  mayGoTo(p: PlayerState, d: PlayerData, x: number, y: number) {
    const zone = wardName(this.world.data, x, y);
    return !zone || d.trusted || zone === wardName(this.world.data, p.x, p.y) || this.hasBusiness(p, d, zone);
  }
  /** Another player has set upon them too lately to slip away. */
  busyFighting(p: PlayerState, d: PlayerData) {
    return this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS || this.trades.has(p.id);
  }
  /** One change to a player's things, in turn with their other work, for the living world's orders and fares. */
  trade_(p: PlayerState, d: PlayerData, change: (c: L.Containers) => void, done: () => void, failed?: () => unknown) {
    return this.mutate(p, d, (c) => { change(c); return true; }, done).then((r) => { if (r === undefined) failed?.(); });
  }

  private sendDeeds(p: PlayerState, d: PlayerData) {
    const list: Extract<ServerPacket, { t: 'deeds' }>['list'] = [];
    for (const r of d.deeds.values()) {
      const def = this.game.deedMap.get(r.deed);
      if (!def) continue;
      const c = r.done ? undefined : def.steps[r.step]?.check;
      list.push({ id: r.deed, step: r.step, c: c?.kind === 'stat' ? Math.min(c.gte, Math.max(0, (d.counters.get(c.stat) ?? 0) - r.base)) : 0, done: r.done });
    }
    const asked = new Set(this.game.deeds.flatMap((q) => q.items.map((i) => ('item' in i ? i.item : i.tool))));
    const bank = new Map<string, number>();
    for (const s of d.inv.bank) if (s && (asked.has(s.item) || asked.has(this.game.itemMap.get(s.item)?.tool?.kind ?? ''))) bank.set(s.item, (bank.get(s.item) ?? 0) + s.qty);
    p.send({ t: 'deeds', renown: this.renownOf(d), bank: [...bank], list, ...(this.islandShut(d) ? { shut: true } : {}) });
  }

  /** An errand handed in: the goods go, the pay comes and it is marked done, all in one transaction. */
  async errandReward(p: PlayerState, d: PlayerData, e: { item: string; n: number; coins: number; xp: number; skill: string }, mark: Record<string, number>) {
    const set = new Map<string, number>();
    const paid = await this.settle(p, d, { coins: e.coins, items: [], xp: [[e.skill, e.xp]], favour: 1, reason: 'quest', handOver: (c) => L.removeFromInventory(c, e.item, e.n) }, async (tx) => {
      for (const [key, value] of Object.entries(mark)) set.set(key, await this.progress.addCounter(d.characterId, key, value - (d.counters.get(key) ?? 0), tx));
    });
    for (const [key, value] of set) d.counters.set(key, value);
    await this.announceXp(p, d, paid);
    this.say(p, `Day work done: +${e.coins} coins, +${e.xp} ${e.skill} xp, +1 Favour.`, 'level');
    this.sendQuests(p, d);
  }

  npcBeside(p: PlayerState, npc: string, home: string) {
    for (let y = p.y - 4; y <= p.y + 4; y++) for (let x = p.x - 4; x <= p.x + 4; x++) {
      const o = this.world.object(x, y);
      if (o?.t === 'npc' && o.k === npc && o.home === home) return true;
    }
    return false;
  }

  private async deedTalk(p: PlayerState, d: PlayerData, id: string) {
    const def = this.game.deedMap.get(id);
    if (!def) return;
    const row = d.deeds.get(id);
    if (!this.deedOpen(d, id)) return this.npcBeside(p, def.giver.npc, def.giver.home) ? this.say(p, `${def.name} is a Charter deed.`, 'bad') : undefined;
    if (!row) {
      if (!this.npcBeside(p, def.giver.npc, def.giver.home)) return;
      const standing = { level: (skill: string) => this.level(d, skill), combat: this.combat.combatLevel(d.xp), renown: this.renownOf(d), done: (q: string) => !!d.deeds.get(q)?.done };
      if (deedNeeds(def, standing).some((n) => !n.met)) return this.say(p, `You are not ready for ${def.name}. Your journal lists what it needs.`, 'bad');
      // Taken up by choice, so it must not lock them in. Marked before the row exists.
      if (id === COURT_DEED) {
        d.counters.set('court_visit', await this.progress.addCounter(d.characterId, 'court_visit', 1));
        await this.lendTools(p, d);
      }
      const fresh: DeedRow = { deed: id, step: 0, base: this.stepBase(d, def, 0), done: false };
      await this.deedStore.save(d.characterId, fresh);
      d.deeds.set(id, fresh);
      this.say(p, `Quest started: ${def.name}. ${def.steps[0]!.text}.`, 'level');
      return this.sendDeeds(p, d);
    }
    const c = row.done ? undefined : def.steps[row.step]?.check;
    if (!c || (c.kind !== 'talk' && c.kind !== 'deliver') || !this.npcBeside(p, c.npc, c.home!)) return;
    if (c.kind === 'deliver') {
      const bulk = this.bulk(c.items), count = bulk ? L.countStored : L.countOf;
      for (const i of c.items) if (count(d.inv, i.item) < i.qty) return this.say(p, `You need ${i.qty} × ${this.game.itemMap.get(i.item)?.name.toLowerCase()} in your pack${bulk ? ' or bank' : ''}.`, 'bad');
    }
    await this.advanceDeed(p, d, def, row);
  }

  private bulk(items: readonly { item: string; qty: number }[]) {
    return bulkHandOver(items, (k) => !!this.game.itemMap.get(k)?.stackable);
  }

  private stepBase(d: PlayerData, def: Deed, step: number) {
    const c = def.steps[step]?.check;
    return c?.kind === 'stat' ? (d.counters.get(c.stat) ?? 0) : 0;
  }

  /** Finishes the current step. Handed-over goods and the new step are saved in one transaction. */
  private async advanceDeed(p: PlayerState, d: PlayerData, def: Deed, row: DeedRow) {
    if (!this.deedOpen(d, def.id)) return;
    if (this.finale && !this.finale.canFinish(p, d, def, row.step)) return;
    const step = def.steps[row.step]!;
    const next = row.step + 1;
    const done = next >= def.steps.length;
    const after: DeedRow = { deed: row.deed, step: next, base: this.stepBase(d, def, next), done };
    let handOver: ((c: L.Containers) => void) | undefined;
    if (step.check.kind === 'deliver') {
      const goods = step.check.items, take = this.bulk(goods) ? L.removeFromStores : L.removeFromInventory;
      handOver = (cc) => { for (const i of goods) take(cc, i.item, i.qty); };
    }
    // a quest staff unticked after they finished it has had its reward already
    const reward = done && !d.counters.get(paidMark(def.id)) ? def.reward : { coins: 0, items: [], xp: [] };
    const lift = this.has(d, 'tale_teller') || (def.tier === 'errand' && this.has(d, 'starter_deed')) ? 1.05 : 1;
    if (done && def.tier === 'errand' && !this.has(d, 'tale_teller')) this.wearOut(p, d, 'starter_deed');
    const xp = await this.settle(p, d, { coins: reward.coins, items: reward.items, xp: reward.xp.map(([s, x]) => [s, Math.round(x * lift)] as [typeof s, number]), favour: 0, reason: 'deed', ...(handOver ? { handOver } : {}) }, (tx) => this.deedStore.save(d.characterId, after, tx));
    d.deeds.set(row.deed, after);
    if (def.id === COURT_DEED && !d.counters.get('court_visit')) await this.firstSteps?.mark(d.characterId, `court_${next}`);
    if (!done) {
      this.say(p, `${def.name}: ${def.steps[next]!.text}.`, 'level');
      return def.id === COURT_DEED ? this.sendQuests(p, d) : this.sendDeeds(p, d);
    }
    this.say(p, `Quest complete: ${def.name}! +${RENOWN_BY_TIER[def.tier]} Renown.`, 'level');
    this.tales?.finished(d, def);
    this.sendDeeds(p, d);
    const bits = [reward.coins ? `${reward.coins} coins` : '', ...reward.items.map(([i, qty]) => `${qty} × ${this.game.itemMap.get(i)?.name.toLowerCase()}`)].filter(Boolean);
    if (bits.length) this.say(p, `Quest reward: +${bits.join(', +')}.`, 'level');
    for (const t of xp) {
      this.say(p, `Quest reward: +${t.gained} ${t.skill} xp.`, 'level');
    }
    await this.announceXp(p, d, xp);
    await this.checkStanding(p, d);
    if (!d.trusted) this.sendStanding(p, d);
    this.sendPerks(p, d);
    // Only a new character's story moves on: an older one keeps their own place in it.
    if (def.id === COURT_DEED && !d.counters.get('court_visit')) await this.graduate(p, d);
    await this.finale?.finished(p, d, def);
  }

  private async evalDeeds(p: PlayerState, d: PlayerData) {
    for (const row of [...d.deeds.values()]) {
      const def = this.game.deedMap.get(row.deed);
      const c = row.done ? undefined : def?.steps[row.step]?.check;
      if (def && c?.kind === 'stat' && (d.counters.get(c.stat) ?? 0) - row.base >= c.gte) await this.advanceDeed(p, d, def, row);
      if (def && c?.kind === 'wear' && d.inv.equipment.some((s) => s?.item === c.item)) await this.advanceDeed(p, d, def, row);
    }
  }

  private swapTask(p: PlayerState, d: PlayerData, slot: number) {
    // On the player's chain, so two swaps in flight cannot both pass the Favour check
    // and deduct twice.
    return this.queue(p, d, async () => {
      if (!d.tasks.some((x) => x.slot === slot)) return;
      if (this.favour(d) < 1) return this.say(p, 'You need 1 Favour to swap a task.', 'bad');
      await this.addFavour(d, -1);
      const fresh = this.rollTask(d, slot);
      d.tasks = d.tasks.map((x) => (x.slot === slot ? fresh : x));
      await this.quests.saveTask(d.characterId, fresh);
      this.sendQuests(p, d);
    });
  }

  /* ----- Farming: patches are per-player. Planting takes a seed; the crop grows in real time. ----- */

  /** Crops planted where a patch used to be follow it: each goes to the nearest patch the player is not using. */
  private async rehomedCrops(characterId: number) {
    const rows = await this.farming.all(characterId);
    const { W, obj } = this.world.data;
    const lost = rows.filter((r) => obj[r.patch]?.t !== 'patch');
    if (!lost.length) return rows;
    const used = new Set(rows.map((r) => r.patch));
    const patches: number[] = [];
    obj.forEach((o, i) => { if (o?.t === 'patch') patches.push(i); });
    for (const r of lost) {
      const far = (i: number) => (i % W - r.patch % W) ** 2 + (Math.floor(i / W) - Math.floor(r.patch / W)) ** 2;
      let best = -1;
      for (const i of patches) if (!used.has(i) && (best < 0 || far(i) < far(best))) best = i;
      if (best < 0) continue;
      used.add(best);
      await this.farming.move(characterId, r.patch, best);
    }
    return this.farming.all(characterId);
  }

  private async sendPatches(p: PlayerState, d: PlayerData) {
    const rows = await this.rehomedCrops(d.characterId);
    p.send({ t: 'patches', list: rows.map((r) => [r.patch, r.crop, r.plantedAt, r.readyAt] as [number, string, number, number]) });
  }

  private async openPatch(p: PlayerState, d: PlayerData) {
    if (d.patchTile === null) return;
    const tile = d.patchTile;
    const rows = await this.farming.all(d.characterId);
    const row = rows.find((r) => r.patch === tile);
    if (!row) return void p.send({ t: 'patch', objectId: tile });
    const crop = this.game.cropMap.get(row.crop);
    if (!crop) return;
    if (Date.now() < row.readyAt) {
      const mins = Math.max(1, Math.ceil((row.readyAt - Date.now()) / 60_000));
      return this.say(p, `Your ${crop.name.toLowerCase()} is still growing. Ready in about ${mins} minute${mins === 1 ? '' : 's'}.`);
    }
    if (this.hasTool(d, 'sickle') < 0) return this.say(p, `You need ${TOOL_NAME.sickle} to reap it.`, 'bad');
    // Ready: claim the crop atomically — if two opens race, only one gets the row.
    const claimed = await this.farming.claim(d.characterId, tile);
    if (!claimed) return;
    let qty = crop.minYield + Math.floor(this.rand() * (crop.maxYield - crop.minYield + 1));
    const more = this.perk(d, 'yield') + (this.has(d, 'reap_more') ? 10 : 0);
    if (more && this.rand() < more / 100) qty++;
    const by = this.findFor(d, 'farming', crop.level);
    await this.queue(p, d, async () => {
      try {
        const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, crop.produce, qty), 'harvest');
        d.inv = state;
        this.sendItems(p, d);
      } catch {
        this.spawnGround(crop.produce, qty, p.x, p.y, p.id, p.id);
      }
      if (by) {
        try {
          const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, by, 1), 'harvest');
          d.inv = state;
          this.sendItems(p, d);
          this.say(p, `You also come away with ${this.game.itemMap.get(by)!.name.toLowerCase()}.`, 'good');
        } catch { /* no room: the by-product is left in the soil */ }
      }
      await this.earnXp(p, d, 'farming', crop.xp);
      this.say(p, `You harvest ${qty} × ${this.game.itemMap.get(crop.produce)?.name.toLowerCase()}.`, 'good');
    });
    await this.sendPatches(p, d);
  }

  private plantSeed(p: PlayerState, d: PlayerData, objectId: number, seedKey: string) {
    const crop = this.game.crops.find((c) => c.seed === seedKey);
    if (!crop) return this.say(p, "That isn't a seed.", 'bad');
    if (d.patchTile !== objectId || !this.adjacent(p, objectId, BANK_REACH)) return this.say(p, 'You need to be at the patch.', 'bad');
    if (this.reach(d, 'farming') < crop.level) return this.say(p, this.needs(d, 'farming', crop.level), 'bad');
    const slot = d.inv.inventory.findIndex((s) => s?.item === seedKey);
    if (slot < 0) return this.say(p, `You have no ${this.game.itemMap.get(seedKey)?.name.toLowerCase()}.`, 'bad');
    return this.bg(p, (async () => {
      const rows = await this.farming.all(d.characterId);
      if (rows.some((r) => r.patch === objectId)) return this.say(p, 'Something is already growing there.', 'bad');
      await this.mutate(p, d, (c) => L.takeQty(c, slot, 1), (taken) => {
        if (taken.item !== seedKey) {
          // The pack shifted under the planting (a swap landed first): give the taken
          // stack back and plant nothing, rather than eating the wrong item.
          this.bg(p, this.giveBack(p, d, [taken], 'plant_return'));
          return this.say(p, 'Your pack shifted — nothing was planted.', 'bad');
        }
        const now = Date.now();
        this.bg(p, (async () => {
          try {
            await this.farming.plant(d.characterId, objectId, crop.key, now, now + Math.round(crop.growMs * (this.has(d, 'quick_soil') ? 0.9 : 1)));
          } catch (err) {
            await this.giveBack(p, d, [taken], 'plant_return');
            throw err;
          }
          await this.queue(p, d, () => this.earnXp(p, d, 'farming', plantXp(crop.xp)));
          this.say(p, `You plant the ${crop.name.toLowerCase()} seed. It will be ready in about ${Math.round(crop.growMs / 60_000)} minutes.`, 'good');
          await this.sendPatches(p, d);
        })());
      });
    })());
  }

  /* ----- Staff chat commands (moderators and admins). Returns true when the text was a command. ----- */

  chatCommand(p: PlayerState, text: string): boolean {
    const d = this.data.get(p.id);
    if (!d) return false;
    const parts = text.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] ?? '').toLowerCase();
    if (cmd === 'report') {
      this.bg(p, this.report(p, parts.slice(1)));
      return true;
    }
    const admin = d.role === 'admin';
    if (!admin && d.role !== 'moderator') return false;
    const help = `Staff commands: /kick <name>, /announce <text>, ${admin ? `/scythe, /give <name> <item> [qty], /setlevel <name> <skill> <level>, ${this.payments ? '/writs <name>, ' : ''}` : ''}/report <name> <reason>.`;
    if (!admin && (cmd === 'scythe' || cmd === 'give' || cmd === 'setlevel' || cmd === 'writs')) { this.say(p, `Only an admin can do that. ${help}`, 'bad'); return true; }
    const byName = (name?: string) => [...this.engine.players.values()].find((o) => o.name.toLowerCase() === (name ?? '').toLowerCase());
    if (cmd === 'kick') {
      const t = byName(parts[1]);
      if (!t || t.id === p.id) { this.say(p, 'Kick who? They must be online.', 'bad'); return true; }
      if (rankOf(this.data.get(t.id)?.role) >= rankOf(d.role)) { this.say(p, 'You cannot kick someone of your own rank or higher.', 'bad'); return true; }
      this.say(t, 'You have been removed by a member of staff.', 'bad');
      this.engine.disconnect?.(t.id);
      this.record(p, 'staff.kick', t.id, { name: t.name });
      this.say(p, `Kicked ${t.name}.`, 'good');
      return true;
    }
    if (cmd === 'announce') {
      const msgText = parts.slice(1).join(' ');
      if (!msgText) { this.say(p, 'Announce what?', 'bad'); return true; }
      this.announce(msgText);
      this.record(p, 'staff.announce', undefined, { text: msgText });
      return true;
    }
    if (cmd === 'scythe') {
      const where = d.inv.equipment.some((s) => s?.item === REAPER_SCYTHE) ? 'in your hands' : d.inv.inventory.some((s) => s?.item === REAPER_SCYTHE) ? 'in your pack' : d.inv.bank.some((s) => s?.item === REAPER_SCYTHE) ? 'in your bank' : null;
      if (where) { this.say(p, `You already have the scythe: it is ${where}.`); return true; }
      this.bg(p, this.staffGive(p.id, REAPER_SCYTHE, 1)!.then(() => this.record(p, 'staff.give', p.id, { name: p.name, item: REAPER_SCYTHE, qty: 1 })).catch((err: unknown) => this.refused(p, err)));
      return true;
    }
    if (cmd === 'give') {
      const t = byName(parts[1]);
      const item = parts[2] ?? '';
      const qty = Math.max(1, Math.min(1_000_000, Math.floor(Number(parts[3] ?? 1)) || 1));
      if (!t || !this.data.has(t.id)) { this.say(p, 'Give to who? They must be online.', 'bad'); return true; }
      if (!this.game.itemMap.get(item)) { this.say(p, `No item called ${item}.`, 'bad'); return true; }
      if (writOf(item)) { this.say(p, 'Writs and shards cannot be given out by staff.', 'bad'); return true; }
      if (item === REAPER_SCYTHE && this.data.get(t.id)!.role !== 'admin') { this.say(p, 'Only an admin may carry the scythe.', 'bad'); return true; }
      this.bg(p, this.staffGive(t.id, item, qty)!.then(() => {
        this.record(p, 'staff.give', t.id, { name: t.name, item, qty });
        this.say(p, `Gave ${qty} × ${item} to ${t.name}.`, 'good');
      }).catch((err: unknown) => this.refused(p, err)));
      return true;
    }
    if (cmd === 'writs' && this.payments) {
      const t = byName(parts[1]);
      const td = t && this.data.get(t.id);
      if (!t || !td) { this.say(p, 'Lift whose Writ bar? They must be online.', 'bad'); return true; }
      this.bg(p, this.payments.lift(t.id).then(async () => {
        await this.charterChanged(t.id);
        this.record(p, 'staff.writs_lift', t.id, { name: t.name });
        this.say(p, `${t.name} may deal in Writs again.`, 'good');
      }));
      return true;
    }
    if (cmd === 'setlevel') {
      const t = byName(parts[1]);
      const skill = (parts[2] ?? '').toLowerCase();
      const lvl = Math.floor(Number(parts[3] ?? 0));
      if (!t || !this.data.has(t.id)) { this.say(p, 'Set a level for who? They must be online.', 'bad'); return true; }
      if (!this.game.skills.some((s) => s.id === skill)) { this.say(p, `No skill called ${skill}.`, 'bad'); return true; }
      if (!Number.isFinite(lvl) || lvl < 1 || lvl > 99) { this.say(p, 'Level must be between 1 and 99.', 'bad'); return true; }
      this.bg(p, this.staffSetLevel(t.id, skill, lvl)!.then((level) => {
        this.record(p, 'staff.setlevel', t.id, { name: t.name, skill, level });
        this.say(p, `Set ${t.name}'s ${skill} level to ${level}.`, 'good');
      }).catch((err: unknown) => this.refused(p, err)));
      return true;
    }
    this.say(p, help, 'bad');
    return true;
  }

  /* ----- What staff can do to someone who is playing, from a chat command or the admin page. ----- */

  private refused(p: PlayerState, err: unknown) {
    if (!(err instanceof L.ItemError)) throw err;
    this.say(p, err.message, 'bad');
  }

  /** A message from the game to everyone playing. Says how many heard it. */
  /** A line only owners who are playing see. False if none is. */
  tellOwners(text: string) {
    let heard = false;
    for (const o of this.engine.players.values()) if (this.data.get(o.id)?.role === 'admin') { this.say(o, text, 'bad'); heard = true; }
    return heard;
  }

  /** Freezing ends any trade they are in; either way they are told. */
  frozenChanged(accountId: number, frozen: boolean) {
    const p = this.engine.players.get(accountId);
    if (!p) return;
    if (frozen) this.cancelTrade(accountId);
    this.say(p, frozen ? 'Your account is frozen while staff look into it. You cannot trade or drop things for now.' : 'Your account is no longer frozen.', frozen ? 'bad' : 'good');
  }

  announce(text: string) {
    for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text });
    return this.engine.players.size;
  }

  /**
   * Changes what someone in the world is carrying, banking or wearing, in turn with their own item
   * work. Null if they are not in the world. `said` is told to them once it has happened.
   */
  staffItems(id: number, change: (c: L.Containers) => void, reason: string, said: string, within?: (tx: Tx) => Promise<unknown>): Promise<true> | null {
    const t = this.engine.players.get(id), td = this.data.get(id);
    if (!t || !td) return null;
    let no: L.ItemError | undefined;
    return this.queue(t, td, async () => {
      try {
        const { state } = await this.items.mutate(td.characterId, change, reason, within);
        td.inv = state;
      } catch (err) {
        if (!(err instanceof L.ItemError)) throw err;
        no = err; // for the staff member to read, not the player
        return;
      }
      this.sendItems(t, td);
      if (td.bankTile !== null) this.sendBank(t, td);
      this.say(t, said, 'good');
    }).then(() => { if (no) throw no; return true as const; });
  }

  /** Gives to someone in the world. Null if they are not in it. */
  staffGive(id: number, item: string, qty: number): Promise<true> | null {
    return this.staffItems(id, (c) => L.addToInventory(this.game, c, item, qty), 'admin_grant', `Staff gave you ${qty} × ${this.game.itemMap.get(item)!.name}.`);
  }

  /** Puts someone on a square, dropping whatever they were doing. False if they are not in the world. */
  staffMove(id: number, x: number, y: number) {
    const p = this.engine.players.get(id);
    if (!p) return false;
    this.magic?.leftFrom(p);
    this.onMove(id);
    this.engine.teleport(id, x, y);
    this.say(p, 'A member of staff has moved you.', 'good');
    return true;
  }

  /** Sets a skill to a level for someone in the world. Null if they are not in the world. */
  staffSetLevel(id: number, skill: string, wanted: number): Promise<number> | null {
    const t = this.engine.players.get(id), td = this.data.get(id);
    if (!t || !td) return null;
    const level = skill === 'hitpoints' ? Math.max(10, wanted) : wanted;
    return this.queue(t, td, async () => {
      const before = this.level(td, skill), had = td.xp[skill] ?? 0;
      const total = await this.items.setXp(td.characterId, skill, xpForLevel(level));
      td.xp[skill] = total;
      t.send({ t: 'xp', skill, gained: total - had, total });
      this.levelled(t, td, skill, before);
      if (skill === 'hitpoints' && td.hp > level) td.hp = level;
      this.refreshClevel(t, td);
      this.say(t, `Staff set your ${skill} level to ${level}.`, 'good');
      await this.evaluate(t, td);
    }).then(() => level);
  }

  /** Writes a staff action to the audit log, with the account that did it and the account it was done to. */
  private record(p: PlayerState, action: string, target: number | undefined, data: object) {
    this.bg(p, this.audit(action, p.id, target === undefined ? undefined : String(target), data));
  }

  /** `/report <name> <reason>`: open to everyone, read by staff. The report buttons share its checks. */
  private async report(p: PlayerState, parts: string[]) {
    if (parts.length < 2) return this.say(p, 'To report someone: /report <name> <reason>.', 'bad');
    // Names may hold spaces, so take the longest run of leading words that is somebody's name.
    let name = parts[0]!;
    let used = Math.min(parts.length - 1, 6);
    for (; used > 0; used--) {
      const found = await this.reports.findPlayer(parts.slice(0, used).join(' '));
      if (found) { name = found.name; break; }
    }
    const r = await this.reports.submit({ reporterId: p.id, target: { name }, text: parts.slice(Math.max(1, used)).join(' ') });
    if (!r.ok) return this.say(p, r.message, 'bad');
    this.say(p, `Your report about ${r.name} has been passed to the Wyrdmere team.`, 'good');
  }

  /* ----- Player trading. Offers sit in escrow, out of both packs, until both sides confirm. ----- */

  private sendTrade(p: PlayerState, s: TradeSession, state: 'open' | 'done' | 'cancelled') {
    const mine = p.id === s.a ? s.offerA : s.offerB;
    const theirs = p.id === s.a ? s.offerB : s.offerA;
    const partner = this.engine.players.get(p.id === s.a ? s.b : s.a);
    p.send({ t: 'trade', state, partner: partner?.name ?? '', partnerId: partner?.id ?? 0, you: mine.map((x) => [x.item, x.qty] as [string, number]), them: theirs.map((x) => [x.item, x.qty] as [string, number]), youOk: p.id === s.a ? s.confA : s.confB, themOk: p.id === s.a ? s.confB : s.confA, rev: s.rev, hold: Math.max(0, s.holdUntil - Date.now()) });
  }
  private bothTrade(s: TradeSession, state: 'open' | 'done' | 'cancelled') {
    for (const id of [s.a, s.b]) {
      const p = this.engine.players.get(id);
      if (p) this.sendTrade(p, s, state);
    }
  }
  /** Gives escrow stacks back to a player (at their feet if their pack cannot hold them). */
  /** Brings goods back out of a trade offer. If there is no room they go on the ground at the owner's feet. */
  private async unoffer(p: PlayerState, d: PlayerData, stacks: L.Stack[]) {
    if (!stacks.length) return;
    await this.queue(p, d, async () => {
      const { state, full } = await this.items.unhold(d.characterId, stacks);
      d.inv = state;
      for (const s of full) this.spawnGround(s.item, s.qty, p.x, p.y, p.id, p.id);
      this.sendItems(p, d);
      await this.evaluate(p, d);
    });
  }
  private returnOffer(playerId: number, stacks: L.Stack[]) {
    const p = this.engine.players.get(playerId);
    const d = this.data.get(playerId);
    // Nobody here to take them: they stay on record and come home at the next sign-in.
    if (p && d) this.bg(p, this.unoffer(p, d, stacks));
  }
  /** Swaps the two offers. It takes both players' turns in the queue, so neither pack is read halfway. */
  private settleTrade(s: TradeSession) {
    const sides = [s.a, s.b].map((id) => ({ p: this.engine.players.get(id)!, d: this.data.get(id)! }));
    const [a, b] = sides as [(typeof sides)[number], (typeof sides)[number]];
    const run = Promise.all([a.d.chain, b.d.chain]).then(async () => {
      let done;
      try {
        done = await this.items.swapHeld(a.d.characterId, b.d.characterId, s.offerA, s.offerB);
      } catch (err) {
        if (!(err instanceof L.ItemError)) this.engine.log.error({ err, player: s.a }, 'trade failed');
        this.bothTrade(s, 'cancelled');
        for (const { p } of sides) this.say(p, 'The trade could not be completed. Your offer comes back to you.', 'bad');
        this.returnOffer(s.a, s.offerA);
        this.returnOffer(s.b, s.offerB);
        return;
      }
      this.bothTrade(s, 'done');
      if (this.writs) this.bg(a.p, this.writs.noteCoinTrade(a.d.characterId, b.d.characterId, s.offerA, s.offerB));
      for (const [{ p, d }, got] of [[a, done.a], [b, done.b]] as const) {
        d.inv = got.state;
        for (const x of got.full) this.spawnGround(x.item, x.qty, p.x, p.y, p.id, p.id);
        this.sendItems(p, d);
        this.say(p, 'Trade complete.', 'good');
        await this.evaluate(p, d);
      }
    });
    a.d.chain = b.d.chain = run.catch(() => {});
    this.bg(a.p, run);
  }
  /** Returns goods to a character, even one who has just logged off (the write goes to their rows). */
  private async giveBack(p: PlayerState, d: PlayerData, stacks: L.Stack[], reason: string) {
    if (!stacks.length) return;
    await this.queue(p, d, async () => {
      for (const s of stacks) {
        try {
          const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, s.item, s.qty), reason);
          d.inv = state;
        } catch {
          this.spawnGround(s.item, s.qty, p.x, p.y, p.id, p.id);
        }
      }
      this.sendItems(p, d);
      await this.evaluate(p, d);
    });
  }
  /** Ends any trade or pending request involving a player, returning all escrow. */
  cancelTrade(playerId: number, silent = false) {
    this.tradeRequests.delete(playerId);
    for (const [k, v] of this.tradeRequests) if (v.from === playerId) this.tradeRequests.delete(k);
    const s = this.trades.get(playerId);
    if (!s) return;
    this.trades.delete(s.a);
    this.trades.delete(s.b);
    this.returnOffer(s.a, s.offerA);
    this.returnOffer(s.b, s.offerB);
    if (!silent) {
      this.bothTrade(s, 'cancelled');
      const other = this.engine.players.get(playerId === s.a ? s.b : s.a);
      if (other) this.say(other, 'The trade was cancelled.', 'bad');
    }
  }

  private trade(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'trade' }>) {
    if (pk.action === 'request') {
      if (pk.target === undefined || pk.target === p.id) return;
      const o = this.engine.players.get(pk.target);
      const od = o && this.data.get(o.id);
      if (!o || !od || od.leaving) return this.say(p, 'They are not here.', 'bad');
      if (d.mode === 'lone_hearth' || od.mode === 'lone_hearth') return this.say(p, 'A Lone Hearth does not trade.', 'bad');
      if (this.trades.has(p.id) || this.trades.has(o.id)) return this.say(p, 'One of you is already trading.', 'bad');
      if (Math.max(Math.abs(p.x - o.x), Math.abs(p.y - o.y)) > 3) return this.say(p, 'They are too far away.', 'bad');
      if (this.social?.wards(p.id, o.id)) return this.say(p, `${o.name} is on your Ward List.`, 'bad');
      if (this.tooFast(p, d, 'requests')) return;
      // one who has warded them is not asked, and they are not told so
      if (this.social?.wards(o.id, p.id)) return this.say(p, `You ask ${o.name} to trade.`);
      this.tradeRequests.set(o.id, { from: p.id, at: Date.now() });
      o.send({ t: 'trade', state: 'requested', partner: p.name, partnerId: p.id, you: [], them: [], youOk: false, themOk: false });
      return this.say(p, `You ask ${o.name} to trade.`);
    }
    if (pk.action === 'accept') {
      const req = this.tradeRequests.get(p.id);
      this.tradeRequests.delete(p.id);
      const from = req && Date.now() - req.at <= 30_000 ? req.from : undefined;
      const o = from !== undefined ? this.engine.players.get(from) : undefined;
      if (!o || this.data.get(o.id)?.leaving !== false) return this.say(p, 'That offer to trade has gone.', 'bad');
      if (this.trades.has(p.id) || this.trades.has(o.id)) return this.say(p, 'One of you is already trading.', 'bad');
      const s: TradeSession = { a: o.id, b: p.id, offerA: [], offerB: [], confA: false, confB: false, rev: 0, holdUntil: 0 };
      this.trades.set(s.a, s);
      this.trades.set(s.b, s);
      return this.bothTrade(s, 'open');
    }
    if (pk.action === 'decline') {
      const req = this.tradeRequests.get(p.id);
      this.tradeRequests.delete(p.id);
      const o = req !== undefined ? this.engine.players.get(req.from) : undefined;
      if (o) {
        o.send({ t: 'trade', state: 'declined', partner: p.name, partnerId: p.id, you: [], them: [], youOk: false, themOk: false });
        this.say(o, `${p.name} does not want to trade.`, 'bad');
      }
      return;
    }
    if (pk.action === 'cancel') return this.cancelTrade(p.id);
    const s = this.trades.get(p.id);
    if (!s) return this.say(p, 'You are not trading.', 'bad');
    const o = this.engine.players.get(p.id === s.a ? s.b : s.a);
    if (!o || Math.max(Math.abs(p.x - o.x), Math.abs(p.y - o.y)) > 4) {
      this.cancelTrade(p.id);
      return this.say(p, 'Your trading partner has gone.', 'bad');
    }
    if (pk.action === 'offer') {
      if (pk.slot === undefined) return;
      const slot = pk.slot;
      const held = d.inv.inventory[slot];
      if (!held) return this.say(p, 'There is nothing there.', 'bad');
      if (this.game.itemMap.get(held.item)?.tradeable === false) return this.say(p, "You can't trade that.", 'bad');
      if (isWrit(held.item)) return this.say(p, 'A Royal Writ passes only by the Exchange board, or as a gift from your pack.', 'bad');
      const mine = p.id === s.a ? s.offerA : s.offerB;
      if (LENT.has(held.item) && this.arrival(d)) return this.say(p, 'You should keep that.', 'bad');
      if (this.rawHeldBack(p, d, held.item, 'trade away')) return;
      if (!d.trusted && held.item === 'coins') return this.say(p, `New arrivals cannot give coins away yet. You need ${this.standingNeeded(d)}.`, 'bad');
      return this.bg(p, this.queue(p, d, async () => {
        const { result: taken, state } = await this.items.hold(d.characterId, (c) => {
          // Checked against what is in the slot now: a swap may have landed since the request arrived.
          const st = c.inventory[slot];
          if (st && (this.game.itemMap.get(st.item)?.tradeable === false || isWrit(st.item) || (LENT.has(st.item) && this.arrival(d)))) throw new L.ItemError('not_tradeable', "You can't trade that.");
          if (st && !d.trusted && (this.raw.has(st.item) || st.item === 'coins')) throw new L.ItemError('not_sellable', 'New arrivals cannot trade that away yet.');
          return L.takeQty(c, slot, pk.qty ?? 1);
        });
        d.inv = state;
        this.sendItems(p, d);
        if (d.bankTile !== null) this.sendBank(p, d);
        if (this.trades.get(p.id) !== s) {
          // The trade ended while this offer was in flight: hand the stack straight back.
          this.bg(p, this.unoffer(p, d, [taken]));
          return;
        }
        const ex = mine.find((x) => x.item === taken.item);
        if (ex) ex.qty += taken.qty;
        else mine.push(taken);
        s.rev++;
        s.confA = s.confB = false;
        this.bothTrade(s, 'open');
      }));
    }
    if (pk.action === 'remove') {
      const mine = p.id === s.a ? s.offerA : s.offerB;
      if (pk.index === undefined || !mine[pk.index]) return;
      const [stack] = mine.splice(pk.index, 1);
      s.rev++;
      s.holdUntil = Date.now() + TRADE_HOLD_MS;
      s.confA = s.confB = false;
      this.bothTrade(s, 'open');
      return this.bg(p, this.queue(p, d, async () => {
        const { state, full } = await this.items.unhold(d.characterId, [stack!], true);
        d.inv = state;
        this.sendItems(p, d);
        if (!full.length) return;
        if (this.trades.get(p.id) === s) {
          mine.push(...full);
          s.rev++;
          s.confA = s.confB = false;
          this.bothTrade(s, 'open');
        } else this.bg(p, this.unoffer(p, d, full));
        this.say(p, 'Your pack is full.', 'bad');
      }));
    }
    // confirm
    // A confirm counts only for the offer the player was looking at.
    if (pk.rev !== s.rev || Date.now() < s.holdUntil) {
      this.sendTrade(p, s, 'open');
      return this.say(p, pk.rev === undefined ? 'The game has been updated. Reload the page to finish a trade.' : 'The offer just changed. Look it over, then confirm.', 'bad');
    }
    if (p.id === s.a) s.confA = true;
    else s.confB = true;
    if (!(s.confA && s.confB)) return this.bothTrade(s, 'open');
    this.trades.delete(s.a);
    this.trades.delete(s.b);
    this.bothTrade(s, 'open');
    this.settleTrade(s);
  }

  private pickup(p: PlayerState, d: PlayerData, id: number) {
    const g = this.ground.get(id);
    if (!g || (g.owner !== p.id && this.engine.tick < g.publicAt)) return this.say(p, 'That is gone.', 'bad');
    if (this.pvp.hot.spoils.has(g.id) && !d.trusted) return this.say(p, 'That is bounty ground: it asks a trade pass (10 Renown).', 'bad');
    if (g.kept !== undefined && g.kept !== p.id && !d.trusted && inDeepwild(this.world, g.x, g.y)) return this.say(p, 'Taking what another player dropped in the Deepwild asks a trade pass (10 Renown).', 'bad');
    if (g.owner !== p.id && d.mode === 'lone_hearth') return this.say(p, 'A Lone Hearth only takes what they earned themselves.', 'bad');
    if (Math.max(Math.abs(p.x - g.x), Math.abs(p.y - g.y)) > 1) {
      const path = this.world.findPath(p.x, p.y, (x, y) => Math.max(Math.abs(x - g.x), Math.abs(y - g.y)) <= 1, 20_000);
      if (!path) return this.say(p, "You can't reach that.", 'bad');
      p.path = path;
      return this.say(p, 'Walk next to it, then pick it up.');
    }
    this.collect(p, d, g);
  }
  /** Moves something off the ground into the pack. */
  collect(p: PlayerState, d: PlayerData, g: GroundItem) {
    const id = g.id;
    this.ground.delete(id);
    this.bg(p, this.queue(p, d, async () => {
      try {
        const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, g.item, g.qty), 'pickup', undefined, { account: g.kept === p.id ? 0 : g.kept });
        d.inv = state;
      } catch (err) {
        // Only when the item never reached the pack: putting it back after that would copy it.
        this.ground.set(id, g);
        throw err;
      }
      this.sendItems(p, d);
      await this.evaluate(p, d);
    }));
  }

  /**
   * Makes one item from a recipe chosen by the player: forging at an anvil, fletching and crafting
   * from the pack, or socketing an orb into a staff at an arcane altar.
   */
  make(p: PlayerState, d: PlayerData, key: string) {
    const r = this.makeable(p, d, key);
    if (!r) return;
    if (!BALANCE.makeTicks) return void this.bg(p, this.makeOne(p, d, r));
    if (d.action?.kind === 'make' && d.action.recipe === key) return; // already at it
    p.path = [];
    d.action = { kind: 'make', recipe: key, started: this.engine.tick };
  }
  /** Whether this may be made here and now; says why, and answers null, when it may not. */
  private makeable(p: PlayerState, d: PlayerData, key: string) {
    let r = this.game.recipes.find((x) => x.key === key && (['anvil', 'pack', 'altar', 'loom', 'shrine', 'relicforge', 'hearth'].includes(x.station) || (x.station === 'furnace' && (!!x.tool?.endsWith('_mould') || x.key.startsWith('recharge_'))) || unlockMap.has(x.station)));
    if (!r || !r.output) return this.say(p, "You can't make that.", 'bad'), null;
    if (r.station === 'relicforge') {
      const at = this.nearbyObject(p, 'sanct'), god = RELICBLADES[r.output.item];
      if (at === null || !this.forgeBeside(p, god)) return this.say(p, "You need to be at that god's forge in the Sanctum.", 'bad'), null;
      // 200 Renown: the Master Artificer's quarter off the fee
      r = { ...r, inputs: r.inputs.map((i) => (i.item === 'coins' ? { ...i, qty: assemblyFee(i.qty, this.renownOf(d)) } : i)) };
    }
    if (r.output?.item === 'wardens_visor' && this.wardenry && !this.wardenry.owns(p.id, 'visor')) return this.say(p, "Buy the visor pattern from a Warden Master first.", 'bad'), null;
    const works = unlockMap.get(r.station);
    if (works?.kind === 'belt') {
      const why = this.shut(d, works);
      if (why) return this.say(p, why, 'bad'), null;
    } else if (works) {
      const at = this.nearbyObject(p, 'works', works.key);
      if (at === null) return this.say(p, `You need to be at ${works.label.replace(/^The/, 'the')}.`, 'bad'), null;
      const why = this.shut(d, works);
      if (why) return this.say(p, why, 'bad'), null;
    }
    for (const deed of [r.deed, r.also]) if (deed && !d.deeds.get(deed)?.done) return this.say(p, `Only someone who has finished "${this.game.deedMap.get(deed)?.name}" knows how to make that.`, 'bad'), null;
    if (r.station === 'anvil' && this.nearbyObject(p, 'anvil') === null && !(this.has(d, 'field_anvil') && this.byFire(p)) && !this.standIn(p, d, 'anvil')) return this.say(p, 'You need to be next to an anvil.', 'bad'), null;
    if (r.station === 'furnace' && this.nearbyObject(p, 'furnace') === null) return this.say(p, 'You need to be at a furnace.', 'bad'), null;
    if (r.station === 'altar' && this.nearbyObject(p, 'altar') === null) return this.say(p, 'You need to be at an arcane altar.', 'bad'), null;
    if (r.station === 'hearth' && !this.byFire(p) && !this.has(d, 'walking_hearth')) return this.say(p, 'You need to be beside a cooking range or a lit fire.', 'bad'), null;
    if (r.station === 'loom' && this.nearbyObject(p, 'loom') === null && !this.has(d, 'loomless') && !this.standIn(p, d, 'loom')) return this.say(p, 'You need to be at a loom.', 'bad'), null;
    if (r.station === 'shrine') {
      const at = this.nearbyObject(p, 'shrine');
      if (at === null || this.objectAt(at)?.k !== r.shrine) return this.say(p, `You need to be at the ${r.shrine} shrine.`, 'bad'), null;
    }
    if (r.tool && this.hasTool(d, r.tool) < 0) return this.say(p, `You need ${TOOL_NAME[r.tool]}.`, 'bad'), null;
    if (this.reach(d, r.skill) < r.level) return this.say(p, this.needs(d, r.skill, r.level), 'bad'), null;
    const missing = r.inputs.find((i) => L.countOf(d.inv, i.item) < i.qty);
    if (missing) return this.say(p, `You need ${missing.qty} × ${this.game.itemMap.get(missing.item)?.name.toLowerCase()}.`, 'bad'), null;
    return r;
  }
  private isGear(key: string) {
    const item = this.game.itemMap.get(key);
    return !!(item?.equip || item?.tool);
  }
  /** Company at a hearth counts for whatever is made there, and now and then saves the makings. */
  private hearthSpares(p: PlayerState, r: { station: string; inputs: { item: string }[] }) {
    if (!this.hearth.worked(p) || r.station === 'relicforge' || unlockMap.has(r.station)) return false;
    if (r.inputs.some((i) => (this.game.itemMap.get(i.item)?.value ?? 0) >= 1000)) return false;
    return this.rand() < HEARTH.spare;
  }
  private makeOne(p: PlayerState, d: PlayerData, r: NonNullable<ReturnType<Gameplay['makeable']>>) {
    const works = unlockMap.get(r.station);
    const out = this.game.itemMap.get(r.output!.item)!;
    // never a Relicblade or a quest workplace's goods: those are worth far more than 3% of anything
    const spared = (r.station !== 'relicforge' && !works && !!this.beasts?.spares(p)) || this.keeps(p, d, r) || this.hearthSpares(p, r);
    return this.mutate(p, d, (c) => {
      // Materials may be saved, never a piece of gear that becomes the new one.
      for (const i of r.inputs) if (!spared || this.isGear(i.item)) L.removeFromInventory(c, i.item, i.qty);
      let qty = r.output!.qty;
      if (r.output!.item.endsWith('_shafts') && r.skill === 'fletching' && r.station === 'pack' && this.has(d, 'extra_shafts') && r.inputs.length === 1) qty += 3;
      if (r.output!.item === 'blank_orb' && r.key === 'craft_blank_orb' && this.has(d, 'gem_cut') && this.rand() < 0.1) qty++;
      L.addToInventory(this.game, c, r.output!.item, qty);
    }, () => {
      const verb = works?.kind === 'belt' ? 'grind' : works ? 'make' : r.station === 'anvil' || r.station === 'relicforge' ? 'forge' : r.station === 'altar' ? (r.key.startsWith('inscribe') ? 'inscribe' : r.key.startsWith('socket') ? 'socket the orb and make' : 'split off') : r.station === 'shrine' ? 'charge' : r.station === 'loom' ? 'weave' : r.station === 'furnace' ? 'cast' : r.station === 'hearth' ? (r.skill === 'cooking' ? 'cook' : 'fire') : r.skill === 'draughtcraft' ? 'brew' : r.skill === 'fletching' ? 'carve' : r.output!.item === 'blank_orb' ? 'cut' : 'stitch';
      this.say(p, `You ${verb} ${/^[aeiou]/i.test(out.name) ? 'an' : 'a'} ${out.name}.`, 'good');
      if (spared) this.say(p, SPARED, 'good');
      this.bg(p, this.bump(p, d, `make_${r.key}`));
      return this.earnXp(p, d, r.skill, r.xp);
    });
  }
  /** Beside (or on) a cooking range or a fire that is burning. */
  byFire(p: PlayerState) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!this.world.inBounds(p.x + dx, p.y + dy)) continue;
      const tile = (p.y + dy) * this.world.W + p.x + dx;
      if (this.fires.has(tile) || this.objectAt(tile)?.t === 'range') return true;
    }
    return false;
  }
  /** A quest's workplace that serves as an ordinary station, beside the player and earned. */
  private standIn(p: PlayerState, d: PlayerData, as: 'anvil' | 'loom') {
    return UNLOCKS.some((u) => u.kind === 'station' && u.as === as && this.nearbyObject(p, 'works', u.key) !== null && !this.shut(d, u));
  }

  /** Takes `qty` of an item from the pack; false if it is no longer there. */
  async spend(p: PlayerState, d: PlayerData, key: string, qty: number) {
    return (await this.tryMutate(p, d, (c) => (L.countOf(c, key) < qty ? null : (L.removeFromInventory(c, key, qty), true)))) === true;
  }
  private forgeBeside(p: PlayerState, god: string | undefined) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const o = this.world.inBounds(p.x + dx, p.y + dy) ? this.objectAt((p.y + dy) * this.world.W + p.x + dx) : null;
      if (o?.t === 'sanct' && o.k === 'forge' && o.home === god) return true;
    }
    return false;
  }
  stopFighting(id: number) {
    this.combat.stop(id);
  }
  /** At a bank: one open, or a chest or banker right beside them. */
  atBank(p: PlayerState, d: PlayerData) {
    return d.bankTile !== null || this.nearbyObject(p, 'chest') !== null || this.nearbyObject(p, 'pavilion') !== null || this.nearbyObject(p, 'npc', 'banker') !== null;
  }
  private nearbyObject(p: PlayerState, t: string, k?: string) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tile = (p.y + dy) * this.world.W + p.x + dx;
      if (this.world.inBounds(p.x + dx, p.y + dy) && this.objectAt(tile)?.t === t && (!k || this.objectAt(tile)?.k === k)) return tile;
    }
    return null;
  }

  /** Carries a player to open ground beside a square, under the same rules as a teleport. Says why if it will not. */
  warp(p: PlayerState, d: PlayerData, x: number, y: number) {
    const refuse = this.arrival(d) ? 'Finish with Wren first.'
      : depthTier(deepwildLevel(this.world, p.x, p.y)) >= 3 ? 'The Deepwild holds you. Head south to the Scrubland first.'
        : this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS ? "You can't leave while someone is attacking you." : null;
    if (refuse) {
      this.say(p, refuse, 'bad');
      return false;
    }
    for (let r = 0; r <= 4; r++) for (let dx = -r; dx <= r; dx++) for (let dy = r; dy >= -r; dy--) {
      if (!this.world.passable(x + dx, y + dy)) continue;
      this.magic?.leftFrom(p);
      this.combat.stop(p.id);
      d.action = null;
      this.engine.teleport(p.id, x + dx, y + dy);
      return true;
    }
    return false;
  }
  levelOf(d: PlayerData, skill: string) {
    return this.level(d, skill);
  }
  combatLevelOf(d: PlayerData) {
    return this.combat.combatLevel(d.xp);
  }

  summon(kind: string, x: number, y: number, count: number, opts: { minutes: number; drops: boolean; hostile: boolean }) {
    return this.combat.summon(kind, x, y, count, opts);
  }
  summoned() {
    return this.combat.summonedCount();
  }
  clearSummoned() {
    return this.combat.clearSummoned();
  }

  /** Grants XP in order with the player's other item work. */
  awardXp(p: PlayerState, d: PlayerData, skill: string, amount: number) {
    this.bg(p, this.queue(p, d, () => this.earnXp(p, d, skill, amount)));
  }

  private sendAchievements(p: PlayerState, d: PlayerData) {
    p.send({ t: 'achievements', unlocked: [...d.ach], favour: this.favour(d) });
  }
  /** Adds to a lifetime counter (in order with the player's other work), then re-judges achievements. */
  bump(p: PlayerState, d: PlayerData, key: string, n = 1) {
    return this.queue(p, d, async () => {
      d.counters.set(key, await this.progress.addCounter(d.characterId, key, n));
      await this.evaluate(p, d);
    });
  }
  /** Re-judges achievements in order with the player's other work (after coin gains that grantXp doesn't cover). */
  poke(p: PlayerState, d: PlayerData) {
    return this.queue(p, d, () => this.evaluate(p, d));
  }
  /** Called by combat when a monster dies: the player who dealt the most damage earns the kill. */
  onKill(p: PlayerState, m: Monster) {
    const d = this.data.get(p.id);
    if (!d) return;
    this.wardenry?.onKill(p, d, m);
    this.living.killed(p, m);
    const kind = m.def.key.replace(/^(elder|patrol)_/, '');
    this.sanctum?.onKill(p, kind);
    this.pvp.hot.onKill(p, m);
    // for the tale: the first time each great thing falls, and any fight walked away from barely alive
    if ((m.def.quest || kind === 'stone_warden') && !d.counters.get(`kill_${kind}`)) {
      this.tales?.note(d, 'boss', m.def.name);
      this.news?.bossFelled(d, kind, m.def.name);
    }
    if (d.hp <= Math.max(3, levelForXp(d.xp.hitpoints ?? 0) / 10)) this.tales?.note(d, 'close', m.def.name);
    this.bg(p, this.bump(p, d, 'kills'));
    this.bg(p, this.bump(p, d, `kill_${kind}`));
  }
  /**
   * Judges every server achievement against the player's authoritative state. Unlocks are
   * recorded once; the coin reward is paid through the item service and Favour is a counter,
   * so rewards persist instead of being overwritten by the next items snapshot.
   */
  private async evaluate(p: PlayerState, d: PlayerData) {
    if (d.inEval) return; // rewards granted below award XP, which re-enters evaluate; the next event re-checks
    d.inEval = true;
    try { await this.evaluateAll(p, d); } finally { d.inEval = false; }
  }
  private async evaluateAll(p: PlayerState, d: PlayerData) {
    const levels = this.game.skills.map((s) => this.level(d, s.id));
    const totalLevel = levels.reduce((a, b) => a + b, 0);
    const bestSkill = Math.max(0, ...levels);
    const coins = [...d.inv.inventory, ...d.inv.bank].reduce((a, s) => a + (s?.item === 'coins' ? s.qty : 0), 0);
    let changed = false;
    for (const a of this.game.achievements) {
      if (d.ach.has(a.key)) continue;
      const c = a.check;
      const met = c.kind === 'stat' ? (d.counters.get(c.stat) ?? 0) >= c.gte
        : c.kind === 'skill' ? bestSkill >= c.gte
        : c.kind === 'totalLevel' ? totalLevel >= c.gte
        : c.kind === 'combatLevel' ? this.combat.combatLevel(d.xp) >= c.gte
        : coins >= c.gte;
      if (!met) continue;
      let first = false, favour = 0;
      const record = async (tx: Tx) => {
        first = await this.progress.unlock(d.characterId, a.key, tx);
        if (first) favour = await this.progress.addCounter(d.characterId, 'renown', 2, tx);
      };
      if (a.coins > 0) {
        // Unlock, Favour and coins together. Coins that do not fit go on the ground.
        let fits = true;
        try {
          const { state } = await this.items.mutate(d.characterId, (cc) => L.addToInventory(this.game, cc, 'coins', a.coins), 'achievement', async (tx) => {
            await record(tx);
            if (!first) throw new L.ItemError('paid', 'Already paid.');
          });
          d.inv = state;
          this.sendItems(p, d);
        } catch (err) {
          if (!(err instanceof L.ItemError)) throw err;
          fits = false;
        }
        if (!fits) {
          await this.items.mutate(d.characterId, () => {}, 'achievement', record);
          if (first) this.spawnGround('coins', a.coins, p.x, p.y, p.id, p.id);
        }
      } else await this.items.mutate(d.characterId, () => {}, 'achievement', record);
      d.ach.add(a.key);
      if (!first) continue;
      changed = true;
      d.counters.set('renown', Math.max(0, favour));
      this.say(p, `Achievement unlocked: ${a.name}!${a.coins ? ` +${a.coins} coins,` : ''} 2 Favour.`, 'level');
    }
    if (changed) this.sendAchievements(p, d);
    await this.evalStory(p, d);
    await this.evalTasks(p, d);
    await this.evalDeeds(p, d);
    await this.checkStanding(p, d);
    this.sendQuests(p, d);
  }
  /** First entry into a settlement: the server pays the discovery coins and Favour. */
  private discover(p: PlayerState, d: PlayerData, s: { name: string; type: string }) {
    const key = `seen:${s.name}`;
    if (d.counters.has(key)) return;
    d.counters.set(key, 1); // mark first so a second tick cannot double-pay while the work queues
    this.tales?.note(d, 'place', s.name);
    this.bg(p, this.queue(p, d, async () => {
      await this.progress.addCounter(d.characterId, key, 1);
      d.counters.set('visits', await this.progress.addCounter(d.characterId, 'visits', 1));
      if (s.type === 'city') d.counters.set('cities', await this.progress.addCounter(d.characterId, 'cities', 1));
      await this.addFavour(d, 1);
      const bonus = s.type === 'city' ? 700 : s.type === 'town' ? 300 : 120;
      const { state } = await this.items.mutate(d.characterId, (cc) => L.addToInventory(this.game, cc, 'coins', bonus), 'discovery');
      d.inv = state;
      this.sendItems(p, d);
      this.say(p, `Discovered ${s.name}! +${bonus} coins, +1 Favour.`, 'level');
      this.sendTravel(p, d);
      await this.evaluate(p, d);
    }));
  }
  /** An attack interrupts skilling, but leaves a walk to a bank or shop alone. */
  stopSkilling(id: number) {
    const d = this.data.get(id);
    if (d) d.action = null;
  }
  /** Stops whatever skilling the player was doing. */
  cancelAction(id: number) {
    const d = this.data.get(id);
    if (d) {
      d.action = null;
      d.bankPending = false;
      d.shopPending = false;
    }
  }
  /** Puts an item on the ground, private to `owner` at first. */
  spawnGround(item: string, qty: number, x: number, y: number, owner: number, kept?: number) {
    const id = this.groundSeq++;
    // A new account's raw goods and coins are never anyone else's to pick up, whether dropped or lost in a fight, or else
    // dropping them beside a friend would be trading them.
    const from = kept ?? owner;
    const sealed = this.data.get(from)?.trusted === false && (this.raw.has(item) || item === 'coins');
    if (sealed) owner = from;
    this.ground.set(id, { id, item, qty, x, y, owner, publicAt: sealed ? Infinity : this.engine.tick + GROUND_PRIVATE_TICKS, goneAt: this.engine.tick + GROUND_PRIVATE_TICKS + GROUND_PUBLIC_TICKS, ...(kept === undefined ? {} : { kept }) });
    return id;
  }
  /** On the ground for this one player alone to fetch, for `ticks`. */
  leaveFor(item: string, qty: number, x: number, y: number, owner: number, ticks: number) {
    const g = this.ground.get(this.spawnGround(item, qty, x, y, owner, owner))!;
    g.publicAt = Infinity;
    g.goneAt = this.engine.tick + ticks;
  }
  /** Strewn where anyone may snatch it up at once (a broken supply wagon). */
  strew(item: string, qty: number, x: number, y: number) {
    const at = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! })).filter((s) => this.engine.world.passable(s.x, s.y));
    const s = at[Math.floor(this.rand() * at.length)] ?? { x, y };
    const g = this.ground.get(this.spawnGround(item, qty, s.x, s.y, 0))!;
    g.publicAt = this.engine.tick;
  }
  onGround(id: number) {
    return this.ground.has(id);
  }
  bankRoomOf(d: PlayerData) {
    return this.patron(d) ? CHARTER.bankSlots.patron : d.charter ? CHARTER.bankSlots.free : BANK_SLOTS;
  }
  /** Empties the whole pack onto the ground where the player fell (the Deepwild rule). */
  dropPack(p: PlayerState, d: PlayerData, x: number, y: number, owner: number) {
    this.bg(p, this.mutate(p, d, (c) => {
      // Untradeable keepsakes and Writs stay with you; everything else falls.
      const out: { item: string; qty: number }[] = [];
      c.inventory = c.inventory.map((s) => {
        if (!s || this.game.itemMap.get(s.item)?.tradeable === false || isWrit(s.item)) return s;
        out.push({ item: s.item, qty: s.qty });
        return null;
      });
      c.mount.forEach((s, i) => {
        // the saddle stays on the beast, as worn things do; the saddlebags spill
        if (!i || !s || this.game.itemMap.get(s.item)?.tradeable === false || isWrit(s.item)) return;
        out.push({ item: s.item, qty: s.qty });
        c.mount[i] = null;
      });
      return out;
    }, (stacks) => {
      for (const s of stacks) this.spawnGround(s.item, s.qty, x, y, owner, p.id); // fallen: the victim's own
    }, 'fallen'));
  }
  loseCoins(p: PlayerState, d: PlayerData, qty: number, x: number, y: number) {
    this.bg(p, this.mutate(p, d, (c) => L.removeFromInventory(c, 'coins', qty), () => this.spawnGround('coins', qty, x, y, p.id, p.id), 'fallen'));
  }

  mountPace(p: PlayerState) {
    return this.beasts?.pace(p) ?? null;
  }
  rode(p: PlayerState, tiles: number) {
    this.beasts?.rode(p, tiles);
  }

  /** Called once per tick by the engine after movement. */
  tick() {
    const now = this.engine.tick;
    this.warbands.tick();
    this.combat.tick();
    this.pvp.tick();
    this.minigames.tick();
    this.control?.tick();
    for (const [tile, at] of this.depleted) if (now >= at) {
      this.depleted.delete(tile);
      this.broadcastObject(tile, 'ready');
    }
    for (const [tile, at] of this.fires) if (now >= at) {
      this.fires.delete(tile);
      this.hearth.out(tile);
      this.broadcastObject(tile, 'none');
    }
    for (const [id, g] of this.ground) if (now >= g.goneAt) this.ground.delete(id);
    for (const p of this.engine.players.values()) {
      const d = this.data.get(p.id);
      if (!d || d.leaving) continue;
      const level = deepwildLevel(this.world, p.x, p.y);
      if (level !== d.zoneLevel) {
        if (!level) this.pvp.returned(p, d);
        d.zoneLevel = level;
        const danger = level > 0;
        p.send({ t: 'zone', danger, name: danger ? DEEPWILD_NAME : '', level });
        if (danger !== d.danger) {
          d.danger = danger;
          this.say(p, !danger && inHaven(this.world, p.x, p.y) ? 'The Warden\'s old ward holds here. Nobody can attack you, and falling costs you no pack.' : danger ? 'You enter the Deepwild. Players near your combat level can attack you, and the range widens the further north you go. Fall to one of them and you keep only your three most valuable things, worn or carried.' : 'You leave the Deepwild.', danger ? 'bad' : 'good');
        }
      }
      const here = this.world.settlementAt(p.x, p.y);
      if ((here?.name ?? null) !== d.atSett) {
        if (here) this.discover(p, d, here);
        d.atSett = here?.name ?? null;
      }
      if (d.action && !p.path.length) {
        if (!d.action.there) { d.action.there = true; d.action.started = this.engine.tick; }
        this.runAction(p, d, d.action);
      }
      this.showWork(p, d);
      for (const [effect, b] of d.boosts) if (b.until <= now) {
        d.boosts.delete(effect);
        this.sendBoosts(p, d);
        this.say(p, 'A draught wears off.');
      }
      if (d.bankPending && !p.path.length && d.bankTile !== null) {
        d.bankPending = false;
        if (this.adjacent(p, d.bankTile, BANK_REACH)) this.openBank(p, d);
      }
      if (d.shopPending && !p.path.length && d.shopTile !== null) {
        d.shopPending = false;
        if (this.adjacent(p, d.shopTile, BANK_REACH)) this.openShop(p, d);
      }
      if (d.gateTile != null && !p.path.length) {
        const gate = d.gateTile;
        d.gateTile = null;
        if (this.adjacent(p, gate)) this.useTile(p, d, gate);
      }
      if (d.listPending && !p.path.length && d.listTile !== null) {
        d.listPending = false;
        if (this.adjacent(p, d.listTile, BANK_REACH)) this.bg(p, this.openListings(p, d));
      }
      if (d.patchPending && !p.path.length && d.patchTile !== null) {
        d.patchPending = false;
        if (this.adjacent(p, d.patchTile, BANK_REACH)) this.bg(p, this.openPatch(p, d));
      }
      this.syncGround(p, d);
    }
    if (SINK.enabled && now >= this.sinkAt) {
      this.sinkAt = now + SINK_TICKS;
      this.bg(null, this.sinkRound());
    }
    this.revel?.tick();
    this.sanctum?.tick();
    this.fair?.tick();
    this.magic?.tick();
    this.beasts?.tick();
    this.finale?.tick();
    this.boat.tick();
    this.living.tick();
    this.hearth.tick();
    this.arena.tick();
  }

  /** The item sink's round (economy.ts), on the clock. What it destroys goes in the audit log. */
  async sinkRound() {
    const had = this.sinkFund;
    this.sinkFund = 0; // tax taken while the round runs is added on top of what comes back
    let left = 0; // a round that fails keeps nothing, so no coin can be spent twice
    try {
      // The tax leaves the world unless the sink is set to spend it on cheap listings.
      const done = await runSink(this.game, this.market, this.listings, SINK.buyListings ? had : 0);
      left = done.fund;
      if (Object.keys(done.destroyed).length) this.engine.log.warn({ destroyed: done.destroyed, spent: done.spent }, 'item sink');
    } finally {
      this.sinkFund += left;
    }
  }

  private syncGround(p: PlayerState, d: PlayerData) {
    const now = this.engine.tick;
    const add: [number, string, number, number, number][] = [];
    const seen = new Set<number>();
    const kept: number[] = [];
    for (const g of this.ground.values()) {
      if (Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)) > VIEW_DISTANCE) continue;
      if (g.owner !== p.id && (now < g.publicAt || d.mode === 'lone_hearth')) continue;
      seen.add(g.id);
      if (d.groundSeen.has(g.id)) continue;
      add.push([g.id, g.item, g.qty, g.x, g.y]);
      if (g.kept === p.id) kept.push(g.id);
    }
    const gone = [...d.groundSeen].filter((id) => !seen.has(id));
    d.groundSeen = seen;
    if (kept.length) p.send({ t: 'kept', ids: kept }); // before the items themselves, so they are never filtered even for a frame
    if (add.length || gone.length) p.send({ t: 'ground', add, gone });
  }

  /** Chance per attempt. Better tools gather 10% faster per tier, as the spec's compound curve. */
  private chance(level: number, req: number, tier: number) {
    return gatherChance(level, req, tier);
  }

  private runAction(p: PlayerState, d: PlayerData, a: Action) {
    const age = this.engine.tick - a.started;
    if (a.kind === 'light') {
      if (age === 0 || age % LIGHT_TICKS) return;
      const s = d.inv.inventory[a.slot];
      const r = s && this.game.recipes.find((x) => x.station === 'ground' && x.inputs[0]!.item === s.item);
      if (!s || !r) return void (d.action = null);
      if (this.reach(d, 'firemaking') < r.level) return (d.action = null), this.say(p, this.needs(d, 'firemaking', r.level), 'bad');
      if (this.rand() > Math.min(0.95, lightChance(this.level(d, 'firemaking'), r.level) * (1 + this.perk(d, 'light') / 100))) return;
      d.action = null;
      const tile = p.y * this.world.W + p.x;
      this.bg(p, this.mutate(p, d, (c) => L.removeFromInventory(c, s.item, 1), () => {
        this.fires.set(tile, this.engine.tick + (60 + this.level(d, 'firemaking') * 2) * (this.has(d, 'long_fire') ? 2 : 1));
        this.hearth.lit(tile, d.characterId);
        if (this.has(d, 'ash_gift') && this.rand() < 0.15) this.bg(p, this.mutate(p, d, (c2) => { if (L.freeSlots(c2) > 0 || c2.inventory.some((x) => x?.item === 'potash')) L.addToInventory(this.game, c2, 'potash', 1); }));
        this.broadcastObject(tile, 'fire');
        this.say(p, 'The fire catches and the logs begin to burn.', 'good');
        this.bg(p, this.bump(p, d, 'fires'));
        return this.earnXp(p, d, 'firemaking', r.xp);
      }));
      return;
    }
    if (a.kind === 'make') {
      const hands = this.game.recipes.find((x) => x.key === a.recipe)?.skill;
      const quick = (hands === 'crafting' && this.has(d, 'quick_hands')) || (hands === 'smithing' && this.has(d, 'quick_forge')) ? 1 : 0;
      if (a.busy || age === 0 || age % Math.max(1, BALANCE.makeTicks - quick)) return;
      const r = this.makeable(p, d, a.recipe);
      if (!r) return void (d.action = null);
      // Materials are made one after another until they run out; a finished thing to wear or use is made once.
      const out = this.game.itemMap.get(r.output!.item)!;
      a.busy = true;
      this.bg(p, this.makeOne(p, d, r).then(() => {
        const more = !out.equip && !out.tool && r.inputs.every((i) => L.countOf(d.inv, i.item) >= i.qty);
        if (!more && d.action === a) d.action = null;
      }).finally(() => { a.busy = false; }));
      return;
    }
    if (!this.adjacent(p, a.tile)) return void (d.action = null);
    if (a.kind === 'gather') {
      const node = this.game.nodes.find((n) => n.key === a.node)!;
      const veiled = !!this.objectAt(a.tile)?.veiled;
      if (veiled && !this.living.hasLight(p, d)) return (d.action = null), this.say(p, 'It is too dark to find anything here. Carry a light.', 'bad');
      if (this.depleted.has(a.tile)) return (d.action = null), this.say(p, 'There is nothing left here for now.');
      const tier = node.tool === 'hands' ? 1 : this.hasTool(d, node.tool);
      if (tier < 0) {
        d.action = null;
        const hard = this.toolTooHard(d, node.tool);
        return this.say(p, hard ? `You need ${hard.skill[0]!.toUpperCase()}${hard.skill.slice(1)} ${hard.level} to use your ${hard.name.toLowerCase()}.` : `You need ${TOOL_NAME[node.tool]} for that.`, 'bad');
      }
      const lv = this.level(d, node.skill);
      if (this.reach(d, node.skill) < node.level) return (d.action = null), this.say(p, this.needs(d, node.skill, node.level), 'bad');
      if (!a.announced) (a.announced = true), this.say(p, node.skill === 'fishing' ? 'You start fishing.' : node.skill === 'mining' ? 'You swing your pickaxe at the rock.' : node.skill === 'crafting' ? 'You start picking flax.' : node.skill === 'draughtcraft' ? `You start picking ${node.name.toLowerCase()}.` : 'You swing your axe at the tree.');
      const every = GATHER_TICKS[node.skill];
      // Hands-on gathering. Nothing sets `focused` yet, so every action runs on the plain figures.
      const hands = a.focused ? this.game.activities.find((x) => x.node === node.key) : undefined;
      const quick = (1 + this.boost(p.id, 'gathering') / 100) * (1 + this.perk(d, 'gather', node.skill) / 100);
      const base = this.chance(lv, node.level, tier) * Perks.gatherBoost(node.skill, this.renownOf(d));
      const tool = node.tool === 'hands' ? null : this.toolInUse(d, node.tool);
      const chance = Math.min(0.95, base * (hands?.chanceMultiplier ?? 1) * quick * this.wear.factor(d, tool));
      if (age >= GATHER_LIMIT_TICKS) return (d.action = null), this.say(p, 'Your arms grow heavy and you stop to rest. Click again to carry on.');
      if (a.busy || age === 0 || age % every || this.rand() > chance) return;
      const deplete = veiled || this.rand() < node.depleteChance * (node.skill === 'woodcutting' && this.has(d, 'lasting') ? 0.5 : 1) && !inCourtyard(this.court, p.x, p.y);
      const gem = (node.skill === 'mining' && this.rand() < GEM_CHANCE * (this.has(d, 'gem_eye') ? 2 : 1))
        || (node.skill === 'fishing' && this.has(d, 'deep_gems') && this.rand() < 1 / 80);
      const twin = node.skill === 'woodcutting' && this.has(d, 'two_logs') ? 0.08 : node.skill === 'mining' && this.has(d, 'two_ore') ? 0.06 : node.skill === 'fishing' && this.has(d, 'two_fish') ? 0.08 : 0;
      const extra = (!!hands && this.rand() < hands.extraYieldChance) || (twin > 0 && this.rand() < twin) || this.pvp.hot.veinBonus(p, d, node.key);
      const by = inCourtyard(this.court, p.x, p.y) ? null : this.findFor(d, node.skill, node.level);
      const ember = !inCourtyard(this.court, p.x, p.y) && !!this.ember?.extraGather(node.product, veiled ? HIDDEN.yield : 1);
      this.repeat(p, d, a, (c) => {
        L.addToInventory(this.game, c, node.product, 1);
        if (veiled) for (let i = 1; i < HIDDEN.yield && L.freeSlots(c) > 0; i++) L.addToInventory(this.game, c, node.product, 1);
        // Like the gem, the second item is a bonus and is missed when there is no room for it.
        if (extra && L.freeSlots(c) > 0) L.addToInventory(this.game, c, node.product, 1);
        if (ember && L.freeSlots(c) > 0) L.addToInventory(this.game, c, node.product, 1);
        // A gem is a bonus: with no room for it, the find is missed, not the whole swing.
        const found = gem && L.freeSlots(c) > 0;
        if (found) L.addToInventory(this.game, c, 'rough_gem', 1);
        // A by-product is a bonus too.
        const kept = by && (L.freeSlots(c) > 0 || (this.game.itemMap.get(by)!.stackable && c.inventory.some((s) => s?.item === by))) ? by : null;
        if (kept) L.addToInventory(this.game, c, kept, 1);
        return { gem: found, by: kept };
      }, ({ gem, by }) => {
        if (by) this.say(p, `You also come away with ${this.game.itemMap.get(by)!.name.toLowerCase()}.`, 'good');
        this.toWatchers(p, { t: 'worked', id: p.id });
        if (gem) this.say(p, node.skill === 'mining' ? 'You find a rough gem in the rock!' : 'A rough gem comes up on the line!', 'good');
        if (node.product.endsWith('_logs')) this.bg(p, this.bump(p, d, 'logs'));
        if (gem) this.bg(p, this.bump(p, d, 'gems'));
        this.bg(p, this.bump(p, d, `gather_${node.key}`));
        this.living.gathered(p, node.skill, node.product);
        this.wear.use(p, d, tool);
        this.say(p, `You get some ${this.game.itemMap.get(node.product)?.name.toLowerCase()}.`);
        // Nothing runs out in the courtyard, so gathering there stops at one and cannot be left running.
        if (inCourtyard(this.court, p.x, p.y) && d.action === a) d.action = null;
        if (deplete && node.respawnTicks) {
          this.depleted.set(a.tile, this.engine.tick + (veiled ? HIDDEN.respawnTicks : node.respawnTicks));
          this.broadcastObject(a.tile, 'depleted');
          for (const [, od] of this.data) if (od.action && 'tile' in od.action && od.action.tile === a.tile) od.action = null;
        }
        return this.earnXp(p, d, node.skill, hands ? Math.round(node.xp * hands.xpMultiplier) : node.xp);
      });
      return;
    }
    if (a.kind === 'cook' || a.kind === 'smelt') {
      if (a.busy || age === 0 || age % STATION_TICKS) return;
      if (a.kind === 'cook' && this.objectAt(a.tile)?.t !== 'range' && !this.fires.has(a.tile)) return (d.action = null), this.say(p, 'The fire has gone out.');
      const lv = (s: string) => this.reach(d, s);
      const candidates = this.game.recipes.filter((r) => (a.kind === 'cook' ? r.station === 'range_or_fire' : r.station === 'furnace' && !r.tool?.endsWith('_mould') && !r.key.startsWith('recharge_')) && lv(r.skill) >= r.level && r.inputs.every((i) => L.countOf(d.inv, i.item) >= i.qty));
      if (a.kind === 'smelt' && this.hasTool(d, 'tongs') < 0) return (d.action = null), this.say(p, `You need ${TOOL_NAME.tongs}.`, 'bad');
      const r = a.kind === 'smelt' ? candidates.sort((x, y) => y.level - x.level)[0] : candidates[0];
      // nothing to cook at someone's fire, but logs in the pack: put one on it
      if (!r && a.kind === 'cook' && this.fires.has(a.tile) && d.inv.inventory.some((s) => s?.item.endsWith('_logs'))) return (d.action = null), this.bg(p, this.hearth.tend(p, d, a.tile));
      if (!r) return (d.action = null), this.say(p, a.kind === 'cook' ? 'You have nothing you can cook.' : 'You have no ore you can smelt.', 'bad');
      const burnt = !inCourtyard(this.court, p.x, p.y) && !!r.failItem && !!r.stopFailLevel && lv(r.skill) < r.stopFailLevel && this.rand() < burnChance(lv(r.skill), r.level, r.stopFailLevel, this.fires.has(a.tile) && !this.has(d, 'hearth_hand')) * (1 - this.perk(d, 'burn') / 100);
      const spared = !burnt && (!!this.beasts?.spares(p) || this.keeps(p, d, r) || (a.kind === 'cook' && this.hearthSpares(p, r)));
      this.repeat(p, d, a, (c) => {
        if (!spared) for (const i of r.inputs) L.removeFromInventory(c, i.item, i.qty);
        if (burnt) L.addToInventory(this.game, c, r.failItem!, 1);
        else if (r.output) L.addToInventory(this.game, c, r.output.item, r.output.qty);
        return true;
      }, () => {
        if (burnt) return this.say(p, 'You burn it.', 'bad');
        const made = this.game.itemMap.get(r.output!.item)?.name.toLowerCase();
        this.say(p, a.kind === 'cook' ? `You cook the ${made}.` : `You smelt a ${made}.`);
        if (spared) this.say(p, SPARED, 'good');
        if (a.kind === 'smelt' && this.has(d, 'sieve') && this.rand() < 0.08) this.bg(p, this.mutate(p, d, (c2) => { if (L.freeSlots(c2) > 0) L.addToInventory(this.game, c2, 'flint', 1); }));
        if (r.output) this.bg(p, this.bump(p, d, `${a.kind === 'cook' ? 'cook' : 'smelt'}_${r.output.item}`));
        return this.earnXp(p, d, r.skill, r.xp);
      });
    }
  }

  /**
   * One attempt of a repeating action. It carries on unless the change is refused (a full
   * pack, say, which says so once) or fails. Only this action is stopped, never one the
   * player has started since.
   */
  private repeat<T extends object | boolean>(p: PlayerState, d: PlayerData, a: Extract<Action, { busy?: boolean }>, change: (c: L.Containers) => T, after: (r: T) => unknown) {
    a.busy = true;
    const stop = () => { if (d.action === a) d.action = null; };
    this.bg(p, this.mutate(p, d, change, after, 'work').then(
      (r) => { if (r === undefined) stop(); },
      (err: unknown) => { stop(); throw err; },
    ).finally(() => { a.busy = false; }));
  }
}
