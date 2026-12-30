import { baseKey, partUsed } from '@hollowmere/game-data';
/**
 * Attack spells and Focus. The server decides every part of it: what is armed, whether the shards and Focus
 * are there, what a spell does to a creature, and what comes back. A staff's own strike stays free; a spell
 * only replaces it when it can be paid for in full.
 */
import { merchantPays } from '@hollowmere/shared';
import {
  ATTACK_SPELLS, FOCUS_TICKS, GILDING_RATE, HOME_CHANNEL_TICKS, HOME_COOLDOWN_MS, HOME_TOWN, ROOT_TICKS, SHARD_OF, SIGILS, SOUL_LINK_REFUND, SOUL_LINK_TICKS, SOUL_WICK_SAVE, VIAL_TICKS, WICKS, vialOf, FOCUS_WICK_TICKS, socketsFor, TICK_MS, WARD_TICKS, WYRD_SPELLS, focusMax, levelForXp, spellPower,
  type SigilKey, type WyrdKey, type WyrdSpell,
  type ClientPacket, type MagicElement, type ServerPacket, type ShardKey,
} from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import { deepwildLevel } from '@hollowmere/world';
import { depthTier } from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { AttackProfile, Monster } from './combat.js';
import type { GameEngine, PlayerState } from './engine.js';
import { TELEPORT_COMBAT_TICKS, type Gameplay, type PlayerData } from './gameplay.js';
import { createMemoryMagic, freshMagic, type MagicRow, type MagicStore } from './magicStore.js';

export type MagicPacket = Extract<ClientPacket, { t: 'magic' }>;
/** A spell that has been paid for and is on its way. */
export interface Cast { tier: number; element: MagicElement; profile: AttackProfile; sigils: Set<string> }
/** What spells have left on a creature, each as the tick it wears off. */
export interface Held { rooted: number; chilled: number; sluggish: number; silenced: number; sundered: number; burn: number; burnBy: number; burnDamage: number }

const MIN_CAST_TICKS = 3;
const MEND_EVERY = 10;
const MEND_REACH = 2;
const TIMBER_LOGS = 5;
/** Creatures too great to be rooted. */
const BOSSES = new Set(['stone_warden']);

/** How many knives, darts or bolts one vial coats. */
const DIP_BUNDLE = 50;
interface Mine {
  row: MagicRow; focus: number; short: string | null; linkUntil: number; linkSpent: Map<ShardKey, number>;
  wardHp: number; wardUntil: number; nextMend: number; channel: number | null; from: { x: number; y: number } | null; gates: string; busy: boolean;
}

export class Magic {
  protected readonly mine = new Map<number, Mine>();
  readonly held = new Map<number, Held>();

  constructor(
    protected readonly engine: GameEngine, protected readonly gp: Gameplay, protected readonly items: ItemService, protected readonly game: GameData,
    protected readonly store: MagicStore = createMemoryMagic(), protected readonly rand: () => number = Math.random, protected readonly clock: () => number = Date.now,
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
    this.mine.set(p.id, { row, focus: Math.min(max, row.focus ?? max), short: null, linkUntil: 0, linkSpent: new Map(), wardHp: 0, wardUntil: 0, nextMend: 0, channel: null, from: null, gates: JSON.stringify(this.gates(d)), busy: false });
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
      wick: m.row.wick, wickMs: m.row.wickTicks * TICK_MS, vial: m.row.vial, vialMs: m.row.vialTicks * TICK_MS,
      ward: m.wardUntil > this.engine.tick ? m.wardHp : 0,
      linkMs: Math.max(0, m.linkUntil - this.engine.tick) * TICK_MS,
      homeMs: Math.max(0, (m.row.homeReadyAt?.getTime() ?? 0) - this.clock()),
      recall: !!m.from, gates: this.gates(d),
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
    if (pk.action === 'cast') {
      const spell = WYRD_SPELLS.find((s) => s.key === pk.key);
      if (spell) this.wyrd(p, d, m, spell, pk);
    }
    if (pk.action === 'use' && pk.slot !== undefined) return this.use(p, d, m, pk.slot);
    if (pk.action === 'unsocket') return this.unsocket(p, d, m, String(pk.key));
  }

  /** A crafted wick burning in the staff. */
  wickBurning(id: number) {
    return (this.mine.get(id)?.row.wickTicks ?? 0) > 0;
  }

  /* ----- sigils and soul wicks ----- */

  /** Sigils that count right now: as many as the staff in hand has sockets for. */
  private sigils(d: PlayerData, m: Mine) {
    const st = this.staff(d);
    return new Set(st ? m.row.sigils.slice(0, socketsFor(st.tier)) : []);
  }
  private shardSave(p: PlayerState, m: Mine, sigils: Set<string>) {
    const wick = Math.max(m.row.wickTicks > 0 ? WICKS[m.row.wick!]?.save ?? 0 : 0, this.gp.fair?.wickLit(p.id) ? SOUL_WICK_SAVE : 0);
    return 1 - (1 - wick) * (sigils.has('sigil_save') ? 0.9 : 1);
  }

  /** Takes one item out of a pack slot, then records what it became. */
  private consume(p: PlayerState, d: PlayerData, m: Mine, slot: number, key: string, then: () => void) {
    m.busy = true;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const { state } = await this.items.mutate(d.characterId, (c) => {
        if (c.inventory[slot]?.item !== key) throw new L.ItemError('moved', 'That is no longer there.');
        L.takeQty(c, slot, 1);
      }, `magic.use`);
      d.inv = state;
      then();
      this.save(p, d, m);
      this.gp.sendItems(p, d);
      this.send(p);
    }).finally(() => { m.busy = false; }));
  }
  /** Coats the orb with a vial that is not in the pack (the Vial Satchel). `spend` takes it from wherever it is. */
  async coat(p: PlayerState, d: PlayerData, key: string, spend: () => Promise<void>) {
    const m = this.mine.get(p.id), vial = vialOf(key);
    if (!m || !vial) return false;
    if (this.missile(d)) {
      if (!this.dips(p, d, vial)) return false;
      await spend();
      this.dipped(p, m, key, vial);
      this.save(p, d, m);
      this.send(p);
      return true;
    }
    if (this.staff(d)?.element !== vial.element) {
      this.gp.say(p, `Wield a staff with a ${vial.element} orb to coat.`, 'bad');
      return false;
    }
    await spend();
    this.coated(p, m, key, vial);
    this.save(p, d, m);
    this.send(p);
    return true;
  }
  private coated(p: PlayerState, m: Mine, key: string, vial: NonNullable<ReturnType<typeof vialOf>>) {
    m.row.vial = key;
    const worn = this.gp.data.get(p.id);
    m.row.vialTicks = worn && this.gp.has(worn, 'long_vial') ? Math.round(VIAL_TICKS * 1.1) : VIAL_TICKS;
    this.gp.say(p, `You coat the orb: ${vial.element} magic hits ${Math.round(vial.bonus * 100)}% harder for ten minutes.`, 'good');
  }
  /** What is in the hand, if it is something a vial can be poured over: thrown blades, or the great crossbow. */
  private missile(d: PlayerData) {
    const key = d.inv.equipment[0]?.item;
    const type = key ? this.game.itemMap.get(key)?.equip?.weaponType : undefined;
    if (type === 'knife' || type === 'dart') return { key: key!, type, ammo: key! };
    return key && baseKey(key) === 'cinder_coil_crossbow' ? { key, type: 'crossbow' as const, ammo: null } : null;
  }
  /** A vial coats a bundle: fifty knives or darts, or fifty bolts (fire or earth only). Says why it cannot. */
  private dips(p: PlayerState, d: PlayerData, vial: NonNullable<ReturnType<typeof vialOf>>) {
    const w = this.missile(d)!;
    const no = (why: string) => (this.gp.say(p, why, 'bad'), false);
    if (w.ammo) {
      if (L.countOf(d.inv, w.ammo) + 1 < DIP_BUNDLE) return no(`A vial coats a bundle of ${DIP_BUNDLE}: carry more of what you are throwing.`);
      return true;
    }
    if (vial.element !== 'fire' && vial.element !== 'earth') return no('Only fire or earth will take on a bolt.');
    const bolts = d.inv.inventory.reduce((n, s) => n + (s && this.game.itemMap.get(s.item)?.ammo?.kind === 'bolt' ? s.qty : 0), 0);
    return bolts >= DIP_BUNDLE || no(`A vial coats a bundle of ${DIP_BUNDLE} bolts: carry more.`);
  }
  private dipped(p: PlayerState, m: Mine, key: string, vial: NonNullable<ReturnType<typeof vialOf>>) {
    // kept apart from an orb's coating by the prefix, which no staff reads
    m.row.vial = `dip:${key}`;
    const worn = this.gp.data.get(p.id);
    m.row.vialTicks = worn && this.gp.has(worn, 'long_vial') ? Math.round(VIAL_TICKS * 1.1) : VIAL_TICKS;
    this.gp.say(p, `You coat your weapon: it strikes as ${vial.element} for ten minutes.`, 'good');
  }
  /** Whether a Leyline vial is at work for them: it keeps the cold and damp out (engine/living.ts). */
  coatedNow(id: number) {
    return (this.mine.get(id)?.row.vialTicks ?? 0) > 0;
  }
  /** The element a coating lends to a thrown blade or the great crossbow, if one is on it. */
  dipElement(id: number, weapon: string) {
    const m = this.mine.get(id);
    const vial = m && m.row.vialTicks > 0 && m.row.vial?.startsWith('dip:') ? vialOf(m.row.vial.slice(4)) : null;
    if (!vial) return undefined;
    const type = this.game.itemMap.get(weapon)?.equip?.weaponType;
    if (type === 'knife' || type === 'dart') return vial.element;
    return baseKey(weapon) === 'cinder_coil_crossbow' && (vial.element === 'fire' || vial.element === 'earth') ? vial.element : undefined;
  }
  private use(p: PlayerState, d: PlayerData, m: Mine, slot: number) {
    const key = d.inv.inventory[slot]?.item;
    if (m.busy || !key) return;
    const wick = WICKS[key], sigil = SIGILS[key as SigilKey];
    const name = this.game.itemMap.get(key)!.name.toLowerCase();
    const vial = vialOf(key);
    if (vial) {
      if (this.missile(d)) return this.dips(p, d, vial) ? this.consume(p, d, m, slot, key, () => this.dipped(p, m, key, vial)) : undefined;
      if (this.staff(d)?.element !== vial.element) return this.gp.say(p, `Wield a staff with a ${vial.element} orb to coat.`, 'bad');
      return this.consume(p, d, m, slot, key, () => this.coated(p, m, key, vial));
    }
    if (wick) {
      return this.consume(p, d, m, slot, key, () => {
        m.row.wick = key;
        m.row.wickTicks = wick.ticks;
        this.gp.say(p, `The ${name} catches: ${Math.round(wick.save * 100)}% of casts spare their shards and Focus returns faster.`, 'good');
      });
    }
    if (!sigil) return;
    const st = this.staff(d);
    const sockets = st ? socketsFor(st.tier) : 0;
    if (!sockets) return this.gp.say(p, 'Wield a staff of yew or better: lesser woods hold no sigils.', 'bad');
    if (m.row.sigils.includes(key)) return this.gp.say(p, `The ${sigil.name} sigil is already set.`, 'bad');
    if (m.row.sigils.length >= sockets) return this.gp.say(p, `This staff holds ${sockets} sigil${sockets > 1 ? 's' : ''}. Take one out first.`, 'bad');
    return this.consume(p, d, m, slot, key, () => {
      m.row.sigils.push(key);
      this.gp.say(p, `You set the ${sigil.name} sigil into your staff.`, 'good');
    });
  }
  private unsocket(p: PlayerState, d: PlayerData, m: Mine, key: string) {
    if (m.busy || !m.row.sigils.includes(key)) return;
    if (d.inv.inventory.every((s) => s)) return this.gp.say(p, 'Your pack is full.', 'bad');
    m.busy = true;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const sigils = m.row.sigils.filter((k) => k !== key);
      const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, key, 1), 'magic.unsocket',
        (tx) => this.store.save(d.characterId, { ...m.row, focus: m.focus, sigils }, tx));
      d.inv = state;
      m.row.sigils = sigils;
      this.gp.sendItems(p, d);
      this.send(p);
    }).finally(() => { m.busy = false; }));
  }
  /** How much harder this element hits for someone whose staff orb is coated. */
  vialBoost(id: number, element: string | null | undefined) {
    const m = this.mine.get(id);
    const vial = m && m.row.vialTicks > 0 ? vialOf(m.row.vial!) : null;
    return vial && vial.element === element ? 1 + vial.bonus : 1;
  }
  private dryVial(p: PlayerState, m: Mine) {
    if (m.row.vialTicks <= 0 || --m.row.vialTicks > 0) return;
    this.gp.say(p, m.row.vial?.startsWith('dip:') ? 'The vial on your weapon has dried away.' : 'The vial on your orb has dried away.');
    m.row.vial = null;
    this.send(p);
  }
  private burnWick(p: PlayerState, m: Mine) {
    if (m.row.wickTicks <= 0 || --m.row.wickTicks > 0) return;
    this.gp.say(p, `Your ${this.game.itemMap.get(m.row.wick!)!.name.toLowerCase()} gutters out.`);
    m.row.wick = null;
    this.send(p);
  }

  /* ----- the Wyrd book: utility spells, all paid in astral shards ----- */

  /** What is left to do before a Renown- or deed-locked spell opens, by spell. */
  private gates(d: PlayerData) {
    const out: Record<string, string> = {};
    const renown = this.gp.renownOf(d);
    for (const s of WYRD_SPELLS) {
      // A deed that is not in the game yet cannot be asked for: Renown stands in until it is.
      const deed = s.deed ? this.game.deedMap.get(s.deed) : undefined;
      if (deed) { if (!d.deeds.get(deed.id)?.done) out[s.key] = `Finish ${deed.name}`; }
      else if (s.renown && renown < s.renown) out[s.key] = `${s.renown} Renown needed`;
    }
    return out;
  }

  private ready(p: PlayerState, d: PlayerData, m: Mine, s: WyrdSpell) {
    const no = (why: string) => (this.gp.say(p, why, 'bad'), false);
    if (this.gp.reach(d, 'magic') < s.level) return no(this.gp.needs(d, 'magic', s.level));
    const gate = this.gates(d)[s.key];
    if (gate) return no(`${s.name}: ${gate}.`);
    if (L.countOf(d.inv, 'astral_shard') < s.shards) return no(`${s.name} takes ${s.shards} astral shard${s.shards > 1 ? 's' : ''}.`);
    if (m.focus < s.focus) return no(`Not enough Focus for ${s.name}.`);
    return true;
  }

  /** Takes the price and, in the same change to the pack, makes whatever the spell makes. */
  private pay(p: PlayerState, d: PlayerData, m: Mine, s: WyrdSpell, make: (c: L.Containers) => void = () => {}, done: () => void = () => {}, within?: Parameters<ItemService['mutate']>[3]) {
    m.busy = true;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const { state } = await this.items.mutate(d.characterId, (c) => {
        if (s.shards) L.removeFromInventory(c, 'astral_shard', s.shards);
        make(c);
      }, `magic.${s.key}`, within);
      d.inv = state;
      if (m.linkUntil > this.engine.tick && s.shards) m.linkSpent.set('astral_shard', (m.linkSpent.get('astral_shard') ?? 0) + s.shards);
      m.focus = Math.max(0, m.focus - s.focus);
      this.gp.sendItems(p, d);
      done();
      this.send(p);
      if (s.xp) await this.gp.earnXp(p, d, 'magic', s.xp);
    }).finally(() => { m.busy = false; }));
  }

  private wyrd(p: PlayerState, d: PlayerData, m: Mine, s: WyrdSpell, pk: MagicPacket) {
    if (m.busy || !this.ready(p, d, m, s)) return;
    const no = (why: string) => this.gp.say(p, why, 'bad');
    const now = this.engine.tick;
    const key: WyrdKey = s.key;
    if (key === 'homeward') {
      if ((m.row.homeReadyAt?.getTime() ?? 0) > this.clock()) return no(`Homeward Call is still resting: ${Math.ceil((m.row.homeReadyAt!.getTime() - this.clock()) / 60_000)} min.`);
      const why = this.teleportBlocked(p, d);
      if (why) return no(why);
      p.path = [];
      this.gp.combat.stop(p.id);
      this.gp.cancelAction(p.id);
      m.channel = now + HOME_CHANNEL_TICKS;
      return this.gp.say(p, 'You begin the Homeward Call. Stand still.');
    }
    if (key === 'lesser_gilding' || key === 'greater_gilding') {
      const stack = pk.slot === undefined ? null : d.inv.inventory[pk.slot];
      const item = stack && this.game.itemMap.get(stack.item);
      if (!item) return no('Choose something in your pack to gild.');
      const worth = Math.floor(item.value * GILDING_RATE[key]);
      if (item.key === 'coins' || partUsed(item.key) || !item.tradeable || worth < 1 || merchantPays(this.gp.soldToday(d), worth, this.gp.fullPurse(d)) < 1) return no(`The ${item.name.toLowerCase()} will not turn to gold.`);
      let purse: ReturnType<Gameplay['merchantSale']> | null = null;
      return this.pay(p, d, m, s, (c) => {
        if (c.inventory[pk.slot!]?.item !== item.key) throw new L.ItemError('moved', 'That is no longer there.');
        L.takeQty(c, pk.slot!, 1);
        purse = this.gp.merchantSale(d, worth);
        L.addToInventory(this.game, c, 'coins', purse.paid);
      }, () => { const sale = purse as ReturnType<Gameplay['merchantSale']> | null; if (!sale) return; this.gp.say(p, `The ${item.name.toLowerCase()} turns to ${sale.paid} coins.`, 'good'); }, async (tx) => (purse as ReturnType<Gameplay['merchantSale']> | null)?.save(tx));
    }
    if (key === 'bind_roots') {
      const target = this.gp.combat.fighters.get(p.id)?.target;
      const mon = target == null ? undefined : this.gp.combat.monsters.get(target);
      if (!mon || mon.dead) return no('Attack a creature first; the roots take the one you are fighting.');
      if (BOSSES.has(mon.def.key)) return no(`The ${mon.def.name.toLowerCase()} is too great to be bound.`);
      if (!this.gp.combat.inReach(p.x, p.y, mon.x, mon.y, 10)) return no('It is out of your reach.');
      return this.pay(p, d, m, s, undefined, () => {
        this.effects(mon.id).rooted = this.engine.tick + ROOT_TICKS;
        this.gp.say(p, `Brambles burst up and hold the ${mon.def.name.toLowerCase()}.`, 'good');
      });
    }
    if (key === 'mend') {
      const who = pk.target === undefined || pk.target === p.id ? p : this.engine.players.get(pk.target);
      const od = who && this.gp.data.get(who.id);
      if (!who || !od) return no('There is nobody there.');
      if (who !== p && Math.max(Math.abs(who.x - p.x), Math.abs(who.y - p.y)) > MEND_REACH) return no(`Stand closer to ${who.name}.`);
      if (now < m.nextMend) return no('Your hands are still tingling. A moment.');
      const max = this.level(od, 'hitpoints');
      if (od.hp >= max) return no(who === p ? 'You are not hurt.' : `${who.name} is not hurt.`);
      m.nextMend = now + MEND_EVERY;
      return this.pay(p, d, m, s, undefined, () => {
        const healed = Math.min(max - od.hp, 15 + Math.floor(this.rand() * 16));
        od.hp += healed;
        who.send({ t: 'hp', hp: od.hp, max });
        this.gp.say(p, who === p ? `Your wounds knit: ${healed} Hitpoints.` : `You mend ${who.name} for ${healed} Hitpoints.`, 'good');
        if (who !== p) this.gp.say(who, `${p.name} mends you for ${healed} Hitpoints.`, 'good');
      });
    }
    if (key === 'ward') {
      if (m.wardUntil > now && m.wardHp > 0) return no('A ward is already about you.');
      return this.pay(p, d, m, s, undefined, () => {
        m.wardHp = Math.max(1, Math.floor(this.level(d, 'hitpoints') * 0.2));
        m.wardUntil = this.engine.tick + WARD_TICKS;
        this.gp.say(p, `A crystalline ward closes round you: it will take ${m.wardHp} damage.`, 'good');
      });
    }
    if (key === 'timber_shift') {
      const stack = d.inv.inventory.find((x) => x?.item.endsWith('_logs'));
      if (!stack) return no('You carry no logs.');
      const recipe = this.game.recipes.find((r) => r.key === `fletch_${stack.item.replace('_logs', '')}_shafts`)!;
      if (this.gp.reach(d, 'fletching') < recipe.level) return no(this.gp.needs(d, 'fletching', recipe.level));
      const n = Math.min(TIMBER_LOGS, L.countOf(d.inv, stack.item));
      return this.pay(p, d, m, s, (c) => {
        L.removeFromInventory(c, stack.item, n);
        L.addToInventory(this.game, c, recipe.output!.item, recipe.output!.qty * n);
      }, () => this.gp.say(p, `${n} log${n > 1 ? 's' : ''} split into ${recipe.output!.qty * n} arrow shafts.`, 'good'));
    }
    if (key === 'recall') {
      const to = m.from;
      if (!to) return no('There is nowhere to go back to: teleport somewhere first.');
      const why = this.teleportBlocked(p, d) ?? (deepwildLevel(this.engine.world, to.x, to.y) > 0 ? 'The stone will not carry you into the Deepwild.' : !this.engine.world.passable(to.x, to.y) ? 'Something stands where you were.' : null);
      if (why) return no(why);
      return this.pay(p, d, m, s, undefined, () => {
        const back = { x: p.x, y: p.y };
        this.arrive(p, d, to.x, to.y);
        m.from = back;
        this.gp.say(p, 'The stone pulls you back.', 'good');
      });
    }
    if (m.linkUntil > now) return no('The link is already made.');
    return this.pay(p, d, m, s, undefined, () => {
      m.linkUntil = this.engine.tick + SOUL_LINK_TICKS;
      m.linkSpent.clear();
      this.gp.say(p, 'Aether hums in you: a quarter of what you spend will return.', 'good');
    });
  }

  private teleportBlocked(p: PlayerState, d: PlayerData) {
    if (depthTier(deepwildLevel(this.engine.world, p.x, p.y)) >= 3) return 'The Deepwild\'s grip is too strong here. Head south to the Scrubland.';
    if (this.engine.tick - d.pvpAt < TELEPORT_COMBAT_TICKS) return "You can't leave while someone is attacking you.";
    return null;
  }
  private arrive(p: PlayerState, d: PlayerData, x: number, y: number) {
    this.gp.combat.stop(p.id);
    d.action = null;
    this.engine.teleport(p.id, x, y);
  }
  /** Where a player stood before a teleport, for Waystone Recall. */
  leftFrom(p: PlayerState) {
    const m = this.mine.get(p.id);
    if (!m) return;
    m.from = { x: p.x, y: p.y };
    m.channel = null;
    this.send(p);
  }
  onMove(id: number) {
    const m = this.mine.get(id), p = this.engine.players.get(id);
    if (!m || m.channel === null) return;
    m.channel = null;
    if (p) this.gp.say(p, 'The Homeward Call breaks off.');
  }
  private homeward(p: PlayerState, d: PlayerData, m: Mine) {
    m.channel = null;
    const why = this.teleportBlocked(p, d);
    if (why) return this.gp.say(p, why, 'bad');
    const world = this.engine.world, town = world.data.settlements.find((s) => s.name === HOME_TOWN)!;
    for (let r = 0; r <= 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      if (!world.passable(town.x + dx, town.y + dy)) continue;
      this.leftFrom(p);
      this.arrive(p, d, town.x + dx, town.y + dy);
      m.row.homeReadyAt = new Date(this.clock() + HOME_COOLDOWN_MS);
      this.save(p, d, m);
      this.send(p);
      return this.gp.say(p, `You come home to ${HOME_TOWN}.`, 'good');
    }
  }
  /** What a ward takes of an incoming blow. Returns what gets through. */
  absorb(id: number, dmg: number) {
    const m = this.mine.get(id), p = this.engine.players.get(id);
    if (!m || !p || dmg <= 0) return dmg;
    // a blow also breaks off a channelled call
    if (m.channel !== null) { m.channel = null; this.gp.say(p, 'The blow breaks your Homeward Call.', 'bad'); }
    if (m.wardUntil <= this.engine.tick || m.wardHp <= 0) return dmg;
    const taken = Math.min(m.wardHp, dmg);
    m.wardHp -= taken;
    if (!m.wardHp) this.gp.say(p, 'Your ward shatters.');
    this.send(p);
    return dmg - taken;
  }

  private timers(p: PlayerState, now: number) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d || d.leaving) return;
    if (m.channel !== null && (p.path.length || d.action)) { m.channel = null; this.gp.say(p, 'The Homeward Call breaks off.'); }
    if (m.channel !== null && now >= m.channel) this.homeward(p, d, m);
    if (m.wardUntil === now && m.wardHp > 0) { m.wardHp = 0; this.gp.say(p, 'Your ward fades.'); this.send(p); }
    if (m.linkUntil === now) {
      for (const [shard, spent] of m.linkSpent) {
        const back = Math.ceil(spent * SOUL_LINK_REFUND);
        this.gp.bg(p, this.gp.queue(p, d, async () => {
          const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, shard, back), 'magic.soul_link');
          d.inv = state;
          this.gp.sendItems(p, d);
          this.gp.say(p, `The link returns ${back} ${this.game.itemMap.get(shard)!.name.toLowerCase()}${back > 1 ? 's' : ''}.`, 'good');
        }));
      }
      m.linkSpent.clear();
      this.send(p);
    }
    if (now % 10 === 0) {
      const gates = JSON.stringify(this.gates(d));
      if (gates !== m.gates) { m.gates = gates; this.send(p); }
    }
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
    if (spell && this.gp.reach(d, 'magic') < spell.level) return this.gp.say(p, this.gp.needs(d, 'magic', spell.level), 'bad');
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
    if (!m || !spell || !staff?.element || this.gp.reach(d, 'magic') < spell.level) return null;
    const shard = SHARD_OF[staff.element];
    const why = L.countOf(d.inv, shard) < spell.shards ? `${this.game.itemMap.get(shard)!.name.toLowerCase()}s` : m.focus < spell.focus ? 'Focus' : null;
    if (why) {
      if (m.short !== why) this.gp.say(p, `Not enough ${why} for ${spell.name}. Your staff strikes on its own.`, 'bad');
      m.short = why;
      return null;
    }
    m.short = null;
    if (!(this.gp.has(d, 'choir') && this.rand() < 0.1)) m.focus -= spell.focus;
    const sigils = this.sigils(d, m), save = this.shardSave(p, m, sigils);
    /* the best saving worn counts; they never add up */
    const odds = this.gp.has(d, 'kept_flame') ? 0.15 : this.gp.has(d, 'shard_save') || this.gp.has(d, 'aether_quiver') ? 0.1 : this.gp.has(d, 'ember_thrift') ? 0.07 : 0;
    const kept = odds > 0 && this.rand() < odds;
    if (kept && odds === 0.1 && !this.gp.has(d, 'aether_quiver')) this.gp.wearOut(p, d, 'shard_save');
    if (!kept && (!save || this.rand() >= save)) this.spend(p, d, m, shard, spell.shards);
    this.send(p);
    const tier = m.row.spell, el = staff.element;
    const profile: AttackProfile = {
      ...base,
      element: el,
      shot: el,
      maxHit: Math.round(base.maxHit * spellPower(tier)),
      speed: Math.max(MIN_CAST_TICKS, base.speed - (tier === 1 && el === 'air' ? 1 : 0) - (sigils.has('sigil_swift') ? 1 : 0)),
      pierce: 1 - (tier === 7 || tier === 8 ? 0.8 : 1) * (sigils.has('sigil_pierce') ? 0.85 : 1),
    };
    return { tier, element: el, profile, sigils };
  }

  /** Takes shards from the pack. */
  protected spend(p: PlayerState, d: PlayerData, m: Mine, shard: ShardKey, qty: number) {
    const linked = m.linkUntil > this.engine.tick;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      const { state } = await this.items.mutate(d.characterId, (c) => L.removeFromInventory(c, shard, qty));
      // Only what left the pack is owed back.
      if (linked) m.linkSpent.set(shard, (m.linkSpent.get(shard) ?? 0) + qty);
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
    if (c.sigils.has('sigil_splash') && tier !== 8) for (const o of others(1, 8)) this.gp.combat.harm(p, o, Math.max(1, Math.round(dmg * 0.3)), el);
    const d = c.sigils.has('sigil_leech') ? this.gp.data.get(p.id) : undefined;
    if (d) {
      const max = this.level(d, 'hitpoints'), heal = Math.min(max - d.hp, Math.floor(dmg * 0.1 + this.rand()));
      if (heal > 0) { d.hp += heal; p.send({ t: 'hp', hp: d.hp, max }); }
    }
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
    for (const p of this.engine.players.values()) {
      this.timers(p, now);
      const m = this.mine.get(p.id);
      if (m) { this.burnWick(p, m); this.dryVial(p, m); }
      this.regen(p, now);
    }
  }
  /** Focus handed back by something other than time, such as the Shadow Relicblade. */
  restore(p: PlayerState, amount: number) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d) return;
    const max = focusMax(this.level(d, 'magic'));
    if (m.focus >= max) return;
    m.focus = Math.min(max, m.focus + amount);
    this.send(p);
  }
  private readonly hearthOwed = new Map<number, number>();
  protected regen(p: PlayerState, now: number) {
    const m = this.mine.get(p.id), d = this.gp.data.get(p.id);
    if (!m || !d) return;
    const max = focusMax(this.level(d, 'magic'));
    const lit = m.row.wickTicks > 0 || !!this.gp.fair?.wickLit(p.id);
    const warm = this.gp.has(d, 'hearth_warmth') && this.gp.atPeace(d) && this.gp.byFire(p);
    let gain = (now % FOCUS_TICKS === 0 ? (warm ? 2 : 1) : 0) + (lit && now % FOCUS_WICK_TICKS === 0 ? 1 : 0);
    // the hearth's few per cent add up until they make a whole point
    const extra = gain * (this.gp.hearth.recovery(p.id) - 1) + (this.hearthOwed.get(p.id) ?? 0);
    this.hearthOwed.set(p.id, extra % 1);
    gain += Math.floor(extra);
    if (gain && m.focus < max) {
      m.focus = Math.min(max, m.focus + gain);
      this.send(p);
    }
  }
}
