import { z } from 'zod';
import { PROTOCOL_VERSION } from './constants.js';

/**
 * WebSocket protocol. Messages are JSON objects with a short type tag `t`.
 * Clients only send intents; the server decides every outcome.
 */
const tile = z.object({ x: z.number().int().min(0).max(4095), y: z.number().int().min(0).max(4095) });
const id = z.number().int().nonnegative().max(2 ** 31 - 1);
const seq = z.number().int().nonnegative().max(2 ** 31 - 1);

export const ClientPacket = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), v: z.literal(PROTOCOL_VERSION), token: z.string().min(20).max(2048) }),
  z.object({ t: z.literal('ping'), seq }),
  z.object({ t: z.literal('move'), seq, to: tile, run: z.boolean() }),
  z.object({ t: z.literal('interact'), seq, objectId: id, option: z.number().int().min(0).max(9) }),
  z.object({ t: z.literal('attack'), seq, npcId: id }),
  z.object({ t: z.literal('equip'), seq, slot: z.number().int().min(0).max(27) }),
  z.object({ t: z.literal('item'), seq, slot: z.number().int().min(0).max(27), option: z.number().int().min(0).max(9) }),
  z.object({ t: z.literal('chat'), seq, channel: z.enum(['local', 'global']), text: z.string().min(1).max(120) }),
]);
export type ClientPacket = z.infer<typeof ClientPacket>;

const coord = z.number().int();
export const ServerPacket = z.discriminatedUnion('t', [
  z.object({ t: z.literal('welcome'), v: z.number().int(), tickMs: z.number().int(), playerId: id, name: z.string(), x: coord, y: coord, energy: z.number().int(), worldSeed: z.number().int() }),
  z.object({ t: z.literal('pong'), seq, serverTick: z.number().int() }),
  z.object({ t: z.literal('error'), code: z.string(), message: z.string() }),
  /**
   * Sent every tick to every player. `you` is the player's own authoritative state.
   * `add` lists players entering view ([id, name, x, y]), `ents` moves of visible players ([id, x, y]), `gone` players leaving view.
   */
  z.object({
    t: z.literal('tick'),
    n: z.number().int(),
    you: z.tuple([coord, coord, z.number().int(), z.boolean()]),
    add: z.array(z.tuple([id, z.string(), coord, coord])),
    ents: z.array(z.tuple([id, coord, coord])),
    gone: z.array(id),
  }),
  z.object({ t: z.literal('chat'), from: z.string(), channel: z.enum(['local', 'global', 'system']), text: z.string() }),
  z.object({ t: z.literal('kick'), reason: z.string() }),
]);
export type ServerPacket = z.infer<typeof ServerPacket>;

/** Parses raw text from a socket. Returns null for anything malformed. */
export function parseClientPacket(raw: string): ClientPacket | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = ClientPacket.safeParse(json);
  return r.success ? r.data : null;
}
