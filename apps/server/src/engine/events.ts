/*
 * World events, run by the owner from the admin page: weather, day or night, double XP and drops, summoned
 * monsters, a Revel party, the fair, a message at login, and any of these booked ahead. Everything that is
 * switched on ends by itself, so nothing stays on by mistake.
 */
import { SKIES, WEATHERS, type ServerPacket, type Sky, type Weather } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import { courtyardOf, inCourtyard } from '@hollowmere/world';
import { z } from 'zod';
import type { GameEngine } from './engine.js';
import type { Gameplay } from './gameplay.js';

const minutes = z.number().int().min(1).max(24 * 60);
export const EventAction = z.discriminatedUnion('do', [
  z.object({ do: z.literal('weather'), kind: z.enum(WEATHERS), minutes }),
  z.object({ do: z.literal('sky'), kind: z.enum(SKIES), minutes }),
  z.object({ do: z.literal('boost'), kind: z.enum(['xp', 'drops']), minutes: z.number().int().min(0).max(24 * 60) }),
  z.object({ do: z.literal('spawn'), monster: z.string().max(60), count: z.number().int().min(1).max(20), minutes: z.number().int().min(1).max(60), drops: z.boolean(), hostile: z.boolean(), place: z.union([z.string().max(60), z.number().int().positive()]) }),
  z.object({ do: z.literal('clear') }),
  z.object({ do: z.literal('revel') }),
  z.object({ do: z.literal('ember'), on: z.boolean() }),
  z.object({ do: z.literal('fair'), mode: z.enum(['dates', 'open', 'shut']) }),
  z.object({ do: z.literal('say'), text: z.string().trim().min(1).max(200) }),
]);
export type EventAction = z.infer<typeof EventAction>;

export interface Booked { id: number; at: number; action: EventAction; say?: string; by: string }
interface Saved {
  weather: { kind: Weather; until: number };
  sky: { kind: Sky; until: number };
  xpUntil: number;
  dropsUntil: number;
  fair: 'dates' | 'open' | 'shut';
  /** Whether the daily Ember Hour runs. */
  ember: boolean;
  motd: string;
  booked: Booked[];
}
const BLANK: Saved = { weather: { kind: 'clear', until: 0 }, sky: { kind: 'auto', until: 0 }, xpUntil: 0, dropsUntil: 0, fair: 'dates', ember: true, motd: '', booked: [] };

export interface EventStore { load(): Promise<Partial<Saved> | null>; save(state: Saved): Promise<void> }
export class EventError extends Error {}

export const MAX_SUMMONED = 60;
const MAX_BOOKED = 20;
/** A booking missed by more than this, say while the server was down, is dropped and not run late. */
const LATE_MS = 10 * 60_000;

export class WorldEvents {
  private s: Saved = structuredClone(BLANK);
  private shown = '';

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly store: EventStore, private readonly clock: () => number = Date.now) {}

  async start() {
    this.s = { ...structuredClone(BLANK), ...(await this.store.load()) };
    this.gp.fair?.force(this.s.fair);
    this.shown = JSON.stringify(this.now());
  }

  /** What is in force, with what has run out left off. */
  private now() {
    const t = this.clock(), s = this.s;
    return {
      weather: (t < s.weather.until ? s.weather.kind : 'clear') as Weather,
      sky: (t < s.sky.until ? s.sky.kind : 'auto') as Sky,
      xpUntil: t < s.xpUntil ? s.xpUntil : 0,
      dropsUntil: t < s.dropsUntil ? s.dropsUntil : 0,
    };
  }
  private packet(): ServerPacket {
    const n = this.now(), t = this.clock();
    return { t: 'world', weather: n.weather, sky: n.sky, xpMs: n.xpUntil ? n.xpUntil - t : 0, dropsMs: n.dropsUntil ? n.dropsUntil - t : 0 };
  }
  private tellAll(packet: ServerPacket) {
    for (const p of this.engine.players.values()) p.send(packet);
  }
  private announce(text: string) {
    this.tellAll({ t: 'chat', from: 'Wyrdmere', channel: 'system', text });
  }
  private refresh() {
    const next = JSON.stringify(this.now());
    if (next === this.shown) return;
    this.shown = next;
    this.tellAll(this.packet());
  }

  join(id: number) {
    const p = this.engine.players.get(id);
    if (!p) return;
    p.send(this.packet());
    if (this.s.motd) p.send({ t: 'msg', text: this.s.motd, kind: 'level' });
  }

  xpTimes() {
    return this.clock() < this.s.xpUntil ? 2 : 1;
  }
  dropRolls() {
    return this.clock() < this.s.dropsUntil ? 2 : 1;
  }

  emberOn() {
    return this.s.ember;
  }

  /** For the admin page. */
  status() {
    const n = this.now();
    return {
      ...n,
      weatherUntil: n.weather === 'clear' ? 0 : this.s.weather.until,
      skyUntil: n.sky === 'auto' ? 0 : this.s.sky.until,
      fair: this.s.fair,
      ember: this.gp.ember?.status() ?? null,
      fairOpen: this.gp.fair?.open ?? false,
      motd: this.s.motd,
      booked: this.s.booked,
      summoned: this.gp.summoned(),
      revel: this.gp.revel?.phase ?? 'idle',
    };
  }

  private spot(place: string | number, me?: number) {
    if (place === 'me' || typeof place === 'number') {
      const p = this.engine.players.get(place === 'me' ? (me ?? 0) : place);
      if (!p) throw new EventError(place === 'me' ? 'Open the game first, or pick a town.' : 'That player is not online.');
      return { x: p.x, y: p.y, name: place === 'me' ? 'where you are' : `beside ${p.name}` };
    }
    const town = this.engine.world.data.settlements.find((s) => s.name === place);
    if (!town) throw new EventError('No such place.');
    return { x: town.x, y: town.y, name: `in ${town.name}` };
  }

  private async save() {
    await this.store.save(this.s);
  }

  /** Does one thing now. `me` is the account asking, for "where I am". Returns a line saying what happened. */
  async run(action: EventAction, me?: number, say?: string): Promise<string> {
    const t = this.clock();
    let done: string;
    switch (action.do) {
      case 'weather':
        this.s.weather = { kind: action.kind, until: action.kind === 'clear' ? 0 : t + action.minutes * 60_000 };
        done = action.kind === 'clear' ? 'The sky is clear.' : `Weather set for ${action.minutes} minutes.`;
        break;
      case 'sky':
        this.s.sky = { kind: action.kind, until: action.kind === 'auto' ? 0 : t + action.minutes * 60_000 };
        done = action.kind === 'auto' ? 'Day and night run as normal.' : `${action.kind === 'day' ? 'Day' : 'Night'} held for ${action.minutes} minutes.`;
        break;
      case 'boost': {
        const until = action.minutes ? t + action.minutes * 60_000 : 0;
        if (action.kind === 'xp') this.s.xpUntil = until;
        else this.s.dropsUntil = until;
        const what = action.kind === 'xp' ? 'Double XP' : 'Double monster drops';
        done = action.minutes ? `${what} for ${action.minutes} minutes.` : `${what} stopped.`;
        break;
      }
      case 'spawn': {
        const def = this.game.npcs.find((n) => n.key === action.monster);
        if (!def) throw new EventError('No such monster.');
        const at = this.spot(action.place, me);
        if (inCourtyard(courtyardOf(this.engine.world.data), at.x, at.y)) throw new EventError('Not in the starter courtyard: new players are there.');
        const room = MAX_SUMMONED - this.gp.summoned();
        if (room <= 0) throw new EventError(`There are already ${MAX_SUMMONED} summoned monsters. Clear them first.`);
        const n = this.gp.summon(def.key, at.x, at.y, Math.min(action.count, room), { minutes: action.minutes, drops: action.drops, hostile: action.hostile });
        if (!n) throw new EventError('There is no room for them there.');
        done = `${n} × ${def.name} ${at.name}.`;
        break;
      }
      case 'clear':
        done = `${this.gp.clearSummoned()} summoned monsters removed.`;
        break;
      case 'revel': {
        const why = this.gp.revel ? this.gp.revel.staffStart() : 'There is no Revel Hall here.';
        if (why) throw new EventError(why);
        done = 'The party starts in one minute.';
        break;
      }
      case 'fair':
        this.s.fair = action.mode;
        this.gp.fair?.force(action.mode);
        done = action.mode === 'dates' ? 'The fair follows its dates.' : `The fair is ${action.mode === 'open' ? 'open' : 'shut'} until you change it.`;
        break;
      case 'ember':
        this.s.ember = action.on;
        done = action.on ? 'The Ember Hour is on: 4pm to 8pm UK time, every day.' : 'The Ember Hour is off.';
        break;
      case 'say':
        this.announce(action.text);
        done = 'Announced.';
        break;
    }
    if (say) this.announce(say);
    await this.save();
    this.refresh();
    return done;
  }

  async setLoginMessage(text: string) {
    this.s.motd = text;
    await this.save();
  }

  async book(at: number, action: EventAction, by: string, say?: string) {
    if (at <= this.clock() || at > this.clock() + 30 * 24 * 3_600_000) throw new EventError('Pick a time in the next 30 days.');
    if (action.do === 'spawn' && !this.engine.world.data.settlements.some((s) => s.name === action.place)) throw new EventError('A booked spawn needs a town.');
    if (this.s.booked.length >= MAX_BOOKED) throw new EventError(`${MAX_BOOKED} events are already booked.`);
    const id = this.s.booked.reduce((n, b) => Math.max(n, b.id), 0) + 1;
    this.s.booked = [...this.s.booked, { id, at, action, by, ...(say ? { say } : {}) }].sort((a, b) => a.at - b.at);
    await this.save();
    return id;
  }

  async cancel(id: number) {
    const before = this.s.booked.length;
    this.s.booked = this.s.booked.filter((b) => b.id !== id);
    if (this.s.booked.length === before) throw new EventError('That booking has already gone.');
    await this.save();
  }

  /** Once a second: ends what has run out and starts what is due. */
  async tick() {
    const t = this.clock();
    const due = this.s.booked.filter((b) => b.at <= t);
    if (due.length) {
      this.s.booked = this.s.booked.filter((b) => b.at > t);
      await this.save();
      for (const b of due) {
        if (t - b.at > LATE_MS) continue;
        try {
          await this.run(b.action, undefined, b.say);
        } catch (err) {
          this.engine.log.warn({ err, booked: b.id }, 'a booked event could not start');
        }
      }
    }
    this.refresh();
  }
}
