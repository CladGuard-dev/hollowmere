import type { Moderation } from '../admin/moderation.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Socket } from 'node:net';
import type { WebSocket } from 'ws';
import { WORLD_VERSION, worldHash } from '@hollowmere/world';
import { staffRole, MAX_CLIENT_PACKET_BYTES, PROTOCOL_VERSION, TICK_MS, isWandererId, parseClientPacket, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import type { TokenService } from '../auth/tokens.js';
import type { AccessCheck } from '../auth/access.js';
import type { GameEngine } from '../engine/engine.js';
import type { createPersistence } from '../engine/persistence.js';
import type { Gameplay } from '../engine/gameplay.js';
import type { ChatLog } from '../forum/chat-log.js';
import { maskLanguage } from '../lib/language.js';

const HELLO_TIMEOUT_MS = 5_000;
const MAX_STRIKES = 3;
const BUCKET_SIZE = 20;
const REFILL_PER_S = 10;

/** Authenticates sockets, validates every packet, enforces rate limits and hands intents to the tick engine. */
export function registerGateway(app: FastifyInstance, tokens: TokenService, engine: GameEngine, store: ReturnType<typeof createPersistence>, worldSeed: number, gameplay: Gameplay, access: AccessCheck, chatLog: ChatLog, limits: { ipOf: (req: FastifyRequest) => string; perIp: number; silentMs: number }, moderation: Moderation) {
  /** The socket that currently owns each account, from the moment its hello is accepted. */
  const online = new Map<number, WebSocket>();
  let closing = false;
  /** Open sockets from each address. */
  const fromIp = new Map<string, number>();
  /** When each account last spoke, kept here so that reconnecting does not reset the pause. */
  const spoke = new Map<number, { any: number; global: number }>();

  // Joining and leaving run one at a time per account. Without this a second tab loads the
  // character before the first has saved it (undoing damage and movement), and a socket that
  // closes half way through joining leaves a ghost in the world.
  const turns = new Map<number, Promise<unknown>>();
  const inTurn = <T>(accountId: number, work: () => Promise<T>): Promise<T> => {
    const run = (turns.get(accountId) ?? Promise.resolve()).then(work);
    const settled: Promise<unknown> = run.catch(() => {}).then(() => turns.get(accountId) === settled && turns.delete(accountId));
    turns.set(accountId, settled);
    return run;
  };

  engine.disconnect = (pid) => {
    const s = online.get(pid);
    if (!s) return;
    try { s.send(JSON.stringify({ t: 'kick', reason: 'kicked_by_staff' })); } catch { /* already closing */ }
    s.close(4002, 'kicked_by_staff');
  };

  // The websocket route opts out of the global HTTP rate limit: the limit is per IP, so it would cap
  // joins from shared addresses (and any load test) at 120/min. The socket has its own defences instead:
  // hello auth timeout, a packet token bucket and malformed-packet strikes.
  app.get('/ws', { websocket: true, config: { rateLimit: false } }, (socket, req) => {
    const ip = limits.ipOf(req);
    const open_ = fromIp.get(ip) ?? 0;
    if (open_ >= limits.perIp) {
      socket.send(JSON.stringify({ t: 'kick', reason: 'too_many_connections' }));
      return socket.close(4000, 'too_many_connections');
    }
    fromIp.set(ip, open_ + 1);
    socket.once('close', () => {
      const left = fromIp.get(ip)! - 1;
      if (left) fromIp.set(ip, left);
      else fromIp.delete(ip);
    });
    // A tick has several things to say to one player. Holding the connection until the current work is
    // done puts them in one network write instead of one each, which was the largest cost of a crowd.
    const wire = (socket as unknown as { _socket?: Socket })._socket;
    let held = false;
    const release = () => {
      held = false;
      wire?.uncork();
    };
    const send = (p: ServerPacket) => {
      if (socket.readyState !== socket.OPEN) return;
      if (wire && !held) {
        held = true;
        wire.cork();
        process.nextTick(release);
      }
      socket.send(JSON.stringify(p));
    };
    const kick = (reason: string) => {
      send({ t: 'kick', reason });
      socket.close(4000, reason);
    };
    const open = () => socket.readyState === socket.OPEN;
    let accountId: number | null = null;
    let playerId: number | null = null;
    let characterId: number | null = null;
    let greeted = false;
    let strikes = 0;
    let tokensLeft = BUCKET_SIZE;
    let last = Date.now();
    // A lost signal or a sleeping phone never says so. The browser answers a ping by itself, even in a tab whose timers are held back.
    const { silentMs } = limits;
    let heard = Date.now();
    socket.on('pong', () => (heard = Date.now()));
    const beat = setInterval(() => {
      if (Date.now() - heard >= silentMs) return socket.terminate();
      if (socket.readyState === socket.OPEN) socket.ping();
    }, silentMs / 3).unref();
    socket.once('close', () => clearInterval(beat));
    const helloTimer = setTimeout(() => accountId === null && kick('auth_timeout'), HELLO_TIMEOUT_MS);

    // Code 1012 (service restart), with no kick packet, so the client keeps trying to reconnect.
    const restarting = () => socket.close(1012, 'server_restarting');
    async function hello(packet: Extract<ClientPacket, { t: 'hello' }>) {
      const claims = await tokens.verifyAccess(packet.token);
      if (!claims || !claims.verified) return kick('auth_failed');
      if (!open()) return;
      clearTimeout(helloTimer);
      const id = Number(claims.sub);
      accountId = id;
      await inTurn(id, async () => {
        if (!open()) return;
        if (closing) return restarting();
        // Claim the account first: from here a ban or kick finds this socket.
        const old = online.get(id);
        online.set(id, socket);
        if (old && old !== socket) {
          try { old.send(JSON.stringify({ t: 'kick', reason: 'logged_in_elsewhere' })); } catch { /* already closing */ }
          old.close(4001, 'logged_in_elsewhere');
        }
        const fight = gameplay.fightOf(id);
        await engine.leave(id); // the old session is saved before the character is read again
        const now = await access(id, claims.issuedAt);
        if (!now || now.stale) return kick('auth_failed');
        if (now.banned) return kick('banned');
        const ch = await store.load(id);
        if (!ch) return kick('no_character');
        if (!open()) return;
        if (closing) return restarting();
        const p = engine.join(id, ch.name, ch.x, ch.y, ch.energy, send);
        p.ipMark = gameplay.pvp.markOf(ip);
        p.staff = staffRole(now.role); // before the next tick, so whoever sees them arrive sees the badge
        playerId = id;
        characterId = ch.characterId;
        send({ t: 'welcome', v: PROTOCOL_VERSION, tickMs: TICK_MS, playerId: id, name: ch.name, x: p.x, y: p.y, energy: p.energy, worldSeed, mode: ch.mode, role: now.role, look: ch.appearance ?? null, worldHash: worldHash(), worldVersion: WORLD_VERSION });
        try {
          await gameplay.join(p, ch.characterId, ch.hp, ch.mode, now.role, ch.appearance ?? null);
          if (fight) gameplay.resumeFight(id, fight);
          gameplay.events?.join(id);
          const notice = await moderation.takeNotice(id);
          if (notice) send({ t: 'msg', text: notice, kind: 'bad' });
        } catch (err) {
          await engine.leave(id);
          throw err;
        }
      });
    }

    /** One place for anything that fails while handling a packet: log it, tell the player, keep running. */
    const failed = (err: unknown) => {
      app.log.error({ err, player: accountId }, 'packet handling failed');
      if (playerId === null) return kick('server_error');
      send({ t: 'msg', text: 'Something went wrong. Try that again in a moment.', kind: 'bad' });
    };

    async function onMessage(data: { toString(): string }, isBinary: boolean) {
      // A replaced or kicked socket may still deliver what was already on the wire.
      if (!open() || closing) return;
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
      if (!greeted) {
        if (packet.t !== 'hello') return kick('auth_required');
        greeted = true;
        return hello(packet);
      }
      // Until the join finishes there is nobody to act for. A second hello is ignored too.
      if (playerId === null || packet.t === 'hello') return;
      // anything they do themselves counts against being Away (the open ledger asks on its own)
      if (packet.t !== 'ping' && !(packet.t === 'social' && packet.a === 'open')) gameplay.social?.touch(playerId);
      switch (packet.t) {
        case 'appearance': {
          if (characterId === null) return;
          await store.saveAppearance(characterId, packet.look);
          gameplay.lookChanged(playerId, packet.look);
          return;
        }
        case 'ping':
          return send({ t: 'pong', seq: packet.seq, serverTick: engine.tick });
        case 'move':
          if (!engine.queueMove(playerId, packet.to.x, packet.to.y, packet.run)) send({ t: 'error', code: 'cannot_move', message: "You can't reach that." });
          gameplay.minigames.moved(playerId);
          return;
        // from anywhere, a minigame and the Deepwild included
        case 'social': {
          const me = engine.players.get(playerId);
          if (me) gameplay.social?.handle(me, packet);
          return;
        }
        case 'chat': {
          const me = engine.players.get(playerId);
          if (!me) return;
          const text = packet.text.replace(/[\u0000-\u001f]/g, '').replace(/\s{2,}/g, ' ').trim(); // padding could fake a new line
          if (!text) return;
          if (text.startsWith('/')) {
            const role = gameplay.data.get(me.id)?.role ?? (me.staff === 'admin' ? 'admin' : 'player');
            if (gameplay.minigames.command(me, role, text) || (!gameplay.minigames.of(me.id) && gameplay.control?.command(me, role, text))) return;
            // in a minigame there is no other command to give, and it must not be read out as chat
            const game = gameplay.minigames.of(me.id);
            if (game) return send({ t: 'msg', text: `That cannot be done from the ${game.name}.`, kind: 'bad' });
            if (gameplay.chatCommand(me, text)) return;
          }
          const no = moderation.chatRefusal(me.id, gameplay.data.get(me.id)?.role ?? 'player', text);
          if (no) return send({ t: 'msg', text: no, kind: 'bad' });
          const chatNow = Date.now();
          const before = spoke.get(me.id) ?? { any: 0, global: 0 };
          if (chatNow - before.any < 700 || (packet.channel === 'global' && chatNow - before.global < 2_500)) return send({ t: 'error', code: 'chat_too_fast', message: 'You are chatting too fast.' });
          spoke.set(me.id, { any: chatNow, global: packet.channel === 'global' ? chatNow : before.global });
          moderation.heard(me.id, me.name, packet.channel, text);
          const targets = packet.channel === 'global' ? engine.players.values() : [me, ...[...me.visible].map((o) => engine.players.get(o)!).filter(Boolean)];
          const said = maskLanguage(text);
          for (const o of targets) if (!gameplay.social?.wards(o.id, me.id)) o.send({ t: 'chat', from: me.name, channel: packet.channel, text: said, ...(me.staff ? { staff: me.staff } : {}) });
          chatLog.record(me.id, packet.channel, text); // as typed: kept briefly, in memory, as evidence for reports
          if (packet.channel === 'local') engine.ambient?.heard(me, text);
          return;
        }
        default: {
          const me = engine.players.get(playerId);
          if (!me) return;
          // In a minigame, or on the way there or back: nothing of the ordinary game may be reached.
          const game = gameplay.minigames.of(me.id);
          if (game) return game.act(me, packet);
          // A trade, a fight or a spell aimed at a wanderer gets their answer, and goes no further.
          const aim = packet.t === 'attack' ? packet.npcId : 'target' in packet ? packet.target : undefined;
          if (aim !== undefined && isWandererId(aim)) return engine.ambient?.approach(me, aim, packet.t === 'attack' ? 'duel' : packet.t === 'trade' ? 'trade' : 'talk');
          if (packet.t === 'wanderer') return;
          gameplay.handle(me, packet);
        }
      }
    }

    socket.on('message', (data, isBinary) => {
      heard = Date.now();
      void onMessage(data, isBinary).catch(failed);
    });
    // An 'error' with no listener is thrown, which would end the process.
    socket.on('error', (err) => app.log.warn({ err, player: accountId }, 'socket error'));
    socket.on('close', () => {
      clearTimeout(helloTimer);
      const id = accountId;
      if (id === null) return;
      // In turn, so it runs after any join still in progress on this socket. A character another player is
      // attacking stays in the world until that is a few seconds old; reconnecting takes it back over.
      const gone = (): Promise<void> => inTurn(id, async () => {
        if (online.get(id) !== socket) return;
        if (!closing && gameplay.underAttack(id)) {
          gameplay.dropTrade(id);
          setTimeout(() => void gone(), TICK_MS).unref();
          return;
        }
        online.delete(id);
        await engine.leave(id);
      }).catch((err) => app.log.error({ err }, 'save on disconnect failed'));
      void gone();
    });
  });

  /**
   * A deploy or restart. Tells everyone, then saves the whole world while the sockets are
   * still open, so a dead connection that is slow to close cannot hold up the saving.
   */
  async function shutdown() {
    closing = true;
    engine.halt();
    for (const p of engine.players.values()) p.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: 'The server is restarting. Your progress is being saved; you can rejoin in a minute.' });
    await Promise.allSettled([...turns.values()]);
    await engine.stop();
    await gameplay.idle();
    await gameplay.saveWorld().catch((err: unknown) => app.log.error({ err }, 'the world could not be saved'));
  }

  /**
   * The player's own account page: a password change, a sign-out or a deletion. Closes their socket and waits
   * until the character is saved and out of the world.
   */
  async function eject(accountId: number) {
    await inTurn(accountId, async () => {
      const s = online.get(accountId);
      if (s) {
        try { s.send(JSON.stringify({ t: 'kick', reason: 'auth_failed' })); } catch { /* already closing */ }
        s.close(4000, 'auth_failed');
        online.delete(accountId);
      }
      await engine.leave(accountId);
    });
  }

  return { online, shutdown, eject };
}
