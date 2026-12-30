import { SANCTUM_BOSSES, WORN_LIGHTS, WYRDMERE_EMOTES, emoteById, emoteUnlocked, type ClientPacket, type EmoteFacts, type ServerPacket } from '@hollowmere/shared';
import type { PlayerState } from './engine.js';
import { SANCTUM_DEEDS } from './sanctum.js';
import type { PlayerData } from './gameplay.js';

type EmotePacket = Extract<ClientPacket, { t: 'emote' }>;

/** What emotes need to know from the rest of the game. */
export interface EmoteHost {
  tick(): number;
  level(d: PlayerData, skill: string): number;
  renown(d: PlayerData): number;
  contracts(id: number): number;
  solsticeDone(id: number): boolean;
  wickAlight(id: number): boolean;
  fighting(id: number): boolean;
  say(p: PlayerState, text: string, kind: 'game' | 'bad'): void;
  /** To the player and everyone who can see them. */
  show(p: PlayerState, pk: ServerPacket): void;
}

/** The server decides which emotes a character may perform, and who sees them. Nothing is stored. */
export class Emotes {
  private readonly next = new Map<number, number>();
  constructor(private readonly host: EmoteHost) {}

  private facts(p: PlayerState, d: PlayerData): EmoteFacts {
    const worn = d.inv.equipment;
    return {
      level: (skill) => this.host.level(d, skill),
      renown: this.host.renown(d),
      contracts: this.host.contracts(p.id),
      sanctumBoss: SANCTUM_BOSSES.some((b) => (d.counters.get(`kill_${b}`) ?? 0) > 0) || SANCTUM_DEEDS.some((id) => !!d.deeds.get(id)?.done),
      solsticeDone: this.host.solsticeDone(p.id),
      bought: (id) => !!d.counters.get(`cru_own:${id}`),
      light: worn.some((s) => !!s && WORN_LIGHTS.includes(s.item)) || this.host.wickAlight(p.id),
    };
  }

  send(p: PlayerState, d: PlayerData) {
    const f = this.facts(p, d);
    p.send({ t: 'emotes', open: WYRDMERE_EMOTES.filter((e) => emoteUnlocked(e, f)).map((e) => e.id) });
  }

  handle(p: PlayerState, d: PlayerData, pk: EmotePacket) {
    if (pk.id === undefined) return this.send(p, d);
    const e = emoteById(pk.id);
    if (!e) return;
    if (!emoteUnlocked(e, this.facts(p, d))) {
      this.host.say(p, `${e.name} is locked: ${e.unlockRequirement.label}.`, 'bad');
      return this.send(p, d);
    }
    if (this.host.fighting(p.id)) return this.host.say(p, 'You cannot do that in a fight.', 'bad');
    const now = this.host.tick();
    if (now < (this.next.get(p.id) ?? 0)) return;
    // one emote at a time: the next may start as this one ends
    this.next.set(p.id, now + Math.floor(e.durationMs / 600));
    // as moving does: an emote sets aside walking and whatever was being done
    p.path = [];
    d.action = null;
    this.host.show(p, { t: 'emote', id: p.id, emote: e.id });
  }

  leave(id: number) {
    this.next.delete(id);
  }
}
