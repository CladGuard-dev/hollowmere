/*
 * The Ember Hour (shared/ember.ts has its clock and figures). Every boost is asked for here by whatever is
 * about to reward someone, so nothing is stored while it runs and there is nothing to undo when it ends.
 * It never opens a gate: the Deepwild and the Exchange keep their 10 Renown, and the tax and repair costs stand.
 */
import {
  BEAT_START_MS, EMBER_BEATS, EMBER_DROPS, EMBER_HOUR, emberGathers, emberStatus, zonedInstant,
  type EmberBeat, type KindledWatchConfig, type KindledWatchStatus, type ServerPacket,
} from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { PlayerState, GameEngine } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';

/** The town the hub beats are held at: where new players come up from the courtyard. */
export const EMBER_HUB = 'Hollowmere';
/** A new account's welcome: both untradeable and worth nothing to any buyer. */
export const EMBER_WELCOME = ['festival_lantern', 'soul_wick'];
const WELCOMED = 'ember_welcome';

const CALLS: Record<EmberBeat['id'], string> = {
  timber: `Timber Rush: ${EMBER_HUB} wants logs, and its traders sell cheaper for half an hour.`,
  ward: `Ward Alert: armoured raiders are loose outside ${EMBER_HUB}. Everyone who does their share gets their own spoils.`,
  crucible: 'Marshal Cael is calling fighters to the Ashen Crucible, west of Mossbank. Its Marks are richer tonight.',
  winddown: 'Sentry: "Last half hour of the Ember. The hot ground in the Deepwild has moved. Bank what you would keep."',
};

export class KindledWatchScheduler {
  private readonly fired = new Map<string, number>();
  private shown = '';

  constructor(
    private readonly engine: GameEngine,
    private readonly gp: Gameplay,
    /** When an account was made, in milliseconds, for the newcomer's bonus. */
    private readonly madeAt: (accountId: number) => Promise<number | null>,
    private readonly rand: () => number = Math.random,
    public clock: () => number = Date.now,
    readonly config: KindledWatchConfig = EMBER_HOUR,
  ) {}

  /** Switched on unless the owner has turned it off from the admin page. */
  private get on() {
    return this.gp.events?.emberOn() ?? true;
  }

  status(): KindledWatchStatus & { currentPhase: 'off' | 'waiting' | 'active' } {
    if (!this.on) return { isActive: false, secondsUntilStart: 0, secondsUntilEnd: 0, currentPhase: 'off' };
    const s = emberStatus(this.clock(), this.config);
    return { ...s, currentPhase: s.isActive ? 'active' : 'waiting' };
  }
  get active() {
    return this.on && emberStatus(this.clock(), this.config).isActive;
  }

  private newcomer(d: PlayerData) {
    return (d.newUntil ?? 0) > this.clock();
  }
  /** What XP for something done is multiplied by. */
  xpTimes(d: PlayerData) {
    if (!this.active) return 1;
    return this.config.xpMultiplier * (this.newcomer(d) ? this.config.newPlayerBonusXpMultiplier : 1);
  }
  /** The chance of one line of a drop table. Rare gear is left alone unless the config says otherwise. */
  dropChance(item: string, chance: number) {
    if (!this.active || !(this.config.affectRareTradeableUniques || EMBER_DROPS.has(item))) return chance;
    return Math.min(1, chance * this.config.progressionDropMultiplier);
  }
  /** Bounty Marks for a contract. */
  markTimes() {
    return this.active ? this.config.progressionDropMultiplier : 1;
  }
  /** Whether this gather brings up one more than usual. `count` is how many it brings up anyway. */
  extraGather(item: string, count = 1) {
    return this.active && emberGathers(item) && this.rand() < (this.config.gatheringYieldMultiplier - 1) * count;
  }
  crucibleTimes() {
    return this.active ? this.config.crucibleMarksMultiplier : 1;
  }

  private packet(d: PlayerData | undefined, call?: string): ServerPacket {
    const s = this.status();
    return {
      t: 'ember', on: s.currentPhase !== 'off', active: s.isActive, startsIn: s.secondsUntilStart, endsIn: s.secondsUntilEnd,
      newcomer: !!d && this.newcomer(d), ...(s.activeBeatLabel ? { label: s.activeBeatLabel } : {}), ...(call ? { call } : {}),
    };
  }
  private tellAll(call?: string) {
    for (const p of this.engine.players.values()) p.send(this.packet(this.gp.data.get(p.id), call));
  }

  /** Before anything can earn them XP. */
  async arrive(p: PlayerState, d: PlayerData) {
    const made = await this.madeAt(p.id);
    d.newUntil = made === null ? 0 : made + 7 * 86_400_000;
  }
  async join(p: PlayerState, d: PlayerData) {
    p.send(this.packet(d));
    await this.welcome(p, d);
  }

  /** The newcomer's lantern and wick, once for each account, at their first time in the window. */
  private async welcome(p: PlayerState, d: PlayerData) {
    if (!this.active || !this.newcomer(d)) return;
    await this.gp.queue(p, d, async () => {
      if (d.counters.get(WELCOMED)) return;
      if (L.freeSlots(d.inv) < EMBER_WELCOME.length) return void this.gp.say(p, 'A welcome gift waits for you: keep two spaces free in your pack and log in again during the Ember Hour.');
      await this.gp.pay(p, d, (c) => { for (const item of EMBER_WELCOME) L.addToInventory(this.gp.gameData, c, item, 1); }, WELCOMED, 1);
      d.counters.set(WELCOMED, 1);
      this.gp.say(p, 'Welcome to the Ember Hour. A Festival Lantern and a Glacial Soul Wick are in your pack.', 'level');
    });
  }

  private beat(b: EmberBeat) {
    if (b.id === 'timber') this.gp.living.callRush(EMBER_HUB);
    else if (b.id === 'ward') this.gp.living.callAlert(EMBER_HUB);
    else if (b.id === 'winddown') this.gp.pvp.hot.rotate();
    this.tellAll(CALLS[b.id]);
  }

  /** Once a second: says when the window opens or shuts, and starts the beat that is due. */
  async tick() {
    const s = this.status();
    const now = `${s.currentPhase}:${s.activeBeatLabel ?? ''}`;
    if (now !== this.shown) {
      const opening = s.isActive && !this.shown.startsWith('active');
      this.shown = now;
      this.tellAll();
      if (opening) for (const p of this.engine.players.values()) {
        const d = this.gp.data.get(p.id);
        if (d) await this.welcome(p, d);
      }
    }
    if (!s.isActive) return;
    const at = this.clock();
    for (const b of EMBER_BEATS) {
      const due = zonedInstant(at, this.config.timezone, b.hour, b.minute);
      if (at < due || at >= due + BEAT_START_MS || this.fired.get(b.id) === due) continue;
      this.fired.set(b.id, due);
      this.beat(b);
    }
  }
}
