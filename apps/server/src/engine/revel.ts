import type { GameData } from '@hollowmere/game-data';
import { isWrit, VIEW_DISTANCE, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import { hallOf, inHall, type Hall, type WorldObject } from '@hollowmere/world';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import { CRACKER, YULE_CRACKER, YULE_CROWN_CHANCE, MOTTOES, CROWN_KEYS, REVEL, pickPrize, shareOut, worth, type Share } from './revelRules.js';
import type { RevelStore } from './revelStore.js';

type RevelPacket = Extract<ClientPacket, { t: 'revel' | 'cracker' }>;
interface Balloon { id: number; x: number; y: number; gold: boolean; colour: number; born: number; landAt: number; goesAt: number }
/** What one nearby player has been told, so that only changes are sent. */
interface View { state: string; chest: number; balloons: Set<number> }
/** How far outside the walls the party is still seen and heard. */
const EARSHOT = 16;
/** Ground goods stay public this long (the same as any other drop). */
const PUBLIC_TICKS = 100;
const COLOURS = 5;

/**
 * The Revel Hall. Players give to a chest, a lever starts a countdown, and the chest falls back to the
 * floor as balloons. The server decides every part of it; the database holds whatever is in the chest or
 * in the air (see revelStore), and only what has been burst out of a balloon is in this process alone,
 * as ordinary ground goods.
 */
export class Revel {
  readonly hall: Hall;
  chest: { item: string; qty: number }[] = [];
  /** Set once a party left over from the last run has been put back: until then nothing may start. */
  private ready = false;
  private recovering = false;
  phase: 'idle' | 'countdown' | 'dropping' | 'party' = 'idle';
  readonly balloons = new Map<number, Balloon>();
  private chestVersion = 0;
  private refreshing: Promise<unknown> = Promise.resolve();
  private endsAt = 0;
  private by = '';
  private lastPartyAt = 0;
  private bursting = 0;
  private readonly poppedBy = new Map<number, string>();
  private readonly views = new Map<number, View>();
  /** Players on their way to a balloon, or to the chest or lever. */
  private readonly chasing = new Map<number, number>();
  private readonly walking = new Map<number, 'chest' | 'lever'>();
  private readonly asks = new Map<number, { from: number; until: number; item: string }>();
  private readonly gaveAt = new Map<number, number>();
  private readonly burstAt = new Map<number, number>();
  private readonly askedAt = new Map<number, number>();

  constructor(
    private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly items: ItemService, private readonly game: GameData,
    private readonly store: RevelStore, private readonly rand: () => number = Math.random, private readonly clock: () => number = Date.now,
  ) {
    const hall = hallOf(engine.world.data);
    if (!hall) throw new Error('This world has no Revel Hall.');
    this.hall = hall;
  }

  /** Before anyone is let in: a party cut short by a restart goes back in the chest. */
  async start() {
    try {
      await this.recover();
    } catch (err) {
      // The world still opens with the database down; the hall tries again, and until then stays shut.
      this.engine.log.error({ err }, 'the Revel Hall could not read its chest');
    }
  }

  private async recover() {
    const back = await this.store.recover();
    if (back) this.engine.log.warn({ balloons: back }, 'a drop party was cut short; its balloons are back in the chest');
    this.lastPartyAt = await this.store.lastPartyAt();
    await this.refresh();
    this.ready = true;
  }

  private refresh() {
    const run = this.refreshing.catch(() => {}).then(async () => {
      this.chest = await this.store.list();
      this.chestVersion++;
    });
    this.refreshing = run;
    return run;
  }
  private chestPacket(open?: 'chest' | 'lever'): ServerPacket {
    return { t: 'revelChest', ...(open ? { open } : {}), items: this.chest.map((s) => [s.item, s.qty] as [string, number]), value: worth(this.game, this.chest), min: REVEL.MIN_PARTY_VALUE };
  }
  private cooldownLeft() {
    return Math.max(0, this.lastPartyAt + REVEL.COOLDOWN_MS - this.clock());
  }
  private statePacket(): ServerPacket {
    const t = this.engine.tick;
    if (this.phase === 'countdown') return { t: 'revelState', phase: 'countdown', ms: Math.max(0, this.endsAt - t) * 600, by: this.by };
    if (this.phase !== 'idle') return { t: 'revelState', phase: 'party', ms: 0, by: this.by };
    return { t: 'revelState', phase: 'idle', ms: this.cooldownLeft(), by: '' };
  }
  private near(p: PlayerState, spot: { x: number; y: number }, reach: number = REVEL.REACH) {
    return Math.max(Math.abs(p.x - spot.x), Math.abs(p.y - spot.y)) <= reach;
  }

  /** Taps on things in the hall. True if the tap was the hall's to answer. */
  interact(p: PlayerState, d: PlayerData, tile: number, o: WorldObject): boolean {
    const what = o.t === 'revel' && (o.k === 'chest' || o.k === 'lever') ? o.k : null;
    const host = o.t === 'npc' && (o.k === 'barnaby' || o.k === 'bard');
    if (!what && !host) return false;
    this.chasing.delete(p.id);
    this.walking.delete(p.id);
    d.action = null;
    const x = tile % this.engine.world.W, y = (tile - x) / this.engine.world.W;
    if (!this.near(p, { x, y }, 1) && !this.gp.walkNextTo(p, tile)) {
      this.gp.say(p, "You can't reach that.", 'bad');
      return true;
    }
    if (what) {
      if (p.path.length) this.walking.set(p.id, what);
      else p.send(this.chestPacket(what));
    }
    return true;
  }

  handle(p: PlayerState, d: PlayerData, pk: RevelPacket) {
    if (pk.t === 'cracker') return this.cracker(p, d, pk);
    if (pk.action === 'give') return this.give(p, d, pk.item, pk.qty);
    if (pk.action === 'lever') return this.pull(p, d);
    if (pk.action === 'gift') return this.welcome(p, d);
    if (pk.id !== undefined) this.burst(p, d, pk.id);
  }

  /* ----- the chest ----- */

  private give(p: PlayerState, d: PlayerData, item: string | undefined, qty: number | 'all' | undefined) {
    if (!item || qty === undefined) return;
    if (!this.near(p, this.hall.chest)) return this.gp.say(p, 'Stand by the chest to put something in it.', 'bad');
    const def = this.game.itemMap.get(item);
    if (!def) return;
    if (!def.tradeable || isWrit(def.key)) return this.gp.say(p, `The ${def.name.toLowerCase()} is yours alone. It cannot be given away.`, 'bad');
    const last = this.gaveAt.get(p.id) ?? -Infinity;
    if (this.clock() - last < REVEL.GIVE_EVERY_MS) return this.gp.say(p, 'One thing at a time.', 'bad');
    this.gaveAt.set(p.id, this.clock());
    void this.gp.queue(p, d, async () => {
      let n = 0;
      const { state } = await this.items.mutate(d.characterId, (c) => {
        n = qty === 'all' ? L.countOf(c, item) : qty;
        if (n <= 0) throw new L.ItemError('not_enough', "You don't have any of that.");
        L.removeFromInventory(c, item, n);
      }, 'revel.give', (tx) => this.store.give(tx, { item, qty: n, account: p.id, name: p.name }, { kinds: REVEL.MAX_KINDS, loose: REVEL.MAX_LOOSE, stackable: (k) => !!this.game.itemMap.get(k)?.stackable }));
      d.inv = state;
      this.gp.sendItems(p, d);
      await this.refresh();
      this.gp.say(p, `You give ${n.toLocaleString('en-GB')} × ${def.name.toLowerCase()} to the chest.`, 'good');
      p.send(this.chestPacket());
    }).catch((err: unknown) => {
      this.engine.log.error({ err, player: p.id }, 'gift failed');
      this.gp.say(p, 'The chest would not take that. Try again in a moment.', 'bad');
    });
  }

  private welcome(p: PlayerState, d: PlayerData) {
    if (!this.near(p, this.hall.barnaby)) return this.gp.say(p, 'Master Barnaby cannot hear you from there.', 'bad');
    if (d.mode === 'lone_hearth') return this.gp.say(p, '"A cracker takes two, and a Lone Hearth goes alone. Enjoy the music, friend!"');
    void this.gp.queue(p, d, async () => {
      const { state } = await this.items.mutate(d.characterId, (c) => L.addToInventory(this.game, c, CRACKER, REVEL.GIFT_CRACKERS), 'revel.gift', (tx) => this.store.claimGift(tx, d.characterId, REVEL.GIFT_CRACKERS));
      d.inv = state;
      this.gp.sendItems(p, d);
      this.gp.say(p, `Master Barnaby presses ${REVEL.GIFT_CRACKERS} Revel Crackers into your hands.`, 'good');
    });
  }

  /* ----- the lever ----- */

  private pull(p: PlayerState, d: PlayerData) {
    if (!this.near(p, this.hall.lever)) return this.gp.say(p, 'Stand by the lever to pull it.', 'bad');
    if (!this.ready) return this.gp.say(p, 'The winch is stuck for the moment. Try again shortly.', 'bad');
    if (this.phase !== 'idle') return this.gp.say(p, 'A party is already under way.', 'bad');
    const staff = d.role === 'admin' || d.role === 'moderator';
    const wait = this.cooldownLeft();
    if (wait > 0 && !staff) return this.gp.say(p, `The winch is still being wound. Try again in ${Math.ceil(wait / 60_000)} min.`, 'bad');
    const value = worth(this.game, this.chest);
    if (value < REVEL.MIN_PARTY_VALUE) return this.gp.say(p, `The chest must hold goods worth ${REVEL.MIN_PARTY_VALUE.toLocaleString('en-GB')} coins before the lever will move. It holds ${value.toLocaleString('en-GB')}.`, 'bad');
    this.begin(p.name);
  }

  /** The owner starts a party from the admin page. The goods still come out of the chest. Returns why not, or null. */
  staffStart() {
    if (!this.ready) return 'The winch is stuck for the moment. Try again shortly.';
    if (this.phase !== 'idle') return 'A party is already under way.';
    if (!this.chest.length) return 'The Revel Hall chest is empty. Put goods in it first.';
    this.begin('The Wyrdmere team');
    return null;
  }

  private begin(by: string) {
    this.phase = 'countdown';
    this.endsAt = this.engine.tick + REVEL.COUNTDOWN_TICKS;
    this.by = by;
    this.lastPartyAt = this.clock();
    const text = `${by === 'The Wyrdmere team' ? 'The Wyrdmere team have' : `${by} has`} pulled the lever in the Revel Hall at Hollowmere! Balloons fall in one minute.`;
    for (const o of this.engine.players.values()) o.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text });
  }

  private drop() {
    this.phase = 'dropping';
    this.gp.bg(null, this.store.drop((chest) => shareOut(this.game, chest, this.rand), new Date(this.clock())).then(async (stored) => {
      const tiles = this.floorTiles();
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
      }
      // Never more balloons than floor: any beyond it stay in the database, and go back in the chest at the next start.
      const n = Math.min(stored.length, tiles.length);
      for (let i = 0; i < n; i++) {
        const born = this.engine.tick + Math.floor((i * REVEL.DROP_TICKS) / n);
        this.balloons.set(stored[i]!.id, { id: stored[i]!.id, ...tiles[i]!, gold: stored[i]!.loot.gold, colour: Math.floor(this.rand() * COLOURS), born, landAt: born + REVEL.FALL_TICKS, goesAt: born + REVEL.FALL_TICKS + REVEL.LINGER_TICKS });
      }
      this.phase = n ? 'party' : 'idle';
      await this.refresh();
    }).catch((err: unknown) => {
      this.phase = 'idle';
      this.lastPartyAt = 0;
      throw err;
    }));
  }

  /** Open floor inside the walls, one balloon to each. */
  floorTiles() {
    const out: { x: number; y: number }[] = [];
    for (let y = this.hall.y0 + 1; y < this.hall.y1; y++) for (let x = this.hall.x0 + 1; x < this.hall.x1; x++) if (this.engine.world.passable(x, y)) out.push({ x, y });
    return out;
  }

  /* ----- balloons ----- */

  private burst(p: PlayerState, d: PlayerData, id: number) {
    const b = this.balloons.get(id);
    if (!b || b.born > this.engine.tick) return;
    if (d.mode === 'lone_hearth') return this.gp.say(p, 'A Lone Hearth takes only what they earned themselves. The balloons are for others.', 'bad');
    this.walking.delete(p.id);
    d.action = null;
    this.chasing.set(p.id, id);
    if (!this.tryBurst(p, b) && !this.near(p, b, 1)) {
      const path = this.engine.world.findPath(p.x, p.y, (x, y) => x === b.x && y === b.y, 4_000);
      if (!path) {
        this.chasing.delete(p.id);
        return this.gp.say(p, "You can't reach that.", 'bad');
      }
      p.path = path;
      p.run = p.energy > 0;
    }
  }

  /** The first to be beside a landed balloon has it. */
  private tryBurst(p: PlayerState, b: Balloon) {
    if (this.engine.tick < b.landAt || !this.near(p, b, 1)) return false;
    if (this.engine.tick - (this.burstAt.get(p.id) ?? -Infinity) < REVEL.BURST_EVERY_TICKS) return false;
    this.burstAt.set(p.id, this.engine.tick);
    this.chasing.delete(p.id);
    p.path = [];
    this.open(b, p);
    return true;
  }

  private open(b: Balloon, p: PlayerState | null) {
    // Gone from the air at once, so that nobody else can claim it while the database answers.
    this.balloons.delete(b.id);
    this.poppedBy.set(b.id, p?.name ?? '');
    this.bursting++;
    this.gp.bg(p, this.store.pop(b.id, p?.id ?? null).then((stacks) => {
      if (!stacks) return;
      this.scatter(stacks, b, p?.id ?? 0);
      if (p) this.gp.say(p, stacks.length ? `Pop! ${stacks.map((s) => this.named(s)).join(', ')}.` : 'Pop! Nothing but confetti.', stacks.length ? 'good' : 'game');
    }).catch((err: unknown) => {
      this.balloons.set(b.id, b);
      this.poppedBy.delete(b.id);
      throw err;
    }).finally(() => this.bursting--));
  }

  private named(s: Share) {
    return `${s.qty.toLocaleString('en-GB')} × ${(this.game.itemMap.get(s.item)?.name ?? s.item).toLowerCase()}`;
  }
  /** Onto the floor: the burster's for the usual time, or anyone's at once if the balloon went by itself. */
  private scatter(stacks: Share[], at: { x: number; y: number }, owner: number) {
    for (const s of stacks) {
      const one = this.game.itemMap.get(s.item)?.stackable ? [s.qty] : Array.from({ length: s.qty }, () => 1);
      for (const qty of one) {
        const g = this.gp.ground.get(this.gp.spawnGround(s.item, qty, at.x, at.y, owner))!;
        if (!owner) {
          g.publicAt = this.engine.tick;
          g.goneAt = this.engine.tick + PUBLIC_TICKS;
        }
      }
    }
  }

  /* ----- crackers ----- */

  private cracker(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'cracker' }>) {
    const o = this.engine.players.get(pk.target);
    const od = o && this.gp.data.get(o.id);
    const note = (to: PlayerState, state: 'requested' | 'declined', from: PlayerState, toId: number) => to.send({ t: 'cracker', state, from: from.name, fromId: from.id, toId });
    if (!o || !od || od.leaving || o.id === p.id) return this.gp.say(p, 'They are not here.', 'bad');
    const ask = this.asks.get(p.id);
    // a warded player's cracker is never offered, and they are not told why
    if (pk.action === 'request' && this.gp.social?.wards(o.id, p.id)) return this.gp.say(p, `You offer ${o.name} the end of a cracker.`);
    if (pk.action !== 'decline' && this.gp.social?.wards(p.id, o.id)) return this.gp.say(p, `${o.name} is on your Ward List.`, 'bad');
    if (pk.action === 'decline') {
      if (ask?.from !== o.id) return;
      this.asks.delete(p.id);
      note(o, 'declined', p, o.id);
      return this.gp.say(o, `${p.name} does not want to pull a cracker.`);
    }
    const why = d.mode === 'lone_hearth' || od.mode === 'lone_hearth' ? 'A Lone Hearth does not pull crackers: what is inside changes hands.'
      : this.gp.trades.has(p.id) || this.gp.trades.has(o.id) ? 'Finish trading first.'
        : !this.near(p, o, 1) ? 'Stand right beside each other to pull a cracker.' : null;
    if (why) return this.gp.say(p, why, 'bad');
    if (pk.action === 'request') {
      // A named cracker is that one; otherwise the fair's cheaper one goes first.
      const item = pk.key === CRACKER ? CRACKER : L.countOf(d.inv, YULE_CRACKER) ? YULE_CRACKER : CRACKER;
      if (!L.countOf(d.inv, item)) return this.gp.say(p, 'You have no Revel Cracker.', 'bad');
      if (this.clock() - (this.askedAt.get(p.id) ?? -Infinity) < 2_000) return this.gp.say(p, 'Give them a moment to answer.', 'bad');
      this.askedAt.set(p.id, this.clock());
      this.asks.set(o.id, { from: p.id, until: this.engine.tick + REVEL.ASK_TICKS, item });
      note(o, 'requested', p, o.id);
      return this.gp.say(p, `You offer ${o.name} the end of a cracker.`);
    }
    if (ask?.from !== o.id || this.engine.tick > ask.until) return this.gp.say(p, 'That cracker has been put away.', 'bad');
    this.asks.delete(p.id);
    if (ask.item === YULE_CRACKER) this.snapYule(o, od, p, d);
    else this.snap(o, od, p, d);
  }

  /** The fair's cracker: one of the two gets a mince pie, rarely a crown, and both get Hearth Tokens. */
  private snapYule(a: PlayerState, ad: PlayerData, b: PlayerState, bd: PlayerData) {
    void this.gp.queue(a, ad, async () => {
      const first = this.rand() < 0.5;
      const prize = this.rand() < YULE_CROWN_CHANCE ? CROWN_KEYS[Math.floor(this.rand() * CROWN_KEYS.length)]! : 'mince_pie';
      const winner = first ? a : b, wd = first ? ad : bd;
      try {
        const { a: mine, b: theirs } = await this.items.mutatePair(ad.characterId, bd.characterId, (ca, cb) => {
          L.removeFromInventory(ca, YULE_CRACKER, 1);
          L.addToInventory(this.game, first ? ca : cb, prize, 1);
        }, 'fair.cracker');
        ad.inv = mine;
        bd.inv = theirs;
      } catch (err) {
        if (!(err instanceof L.ItemError)) throw err;
        const text = err.code === 'inventory_full' ? 'The cracker stays whole: one of you has no room for what is in it.' : err.message;
        this.gp.say(a, text, 'bad');
        return this.gp.say(b, text, 'bad');
      }
      this.gp.sendItems(a, ad);
      this.gp.sendItems(b, bd);
      const packet: ServerPacket = { t: 'cracker', state: 'snap', from: a.name, fromId: a.id, toId: b.id, winnerId: winner.id, crown: prize };
      for (const o of this.engine.playersWithin(a.x, a.y, VIEW_DISTANCE)) o.send(packet);
      const motto = MOTTOES[Math.floor(this.rand() * MOTTOES.length)]!;
      this.gp.say(winner, `Snap! You get the ${this.game.itemMap.get(prize)!.name}. The paper slip reads: "${motto}"`, 'good');
      this.gp.say(winner === a ? b : a, `Snap! ${wd === ad ? a.name : b.name} gets the prize. Your paper slip reads: "${motto}"`, 'good');
      await this.gp.fair?.earn(a, ad, 2);
      await this.gp.fair?.earn(b, bd, 2);
    }).catch((err: unknown) => this.engine.log.error({ err, player: a.id }, 'cracker pull failed'));
  }

  /** `a` holds the cracker and `b` took the other end. One transaction changes both packs or neither. */
  private snap(a: PlayerState, ad: PlayerData, b: PlayerState, bd: PlayerData) {
    // Hold both players' queues, so that neither pack is rewritten from an older read while this settles.
    let release!: () => void;
    const settled = new Promise<void>((r) => (release = r));
    const held = new Promise<void>((r) => void this.gp.queue(b, bd, async () => { r(); await settled; }));
    void this.gp.queue(a, ad, async () => {
      await held;
      try {
        const { result, a: mine, b: theirs } = await this.items.mutatePair(ad.characterId, bd.characterId, (ca, cb) => {
          L.removeFromInventory(ca, CRACKER, 1);
          const first = this.rand() < 0.5;
          const crown = CROWN_KEYS[Math.floor(this.rand() * CROWN_KEYS.length)]!;
          const prize = pickPrize(this.game, this.rand);
          L.addToInventory(this.game, first ? ca : cb, crown, 1);
          L.addToInventory(this.game, first ? cb : ca, prize.item, prize.qty);
          return { first, crown, prize };
        }, 'revel.cracker');
        ad.inv = mine;
        bd.inv = theirs;
        this.gp.sendItems(a, ad);
        this.gp.sendItems(b, bd);
        const winner = result.first ? a : b, loser = result.first ? b : a;
        const packet: ServerPacket = { t: 'cracker', state: 'snap', from: a.name, fromId: a.id, toId: b.id, winnerId: winner.id, crown: result.crown };
        for (const o of this.engine.playersWithin(a.x, a.y, VIEW_DISTANCE)) o.send(packet);
        this.gp.say(winner, `Snap! You get the ${this.game.itemMap.get(result.crown)!.name}.`, 'good');
        this.gp.say(loser, `Snap! ${winner.name} gets the crown; you get ${this.named(result.prize)}.`, 'good');
      } catch (err) {
        if (!(err instanceof L.ItemError)) throw err;
        const text = err.code === 'inventory_full' ? 'The cracker stays whole: one of you has no room for what is in it.' : err.message;
        this.gp.say(a, text, 'bad');
        this.gp.say(b, text, 'bad');
      } finally {
        release();
      }
    }).catch((err: unknown) => this.engine.log.error({ err, player: a.id }, 'cracker pull failed'));
  }

  /* ----- the clock ----- */

  onMove(id: number) {
    this.chasing.delete(id);
    this.walking.delete(id);
  }
  leave(id: number) {
    this.onMove(id);
    this.views.delete(id);
    this.asks.delete(id);
    for (const [k, v] of this.asks) if (v.from === id) this.asks.delete(k);
    this.burstAt.delete(id);
    this.askedAt.delete(id);
  }

  tick() {
    const now = this.engine.tick;
    if (!this.ready && !this.recovering && now % 50 === 0) {
      this.recovering = true;
      this.gp.bg(null, this.recover().finally(() => (this.recovering = false)));
    }
    if (this.phase === 'countdown' && now >= this.endsAt) this.drop();
    if (this.phase === 'party') {
      for (const b of this.balloons.values()) if (now >= b.goesAt) this.open(b, null);
      for (const [pid, bid] of this.chasing) {
        const p = this.engine.players.get(pid), b = this.balloons.get(bid);
        if (!p || !b) {
          this.chasing.delete(pid);
          if (p) this.gp.say(p, 'Someone got there first.');
        } else this.tryBurst(p, b);
      }
      if (!this.balloons.size && !this.bursting) {
        this.phase = 'idle';
        this.chasing.clear();
        this.poppedBy.clear();
      }
    }
    for (const [pid, what] of this.walking) {
      const p = this.engine.players.get(pid);
      if (!p || !p.path.length) {
        this.walking.delete(pid);
        if (p && this.near(p, what === 'chest' ? this.hall.chest : this.hall.lever, 1)) p.send(this.chestPacket(what));
      }
    }
    for (const p of this.engine.players.values()) this.show(p);
  }

  /** Tells a player in or near the hall what has changed since they were last told. */
  private show(p: PlayerState) {
    let v = this.views.get(p.id);
    if (!inHall(this.hall, p.x, p.y, EARSHOT)) {
      if (v) {
        this.views.delete(p.id);
        p.send({ t: 'balloons', reset: true, add: [], pop: [] });
      }
      return;
    }
    const fresh = !v;
    if (!v) this.views.set(p.id, (v = { state: '', chest: -1, balloons: new Set() }));
    const now = this.engine.tick;
    const state = `${this.phase === 'dropping' ? 'party' : this.phase}:${this.endsAt}:${this.lastPartyAt}`;
    if (state !== v.state) {
      v.state = state;
      p.send(this.statePacket());
    }
    if (v.chest !== this.chestVersion && inHall(this.hall, p.x, p.y)) {
      v.chest = this.chestVersion;
      p.send(this.chestPacket());
    }
    const add: [number, number, number, boolean, number, number][] = [];
    const pop: [number, string][] = [];
    for (const b of this.balloons.values()) if (b.born <= now && !v.balloons.has(b.id)) {
      v.balloons.add(b.id);
      add.push([b.id, b.x, b.y, b.gold, b.colour, now - b.born]);
    }
    for (const id of v.balloons) if (!this.balloons.has(id)) {
      v.balloons.delete(id);
      pop.push([id, this.poppedBy.get(id) ?? '']);
    }
    if (fresh || add.length || pop.length) p.send({ t: 'balloons', ...(fresh ? { reset: true } : {}), add, pop });
  }
}
