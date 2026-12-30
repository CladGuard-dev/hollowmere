// One descent into the Drowned Vault: the water, the breath, what is carried and who gets out. It knows nothing
// of accounts or the database: vault.ts takes people down and brings them up. Time is in server ticks.
import {
  TICK_MS, VAULT_BREATH_S, VAULT_FINDS, VAULT_LOAD, VAULT_ROOF, VAULT_SECONDS, VAULT_WATER_START, waterDepth, wading,
  type VaultFindKind, type Wading,
} from '@hollowmere/shared';
import { rowOf, stairAt } from '@hollowmere/world';
import type { VaultLayout } from './layout.js';

export const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const SLUICE_TICKS = ticks(25);
const RISE = (VAULT_ROOF - VAULT_WATER_START) / ticks(VAULT_SECONDS);

/** The parts of a player the flood moves. */
export interface Body { x: number; y: number; path: number[]; energy: number; rootUntil?: number }

export interface Delver {
  id: number;
  body: Body;
  haul: VaultFindKind[];
  breath: number;
  /** The water is over their head. */
  under?: boolean;
  deepest: number;
  /** The find being walked to or searched, by its number. */
  search: { n: number; left: number | null } | null;
  out: 'escaped' | 'drowned' | 'fled' | null;
}

export type RunEvent =
  | { t: 'say'; id: number; text: string; kind: 'good' | 'bad' | 'game' }
  | { t: 'out'; id: number; how: 'escaped' | 'drowned' | 'fled' }
  /** What lies about has changed: everyone in the tomb should be told. */
  | { t: 'map' };

export const loadOf = (haul: readonly VaultFindKind[]) => haul.reduce((s, k) => s + VAULT_FINDS[k].weight, 0);
export const marksOf = (haul: readonly VaultFindKind[]) => haul.reduce((s, k) => s + VAULT_FINDS[k].marks, 0);
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

export class VaultRun {
  readonly delvers = new Map<number, Delver>();
  /** A find that has been carried off is null, so that the numbers of the others do not change. */
  readonly finds: ({ x: number; y: number; k: VaultFindKind } | null)[];
  level = VAULT_WATER_START;
  wheelTurned = false;
  private heldUntil = 0;
  private events: RunEvent[] = [];
  now: number;

  constructor(readonly tomb: number, readonly layout: VaultLayout, start: number) {
    this.finds = layout.finds.map((f) => ({ ...f }));
    this.now = start;
  }

  add(id: number, body: Body) {
    const d: Delver = { id, body, haul: [], breath: VAULT_BREATH_S, deepest: 0, search: null, out: null };
    this.delvers.set(id, d);
    return d;
  }
  inside() {
    return [...this.delvers.values()].filter((d) => !d.out);
  }
  /** Seconds left of the flood being held back, if it is. */
  held() {
    return Math.max(0, Math.ceil(((this.heldUntil - this.now) * TICK_MS) / 1000));
  }
  /** Seconds until the water meets the roof. */
  left() {
    return Math.max(0, Math.ceil((((VAULT_ROOF - this.level) / RISE + Math.max(0, this.heldUntil - this.now)) * TICK_MS) / 1000));
  }
  depthOf(d: Delver) {
    return waterDepth(this.level, rowOf(d.body.y));
  }
  wadingOf(d: Delver): Wading {
    return wading(this.depthOf(d));
  }

  private say(id: number, text: string, kind: 'good' | 'bad' | 'game' = 'game') {
    this.events.push({ t: 'say', id, text, kind });
  }
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** The player has chosen to walk somewhere else. */
  moved(id: number) {
    const d = this.delvers.get(id);
    if (d) d.search = null;
  }

  /** Go to find `n` and search it. The caller walks them there if they are not beside it. */
  reach(id: number, n: number): { x: number; y: number } | null {
    const d = this.delvers.get(id), f = this.finds[n];
    if (!d || d.out) return null;
    if (!f) return this.say(id, 'Nothing is left there.', 'bad'), null;
    if (loadOf(d.haul) + VAULT_FINDS[f.k].weight > VAULT_LOAD.max) return this.say(id, 'You can carry no more. Cut something loose first.', 'bad'), null;
    d.search = { n, left: null };
    return f;
  }

  /** Lets the heaviest thing go. It lies where they stand, for anyone to take up again. */
  cutLoose(id: number) {
    const d = this.delvers.get(id);
    if (!d || d.out || !d.haul.length) return;
    const at = d.haul.reduce((best, k, i) => (VAULT_FINDS[k].weight > VAULT_FINDS[d.haul[best]!].weight ? i : best), 0);
    const [k] = d.haul.splice(at, 1);
    this.finds.push({ x: d.body.x, y: d.body.y, k: k! });
    d.search = null;
    this.say(id, `You let the ${VAULT_FINDS[k!].name.toLowerCase()} go.`);
    this.events.push({ t: 'map' });
  }

  turnWheel(id: number) {
    const d = this.delvers.get(id);
    if (!d || d.out) return;
    if (!near(d.body, this.layout.wheel)) return this.say(id, 'Stand by the wheel to turn it.', 'bad');
    if (this.wheelTurned) return this.say(id, 'The wheel has broken off its pin. It will not turn again.', 'bad');
    this.wheelTurned = true;
    this.heldUntil = this.now + SLUICE_TICKS;
    for (const o of this.inside()) this.say(o.id, 'A sluice grinds open somewhere below. The water stops rising, for now.', 'good');
    this.events.push({ t: 'map' });
  }

  /** Up the stair and out, with whatever is carried. */
  climb(id: number) {
    const d = this.delvers.get(id);
    if (!d || d.out) return;
    if (!near(d.body, stairAt(this.tomb))) return this.say(id, 'Get to the stair to climb out.', 'bad');
    this.finish(d, 'escaped');
  }
  flee(id: number) {
    const d = this.delvers.get(id);
    if (d && !d.out) this.finish(d, 'fled');
  }
  private finish(d: Delver, how: 'escaped' | 'drowned' | 'fled') {
    // set first, so that nothing can end the same descent twice
    d.out = how;
    d.search = null;
    this.events.push({ t: 'out', id: d.id, how });
  }

  tick(now: number) {
    const passed = now - this.now;
    this.now = now;
    if (passed <= 0) return;
    if (now > this.heldUntil) this.level = Math.min(VAULT_ROOF, this.level + RISE * passed);
    for (const d of this.inside()) this.wade(d);
    if (this.level >= VAULT_ROOF) for (const d of this.inside()) this.finish(d, 'drowned');
  }

  private wade(d: Delver) {
    const was = d.breath, row = rowOf(d.body.y), depth = waterDepth(this.level, row), load = loadOf(d.haul);
    d.deepest = Math.max(d.deepest, row);
    const state = wading(depth), sec = TICK_MS / 1000;
    if (d.under && state !== 'under') this.say(d.id, 'Your head is clear of the water. Do not go back.', 'good');
    d.under = state === 'under';
    if (state === 'under') {
      d.breath = Math.max(0, d.breath - sec);
      if (was === VAULT_BREATH_S) this.say(d.id, 'The water is over your head. Get to higher ground!', 'bad');
      if (d.breath <= 0) return this.finish(d, 'drowned');
    } else d.breath = Math.min(VAULT_BREATH_S, d.breath + sec * 3);
    // running wants dry feet and a light load
    d.body.energy = (state === 'dry' || state === 'ankle') && load <= VAULT_LOAD.noRun ? 10_000 : 0;
    // one step in two from the waist or under a heavy load, one in three from the chest
    const every = state === 'chest' || state === 'under' ? 3 : state === 'waist' || load > VAULT_LOAD.slow ? 2 : 1;
    if ((this.now + 1) % every) d.body.rootUntil = this.now + 2;
    this.search(d, depth);
  }

  private search(d: Delver, depth: number) {
    const s = d.search;
    if (!s) return;
    const f = this.finds[s.n];
    if (!f) return void (d.search = null, this.say(d.id, 'Someone was here first.', 'bad'));
    if (!near(d.body, f)) {
      // still walking there; a walk that has ended short of it is given up
      if (!d.body.path.length) d.search = null;
      return;
    }
    d.body.path = [];
    // groping under water takes longer
    s.left ??= Math.round(VAULT_FINDS[f.k].search * (depth >= 1 ? 1.5 : 1));
    if (--s.left > 0) return;
    this.finds[s.n] = null;
    d.search = null;
    d.haul.push(f.k);
    this.say(d.id, `You take the ${VAULT_FINDS[f.k].name.toLowerCase()}.`, 'good');
    this.events.push({ t: 'map' });
  }
}
