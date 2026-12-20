import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { MAX_CLIENT_PACKET_BYTES, PROTOCOL_VERSION, TICK_MS, parseClientPacket, type ServerPacket } from '@hollowmere/shared';
import type { TokenService } from '../auth/tokens.js';
import type { GameEngine } from '../engine/engine.js';
import type { createPersistence } from '../engine/persistence.js';
import type { Gameplay } from '../engine/gameplay.js';

const HELLO_TIMEOUT_MS = 5_000;
const MAX_STRIKES = 3;
const BUCKET_SIZE = 20;
const REFILL_PER_S = 10;

/** Authenticates sockets, validates every packet, enforces rate limits and hands intents to the tick engine. */
export function registerGateway(app: FastifyInstance, tokens: TokenService, engine: GameEngine, store: ReturnType<typeof createPersistence>, worldSeed: number, gameplay: Gameplay) {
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
        const ch = await store.load(id);
        if (!ch) return kick('no_character');
        const old = online.get(id);
        if (old) {
          old.close(4001, 'logged_in_elsewhere');
          await engine.leave(id);
        }
        online.set(id, socket);
        playerId = id;
        const p = engine.join(id, ch.name, ch.x, ch.y, ch.energy, send);
        send({ t: 'welcome', v: PROTOCOL_VERSION, tickMs: TICK_MS, playerId: id, name: ch.name, x: p.x, y: p.y, energy: p.energy, worldSeed });
        return gameplay.join(p, ch.characterId, ch.hp);
      }
      switch (packet.t) {
        case 'ping':
          return send({ t: 'pong', seq: packet.seq, serverTick: engine.tick });
        case 'move':
          if (!engine.queueMove(playerId, packet.to.x, packet.to.y, packet.run)) send({ t: 'error', code: 'cannot_move', message: "You can't reach that." });
          return;
        case 'chat': {
          const me = engine.players.get(playerId);
          if (!me) return;
          const text = packet.text.replace(/[\u0000-\u001f]/g, '').trim();
          if (!text) return;
          const targets = packet.channel === 'global' ? engine.players.values() : [me, ...[...me.visible].map((o) => engine.players.get(o)!).filter(Boolean)];
          for (const o of targets) o.send({ t: 'chat', from: me.name, channel: packet.channel, text });
          return;
        }
        case 'attack':
          return send({ t: 'error', code: 'not_ready', message: 'Combat arrives in Phase 4.' });
        default: {
          const me = engine.players.get(playerId);
          if (me) gameplay.handle(me, packet);
        }
      }
    });
    socket.on('close', () => {
      clearTimeout(helloTimer);
      if (playerId !== null && online.get(playerId) === socket) {
        online.delete(playerId);
        engine.leave(playerId).catch((err) => app.log.error({ err }, 'save on disconnect failed'));
      }
    });
  });

  return { online };
}
