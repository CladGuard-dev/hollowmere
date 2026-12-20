import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { MAX_CLIENT_PACKET_BYTES, PROTOCOL_VERSION, TICK_MS, parseClientPacket, type ServerPacket } from '@hollowmere/shared';
import type { TokenService } from '../auth/tokens.js';

const HELLO_TIMEOUT_MS = 5_000;
const MAX_STRIKES = 3;
const BUCKET_SIZE = 20;
const REFILL_PER_S = 10;

/** Phase 1 gateway: authenticates sockets, validates every packet and enforces rate limits. Game handling arrives in Phase 2. */
export function registerGateway(app: FastifyInstance, tokens: TokenService, getTick: () => number) {
  const online = new Map<number, WebSocket>();

  app.get('/ws', { websocket: true }, (socket) => {
    const send = (p: ServerPacket) => socket.readyState === socket.OPEN && socket.send(JSON.stringify(p));
    const kick = (reason: string) => {
      send({ t: 'kick', reason });
      socket.close(4000, reason);
    };
    let playerId: number | null = null;
    let strikes = 0;
    let tokensLeft = BUCKET_SIZE;
    let last = Date.now();
    const helloTimer = setTimeout(() => playerId === null && kick('auth_timeout'), HELLO_TIMEOUT_MS);

    socket.on('message', async (data, isBinary) => {
      const now = Date.now();
      tokensLeft = Math.min(BUCKET_SIZE, tokensLeft + ((now - last) / 1000) * REFILL_PER_S);
      last = now;
      if (--tokensLeft < 0) return kick('rate_limited');
      const raw = isBinary ? null : data.toString();
      const packet = raw && raw.length <= MAX_CLIENT_PACKET_BYTES ? parseClientPacket(raw) : null;
      if (!packet) {
        if (++strikes >= MAX_STRIKES) return kick('malformed_packets');
        return send({ t: 'error', code: 'malformed', message: 'Packet rejected.' });
      }
      if (playerId === null) {
        if (packet.t !== 'hello') return kick('auth_required');
        const claims = await tokens.verifyAccess(packet.token);
        if (!claims || !claims.verified) return kick('auth_failed');
        clearTimeout(helloTimer);
        const id = Number(claims.sub);
        online.get(id)?.close(4001, 'logged_in_elsewhere');
        online.set(id, socket);
        playerId = id;
        return send({ t: 'welcome', v: PROTOCOL_VERSION, tickMs: TICK_MS, playerId: id, name: claims.name });
      }
      if (packet.t === 'ping') return send({ t: 'pong', seq: packet.seq, serverTick: getTick() });
      // Movement, combat and the rest are processed by the tick engine from Phase 2.
      send({ t: 'error', code: 'not_ready', message: `${packet.t} is not handled yet.` });
    });
    socket.on('close', () => {
      clearTimeout(helloTimer);
      if (playerId !== null && online.get(playerId) === socket) online.delete(playerId);
    });
  });

  return { online };
}
