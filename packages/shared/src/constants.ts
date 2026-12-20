/** One game tick. Every server-side action resolves on a tick boundary. */
export const TICK_MS = 600;
/** Warn in logs when a tick takes longer than this to process. */
export const TICK_WARN_MS = 400;
/** World is split into square regions for interest management. */
export const REGION_SIZE = 16;
/** Players receive updates for entities within this many tiles (Chebyshev). */
export const VIEW_DISTANCE = 24;
/** Tiles moved per tick when walking and when running. */
export const WALK_TILES_PER_TICK = 1;
export const RUN_TILES_PER_TICK = 2;
/** Run energy is stored in hundredths of a percent so it can be an integer. */
export const RUN_ENERGY_MAX = 10_000;
export const INVENTORY_SLOTS = 28;
export const BANK_SLOTS = 800;
export const PROTOCOL_VERSION = 1;
/** Maximum size of one WebSocket message from a client, in bytes. */
export const MAX_CLIENT_PACKET_BYTES = 2_048;
