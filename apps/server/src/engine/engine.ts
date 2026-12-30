import { RUN_ENERGY_MAX, RUN_TILES_PER_TICK, TICK_MS, TICK_WARN_MS, VIEW_DISTANCE, REGION_SIZE, WALK_TILES_PER_TICK, type Look, type PresenceSnapshot, type ServerPacket } from '@hollowmere/shared';
import { TILE, type World } from '@hollowmere/world';

/**
 * Hundredths of a percent of run energy spent per tile run, and regained per tick while not running.
 * Tuned so that running whenever possible crosses the width of the map in about a quarter of an hour.
 */
export const RUN_COST_PER_TILE = 25;
export const RUN_REGEN_PER_TICK = 120;
/** Farthest a single move request may search, in tiles from the player. */
export const MAX_MOVE_DISTANCE = 64;
const SAVE_EVERY_TICKS = 50;

export interface PlayerState {
  id: number;
  name: string;
  x: number;
  y: number;
  energy: number;
  run: boolean;
  path: number[];
  visible: Set<number>;
  /** Held fast, or slowed to a walk, until this tick: another player's doing in the Deepwild (engine/pvp.ts). */
  rootUntil?: number;
  slowUntil?: number;
  /** A one-way mark of the connection's address, kept only in memory, so that alts cannot farm each other. */
  ipMark?: string;
  /** Running costs half as much until this tick (a tireless draught). */
  easeUntil?: number;
  /** What running costs them, as a share of the usual (jewellery). */
  gait?: number;
  /** And this much more again when the cold or damp has got into them (engine/living.ts). */
  strain?: number;
  /** Run energy comes back a little faster until this tick (a festive meal). */
  warmUntil?: number;
  region: number;
  dirty: boolean;
  /** The character's chosen appearance, or null for the default look. */
  look?: Look | null;
  /** What they ride and what follows them, for those who can see them. */
  steed?: { mount: string | null; pet: string | null } | null;
  /** The part of a tile a mount's speed has earned and not yet stepped. */
  stride?: number;
  /** Combat level, shown above the player's head. Defaults to 3. */
  clevel?: number;
  /** Staff rank from the account, shown in front of their name. */
  staff?: 'moderator' | 'admin' | null;
  /** Worn item keys by equipment slot, or null when wearing nothing; shown to whoever has this player in view. */
  gear?: (string | null)[] | null;
  /** What they are busy with, for those who can see them; null or absent when idle. */
  work?: { skill: string; tool: string | null; x: number; y: number } | null;
  /** Players in view who have left the world, to be reported as gone on the next tick. */
  departed?: number[];
  /** The tile others were last told about, and whether it has changed since (set by `broadcast`). */
  told?: number;
  moved?: boolean;
  send: (p: ServerPacket) => void;
  /**
   * Set while they are in the Ashen Crucible: what is saved for them instead of where they stand, so that the
   * database only ever holds the place and the health they left with.
   */
  away?: { x: number; y: number; energy: number; hp: number } | null;
}
/** Gameplay layer the engine calls into each tick (skills, items, ground items). */
/** How a mounted player moves this tick: tiles a tick (with a fraction), and whether mud holds it up. */
export interface Pace { tiles: number; mudproof: boolean }
export interface EngineHooks {
  mountPace?(p: PlayerState): Pace | null;
  rode?(p: PlayerState, tiles: number): void;
  /** True if a border sentry turns this player back from the next square of their walk. */
  halts?(p: PlayerState, x: number, y: number): boolean;
  tick(): void;
  onMove(id: number): void;
  leave(id: number): Promise<unknown>;
  hpOf(id: number): number | undefined;
}
export interface Ambient {
  snapshot(): PresenceSnapshot;
  step(): void;
  approach(p: PlayerState, id: number, how: 'talk' | 'trade' | 'duel'): void;
  heard(p: PlayerState, text: string): void;
}
export interface Persistence {
  save(p: Pick<PlayerState, 'id' | 'x' | 'y' | 'energy'> & { hp?: number | undefined }): Promise<void>;
}
export interface TickStats { last: number; p50: number; p95: number; p99: number; max: number; ticks: number; slow: number }

export class GameEngine {
  readonly players = new Map<number, PlayerState>();
  private readonly regions = new Map<number, Set<number>>();
  private readonly durations: number[] = [];
  private timer: NodeJS.Timeout | null = null;
  private nextAt = 0;
  tick = 0;
  slowTicks = 0;
  hooks: EngineHooks | null = null;
  /** The wanderers (wanderers/): moved after the players, and never counted among them. */
  ambient: Ambient | null = null;
  /** Set by the gateway: drops a player's connection (staff kicks). The socket close then runs the normal leave path. */
  disconnect: ((id: number) => void) | null = null;
  /** Set by the arena: lets it finish whatever it is doing with a player before they are taken out of the world. */
  onQuit: ((id: number) => Promise<void> | undefined) | null = null;
  private readonly leaving = new Map<number, Promise<void>>();
  private readonly saving = new Map<number, Promise<void>>();
  /** When a tick last ran to the end, for the liveness check. */
  private advancedAt = performance.now();

  constructor(readonly world: World, private readonly store: Persistence, readonly log: { warn: (o: object, m: string) => void; error: (o: object, m: string) => void } = console) {}

  private regionOf(x: number, y: number) {
    return Math.floor(y / REGION_SIZE) * 4096 + Math.floor(x / REGION_SIZE);
  }
  private place(p: PlayerState) {
    const r = this.regionOf(p.x, p.y);
    if (r === p.region && this.regions.get(r)?.has(p.id)) return;
    this.regions.get(p.region)?.delete(p.id);
    p.region = r;
    let set = this.regions.get(r);
    if (!set) this.regions.set(r, (set = new Set()));
    set.add(p.id);
  }

  /** Players standing within `range` tiles of a spot, found through the region index rather than a full scan. */
  playersWithin(x: number, y: number, range: number): PlayerState[] {
    const out: PlayerState[] = [];
    for (let ry = Math.floor((y - range) / REGION_SIZE); ry <= Math.floor((y + range) / REGION_SIZE); ry++)
      for (let rx = Math.floor((x - range) / REGION_SIZE); rx <= Math.floor((x + range) / REGION_SIZE); rx++) {
        for (const id of this.regions.get(ry * 4096 + rx) ?? []) {
          const p = this.players.get(id)!;
          if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= range) out.push(p);
        }
      }
    return out;
  }

  /** Moves a player instantly (death, teleports). */
  /** Somewhere else to put a player who may not stand on the square they were being moved to. */
  barred: ((id: number, x: number, y: number) => { x: number; y: number } | null) | null = null;

  teleport(id: number, x: number, y: number) {
    const p = this.players.get(id);
    if (!p) return;
    const spot = this.barred?.(id, x, y) ?? (this.world.passable(x, y) ? { x, y } : this.world.spawn);
    p.x = spot.x;
    p.y = spot.y;
    p.path = [];
    p.dirty = true;
    this.place(p);
  }

  join(id: number, name: string, x: number, y: number, energy: number, send: PlayerState['send']) {
    this.players.get(id)?.send({ t: 'kick', reason: 'logged_in_elsewhere' });
    const spot = this.world.passable(x, y) ? { x, y } : this.world.spawn;
    const p: PlayerState = { id, name, x: spot.x, y: spot.y, energy: Math.max(0, Math.min(RUN_ENERGY_MAX, energy)), run: false, path: [], visible: new Set(), region: -1, dirty: false, send };
    this.players.set(id, p);
    this.place(p);
    return p;
  }

  /**
   * Takes a player out of the world and saves them. Calling it again while that is still
   * going on returns the same promise, so a new session can wait for the old one's save.
   */
  leave(id: number): Promise<void> {
    const going = this.leaving.get(id);
    if (going) return going;
    if (!this.players.has(id)) return this.saving.get(id) ?? Promise.resolve();
    const run = this.remove(id).finally(() => this.leaving.delete(id));
    this.leaving.set(id, run);
    return run;
  }

  private async remove(id: number) {
    const p = this.players.get(id)!;
    p.path = [];
    // only waited for when the arena has something to finish: everyone else leaves at once, as ever
    const arena = this.onQuit?.(id);
    if (arena) await arena;
    let hp = this.hooks?.hpOf(id);
    // The hooks may still be finishing work (and the player may still be hit) while we wait,
    // so health and position are read afterwards.
    const last = (await this.hooks?.leave(id)) as { hp?: number } | undefined;
    hp = last?.hp ?? hp;
    this.players.delete(id);
    this.regions.get(p.region)?.delete(id);
    // Whoever could see them must still be told to drop the figure.
    for (const o of this.players.values()) if (o.visible.delete(id)) (o.departed ??= []).push(id);
    await this.save(p.away ? { id: p.id, ...p.away } : { id: p.id, x: p.x, y: p.y, energy: p.energy, hp });
  }

  /** Saves for one player run in the order they were asked for, so an old autosave never lands on top of a newer one. */
  private save(snapshot: Parameters<Persistence['save']>[0]) {
    const run = (this.saving.get(snapshot.id) ?? Promise.resolve()).catch(() => {}).then(() => this.store.save(snapshot));
    this.saving.set(snapshot.id, run);
    run.finally(() => this.saving.get(snapshot.id) === run && this.saving.delete(snapshot.id)).catch(() => {});
    return run;
  }

  /** Validates and queues a move intent. Returns false if it was rejected. */
  queueMove(id: number, tx: number, ty: number, run: boolean) {
    const p = this.players.get(id);
    if (!p || !this.world.inBounds(tx, ty)) return false;
    if (Math.max(Math.abs(tx - p.x), Math.abs(ty - p.y)) > MAX_MOVE_DISTANCE) return false;
    const path = this.world.pathTo(p.x, p.y, tx, ty, (MAX_MOVE_DISTANCE * 2 + 1) ** 2);
    if (!path) return false;
    p.path = path;
    p.run = run && p.energy > 0;
    this.hooks?.onMove(id);
    return true;
  }

  /** True while ticks keep completing. Says nothing about the database or Redis. */
  alive(withinMs = 5_000) {
    return performance.now() - this.advancedAt < withinMs;
  }

  /** Runs one tick synchronously. Exposed so tests and load tools can drive the engine directly. */
  step() {
    const t0 = performance.now();
    this.tick++;
    const W = this.world.W;
    for (const p of this.players.values()) {
      const pace = p.path.length ? this.hooks?.mountPace?.(p) ?? null : null;
      // A mount carries its rider without touching their run energy.
      const slowed = (p.slowUntil ?? 0) > this.tick;
      const running = !pace && !slowed && p.run && p.energy > 0 && p.path.length > 1;
      let steps = running ? RUN_TILES_PER_TICK : WALK_TILES_PER_TICK;
      if (pace) {
        const due = (p.stride ?? 0) + pace.tiles;
        steps = Math.floor(due + 1e-9);
        p.stride = due - steps;
      }
      if ((p.rootUntil ?? 0) > this.tick) steps = 0;
      let went = 0;
      for (let i = 0; i < steps && p.path.length; i++) {
        const next = p.path[0]!;
        const nx = next % W;
        const ny = (next - nx) / W;
        if (!this.world.canStep(p.x, p.y, nx - p.x, ny - p.y)) {
          p.path = [];
          break;
        }
        if (this.hooks?.halts?.(p, nx, ny)) {
          p.path = [];
          break;
        }
        // mud holds every mount but the Bog-Strider to a wade
        if (pace && !pace.mudproof && went >= WALK_TILES_PER_TICK && this.world.tile(nx, ny) === TILE.MUD) break;
        went++;
        p.path.shift();
        p.x = nx;
        p.y = ny;
        p.dirty = true;
        if (running) p.energy = Math.max(0, p.energy - Math.ceil(((p.easeUntil ?? 0) > this.tick ? RUN_COST_PER_TILE / 2 : RUN_COST_PER_TILE) * (p.gait ?? 1) * (p.strain ?? 1)));
      }
      if (!running && p.energy < RUN_ENERGY_MAX) p.energy = Math.min(RUN_ENERGY_MAX, p.energy + ((p.warmUntil ?? 0) > this.tick ? Math.ceil(RUN_REGEN_PER_TICK * 1.05) : RUN_REGEN_PER_TICK));
      if (p.energy === 0) p.run = false;
      if (pace && went) this.hooks?.rode?.(p, went);
      this.place(p);
    }
    this.hooks?.tick();
    this.broadcast();
    try {
      this.ambient?.step();
    } catch (err) {
      this.log.error({ err }, 'wanderers failed');
    }
    if (this.tick % SAVE_EVERY_TICKS === 0) for (const p of this.players.values()) if (p.dirty) {
      p.dirty = false;
      this.save(p.away ? { id: p.id, ...p.away } : { id: p.id, x: p.x, y: p.y, energy: p.energy, hp: this.hooks?.hpOf(p.id) }).catch((err) => {
        p.dirty = true; // try again next round, even if they have not moved since
        this.log.error({ err, player: p.id }, 'autosave failed');
      });
    }
    const took = performance.now() - t0;
    this.durations.push(took);
    if (this.durations.length > 500) this.durations.shift();
    if (took > TICK_WARN_MS) {
      this.slowTicks++;
      this.log.warn({ tick: this.tick, ms: Math.round(took), players: this.players.size }, 'slow tick');
    }
    this.advancedAt = performance.now();
    return took;
  }

  private broadcast() {
    const R = Math.ceil(VIEW_DISTANCE / REGION_SIZE);
    // Only those who have changed tile are sent again: a client keeps everyone else where they were.
    for (const p of this.players.values()) {
      const at = p.y * this.world.W + p.x;
      p.moved = at !== p.told;
      p.told = at;
    }
    for (const p of this.players.values()) {
      const rx = Math.floor(p.x / REGION_SIZE);
      const ry = Math.floor(p.y / REGION_SIZE);
      const now = new Set<number>();
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const set = this.regions.get((ry + dy) * 4096 + rx + dx);
        if (!set) continue;
        for (const oid of set) {
          if (oid === p.id) continue;
          const o = this.players.get(oid)!;
          if (Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) <= VIEW_DISTANCE) now.add(oid);
        }
      }
      const add: [number, string, number, number, Look | null, number][] = [];
      const ents: [number, number, number][] = [];
      const gone: number[] = [];
      for (const oid of now) {
        const o = this.players.get(oid)!;
        if (p.visible.has(oid)) {
          if (o.moved) ents.push([oid, o.x, o.y]);
        } else add.push([oid, o.name, o.x, o.y, o.look ?? null, o.clevel ?? 3]);
      }
      for (const oid of p.visible) if (!now.has(oid)) gone.push(oid);
      // Someone who logged out and straight back in is still here: their figure is kept, not dropped.
      const back = new Set<number>();
      for (const oid of p.departed ?? []) if (now.has(oid)) back.add(oid); else gone.push(oid);
      // The client keeps the figure it has and ignores the add, so say where they are now.
      for (const oid of back) {
        const o = this.players.get(oid)!;
        ents.push([oid, o.x, o.y]);
      }
      p.departed = [];
      p.visible = now;
      p.send({ t: 'tick', n: this.tick, you: [p.x, p.y, p.energy, p.run], add, ents, gone });
      // After the tick, so that the client has the figure to dress.
      for (const [oid] of add) {
        const staff = this.players.get(oid)!.staff;
        if (staff || back.has(oid)) p.send({ t: 'staff', id: oid, role: staff ?? null });
        const gear = this.players.get(oid)!.gear;
        if (gear || back.has(oid)) p.send({ t: 'gear', id: oid, eq: gear ?? Array<null>(8).fill(null) });
        const steed = this.players.get(oid)!.steed;
        if (steed || back.has(oid)) p.send({ t: 'steed', id: oid, ...(steed ?? { mount: null, pet: null }) });
        const work = this.players.get(oid)!.work;
        if (work || back.has(oid)) p.send({ t: 'work', id: oid, ...(work ?? { skill: null, tool: null, x: 0, y: 0 }) });
      }
    }
  }

  start() {
    this.nextAt = performance.now() + TICK_MS;
    const loop = () => {
      try {
        this.step();
      } catch (err) {
        this.log.error({ err }, 'tick failed');
      }
      this.nextAt += TICK_MS;
      const wait = Math.max(0, this.nextAt - performance.now());
      this.timer = setTimeout(loop, wait);
    };
    this.timer = setTimeout(loop, TICK_MS);
  }

  /** Stops the clock without removing anyone. */
  halt() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Saves everyone. One failed save is logged and does not cut the others short. */
  async stop() {
    this.halt();
    const ids = [...new Set([...this.players.keys(), ...this.leaving.keys()])];
    const done = await Promise.allSettled([...ids.map((id) => this.leave(id)), ...this.saving.values()]);
    for (const r of done) if (r.status === 'rejected') this.log.error({ err: r.reason }, 'save on shutdown failed');
  }

  stats(): TickStats {
    const s = [...this.durations].sort((a, b) => a - b);
    const q = (f: number) => (s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))]! : 0);
    return { last: this.durations.at(-1) ?? 0, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: s.at(-1) ?? 0, ticks: this.tick, slow: this.slowTicks };
  }
}
