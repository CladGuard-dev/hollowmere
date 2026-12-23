/**
 * Attack spells and Focus. The server decides every part of it: what is armed, whether the shards and Focus
 * are there, what a spell does to a creature, and what comes back. A staff's own strike stays free; a spell
 * only replaces it when it can be paid for in full.
 */
import {
  ATTACK_SPELLS, FOCUS_TICKS, SHARD_OF, focusMax, levelForXp, spellPower,
  type ClientPacket, type MagicElement, type ServerPacket, type ShardKey,
} from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { AttackProfile, Monster } from './combat.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import { createMemoryMagic, freshMagic, type MagicRow, type MagicStore } from './magicStore.js';

export type MagicPacket = Extract<ClientPacket, { t: 'magic' }>;
/** A spell that has been paid for and is on its way. */
export interface Cast { tier: number; element: MagicElement; profile: AttackProfile }
/** What spells have left on a creature, each as the tick it wears off. */
export interface Held { rooted: number; chilled: number; sluggish: number; silenced: number; sundered: number; burn: number; burnBy: number; burnDamage: number }

const MIN_CAST_TICKS = 3;

interface Mine { row: MagicRow; focus: number; short: string | null; linkUntil: number; linkSpent: Map<ShardKey, number> }

export class Magic {
  protected readonly mine = new Map<number, Mine>();
  readonly held = new Map<number, Held>();

  constructor(
    protected readonly engine: GameEngine, protected readonly gp: Gameplay, protected readonly items: ItemService, protected readonly game: GameData,
    protected readonly store: MagicStore = createMemoryMagic(), protected readonly rand: () => number = Math.random,
  ) {}

  private level(d: PlayerData, skill: string) {
    return levelForXp(d.xp[skill] ?? 0);
  }

  async join(p: PlayerState, d: PlayerData) {
    const row = await this.store.load(d.characterId).catch((err: unknown) => {
      this.engine.log.error({ err, player: p.id }, 'magic state unreadable');
      return freshMagic();
    });
    if (this.gp.data.get(p.id) !== d) return;
    const max = focusMax(this.level(d, 'magic'));
    this.mine.set(p.id, { row, focus: Math.min(max, row.focus ?? max), short: null, linkUntil: 0, linkSpent: new Map() });
    this.send(p);
  }
  async leave(id: number, d: PlayerData) {
    const m = this.mine.get(id);
    if (!m) return;
    this.mine.delete(id);
    m.row.focus = m.focus;
    await this.store.save(d.characterId, m.row).catch((err: unknown) => this.engine.log.error({ err, player: id }, 'magic state not saved'));
  }
  protected save(p: PlayerState, d: PlayerData, m: Mine) {
    this.gp.bg(p, this.store.save(d.characterId, { ...m.row, focus: m.focus, sigils: [...m.row.sigils] }));
  }

  protected packet(p: PlayerState): ServerPacket | null {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d) return null;
    return {
      t: 'magic', spell: m.row.spell, focus: m.focus, max: focusMax(this.level(d, 'magic')), sigils: m.row.sigils,
      wick: null, wickMs: 0, vial: null, vialMs: 0, ward: 0, linkMs: 0, homeMs: 0, recall: false,
    };
  }
  send(p: PlayerState) {
    const pk = this.packet(p);
    if (pk) p.send(pk);
  }

  handle(p: PlayerState, d: PlayerData, pk: MagicPacket) {
    const m = this.mine.get(p.id);
    if (!m) return;
    if (pk.action === 'spell') return this.arm(p, d, m, Number(pk.key));
  }

  /** The element of the staff in hand: undefined with no staff, null with one that has no orb. */
  protected staff(d: PlayerData) {
    const w = d.inv.equipment[0];
    const e = w ? this.game.itemMap.get(w.item)?.equip : undefined;
    if (e?.weaponType !== 'staff') return undefined;
    return { element: (e.element ?? null) as MagicElement | null, tier: this.game.itemMap.get(w!.item)!.look?.tier ?? 1 };
  }

  private arm(p: PlayerState, d: PlayerData, m: Mine, tier: number) {
    const spell = ATTACK_SPELLS[tier - 1];
    if (tier !== 0 && !spell) return;
    if (spell && this.level(d, 'magic') < spell.level) return this.gp.say(p, `You need Magic level ${spell.level} for ${spell.name}.`, 'bad');
    m.row.spell = tier;
    m.short = null;
    this.save(p, d, m);
    this.send(p);
    const el = this.staff(d)?.element;
    if (!spell) return this.gp.say(p, 'Your staff strikes on its own, and costs nothing.');
    if (el) return this.gp.say(p, `${spell.name} readied: your next attacks cast it.`, 'good');
    this.gp.say(p, `${spell.name} readied. Wield a staff with an orb to cast it.`);
  }

  /**
   * Called as a player with a staff is about to strike. Returns the armed spell, already paid for, or null
   * and the strike goes on free.
   */
  cast(p: PlayerState, d: PlayerData, base: AttackProfile): Cast | null {
    const m = this.mine.get(p.id);
    const staff = this.staff(d);
    const spell = m && ATTACK_SPELLS[m.row.spell - 1];
    if (!m || !spell || !staff?.element || this.level(d, 'magic') < spell.level) return null;
    const shard = SHARD_OF[staff.element];
    const why = L.countOf(d.inv, shard) < spell.shards ? `${this.game.itemMap.get(shard)!.name.toLowerCase()}s` : m.focus < spell.focus ? 'Focus' : null;
    if (why) {
      if (m.short !== why) this.gp.say(p, `Not enough ${why} for ${spell.name}. Your staff strikes on its own.`, 'bad');
      m.short = why;
      return null;
    }
    m.short = null;
    m.focus -= spell.focus;
    this.spend(p, d, m, shard, spell.shards);
    this.send(p);
    const tier = m.row.spell, el = staff.element;
    const profile: AttackProfile = {
      ...base,
      element: el,
      shot: el,
      maxHit: Math.round(base.maxHit * spellPower(tier)),
      speed: Math.max(MIN_CAST_TICKS, base.speed - (tier === 1 && el === 'air' ? 1 : 0)),
      pierce: tier === 7 || tier === 8 ? 0.2 : 0,
    };
    return { tier, element: el, profile };
  }

  /** Takes shards from the pack. */
  protected spend(p: PlayerState, d: PlayerData, m: Mine, shard: ShardKey, qty: number) {
    if (m.linkUntil > this.engine.tick) m.linkSpent.set(shard, (m.linkSpent.get(shard) ?? 0) + qty);
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const { state } = await this.items.mutate(d.characterId, (c) => L.removeFromInventory(c, shard, qty));
      d.inv = state;
      this.gp.sendItems(p, d);
    }));
  }

  /* ----- what a spell does to the creature it strikes ----- */

  protected effects(id: number) {
    let h = this.held.get(id);
    if (!h) this.held.set(id, (h = { rooted: 0, chilled: 0, sluggish: 0, silenced: 0, sundered: 0, burn: 0, burnBy: 0, burnDamage: 0 }));
    return h;
  }
  /** Extra accuracy of this cast against this creature. */
  accuracy(c: Cast, m: Monster) {
    return c.tier === 2 && m.def.weakness === c.element ? Math.round(c.profile.accuracy * 1.1) : c.profile.accuracy;
  }
  defenceFactor(id: number) {
    return (this.held.get(id)?.sundered ?? 0) > this.engine.tick ? 0.95 : 1;
  }
  /** A spell has landed for `dmg` on a creature that may now be dead. */
  landed(p: PlayerState, m: Monster, dmg: number, c: Cast) {
    if (dmg <= 0) return;
    const { tier, element: el } = c;
    if (!m.dead) this.afflict(p, m, tier, el);
    // Spells that reach past their target strike other creatures only, never players.
    const others = (range: number, limit: number) => this.gp.combat.around(m, range).slice(0, limit);
    if (tier === 8) for (const o of others(1, 8)) { this.gp.combat.harm(p, o, this.gp.combat.strike(c.profile, o), el); if (!o.dead) this.afflict(p, o, tier, el); }
    else if (el === 'air' && (tier === 4 || tier === 7)) for (const o of others(2, tier === 4 ? 1 : 2)) this.gp.combat.harm(p, o, Math.max(1, Math.round(dmg * 0.6)), el);
  }
  private afflict(p: PlayerState, m: Monster, tier: number, el: MagicElement) {
    const h = this.effects(m.id), now = this.engine.tick;
    const stagger = () => void (m.timer += 2);
    if (tier === 1) {
      if (el === 'water') h.chilled = now + 5;
      else if (el === 'earth') stagger();
      else if (el === 'fire') Object.assign(h, { burn: now + 2, burnBy: p.id, burnDamage: 1 });
    } else if (tier === 3) {
      if (el === 'earth') h.sundered = now + 10;
      else if (el === 'water') h.chilled = now + 5;
    } else if (tier === 5) {
      if (el === 'fire') Object.assign(h, { burn: now + 3, burnBy: p.id, burnDamage: 2 });
      else if (el === 'earth') h.silenced = now + 8;
    } else if (tier === 6 && el === 'water') h.sluggish = now + 10;
    else if (tier === 8) {
      stagger();
      if (el === 'water') h.chilled = h.sluggish = now + 10;
      else if (el === 'earth') h.sundered = h.silenced = now + 10;
      else if (el === 'fire') Object.assign(h, { burn: now + 3, burnBy: p.id, burnDamage: 2 });
    }
  }
  /** A creature that dies or gives up the fight forgets it all. */
  forget(id: number) {
    this.held.delete(id);
  }

  tick() {
    const now = this.engine.tick;
    for (const [id, h] of this.held) {
      if (h.burn >= now) {
        const m = this.gp.combat.monsters.get(id), by = this.engine.players.get(h.burnBy);
        if (m && !m.dead && by) this.gp.combat.harm(by, m, h.burnDamage);
      } else if (Math.max(h.rooted, h.chilled, h.sluggish, h.silenced, h.sundered) <= now) this.held.delete(id);
    }
    for (const p of this.engine.players.values()) this.regen(p, now);
  }
  protected regen(p: PlayerState, now: number) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d) return;
    const max = focusMax(this.level(d, 'magic'));
    const gain = now % FOCUS_TICKS === 0 ? 1 : 0;
    if (gain && m.focus < max) {
      m.focus = Math.min(max, m.focus + gain);
      this.send(p);
    }
  }
}
