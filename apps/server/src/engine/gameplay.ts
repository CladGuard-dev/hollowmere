import { VIEW_DISTANCE, levelForXp, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import type { AccountMode } from '@hollowmere/shared';
import { DEEPWILD_NAME, inDeepwild, type World, type WorldObject } from '@hollowmere/world';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import type { GameEngine, PlayerState } from './engine.js';
import { Combat, type Style } from './combat.js';

/** Ground items stay private to whoever dropped them for 60 s, then everyone can see them for 60 s, then they vanish. */
export const GROUND_PRIVATE_TICKS = 100;
export const GROUND_PUBLIC_TICKS = 100;
const BANK_REACH = 2;

type Action =
  | { kind: 'gather'; tile: number; node: string; started: number; announced?: boolean }
  | { kind: 'cook'; tile: number; started: number }
  | { kind: 'smelt'; tile: number; started: number }
  | { kind: 'light'; slot: number; started: number };
export interface PlayerData {
  characterId: number;
  mode: AccountMode;
  danger: boolean;
  inv: L.Containers;
  xp: Record<string, number>;
  hp: number;
  action: Action | null;
  bankTile: number | null;
  bankPending: boolean;
  groundSeen: Set<number>;
  chain: Promise<unknown>;
}
interface GroundItem { id: number; item: string; qty: number; x: number; y: number; owner: number; publicAt: number; goneAt: number }

/** Which resource node each world object is: the world places every tier, named by its kind. */
const SPOT_NODE: Record<string, string> = { minnow: 'minnow_shoal', pike: 'pike_pool', tunny: 'tunny_run', voideel: 'void_eel_rift' };
const nodeOf = (o: WorldObject): string | null =>
  o.t === 'tree' ? `${o.k}_tree` : o.t === 'rock' ? `${o.k}_rock` : o.t === 'spot' ? SPOT_NODE[o.k ?? ''] ?? null : o.t === 'flax' ? 'flax_patch' : null;
/** Mining sometimes turns up a rough gem as well, the start of every orb. */
const GEM_CHANCE = 1 / 60;
const TOOL_NAME: Record<string, string> = { axe: 'an axe', pickaxe: 'a pickaxe', harpoon: 'a harpoon', net: 'a small net', rod: 'a fishing rod', hammer: 'a hammer', knife: 'a fletching knife', needle: 'a needle and thread', tinderbox: 'a tinderbox' };
const SKILL_OF_TOOL: Record<string, string> = { axe: 'woodcutting', pickaxe: 'mining', harpoon: 'fishing' };

export class Gameplay {
  readonly data = new Map<number, PlayerData>();
  readonly ground = new Map<number, GroundItem>();
  readonly depleted = new Map<number, number>();
  readonly fires = new Map<number, number>();
  private groundSeq = 1;
  readonly combat: Combat;
  private pending = new Set<Promise<unknown>>();

  constructor(private readonly engine: GameEngine, private readonly items: ItemService, private readonly game: GameData, private readonly rand: () => number = Math.random, readonly modes: { emberOut(characterId: number): Promise<void> } = { emberOut: async () => {} }) {
    this.combat = new Combat(engine, this, game, rand);
  }

  private get world(): World {
    return this.engine.world;
  }
  say(p: PlayerState, text: string, kind: 'game' | 'good' | 'bad' | 'level' = 'game') {
    p.send({ t: 'msg', text, kind });
  }
  private level(d: PlayerData, skill: string) {
    return levelForXp(d.xp[skill] ?? 0);
  }
  private sendItems(p: PlayerState, d: PlayerData) {
    p.send({ t: 'items', inv: d.inv.inventory.flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])), equip: d.inv.equipment.flatMap((s, i) => (s ? [[i, s.item] as [number, string]] : [])) });
  }
  private sendBank(p: PlayerState, d: PlayerData) {
    p.send({ t: 'bank', slots: d.inv.bank.flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])) });
  }
  /** Runs item work for one player strictly in order, and tracks it so tests and shutdown can wait for it. */
  private queue<T>(p: PlayerState, d: PlayerData, work: () => Promise<T>) {
    const run = d.chain.then(work).catch((err: unknown) => {
      if (err instanceof L.ItemError) this.say(p, err.message, 'bad');
      else throw err;
    });
    d.chain = run.catch(() => {});
    this.pending.add(run);
    run.finally(() => this.pending.delete(run)).catch(() => {});
    return run;
  }
  private mutate<T>(p: PlayerState, d: PlayerData, change: (c: L.Containers, xp: Record<string, number>) => T, after?: (r: T) => unknown) {
    return this.queue(p, d, async () => {
      const { result, state } = await this.items.mutate(d.characterId, change);
      d.inv = state;
      this.sendItems(p, d);
      if (d.bankTile !== null) this.sendBank(p, d);
      await after?.(result);
      return result;
    });
  }
  async grantXp(p: PlayerState, d: PlayerData, skill: string, gained: number) {
    const before = this.level(d, skill);
    const total = await this.items.addXp(d.characterId, skill, gained);
    d.xp[skill] = total;
    p.send({ t: 'xp', skill, gained, total });
    const after = this.level(d, skill);
    if (after > before) this.say(p, `Your ${skill} level is now ${after}.`, 'level');
  }
  /** Resolves when every queued item change has finished. */
  async idle() {
    while (this.pending.size) await Promise.allSettled([...this.pending]);
  }

  async join(p: PlayerState, characterId: number, hp: number, mode: AccountMode = 'wayfarer') {
    const [inv, xp] = await Promise.all([this.items.load(characterId), this.items.xp(characterId)]);
    const d: PlayerData = { characterId, mode, danger: false, inv, xp, hp: Math.max(1, Math.min(hp, levelForXp(xp.hitpoints ?? 0))), action: null, bankTile: null, bankPending: false, groundSeen: new Set(), chain: Promise.resolve() };
    this.data.set(p.id, d);
    this.combat.join(p);
    this.sendItems(p, d);
    p.send({ t: 'skills', xp: Object.fromEntries(Object.entries(xp).map(([k, v]) => [k, Math.floor(v)])), hp: d.hp });
    const changes: [number, 'depleted' | 'fire'][] = [...[...this.depleted.keys()].map((k) => [k, 'depleted'] as [number, 'depleted']), ...[...this.fires.keys()].map((k) => [k, 'fire'] as [number, 'fire'])];
    if (changes.length) p.send({ t: 'objects', changes });
  }
  async leave(id: number) {
    const d = this.data.get(id);
    await d?.chain;
    this.combat.leave(id);
    this.data.delete(id);
    return d;
  }
  hpOf(id: number) {
    return this.data.get(id)?.hp;
  }
  onMove(id: number) {
    this.combat.stop(id);
    const d = this.data.get(id);
    if (d) {
      d.action = null;
      d.bankTile = null;
      d.bankPending = false;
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
  private walkNextTo(p: PlayerState, tile: number) {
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
    let best = -1;
    const skill = SKILL_OF_TOOL[kind];
    for (const s of [...d.inv.inventory, d.inv.equipment[0]]) {
      const t = s && this.game.itemMap.get(s.item)?.tool;
      if (t && t.kind === kind && (!skill || this.level(d, skill) >= t.level)) best = Math.max(best, t.tier);
    }
    return best;
  }
  /** A tool the player carries but is not yet skilled enough to use, for a helpful message. */
  private toolTooHard(d: PlayerData, kind: string) {
    const skill = SKILL_OF_TOOL[kind];
    for (const s of d.inv.inventory) {
      const t = s && this.game.itemMap.get(s.item)?.tool;
      if (t && t.kind === kind && skill && this.level(d, skill) < t.level) return { name: this.game.itemMap.get(s!.item)!.name, skill, level: t.level };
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
    if (!d) return;
    switch (pk.t) {
      case 'interact': return this.interact(p, d, pk.objectId);
      case 'item': return this.itemAction(p, d, pk.slot, pk.action);
      case 'unequip': return void this.mutate(p, d, (c) => L.unequip(c, pk.slot));
      case 'swap': return void this.mutate(p, d, (c) => L.moveSlot(c, pk.from, pk.to));
      case 'bank': return this.bank(p, d, pk.action, pk.slot, pk.qty);
      case 'pickup': return this.pickup(p, d, pk.groundId);
      case 'make': return this.make(p, d, pk.recipe);
      case 'attack': return this.combat.attack(p, pk.npcId);
      case 'style': return this.combat.setStyle(p.id, pk.style as Style);
      default:
    }
  }

  private interact(p: PlayerState, d: PlayerData, tile: number) {
    if (tile < 0 || tile >= this.world.W * this.world.H) return;
    const o = this.objectAt(tile);
    const fire = this.fires.has(tile);
    if (!o && !fire) return this.say(p, 'There is nothing there.', 'bad');
    if (!this.walkNextTo(p, tile)) return this.say(p, "You can't reach that.", 'bad');
    const now = this.engine.tick;
    if (fire || o?.t === 'range') d.action = { kind: 'cook', tile, started: now };
    else if (o?.t === 'furnace') d.action = { kind: 'smelt', tile, started: now };
    else if (o?.t === 'chest' || (o?.t === 'npc' && o.k === 'banker')) {
      d.bankTile = tile;
      d.action = null;
      if (this.adjacent(p, tile, BANK_REACH) && !p.path.length) this.openBank(p, d);
      else d.bankPending = true;
    }
    else if (o && nodeOf(o) && this.game.nodes.some((n) => n.key === nodeOf(o))) d.action = { kind: 'gather', tile, node: nodeOf(o)!, started: now };
    else if (o?.t === 'anvil') this.say(p, 'Choose something to forge.');
    else if (o?.t === 'altar') this.say(p, 'Choose a staff and an orb to socket together.');
    else if (o?.t === 'loom') this.say(p, 'Choose a thread to weave into cloth.');
    else if (o?.t === 'shrine') this.say(p, `The ${o.k} shrine hums. Bring a blank orb to charge it.`);
    else this.say(p, 'Nothing interesting happens.');
  }

  private openBank(p: PlayerState, d: PlayerData) {
    this.sendBank(p, d);
  }

  private itemAction(p: PlayerState, d: PlayerData, slot: number, action: 'eat' | 'equip' | 'drop' | 'light') {
    const s = d.inv.inventory[slot];
    if (!s) return this.say(p, 'There is nothing there.', 'bad');
    if (action === 'eat') {
      const max = this.level(d, 'hitpoints');
      if (d.hp >= max) return this.say(p, "You're not hungry.");
      return void this.mutate(p, d, (c) => L.eat(this.game, c, slot), (heal) => {
        d.hp = Math.min(max, d.hp + heal);
        p.send({ t: 'hp', hp: d.hp, max });
        this.say(p, `You eat the ${this.game.itemMap.get(s.item)?.name.toLowerCase()}.`, 'good');
      });
    }
    if (action === 'equip') return void this.mutate(p, d, (c, xp) => L.equip(this.game, c, slot, xp));
    if (action === 'drop') {
      const def = this.game.itemMap.get(s.item);
      if (def && !def.tradeable) return this.say(p, 'You should keep that.', 'bad');
      const at = { x: p.x, y: p.y };
      return void this.mutate(p, d, (c) => L.takeSlot(c, slot), (stack) => {
        this.spawnGround(stack.item, stack.qty, at.x, at.y, p.id);
      });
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

  private bank(p: PlayerState, d: PlayerData, action: 'open' | 'deposit' | 'withdraw' | 'deposit_all', slot?: number, qty?: number | 'all') {
    if (d.bankTile === null || !this.adjacent(p, d.bankTile, BANK_REACH)) return this.say(p, 'You need to be at a bank.', 'bad');
    if (action === 'open') return this.openBank(p, d);
    if (action === 'deposit_all') return void this.mutate(p, d, (c) => {
      for (let i = 0; i < c.inventory.length; i++) if (c.inventory[i]) L.deposit(this.game, c, i, 'all');
    });
    if (slot === undefined) return;
    if (action === 'deposit') return void this.mutate(p, d, (c) => L.deposit(this.game, c, slot, qty ?? 1));
    return void this.mutate(p, d, (c) => L.withdraw(this.game, c, slot, qty ?? 1));
  }

  private pickup(p: PlayerState, d: PlayerData, id: number) {
    const g = this.ground.get(id);
    if (!g || (g.owner !== p.id && this.engine.tick < g.publicAt)) return this.say(p, 'That is gone.', 'bad');
    if (g.owner !== p.id && d.mode === 'lone_hearth') return this.say(p, 'A Lone Hearth only takes what they earned themselves.', 'bad');
    if (Math.max(Math.abs(p.x - g.x), Math.abs(p.y - g.y)) > 1) {
      const path = this.world.findPath(p.x, p.y, (x, y) => Math.max(Math.abs(x - g.x), Math.abs(y - g.y)) <= 1, 20_000);
      if (!path) return this.say(p, "You can't reach that.", 'bad');
      p.path = path;
      return this.say(p, 'Walk next to it, then pick it up.');
    }
    this.ground.delete(id);
    this.queue(p, d, async () => {
      try {
        const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, g.item, g.qty));
        d.inv = state;
        this.sendItems(p, d);
      } catch (err) {
        this.ground.set(id, g);
        throw err;
      }
    });
  }

  /**
   * Makes one item from a recipe chosen by the player: forging at an anvil, fletching and crafting
   * from the pack, or socketing an orb into a staff at an arcane altar.
   */
  private make(p: PlayerState, d: PlayerData, key: string) {
    const r = this.game.recipes.find((x) => x.key === key && ['anvil', 'pack', 'altar', 'loom', 'shrine'].includes(x.station));
    if (!r || !r.output) return this.say(p, "You can't make that.", 'bad');
    if (r.station === 'anvil' && this.nearbyObject(p, 'anvil') === null) return this.say(p, 'You need to be next to an anvil.', 'bad');
    if (r.station === 'altar' && this.nearbyObject(p, 'altar') === null) return this.say(p, 'You need to be at an arcane altar.', 'bad');
    if (r.station === 'loom' && this.nearbyObject(p, 'loom') === null) return this.say(p, 'You need to be at a loom.', 'bad');
    if (r.station === 'shrine') {
      const at = this.nearbyObject(p, 'shrine');
      if (at === null || this.objectAt(at)?.k !== r.shrine) return this.say(p, `You need to be at the ${r.shrine} shrine.`, 'bad');
    }
    if (r.tool && this.hasTool(d, r.tool) < 0) return this.say(p, `You need ${TOOL_NAME[r.tool]}.`, 'bad');
    if (this.level(d, r.skill) < r.level) return this.say(p, `You need ${r.skill[0]!.toUpperCase()}${r.skill.slice(1)} level ${r.level}.`, 'bad');
    const missing = r.inputs.find((i) => L.countOf(d.inv, i.item) < i.qty);
    if (missing) return this.say(p, `You need ${missing.qty} × ${this.game.itemMap.get(missing.item)?.name.toLowerCase()}.`, 'bad');
    const out = this.game.itemMap.get(r.output.item)!;
    this.mutate(p, d, (c) => {
      for (const i of r.inputs) L.removeFromInventory(c, i.item, i.qty);
      L.addToInventory(this.game, c, r.output!.item, r.output!.qty);
    }, () => {
      const verb = r.station === 'anvil' ? 'forge' : r.station === 'altar' ? 'socket the orb and make' : r.station === 'shrine' ? 'charge' : r.station === 'loom' ? 'weave' : r.skill === 'fletching' ? 'carve' : r.output!.item === 'blank_orb' ? 'cut' : 'stitch';
      this.say(p, `You ${verb} ${/^[aeiou]/i.test(out.name) ? 'an' : 'a'} ${out.name}.`, 'good');
      return this.grantXp(p, d, r.skill, r.xp);
    });
  }
  private nearbyObject(p: PlayerState, t: string) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tile = (p.y + dy) * this.world.W + p.x + dx;
      if (this.world.inBounds(p.x + dx, p.y + dy) && this.objectAt(tile)?.t === t) return tile;
    }
    return null;
  }

  /** Grants XP in order with the player's other item work. */
  awardXp(p: PlayerState, d: PlayerData, skill: string, amount: number) {
    return this.queue(p, d, () => this.grantXp(p, d, skill, amount));
  }
  /** Stops whatever skilling the player was doing. */
  cancelAction(id: number) {
    const d = this.data.get(id);
    if (d) {
      d.action = null;
      d.bankPending = false;
    }
  }
  /** Puts an item on the ground, private to `owner` at first. */
  spawnGround(item: string, qty: number, x: number, y: number, owner: number) {
    const id = this.groundSeq++;
    this.ground.set(id, { id, item, qty, x, y, owner, publicAt: this.engine.tick + GROUND_PRIVATE_TICKS, goneAt: this.engine.tick + GROUND_PRIVATE_TICKS + GROUND_PUBLIC_TICKS });
    return id;
  }
  /** Takes coins from the pack and drops them where the player fell. */
  /** Empties the whole pack onto the ground where the player fell (the Deepwild rule). */
  dropPack(p: PlayerState, d: PlayerData, x: number, y: number, owner: number) {
    return this.mutate(p, d, (c) => {
      // Untradeable keepsakes stay with you; everything else falls.
      const out: { item: string; qty: number }[] = [];
      c.inventory = c.inventory.map((s) => {
        if (!s || this.game.itemMap.get(s.item)?.tradeable === false) return s;
        out.push({ item: s.item, qty: s.qty });
        return null;
      });
      return out;
    }, (stacks) => {
      for (const s of stacks) this.spawnGround(s.item, s.qty, x, y, owner);
    });
  }
  loseCoins(p: PlayerState, d: PlayerData, qty: number, x: number, y: number) {
    return this.mutate(p, d, (c) => L.removeFromInventory(c, 'coins', qty), () => this.spawnGround('coins', qty, x, y, p.id));
  }

  /** Called once per tick by the engine after movement. */
  tick() {
    const now = this.engine.tick;
    this.combat.tick();
    for (const [tile, at] of this.depleted) if (now >= at) {
      this.depleted.delete(tile);
      this.broadcastObject(tile, 'ready');
    }
    for (const [tile, at] of this.fires) if (now >= at) {
      this.fires.delete(tile);
      this.broadcastObject(tile, 'none');
    }
    for (const [id, g] of this.ground) if (now >= g.goneAt) this.ground.delete(id);
    for (const p of this.engine.players.values()) {
      const d = this.data.get(p.id);
      if (!d) continue;
      const danger = inDeepwild(this.world, p.x, p.y);
      if (danger !== d.danger) {
        d.danger = danger;
        p.send({ t: 'zone', danger, name: danger ? DEEPWILD_NAME : '' });
        this.say(p, danger ? 'You enter the Deepwild. Other players can attack you here, and if you fall you drop your whole pack.' : 'You leave the Deepwild.', danger ? 'bad' : 'good');
      }
      if (d.action && !p.path.length) this.runAction(p, d, d.action);
      if (d.bankPending && !p.path.length && d.bankTile !== null) {
        d.bankPending = false;
        if (this.adjacent(p, d.bankTile, BANK_REACH)) this.openBank(p, d);
      }
      this.syncGround(p, d);
    }
  }

  private syncGround(p: PlayerState, d: PlayerData) {
    const now = this.engine.tick;
    const add: [number, string, number, number, number][] = [];
    const seen = new Set<number>();
    for (const g of this.ground.values()) {
      if (Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)) > VIEW_DISTANCE) continue;
      if (g.owner !== p.id && (now < g.publicAt || d.mode === 'lone_hearth')) continue;
      seen.add(g.id);
      if (!d.groundSeen.has(g.id)) add.push([g.id, g.item, g.qty, g.x, g.y]);
    }
    const gone = [...d.groundSeen].filter((id) => !seen.has(id));
    d.groundSeen = seen;
    if (add.length || gone.length) p.send({ t: 'ground', add, gone });
  }

  /** Chance per attempt. Better tools gather 10% faster per tier, as the spec's compound curve. */
  private chance(level: number, req: number, tier: number) {
    return Math.min(0.95, (0.3 + (level - req) * 0.03) * Math.pow(1.1, Math.max(0, tier - 1)));
  }

  private runAction(p: PlayerState, d: PlayerData, a: Action) {
    const age = this.engine.tick - a.started;
    if (a.kind === 'light') {
      if (age === 0 || age % 3) return;
      const s = d.inv.inventory[a.slot];
      const r = s && this.game.recipes.find((x) => x.station === 'ground' && x.inputs[0]!.item === s.item);
      if (!s || !r) return void (d.action = null);
      if (this.level(d, 'firemaking') < r.level) return (d.action = null), this.say(p, `You need Firemaking level ${r.level}.`, 'bad');
      if (this.rand() > Math.min(0.95, 0.45 + (this.level(d, 'firemaking') - r.level) * 0.04)) return;
      d.action = null;
      const tile = p.y * this.world.W + p.x;
      this.mutate(p, d, (c) => L.removeFromInventory(c, s.item, 1), () => {
        this.fires.set(tile, this.engine.tick + 60 + this.level(d, 'firemaking') * 2);
        this.broadcastObject(tile, 'fire');
        this.say(p, 'The fire catches and the logs begin to burn.', 'good');
        return this.grantXp(p, d, 'firemaking', r.xp);
      });
      return;
    }
    if (!this.adjacent(p, a.tile)) return void (d.action = null);
    if (a.kind === 'gather') {
      const node = this.game.nodes.find((n) => n.key === a.node)!;
      if (this.depleted.has(a.tile)) return (d.action = null), this.say(p, 'There is nothing left here for now.');
      const tier = node.tool === 'hands' ? 1 : this.hasTool(d, node.tool);
      if (tier < 0) {
        d.action = null;
        const hard = this.toolTooHard(d, node.tool);
        return this.say(p, hard ? `You need ${hard.skill[0]!.toUpperCase()}${hard.skill.slice(1)} ${hard.level} to use your ${hard.name.toLowerCase()}.` : `You need ${TOOL_NAME[node.tool]} for that.`, 'bad');
      }
      const lv = this.level(d, node.skill);
      if (lv < node.level) return (d.action = null), this.say(p, `You need ${node.skill} level ${node.level}.`, 'bad');
      if (!a.announced) (a.announced = true), this.say(p, node.skill === 'fishing' ? 'You start fishing.' : node.skill === 'mining' ? 'You swing your pickaxe at the rock.' : node.skill === 'crafting' ? 'You start picking flax.' : 'You swing your axe at the tree.');
      const every = node.skill === 'fishing' ? 5 : 4;
      if (age === 0 || age % every || this.rand() > this.chance(lv, node.level, tier)) return;
      const deplete = this.rand() < node.depleteChance;
      const gem = node.skill === 'mining' && this.rand() < GEM_CHANCE;
      this.mutate(p, d, (c) => {
        L.addToInventory(this.game, c, node.product, 1);
        if (gem) L.addToInventory(this.game, c, 'rough_gem', 1);
      }, () => {
        if (gem) this.say(p, 'You find a rough gem in the rock!', 'good');
        this.say(p, `You get some ${this.game.itemMap.get(node.product)?.name.toLowerCase()}.`);
        if (deplete && node.respawnTicks) {
          this.depleted.set(a.tile, this.engine.tick + node.respawnTicks);
          this.broadcastObject(a.tile, 'depleted');
          for (const [, od] of this.data) if (od.action && 'tile' in od.action && od.action.tile === a.tile) od.action = null;
        }
        return this.grantXp(p, d, node.skill, node.xp);
      }).then((r) => r === undefined && (d.action = null));
      return;
    }
    if (a.kind === 'cook' || a.kind === 'smelt') {
      if (age === 0 || age % 4) return;
      const lv = (s: string) => this.level(d, s);
      const candidates = this.game.recipes.filter((r) => (a.kind === 'cook' ? r.station === 'range_or_fire' : r.station === 'furnace') && lv(r.skill) >= r.level && r.inputs.every((i) => L.countOf(d.inv, i.item) >= i.qty));
      const r = a.kind === 'smelt' ? candidates.sort((x, y) => y.level - x.level)[0] : candidates[0];
      if (!r) return (d.action = null), this.say(p, a.kind === 'cook' ? 'You have nothing you can cook.' : 'You have no ore you can smelt.', 'bad');
      const burnt = !!r.failItem && !!r.stopFailLevel && lv(r.skill) < r.stopFailLevel && this.rand() < ((r.stopFailLevel - lv(r.skill)) / (r.stopFailLevel - r.level + 1)) * (this.fires.has(a.tile) ? 0.55 : 0.45);
      this.mutate(p, d, (c) => {
        for (const i of r.inputs) L.removeFromInventory(c, i.item, i.qty);
        if (burnt) L.addToInventory(this.game, c, r.failItem!, 1);
        else if (r.output) L.addToInventory(this.game, c, r.output.item, r.output.qty);
      }, () => {
        if (burnt) return this.say(p, 'You burn it.', 'bad');
        this.say(p, `You make ${this.game.itemMap.get(r.output!.item)?.name.toLowerCase()}.`);
        return this.grantXp(p, d, r.skill, r.xp);
      });
    }
  }
}
