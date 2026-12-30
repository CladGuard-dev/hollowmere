/*
 * The one place the gateway, the gameplay and the engine reach a minigame. A new minigame is added with
 * `gameplay.minigames.add(it)` in app.ts and needs no hook of its own.
 */
import type { ClientPacket } from '@hollowmere/shared';
import type { PlayerState } from '../engine/engine.js';
import type { PlayerData } from '../engine/gameplay.js';

export interface Minigame {
  /** As in "That cannot be done from the ...". */
  readonly name: string;
  /** True while this player is this minigame's: every packet of theirs goes to `act`, and nowhere else. */
  holds(id: number): boolean;
  act(p: PlayerState, pk: ClientPacket): void;
  /** A packet from the ordinary world that the game itself does not know. True if it was yours. */
  handle?(p: PlayerState, d: PlayerData, pk: ClientPacket): boolean;
  /** Someone has spoken to an NPC. True if it was one of yours. */
  talk?(p: PlayerState, d: PlayerData, npc: string, home?: string): boolean;
  /** A chat command. True if it was yours. */
  command?(p: PlayerState, role: string, text: string): boolean;
  /** A held player has asked to walk. */
  moved?(id: number): void;
  /** They are about to leave the world (logout, lost signal, restart). Return a promise only if there is something to finish. */
  quit(id: number): Promise<void> | undefined;
  tick(): void;
}

export class Minigames {
  private readonly all: Minigame[] = [];
  add(m: Minigame) {
    this.all.push(m);
  }
  /** The minigame that has them, if any. Check this before taking someone into another. */
  of(id: number) {
    return this.all.find((m) => m.holds(id));
  }
  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    return this.all.some((m) => m.handle?.(p, d, pk));
  }
  talk(p: PlayerState, d: PlayerData, npc: string, home?: string) {
    return this.all.some((m) => m.talk?.(p, d, npc, home));
  }
  command(p: PlayerState, role: string, text: string) {
    return this.all.some((m) => m.command?.(p, role, text));
  }
  moved(id: number) {
    for (const m of this.all) m.moved?.(id);
  }
  quit(id: number): Promise<void> | undefined {
    const busy = this.all.flatMap((m) => m.quit(id) ?? []);
    return busy.length ? Promise.all(busy).then(() => {}) : undefined;
  }
  tick() {
    for (const m of this.all) m.tick();
  }
}
