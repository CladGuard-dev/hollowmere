// Gallows Run: the Steward by Fernwick, the ride over the moor, and the week's board. The server runs every
// ride itself from the changes of rein the rider sends, one fixed step at a time and a little behind the clock,
// so a time cannot be claimed, only ridden. The same reins played back are the ghost others chase.
//
// A minigame (minigame/registry.ts): while they are on the moor the rider is in safe-keeping
// (minigame/safekeeping.ts), so nothing of theirs can be reached and only the spot by the Steward is saved.
import {
  GALLOWS_COUNTDOWN_MS, GALLOWS_LIMIT_S, GALLOWS_LOAN, GALLOWS_MEDALS, GALLOWS_NPC, TICK_MS, gallowsWeek, medalFor, raceTime,
  type ClientPacket, type GallowsTrail,
} from '@hollowmere/shared';
import { SPECIES_BY_ID } from '@hollowmere/game-data';
import { COURSE_VERSION, MAIN, STEP_MS, newRide, placeOf, ride, type Rein, type Ride } from '@hollowmere/world';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { CrucibleStore } from '../crucible/store.js';
import type { Minigame } from '../minigame/registry.js';
import { SafeKeeping, type Away } from '../minigame/safekeeping.js';
import type { GallowsStore } from './store.js';

type Packet = Extract<ClientPacket, { t: 'gal' }>;
/** How far behind the clock the server rides, so that reins sent in good time are there when they are needed. */
const LAG = 20;
/** How far ahead of the clock a change of rein may be dated. */
const AHEAD = 4;
const MAX_REINS = 3000;
const BOARD = 10;
/** No honest ride could be quicker than this: the shortest way at a pace nothing reaches. */
const IMPOSSIBLE_MS = Math.round((MAIN.length * 0.6 * 1000) / 12);

interface Rider {
  p: PlayerState;
  id: number;
  characterId: number;
  name: string;
  away: Away;
  mount: string;
  trail: GallowsTrail;
  /** Server clock at the first step. */
  from: number;
  ride: Ride;
  /** Changes not yet ridden, and those that have been. */
  waiting: Rein[];
  ridden: Rein[];
  held: number;
}

export class GallowsRun implements Minigame {
  readonly name = 'Gallows Run';
  private readonly riders = new Map<number, Rider>();
  /** Players on their way to the moor or back: theirs until it is done. */
  private readonly moving = new Map<number, Promise<void>>();
  private readonly keep: SafeKeeping;
  now = () => Date.now();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly store: GallowsStore, vault: CrucibleStore,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> },
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    this.keep = new SafeKeeping(engine, gp, vault, () => this.now());
  }

  /** True while this player is on the moor, or going there or back. */
  holds(id: number) {
    return this.riders.has(id) || this.moving.has(id);
  }

  private transit(id: number, work: () => Promise<void>) {
    const run = (this.moving.get(id) ?? Promise.resolve()).then(work).catch((err: unknown) => this.log(err, 'gallows crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }

  /* ----- the Steward ----- */

  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== GALLOWS_NPC.key) return false;
    if (this.atSteward(p)) this.gp.bg(p, this.sendCamp(p, d, true));
    return true;
  }

  private mountOf(p: PlayerState): string {
    // whatever they have saddled, for the look of it
    const id = this.gp.beasts?.saddled(p.id);
    return id && SPECIES_BY_ID.has(id) ? id : GALLOWS_LOAN;
  }
  private medal(d: PlayerData) {
    return d.counters.get('gal_medal') ?? 0;
  }

  private async sendCamp(p: PlayerState, d: PlayerData, open = false) {
    const week = gallowsWeek(this.now());
    const [top, mine] = await Promise.all([this.store.top(week, COURSE_VERSION, BOARD), this.store.mine(week, COURSE_VERSION, d.characterId)]);
    p.send({
      t: 'galcamp', ...(open ? { open } : {}), week, medal: this.medal(d), mount: this.mountOf(p), own: this.mountOf(p) !== GALLOWS_LOAN || !!this.gp.beasts?.saddled(p.id),
      board: top.map((r) => ({ name: r.name, ms: r.ms, medal: medalFor(r.ms), you: r.characterId === d.characterId })),
      mine: mine ? { ms: mine.run.ms, rank: mine.rank } : null,
      riding: this.riders.size,
    });
  }

  private atSteward(p: PlayerState) {
    return this.gp.npcBeside(p, GALLOWS_NPC.key, GALLOWS_NPC.hub);
  }

  /** A packet from a player who is not riding. */
  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'gal') return false;
    if (pk.a !== 'open' && pk.a !== 'start') return true;
    if (!this.atSteward(p)) this.gp.say(p, `Find ${GALLOWS_NPC.name} by ${GALLOWS_NPC.hub}.`, 'bad');
    else if (pk.a === 'open') this.gp.bg(p, this.sendCamp(p, d));
    else this.start(p, d, pk.trail ?? 'none', pk.chase ?? 'best');
    return true;
  }

  private readonly starting = new Set<number>();
  private start(p: PlayerState, d: PlayerData, trail: GallowsTrail, chase: 'best' | 'mine' | 'none') {
    if (this.starting.has(p.id) || this.gp.minigames.of(p.id)) return;
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    const earned = GALLOWS_MEDALS.find((m) => m.trail === trail);
    if (earned && this.medal(d) < earned.rank) trail = 'none';
    this.starting.add(p.id);
    this.gp.bg(p, this.set(p, d, trail, chase).finally(() => this.starting.delete(p.id)));
  }

  /** Fetches the ghost, puts them in safe-keeping and stands them on the line. */
  private async set(p: PlayerState, d: PlayerData, trail: GallowsTrail, chase: 'best' | 'mine' | 'none') {
    const week = gallowsWeek(this.now());
    const ghost = chase === 'none' ? null : chase === 'mine' ? (await this.store.mine(week, COURSE_VERSION, d.characterId))?.run ?? null : (await this.store.top(week, COURSE_VERSION, 1))[0] ?? null;
    if (this.engine.players.get(p.id) !== p || this.gp.data.get(p.id) !== d || d.leaving || !this.atSteward(p) || this.gp.minigames.of(p.id)) return;
    const mount = this.mountOf(p);
    this.transit(p.id, async () => {
      const away = await this.keep.takeAway(p);
      if (!away) return;
      // gone while their things were put away: the engine saves the Steward's side, so the row is not wanted
      if (this.engine.players.get(p.id) !== p) return this.keep.release(away);
      const r: Rider = { p, id: p.id, characterId: away.characterId, name: away.name, away, mount, trail, from: this.now() + GALLOWS_COUNTDOWN_MS, ride: newRide(), waiting: [], ridden: [], held: 0 };
      this.riders.set(p.id, r);
      // they are carried by the gallop, not by walking
      p.rootUntil = Number.MAX_SAFE_INTEGER;
      this.put(r);
      this.seat(p, mount);
      p.send({ t: 'galgo', countdown: GALLOWS_COUNTDOWN_MS, mount, trail, ghost: ghost ? { name: ghost.name, ms: ghost.ms, mount: ghost.mount, trail: ghost.trail as GallowsTrail, reins: ghost.reins } : null });
    });
  }

  /** Shows the rider, and everyone watching, what they sit on. */
  private seat(p: PlayerState, mount: string | null) {
    p.steed = mount ? { mount, pet: null } : null;
    const pk = { t: 'steed' as const, id: p.id, mount, pet: null };
    for (const o of this.engine.players.values()) if (o === p || o.visible.has(p.id)) o.send(pk);
  }
  private put(r: Rider) {
    const at = placeOf(r.ride);
    this.engine.teleport(r.id, Math.floor(at.x), Math.floor(at.y));
  }

  /* ----- the ride ----- */

  /** A packet from a player on the moor. Everything but the reins and giving up is ignored. */
  act(p: PlayerState, pk: ClientPacket) {
    const r = this.riders.get(p.id);
    if (!r || pk.t !== 'gal') return;
    if (pk.a === 'quit') return this.end(r, 'quit');
    if (pk.a !== 'rein' || pk.n === undefined || pk.r === undefined) return;
    if (r.ridden.length + r.waiting.length >= MAX_REINS) return;
    const now = Math.floor((this.now() - r.from) / STEP_MS);
    // never behind what has been ridden, nor ahead of the clock, nor out of order
    const last = r.waiting[r.waiting.length - 1]?.[0] ?? r.ride.n + 1;
    const n = Math.max(r.ride.n + 1, last, Math.min(pk.n, now + AHEAD));
    r.waiting.push([n, pk.r, pk.j ? 1 : 0]);
  }

  tick() {
    for (const r of this.riders.values()) {
      if (this.engine.players.get(r.id) !== r.p) continue;
      const due = Math.floor((this.now() - r.from) / STEP_MS) - LAG;
      const before = r.ride.n;
      while (r.ride.n < due && !r.ride.ms) {
        let jump = false;
        while (r.waiting.length && r.waiting[0]![0] <= r.ride.n + 1) {
          const [, held, j] = r.waiting.shift()!;
          r.held = held;
          jump ||= j === 1;
          r.ridden.push([r.ride.n + 1, held, j]);
        }
        ride(r.ride, r.held, jump);
      }
      if (r.ride.ms) this.end(r, 'finish');
      else if (r.ride.n * STEP_MS > GALLOWS_LIMIT_S * 1000) this.end(r, 'timeout');
      else if (r.ride.n !== before) {
        this.put(r);
        r.p.send({ t: 'galsync', ride: { ...r.ride } });
      }
    }
  }

  /** Off the moor and back beside the Steward. */
  private end(r: Rider, how: 'finish' | 'quit' | 'timeout') {
    if (!this.riders.delete(r.id)) return;
    const p = r.p;
    const ms = how === 'finish' && r.ride.ms >= IMPOSSIBLE_MS ? r.ride.ms : 0;
    // their screen lets go of the gallop before it is told where they stand
    p.send({ t: 'galoff' });
    this.seat(p, null);
    this.transit(r.id, async () => {
      const home = await this.keep.bringBack(r.away);
      const done = ms ? await this.record(r, ms) : null;
      if (!home) return;
      p.send({ t: 'galend', how: ms || how !== 'finish' ? how : 'quit', ms, best: 0, rank: 0, medal: 0, newBest: false, newMedal: false, falls: r.ride.falls, leaps: r.ride.leaps, ride: { ...r.ride }, ...done });
      if (done) this.gp.say(p, `Gallows Run: ${raceTime(ms)}. ${done.rank === 1 ? 'The best ride of the week.' : `You stand ${done.rank} on the week's board.`}`, 'level');
    });
  }

  /** Puts a finished ride on the board and pays its medal. */
  private async record(r: Rider, ms: number) {
    const week = gallowsWeek(this.now()), medal = medalFor(ms);
    const before = (await this.store.mine(week, COURSE_VERSION, r.characterId))?.run.ms ?? 0;
    await this.store.record(week, COURSE_VERSION, { characterId: r.characterId, name: r.name, ms, mount: r.mount, trail: r.trail, reins: r.ridden });
    const d = this.gp.data.get(r.id);
    const had = d ? this.medal(d) : medal;
    if (d && medal > had) {
      d.counters.set('gal_medal', medal);
      await this.counters.addCounter(r.characterId, 'gal_medal', medal - had);
    }
    const mine = await this.store.mine(week, COURSE_VERSION, r.characterId);
    return { best: mine?.run.ms ?? ms, rank: mine?.rank ?? 1, medal, newBest: !before || ms < before, newMedal: medal > had };
  }

  /** The player is leaving the world: a ride under way is lost, and the engine saves them by the Steward. */
  quit(id: number): Promise<void> | undefined {
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    await this.moving.get(id);
    const r = this.riders.get(id);
    if (!r) return;
    this.riders.delete(id);
    await this.keep.release(r.away).catch((err: unknown) => this.log(err, 'vault not released'));
  }
}
