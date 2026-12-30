// Liar's Bones at the table in Hesta's inn. The server rolls and keeps every die: a player's packets carry
// their own cup only, until a claim is called and all cups are lifted. No coins and no items are touched; a
// finished game adds points to two counters, and points unlock looks.
import { randomInt } from 'node:crypto';
import {
  BONES_DICE, BONES_GATHER_S, BONES_POINTS_CHALLENGE, BONES_POINTS_PLAYER, BONES_POINTS_REGULAR, BONES_PRIZES, BONES_REACH, BONES_REGULARS,
  BONES_REVEAL_S, BONES_SEATS, BONES_TURN_S, BONES_USUAL_SEATS, TICK_MS, bonesCount, bonesRaises,
  type BonesBid, type BonesRegular, type ClientPacket, type ServerPacket,
} from '@hollowmere/shared';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { Minigame } from '../minigame/registry.js';
import { regularMove } from './regulars.js';

type Packet = Extract<ServerPacket, { t: 'bones' }>;
type Result = NonNullable<Packet['result']>;
interface Counters { addCounter(characterId: number, key: string, n: number): Promise<number> }

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
/** A regular thinks for this long, and up to this much more. */
const THINK = ticks(2.4), THINK_MORE = ticks(2.4);
/** How long someone who has dropped off the line keeps their seat. */
const AWAY = ticks(25);
const LINES = 6;
const NUMBER = ['two', 'three', 'four', 'five', 'six'];
/** Turns in a row left to run out before the seat is given up. */
const IDLE_TURNS = 2;

const SAID: Record<string, readonly string[]> = {
  claim: ['Count them.', 'Would I lie to you?', 'As sure as the grave.', 'Your move, love.', 'I have seen worse.'],
  call: ['Liar.', 'Lift your cup.', 'Not a chance in this world.', 'I smell a lie.'],
};

interface Seat {
  name: string;
  regular: BonesRegular | null;
  playerId: number;
  characterId: number;
  dice: number[];
  count: number;
  title: string;
  skin: string;
  /** Left the table, or ran out of turns. */
  gone: boolean;
  /** Took their dice with them before losing one: beating them is worth nothing. */
  deserted: boolean;
  idle: number;
  away: number | null;
  caught: number;
  result: Result | null;
}

interface Table {
  phase: 'gather' | 'turn' | 'reveal' | 'over';
  seats: Seat[];
  /** How many were dealt in, for the places. */
  dealt: number;
  turn: number;
  bid: (BonesBid & { seat: number }) | null;
  /** The tick the turn, the reveal, the gathering or the finished table ends at; null while a lone player waits. */
  until: number | null;
  /** When a regular will have made up their mind. */
  thinks: number;
  log: string[];
  reveal: Packet['reveal'];
}

export class LiarsBones implements Minigame {
  readonly name = 'dice table';
  private readonly tables = new Set<Table>();
  private readonly at = new Map<number, Table>();
  private readonly spot: { x: number; y: number };

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly counters: Counters,
    /** A die: 1 to 6. */
    private readonly roll: () => number = () => randomInt(1, 7),
    private readonly rand: () => number = Math.random) {
    const W = engine.world.W;
    const i = engine.world.data.obj.findIndex((o) => o?.t === 'bones');
    this.spot = { x: i % W, y: Math.floor(i / W) };
  }

  private near(p: PlayerState) {
    return Math.max(Math.abs(p.x - this.spot.x), Math.abs(p.y - this.spot.y)) <= BONES_REACH;
  }
  private gathering(): Table | undefined {
    for (const t of this.tables) if (t.phase === 'gather') return t;
    return undefined;
  }
  private seatOf(t: Table, playerId: number) {
    return t.seats.findIndex((s) => !s.regular && !s.gone && s.playerId === playerId);
  }

  /* The table never takes anyone out of the world: they may still be spoken to, traded with and attacked. */
  holds() {
    return false;
  }
  act() {}
  /** A seat is kept for a moment after a lost signal (see tick), so there is nothing to do here. */
  quit() {
    return undefined;
  }

  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'bones') return false;
    this.play(p, d, pk);
    return true;
  }

  private play(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'bones' }>) {
    const table = this.at.get(p.id);
    if (pk.a === 'leave') {
      if (table) this.drop(table, this.seatOf(table, p.id));
      return this.send(p, d);
    }
    if (pk.a === 'wear') return this.gp.bg(p, this.wear(p, d, pk.arg ?? ''));
    if (!table && !this.near(p)) return this.gp.say(p, "The dice table is in Hesta's inn in Hollowmere.", 'bad');
    if (pk.a === 'open') return this.send(p, d, true);
    if (pk.a === 'sit') return this.sit(p, d);
    if (!table) return this.send(p, d);
    const seat = this.seatOf(table, p.id);
    if (pk.a === 'deal') return this.deal(table, pk.n);
    // a claim or a call out of turn changes nothing: they are told the table as it stands
    if (table.phase !== 'turn' || table.turn !== seat) return this.send(p, d);
    table.seats[seat]!.idle = 0;
    if (pk.a === 'call') return table.bid ? this.call(table) : this.send(p, d);
    if (pk.a === 'bid') {
      const bid = { q: pk.n ?? 0, f: pk.f ?? 0 };
      if (!bonesRaises(bid, table.bid) || bid.q > this.inPlay(table)) return this.send(p, d);
      return this.claim(table, bid);
    }
  }

  /* ----- sitting down ----- */

  private sit(p: PlayerState, d: PlayerData) {
    const old = this.at.get(p.id);
    if (old) {
      if (old.phase !== 'over' && !old.seats[this.seatOf(old, p.id)]?.result) return this.send(p, d, true);
      this.drop(old, this.seatOf(old, p.id));
    }
    let t = this.gathering();
    if (t && t.seats.length >= BONES_SEATS) t = undefined;
    if (!t) this.tables.add((t = { phase: 'gather', seats: [], dealt: 0, turn: 0, bid: null, until: null, thinks: 0, log: [], reveal: null }));
    t.seats.push({
      name: p.name, regular: null, playerId: p.id, characterId: d.characterId, dice: [], count: BONES_DICE,
      title: this.worn(d, 'title'), skin: this.worn(d, 'dice'), gone: false, deserted: false, idle: 0, away: null, caught: 0, result: null,
    });
    this.at.set(p.id, t);
    if (t.seats.length >= BONES_SEATS) return this.deal(t, 0);
    if (t.seats.length >= 2 && t.until === null) t.until = this.engine.tick + ticks(BONES_GATHER_S);
    this.tell(t);
    this.tellRoom();
  }

  /** Deals the table in, with `regulars` of the house in the empty seats (by default, enough to make four). */
  private deal(t: Table, regulars?: number) {
    if (t.phase !== 'gather') return;
    const humans = t.seats.length;
    const room = Math.min(BONES_SEATS - humans, BONES_REGULARS.length);
    const want = Math.max(humans < 2 ? 1 : 0, Math.min(room, regulars ?? Math.max(0, BONES_USUAL_SEATS - humans)));
    const pool = [...BONES_REGULARS];
    for (let i = 0; i < want; i++) {
      const [r] = pool.splice(Math.floor(this.rand() * pool.length), 1);
      t.seats.push({ name: r!.name, regular: r!, playerId: -1, characterId: -1, dice: [], count: BONES_DICE, title: 'none', skin: 'bone', gone: false, deserted: false, idle: 0, away: null, caught: 0, result: null });
    }
    t.dealt = t.seats.length;
    this.say(t, 'The bones are dealt.');
    this.round(t, Math.floor(this.rand() * t.seats.length));
    this.tellRoom();
  }

  /* ----- the game ----- */

  private inPlay(t: Table) {
    return t.seats.reduce((n, s) => n + s.count, 0);
  }
  private next(t: Table, from: number) {
    for (let k = 1; k <= t.seats.length; k++) {
      const i = (from + k) % t.seats.length;
      if (t.seats[i]!.count > 0) return i;
    }
    return from;
  }

  /** A new shake of every cup, `first` to claim (or the next after them who still has dice). */
  private round(t: Table, first: number) {
    for (const s of t.seats) s.dice = Array.from({ length: s.count }, () => this.roll()).sort((a, b) => a - b);
    t.bid = null;
    t.reveal = null;
    t.phase = 'turn';
    this.hand(t, t.seats[first]!.count > 0 ? first : this.next(t, first));
  }

  private hand(t: Table, seat: number) {
    t.turn = seat;
    t.until = this.engine.tick + ticks(BONES_TURN_S);
    t.thinks = this.engine.tick + THINK + Math.floor(this.rand() * THINK_MORE);
    this.tell(t);
  }

  private claim(t: Table, bid: BonesBid) {
    const s = t.seats[t.turn]!;
    t.bid = { ...bid, seat: t.turn };
    this.say(t, `${s.name}: ${bid.q} ${NUMBER[bid.f - 2]}${bid.q === 1 ? '' : bid.f === 6 ? 'es' : 's'}.${this.aside(s, 'claim')}`);
    this.hand(t, this.next(t, t.turn));
  }

  private call(t: Table) {
    const bid = t.bid!, caller = t.turn;
    const count = t.seats.reduce((n, s) => n + bonesCount(s.dice, bid.f), 0);
    const loser = count >= bid.q ? caller : bid.seat;
    const winner = loser === caller ? bid.seat : caller;
    t.seats[winner]!.caught++;
    this.say(t, `${t.seats[caller]!.name}: "Liar!"${this.aside(t.seats[caller]!, 'call')}`);
    t.reveal = { cups: t.seats.map((s) => [...s.dice]), q: bid.q, f: bid.f, count, bidder: bid.seat, caller, loser };
    this.say(t, `${count} on the table. ${t.seats[loser]!.name} loses a die.`);
    t.seats[loser]!.count--;
    t.phase = 'reveal';
    t.turn = loser;
    t.until = this.engine.tick + ticks(BONES_REVEAL_S);
    this.tell(t);
  }

  /** Whoever is out gets their place; the game ends once one cup is left, or no player is still in it. */
  private settle(t: Table): boolean {
    const alive = t.seats.filter((s) => s.count > 0);
    for (const s of t.seats) if (!s.regular && !s.gone && s.count === 0 && !s.result) this.finish(t, s, false, alive.length + 1);
    const humans = alive.filter((s) => !s.regular);
    if (alive.length > 1 && humans.length) return false;
    for (const s of humans) this.finish(t, s, true, 1);
    if (alive.length === 1) this.say(t, `${alive[0]!.name} takes the table.`);
    t.phase = 'over';
    t.until = this.engine.tick + ticks(120);
    this.tell(t);
    this.tellRoom();
    return true;
  }

  private finish(t: Table, s: Seat, won: boolean, place: number) {
    let points = s.caught * BONES_POINTS_CHALLENGE;
    if (won) for (const o of t.seats) if (o !== s && !o.deserted) points += o.regular ? BONES_POINTS_REGULAR : BONES_POINTS_PLAYER;
    s.result = { won, place, total: t.dealt, caught: s.caught, points };
    this.gp.bg(null, this.award(s, won, points));
  }

  private async award(s: Seat, won: boolean, points: number) {
    const total = points ? await this.counters.addCounter(s.characterId, 'lb_points', points) : null;
    const wins = won ? await this.counters.addCounter(s.characterId, 'lb_wins', 1) : null;
    const p = this.engine.players.get(s.playerId), d = this.gp.data.get(s.playerId);
    if (!p || !d || d.characterId !== s.characterId) return;
    const before = d.counters.get('lb_points') ?? 0;
    if (total !== null) d.counters.set('lb_points', total);
    if (wins !== null) d.counters.set('lb_wins', wins);
    for (const prize of BONES_PRIZES) if (prize.points > before && total !== null && prize.points <= total) this.gp.say(p, `Unlocked at the dice table: ${prize.name}.`, 'level');
    this.send(p, d);
  }

  /** A player gives up their seat. In a game, their dice go with them and the cups are shaken again. */
  private drop(t: Table, seat: number) {
    const s = t.seats[seat];
    if (!s) return;
    this.at.delete(s.playerId);
    s.gone = true;
    if (t.phase === 'gather') {
      t.seats.splice(seat, 1);
      if (t.seats.length < 2) t.until = null;
      if (!t.seats.length) this.tables.delete(t);
      else this.tell(t);
      return this.tellRoom();
    }
    const playing = t.phase !== 'over' && s.count > 0 && !s.result;
    if (playing) {
      // a die already lost means they stood their ground for a while, and still counts as beaten
      s.deserted = s.count === BONES_DICE;
      s.count = 0;
      s.dice = [];
      this.say(t, `${s.name} leaves the table.`);
    }
    if (!t.seats.some((x) => !x.regular && !x.gone)) return void this.tables.delete(t);
    if (!playing) return this.tell(t);
    if (!this.settle(t)) this.round(t, this.next(t, seat));
  }

  /* ----- the clock ----- */

  tick() {
    const now = this.engine.tick;
    for (const t of [...this.tables]) {
      for (const s of [...t.seats]) {
        if (s.regular || s.gone) continue;
        const p = this.engine.players.get(s.playerId);
        const here = p && this.gp.data.get(s.playerId)?.characterId === s.characterId;
        if (here) {
          s.away = null;
          // walked off, or taken over the water
          if (!this.near(p) || this.gp.minigames.of(p.id)) {
            this.drop(t, t.seats.indexOf(s));
            const d = this.gp.data.get(p.id);
            if (d) this.send(p, d);
          }
        } else if ((s.away ??= now) + AWAY <= now || t.phase === 'gather') this.drop(t, t.seats.indexOf(s));
      }
      if (!this.tables.has(t)) continue;
      if (t.phase === 'turn') {
        const s = t.seats[t.turn]!;
        if (s.regular) {
          if (now >= t.thinks) {
            const move = regularMove(s.regular, s.dice, this.inPlay(t), t.bid, this.rand);
            if (move === 'call' && t.bid) this.call(t);
            else if (move !== 'call') this.claim(t, move);
          }
        } else if (now >= t.until!) this.timeout(t, s);
      } else if (t.until !== null && now >= t.until) {
        if (t.phase === 'gather') this.deal(t);
        else if (t.phase === 'reveal') {
          if (!this.settle(t)) this.round(t, t.turn);
        } else this.close(t);
      }
    }
  }

  private timeout(t: Table, s: Seat) {
    if (++s.idle >= IDLE_TURNS) {
      const id = s.playerId;
      this.drop(t, t.turn);
      const p = this.engine.players.get(id), d = this.gp.data.get(id);
      if (p && d) {
        this.gp.say(p, 'You sat too long over your cup, and lost your seat.', 'bad');
        this.send(p, d);
      }
      return;
    }
    // the smallest claim is made for them, so the table is not left waiting
    const f = t.bid && t.bid.f < 6 ? t.bid.f + 1 : 2;
    const q = !t.bid ? 1 : t.bid.f < 6 ? t.bid.q : t.bid.q + 1;
    if (q <= this.inPlay(t)) this.claim(t, { q, f });
    else this.call(t);
  }

  private close(t: Table) {
    this.tables.delete(t);
    for (const s of t.seats) {
      if (s.regular || s.gone) continue;
      this.at.delete(s.playerId);
      const p = this.engine.players.get(s.playerId), d = this.gp.data.get(s.playerId);
      if (p && d) this.send(p, d);
    }
  }

  /* ----- prizes ----- */

  private worn(d: PlayerData, kind: 'dice' | 'title') {
    const list = BONES_PRIZES.filter((x) => x.kind === kind);
    return (list[d.counters.get(`lb_${kind}`) ?? 0] ?? list[0]!).id;
  }

  private async wear(p: PlayerState, d: PlayerData, id: string) {
    const prize = BONES_PRIZES.find((x) => x.id === id);
    if (!prize) return;
    await this.gp.queue(p, d, async () => {
      if ((d.counters.get('lb_points') ?? 0) < prize.points) return this.gp.say(p, `${prize.name} unlocks at ${prize.points} points.`, 'bad');
      const list = BONES_PRIZES.filter((x) => x.kind === prize.kind);
      const change = list.indexOf(prize) - (d.counters.get(`lb_${prize.kind}`) ?? 0);
      if (change) d.counters.set(`lb_${prize.kind}`, await this.gp.addCounter(d, `lb_${prize.kind}`, change));
      const t = this.at.get(p.id);
      const s = t?.seats[this.seatOf(t, p.id)];
      if (s) s[prize.kind === 'dice' ? 'skin' : 'title'] = prize.id;
      if (t) this.tell(t);
      this.send(p, d);
    });
  }

  /* ----- what each may see ----- */

  private say(t: Table, line: string) {
    t.log = [...t.log, line].slice(-LINES);
  }
  private aside(s: Seat, kind: 'claim' | 'call') {
    if (!s.regular || this.rand() > 0.45) return '';
    const lines = SAID[kind]!;
    return ` "${lines[Math.floor(this.rand() * lines.length)]}"`;
  }

  /** The table as one player may see it: their own cup, and no other until the reveal. */
  view(p: PlayerState, d: PlayerData, open = false): Packet {
    const own = this.at.get(p.id);
    const t = own ?? this.gathering();
    const me = own ? this.seatOf(own, p.id) : -1;
    const shown = own && (own.phase === 'reveal' || own.phase === 'over') ? own.reveal : null;
    return {
      t: 'bones', ...(open ? { open } : {}),
      points: d.counters.get('lb_points') ?? 0, wins: d.counters.get('lb_wins') ?? 0, dice: this.worn(d, 'dice'), title: this.worn(d, 'title'),
      phase: own ? own.phase : 'idle',
      seats: (t?.seats ?? []).map((s) => ({ name: s.name, regular: !!s.regular, count: s.count, title: s.title, dice: s.skin, gone: s.gone })),
      me,
      mine: own && me >= 0 && own.phase !== 'gather' ? [...(own.phase === 'reveal' && own.reveal ? own.reveal.cups[me]! : own.seats[me]!.dice)] : [],
      turn: own?.turn ?? 0,
      secs: t?.until == null ? 0 : Math.max(0, Math.ceil(((t.until - this.engine.tick) * TICK_MS) / 1000)),
      bid: own?.bid ?? null,
      log: own?.log ?? [],
      reveal: shown,
      result: own && me >= 0 ? own.seats[me]!.result : null,
      waiting: own ? 0 : (t?.seats.length ?? 0),
    };
  }
  private send(p: PlayerState, d: PlayerData, open = false) {
    p.send(this.view(p, d, open));
  }
  private tell(t: Table) {
    for (const s of t.seats) {
      if (s.regular || s.gone) continue;
      const p = this.engine.players.get(s.playerId), d = this.gp.data.get(s.playerId);
      if (p && d) this.send(p, d);
    }
  }
  /** Those in the room without a seat hear who is waiting to be dealt in. */
  private tellRoom() {
    for (const p of this.engine.players.values()) {
      if (this.at.has(p.id) || !this.near(p)) continue;
      const d = this.gp.data.get(p.id);
      if (d) this.send(p, d);
    }
  }
}
