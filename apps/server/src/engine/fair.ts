import type { GameData } from '@hollowmere/game-data';
import { CANDY_MARK, FAIR_DISCOUNT, FAIR_INGREDIENT_PRICE, FAIR_LAMP_XP, FAIR_SKILLS, FAIR_STALL, VIEW_DISTANCE, fairOpen, fairPrice, fairYear, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { fairLayout, type FairLayout } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { FairRow, FairStore } from './fairStore.js';

type FairPacket = Extract<ClientPacket, { t: 'fair' }>;

/** Every number that decides how the fair plays. Ticks are 600 ms. */
export const FAIR = {
  THROW_RANGE: 8,
  THROW_EVERY_TICKS: 4,
  HIT_CHANCE: 0.75,
  THIEF_HITS: 3,
  IMPS: 3,
  IMP_HOP_TICKS: 8,
  /** Pelting the same person pays again only after this long. */
  PAIR_TICKS: 100,
  BAKE_EVERY_TICKS: 4,
  BAKE_TOKENS: 2,
  BAKE_XP: 30,
  CIDER_TICKS: 1000,
  CIDER_FIRE: 1.15,
  WICK_TICKS: 3000,
  WARM_TICKS: 500,
} as const;

/* quest flags */
const BRAM = 1, SPRIG = 2, WICK = 4;
const REWARDS: [string, number][] = [['frostbeard_hood', 1], ['wintumber_cape', 1], ['yule_cracker', 2], ['soul_wick', 1], ['cider_vial', 1]];
const WHO: Record<string, string> = { yule: 'Elder Yule', bram: 'Master Baker Bram', quartermaster: 'Quartermaster Ilse' };
const RECIPES: Record<string, { needs: string[]; makes: string; line: string }> = {
  oven: { needs: ['festive_flour', 'dried_currants', 'winter_apple'], makes: 'mince_pie', line: 'You draw a mince pie from the oven.' },
  keg: { needs: ['winter_apple', 'dried_currants'], makes: 'mulled_ale', line: 'You draw a tankard of mulled ale.' },
};
const STORES: Record<string, string> = { flour: 'festive_flour', currants: 'dried_currants', apples: 'winter_apple' };

interface Imp { id: number; pad: number }
interface Mine { row: FairRow; lastThrow: number; lastBake: number; cider: number; wick: number }

/**
 * The Solstice Fair (15 December to 5 January). The server decides every part of it: the date, the quest,
 * each snowball, every token. The client is only told what to draw.
 */
export class Fair {
  readonly layout: FairLayout;
  open = false;
  readonly imps: Imp[] = [];
  private readonly mine = new Map<number, Mine>();
  private readonly walking = new Map<number, string>();
  private readonly pairs = new Map<string, number>();

  constructor(
    private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly items: ItemService, private readonly game: GameData,
    private readonly store: FairStore, private readonly rand: () => number = Math.random, private readonly clock: () => number = Date.now,
  ) {
    this.layout = fairLayout(engine.world.data);
    for (let i = 0; i < FAIR.IMPS; i++) this.imps.push({ id: i, pad: i });
    this.open = !fairOpen(this.clock());
    this.check();
  }

  private forced: 'dates' | 'open' | 'shut' = 'dates';
  /** The owner opens or shuts the fair out of season, or hands it back to its dates. */
  force(mode: 'dates' | 'open' | 'shut') {
    this.forced = mode;
    this.turn();
  }

  /** Opens or packs up as it should be now, and tells everyone if that changed. */
  private turn() {
    if (!this.check()) return;
    for (const p of this.engine.players.values()) {
      this.send(p);
      this.gp.say(p, this.open ? 'Snow is falling: the Solstice Fair has opened in Thistlecombe.' : 'The Solstice Fair has packed up.', 'level');
    }
  }

  private check() {
    const open = this.forced === 'dates' ? fairOpen(this.clock()) : this.forced === 'open';
    if (open === this.open) return false;
    this.open = open;
    this.engine.world.overlay = open ? this.layout.blocked : null;
    return true;
  }

  async join(p: PlayerState, d: PlayerData) {
    const row = await this.store.load(d.characterId, fairYear(this.clock()));
    if (this.gp.data.get(p.id) !== d) return;
    this.mine.set(p.id, { row, lastThrow: -100, lastBake: -100, cider: 0, wick: 0 });
    this.send(p);
    if (row.candy) this.gp.sendItems(p, d);
    if (this.open && !this.gp.newArrival(d)) this.gp.say(p, 'The Solstice Fair is open in Thistlecombe. The sleigh by Hollowmere well will take you.', 'level');
  }
  leave(id: number) {
    this.mine.delete(id);
    this.walking.delete(id);
    delete this.engine.players.get(id)?.warmUntil;
  }
  onMove(id: number) {
    this.walking.delete(id);
  }

  private packet(p: PlayerState): ServerPacket | null {
    const m = this.mine.get(p.id);
    if (!m) return null;
    const t = this.engine.tick, left = (at: number | undefined) => Math.max(0, (at ?? 0) - t) * 600;
    return {
      t: 'fair', open: this.open, step: m.row.step, tokens: m.row.tokens, lamp: m.row.lampDue, done: m.row.doneYear !== null, candy: m.row.candy, hits: m.row.hits,
      warm: left(p.warmUntil), cider: left(m.cider), wick: left(m.wick),
      imps: this.imps.map((i) => [i.id, this.layout.impPads[i.pad]!.x, this.layout.impPads[i.pad]!.y]),
    };
  }
  private send(p: PlayerState) {
    const pk = this.packet(p);
    if (pk) p.send(pk);
  }
  private talk(p: PlayerState, who: string, lines: string[], show?: 'stall' | 'lamp' | 'finale') {
    p.send({ t: 'fairTalk', who, lines, ...(show ? { show } : {}) });
  }

  /* ----- what others ask of the fair ----- */

  /** Whether the fair's quest has ever been finished: a finished year is kept through later fairs. */
  finished(id: number) {
    return (this.mine.get(id)?.row.doneYear ?? null) !== null;
  }
  wickLit(id: number) {
    return (this.mine.get(id)?.wick ?? 0) > this.engine.tick;
  }
  /** How much harder a fire spell hits for someone whose staff orb is coated in cider. */
  fireBoost(id: number) {
    return (this.mine.get(id)?.cider ?? 0) > this.engine.tick ? FAIR.CIDER_FIRE : 1;
  }
  /** The worn gear as others should draw it. */
  dress(id: number, eq: (string | null)[]) {
    const w = eq[0];
    if (w && this.mine.get(id)?.row.candy && this.game.itemMap.get(w)?.equip?.weaponType === 'staff') eq[0] = w + CANDY_MARK;
    return eq;
  }
  ate(p: PlayerState, item: string) {
    if (item !== 'mince_pie' && item !== 'half_mince_pie' && item !== 'mulled_ale') return;
    p.warmUntil = this.engine.tick + FAIR.WARM_TICKS;
    this.gp.say(p, 'A festive warmth spreads through you: your breath comes back a little faster.', 'good');
    this.send(p);
  }
  async earn(p: PlayerState, d: PlayerData, n: number) {
    const m = this.mine.get(p.id);
    if (!m) return;
    m.row.tokens = await this.store.earn(d.characterId, n);
    this.send(p);
  }

  /* ----- packets ----- */

  handle(p: PlayerState, d: PlayerData, pk: FairPacket) {
    const m = this.mine.get(p.id);
    if (!m || !pk.key && pk.action !== 'throw') return;
    if (pk.action === 'use') return this.use(p, d, m, pk.key!);
    if (!this.open) return this.gp.say(p, 'The fair has packed up until December.', 'bad');
    if (pk.action === 'tap') return this.tap(p, d, pk.key!);
    if (pk.action === 'buy') return this.buy(p, d, m, pk.key!);
    if (pk.action === 'lamp') return this.lamp(p, d, m, pk.key!);
    return this.throwAt(p, d, m, pk);
  }

  private tap(p: PlayerState, d: PlayerData, key: string) {
    const spot = this.layout.spots.get(key);
    if (!spot) return;
    d.action = null;
    this.walking.delete(p.id);
    if (!this.gp.walkNextTo(p, spot.y * this.engine.world.W + spot.x)) return this.gp.say(p, "You can't reach that.", 'bad');
    if (p.path.length) this.walking.set(p.id, key);
    else this.arrive(p, d, key);
  }

  private beside(p: PlayerState, key: string, reach = 2) {
    const s = this.layout.spots.get(key)!;
    return Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y)) <= reach;
  }

  /** One thing at a time for each player, in order with their other item work. */
  private work(p: PlayerState, d: PlayerData, job: () => Promise<void>) {
    void this.gp.queue(p, d, job).catch((err: unknown) => {
      if (err instanceof L.ItemError) return this.gp.say(p, err.code === 'inventory_full' ? 'You need more room in your pack.' : err.message, 'bad');
      this.engine.log.error({ err, player: p.id }, 'fair action failed');
      this.gp.say(p, 'That did not work. Try again in a moment.', 'bad');
    });
  }

  private async pack(p: PlayerState, d: PlayerData, change: (c: L.Containers) => void, reason: string, also?: Parameters<ItemService['mutate']>[3]) {
    const { state } = await this.items.mutate(d.characterId, change, reason, also);
    d.inv = state;
    this.gp.sendItems(p, d);
  }

  private async move(p: PlayerState, d: PlayerData, change: Partial<Omit<FairRow, 'tokens'>>) {
    await this.store.save(d.characterId, change);
    Object.assign(this.mine.get(p.id)!.row, change);
    this.send(p);
  }

  private arrive(p: PlayerState, d: PlayerData, key: string) {
    if (key === 'sleigh' || key === 'sleigh_home') return this.ride(p, d, key);
    const m = this.mine.get(p.id);
    if (!m) return;
    this.work(p, d, async () => {
      const row = m.row, say = (t: string, k: 'game' | 'good' | 'bad' = 'game') => this.gp.say(p, t, k);
      const who = WHO[key] ?? '';
      if (key === 'yule' || key === 'pine') {
        if (row.step === 0 && key === 'yule') {
          await this.move(p, d, { step: 1 });
          return this.talk(p, who, ['"Frost Imps! They have run off with all three Ember-Bells: Brass, Silver and Gold."', '"Without them the Great Pine stays dark, and it is a long winter in the dark. Will you fetch them home?"', '"Start with Master Bram at the bakery. He swears the Brass Bell went down his cellar."']);
        }
        if (row.step === 4) return this.finish(p, d, m);
        if (row.step === 5 && row.lampDue) return this.talk(p, 'Elder Yule', ['"Your lamp is still waiting. Which craft will you light with it?"'], 'lamp');
        if (key === 'pine') return say(row.step === 5 ? 'The Great Pine burns gold above the square.' : 'The Great Pine stands tall and dark.');
        return this.talk(p, who, [row.step === 5 ? '"Look at her shine. Thistlecombe will remember this."' : '"Three bells, friend. The pine is waiting."']);
      }
      if (key === 'bram') {
        if (row.step === 1 && !(row.flags & BRAM)) {
          await this.move(p, d, { flags: row.flags | BRAM });
          return this.talk(p, who, ['"The little wretch froze my cellar shut behind it. Padlock and all."', '"Take this festival match to the iron. Thaw it, and the bell is yours."']);
        }
        return this.talk(p, who, ['"Flour, currants and apples from the crates. The ovens are hot, and the keg draws a fine mulled ale."']);
      }
      if (key === 'cellar') {
        if (row.step === 1 && row.flags & BRAM) {
          await this.move(p, d, { step: 2 });
          return say('The match hisses, the ice cracks, and you haul the Brass Bell up from the dark.', 'good');
        }
        return say(row.step >= 2 ? 'Meltwater drips into the empty cellar.' : 'The hatch is locked, and furred with ice.');
      }
      if (key === 'drift') {
        if (L.countOf(d.inv, 'snowball_sack')) return say('Your sack is already full of snowballs. It never runs out.');
        await this.pack(p, d, (c) => L.addToInventory(this.game, c, 'snowball_sack', 1), 'fair.sack');
        return say('You scoop up a Snowball Sack. Tap an imp to pelt it.', 'good');
      }
      if (key === 'thief') return say(row.step === 2 ? 'The imp sneers from its snowbank, the Silver Bell in its claws. Pelt it with snowballs.' : 'A trampled snowbank.');
      if (key === 'bough') {
        if (row.step === 3 && !(row.flags & SPRIG)) {
          await this.move(p, d, { flags: row.flags | SPRIG });
          return say('You snap off a frost-pine sprig. Dip it in the tallow pot.', 'good');
        }
        return say('A bough heavy with snow.');
      }
      if (key === 'tallow') {
        if (row.step === 3 && row.flags & SPRIG && !(row.flags & WICK)) {
          await this.move(p, d, { flags: row.flags | WICK });
          return say('The sprig drinks the tallow and takes a cold blue flame. You have a soul wick. Light the shed lantern.', 'good');
        }
        return say('A pot of rendered festival tallow.');
      }
      if (key === 'shed') {
        if (row.step === 3 && row.flags & WICK) {
          await this.move(p, d, { step: 4 });
          return say('Blue light floods the rafters. There, wedged in the beams: the Gold Bell! Take all three to Elder Yule.', 'good');
        }
        return say(row.step >= 4 ? 'The shed lantern still glows.' : 'The shed is black as a well. Something glints in the rafters.');
      }
      if (key === 'quartermaster' || key === 'stall') return this.talk(p, WHO.quartermaster!, ['"Hearth Tokens buy what coin cannot. Pelt imps, bake, and pull crackers."'], 'stall');
      if (key === 'oven2') key = 'oven';
      const store = STORES[key];
      if (store) {
        const name = this.game.itemMap.get(store)!.name.toLowerCase();
        await this.pack(p, d, (c) => {
          L.removeFromInventory(c, 'coins', FAIR_INGREDIENT_PRICE);
          L.addToInventory(this.game, c, store, 1);
        }, 'fair.ingredient');
        return say(`You pay ${FAIR_INGREDIENT_PRICE} coins for a measure of ${name}.`, 'good');
      }
      const recipe = RECIPES[key];
      if (recipe) {
        if (this.engine.tick - m.lastBake < FAIR.BAKE_EVERY_TICKS) return say('Not so fast. Let it warm.');
        if (recipe.needs.some((n) => !L.countOf(d.inv, n))) return say(`You need ${recipe.needs.map((n) => this.game.itemMap.get(n)!.name.toLowerCase()).join(', ')}. The crates nearby have them.`, 'bad');
        m.lastBake = this.engine.tick;
        await this.pack(p, d, (c) => {
          for (const n of recipe.needs) L.removeFromInventory(c, n, 1);
          L.addToInventory(this.game, c, recipe.makes, 1);
        }, 'fair.bake');
        say(recipe.line, 'good');
        await this.earn(p, d, FAIR.BAKE_TOKENS);
        return this.gp.earnXp(p, d, 'cooking', FAIR.BAKE_XP);
      }
      if (key === 'giftstall') return say('Ribbons, candied peel and carved toys, none of them for sale to grown folk.');
      if (key === 'bonfire') return say('The solstice bonfire roars over Varnholt Common.');
      if (key.startsWith('lamp')) return say('A brass lantern sways on its hook.');
    });
  }

  private ride(p: PlayerState, d: PlayerData, from: string) {
    if (!this.open) return;
    if (this.engine.tick - d.pvpAt < 17) return this.gp.say(p, "The driver will not set off while someone is attacking you.", 'bad');
    const to = this.layout.spots.get(from === 'sleigh' ? 'sleigh_home' : 'sleigh')!;
    const land = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: to.x + dx!, y: to.y + dy! })).find((t) => this.engine.world.passable(t.x, t.y))!;
    this.gp.combat.stop(p.id);
    d.action = null;
    this.engine.teleport(p.id, land.x, land.y);
    this.gp.say(p, from === 'sleigh' ? 'The sleigh carries you home to Hollowmere.' : 'Bells jingle, snow flies, and the sleigh sets you down in Thistlecombe.', 'good');
  }

  private finish(p: PlayerState, d: PlayerData, m: Mine) {
    const year = fairYear(this.clock());
    return this.pack(p, d, (c) => {
      for (const [item, qty] of REWARDS) L.addToInventory(this.game, c, item, qty);
    }, 'fair.quest', (tx) => this.store.save(d.characterId, { step: 5, lampDue: true, doneYear: year }, tx)).then(() => {
      Object.assign(m.row, { step: 5, lampDue: true, doneYear: year });
      this.send(p);
      this.talk(p, 'Elder Yule', ['"Hang them low, all three. Now, stand back..."', '"Light! Light over Thistlecombe! Take these, with the thanks of every hearth here."'], 'finale');
    }, (err: unknown) => {
      if (!(err instanceof L.ItemError)) throw err;
      this.talk(p, 'Elder Yule', ['"You have the bells! Clear six places in your pack first: I will not have your gifts trodden into the snow."']);
    });
  }

  private lamp(p: PlayerState, d: PlayerData, m: Mine, skill: string) {
    if (!(FAIR_SKILLS as readonly string[]).includes(skill)) return;
    this.work(p, d, async () => {
      if (!m.row.lampDue) return;
      await this.move(p, d, { lampDue: false });
      await this.gp.grantXp(p, d, skill, FAIR_LAMP_XP);
      this.gp.say(p, `The lamp burns down to nothing: ${FAIR_LAMP_XP} ${skill} experience is yours.`, 'level' as 'good');
    });
  }

  private buy(p: PlayerState, d: PlayerData, m: Mine, key: string) {
    const ware = FAIR_STALL.find((w) => w.key === key);
    if (!ware) return;
    if (!this.beside(p, 'quartermaster', 4)) return this.gp.say(p, 'The Quartermaster cannot hear you from there.', 'bad');
    this.work(p, d, async () => {
      const cost = fairPrice(ware.cost, m.row.doneYear !== null);
      let left = m.row.tokens;
      await this.pack(p, d, (c) => {
        for (const item of ware.gives) L.addToInventory(this.game, c, item, 1);
      }, 'fair.buy', async (tx) => void (left = await this.store.spend(tx, d.characterId, cost)));
      m.row.tokens = left;
      this.send(p);
      this.gp.say(p, `You buy: ${ware.name}, for ${cost} Hearth Tokens${cost < ware.cost ? ` (${FAIR_DISCOUNT * 100}% off)` : ''}.`, 'good');
    });
  }

  private use(p: PlayerState, d: PlayerData, m: Mine, item: string) {
    this.work(p, d, async () => {
      if (!L.countOf(d.inv, item)) return;
      const t = this.engine.tick;
      if (item === 'frostbeard_hood' || item === 'frostbeard_cap') {
        const other = item === 'frostbeard_hood' ? 'frostbeard_cap' : 'frostbeard_hood';
        await this.pack(p, d, (c) => {
          L.removeFromInventory(c, item, 1);
          L.addToInventory(this.game, c, other, 1);
        }, 'fair.beard');
        return this.gp.say(p, other === 'frostbeard_cap' ? 'You unhook the frosted beard.' : 'You hook the frosted beard back on.');
      }
      if (item === 'candy_wrap') {
        await this.move(p, d, { candy: !m.row.candy });
        this.gp.sendItems(p, d);
        return this.gp.say(p, m.row.candy ? 'Any wooden staff you wield now looks like a candy cane. Use the wrap again to take it off.' : 'You unwrap your staff.', 'good');
      }
      if (item === 'soul_wick' || item === 'cider_vial') {
        await this.pack(p, d, (c) => L.removeFromInventory(c, item, 1), 'fair.use');
        if (item === 'soul_wick') m.wick = t + FAIR.WICK_TICKS;
        else m.cider = t + FAIR.CIDER_TICKS;
        this.send(p);
        return this.gp.say(p, item === 'soul_wick' ? 'A pale blue-gold light gathers about you for half an hour.' : 'Cinnamon steam curls from your hands: fire spells hit 15% harder for ten minutes.', 'good');
      }
    });
  }

  /* ----- snowballs ----- */

  private inArena(p: { x: number; y: number }) {
    const a = this.layout.arena;
    return Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y)) <= a.r;
  }

  private throwAt(p: PlayerState, d: PlayerData, m: Mine, pk: FairPacket) {
    if (!L.countOf(d.inv, 'snowball_sack')) return this.gp.say(p, 'You have nothing to throw. There is a Snowball Sack at the drift.', 'bad');
    const now = this.engine.tick;
    if (now - m.lastThrow < FAIR.THROW_EVERY_TICKS) return;
    const imp = /^imp(\d)$/.exec(pk.key ?? '');
    const foe = pk.target !== undefined && pk.target !== p.id ? this.engine.players.get(pk.target) : undefined;
    const at = foe ?? (imp ? this.layout.impPads[this.imps[Number(imp[1])]?.pad ?? -1] : pk.key === 'thief' ? this.layout.spots.get('thief') : undefined);
    if (!at) return;
    if (Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) > FAIR.THROW_RANGE) return this.gp.say(p, 'That is too far to throw. Get closer.', 'bad');
    if (pk.key === 'thief' && m.row.step !== 2) return;
    m.lastThrow = now;
    d.action = null;
    const hit = this.rand() < FAIR.HIT_CHANCE;
    const shot: ServerPacket = { t: 'snowball', from: p.id, x: at.x, y: at.y, hit };
    for (const o of this.engine.playersWithin(p.x, p.y, VIEW_DISTANCE)) o.send(shot);
    if (!hit) return;
    if (foe) {
      this.gp.say(foe, `${p.name} catches you with a snowball.`);
      const pair = `${p.id}:${foe.id}`;
      if (this.inArena(p) && this.inArena(foe) && now - (this.pairs.get(pair) ?? -Infinity) >= FAIR.PAIR_TICKS) {
        this.pairs.set(pair, now);
        this.work(p, d, () => this.earn(p, d, 1));
      }
    } else if (imp) {
      this.hop(this.imps[Number(imp[1])]!);
      this.work(p, d, () => this.earn(p, d, 1));
    } else {
      this.work(p, d, async () => {
        if (m.row.step !== 2) return;
        const hits = m.row.hits + 1;
        if (hits >= FAIR.THIEF_HITS) {
          await this.move(p, d, { hits, step: 3 });
          return this.gp.say(p, 'The imp tumbles shrieking off its snowbank and the Silver Bell drops at your feet!', 'good');
        }
        await this.move(p, d, { hits });
        this.gp.say(p, `A hit! (${hits} of ${FAIR.THIEF_HITS})`, 'good');
      });
    }
  }

  private hop(imp: Imp) {
    const used = new Set(this.imps.map((i) => i.pad));
    const free = this.layout.impPads.map((_, i) => i).filter((i) => !used.has(i));
    if (free.length) imp.pad = free[Math.floor(this.rand() * free.length)]!;
    for (const o of this.engine.playersWithin(this.layout.arena.x, this.layout.arena.y, VIEW_DISTANCE)) this.send(o);
  }

  /* ----- the clock ----- */

  tick() {
    const now = this.engine.tick;
    if (now % 100 === 0) this.turn();
    if (!this.open) return;
    if (now % FAIR.IMP_HOP_TICKS === 0 && this.engine.playersWithin(this.layout.arena.x, this.layout.arena.y, VIEW_DISTANCE).length) this.hop(this.imps[Math.floor(this.rand() * this.imps.length)]!);
    for (const [pid, key] of this.walking) {
      const p = this.engine.players.get(pid), d = this.gp.data.get(pid);
      if (p && d && p.path.length) continue;
      this.walking.delete(pid);
      if (p && d && this.beside(p, key, 1)) this.arrive(p, d, key);
    }
  }
}
