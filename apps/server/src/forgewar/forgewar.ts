// The Forge War: the muster at Forgemaster Ulla, who goes over and on which side, and the way home.
// The race itself is match.ts. Taking people out of the ordinary world and bringing them back with their own
// things untouched is the minigames' shared safe-keeping (minigame/safekeeping.ts), and the game reaches this
// through the shared registry (minigame/registry.ts).
import { FORGEWAR_COUNTDOWN_S, FORGEWAR_MAX, FORGEWAR_MIN, FORGEWAR_NPC, FORGEWAR_RIVAL_MAX, FORGE_SHOP, TICK_MS, forgeMarks, type ClientPacket, type ForgeSide, type ServerPacket } from '@hollowmere/shared';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import * as L from '../items/logic.js';
import type { Minigame } from '../minigame/registry.js';
import type { Away, SafeKeeping } from '../minigame/safekeeping.js';
import { ForgeMatch, type Smith } from './match.js';

const ticks = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);
const REACH = 14;
const SOLO_COUNTDOWN_S = 6;
type Queue = 'war' | 'rival';

export class ForgeWar implements Minigame {
  readonly name = 'Forge War';
  private readonly queues: Record<Queue, Map<number, PlayerState>> = { war: new Map(), rival: new Map() };
  private readonly countdown: Record<Queue, number | null> = { war: null, rival: null };
  /** Everyone on the island, or on the way there or back: the war answers for them until it is done. Null until their things are safe. */
  private readonly away = new Map<number, Away | null>();
  private readonly moving = new Map<number, Promise<void>>();
  match: ForgeMatch | null = null;
  min = FORGEWAR_MIN;
  private readonly camp: { x: number; y: number };
  private calledAt = -1e9;

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly safe: SafeKeeping,
    private readonly counters: { addCounter(characterId: number, key: string, n: number): Promise<number> }, private readonly rand: () => number = Math.random,
    private readonly log: (err: unknown, what: string) => void = (err, what) => console.error(what, err)) {
    const W = engine.world.W, i = engine.world.data.obj.findIndex((o) => o?.t === 'npc' && o.k === FORGEWAR_NPC.key);
    this.camp = { x: i % W, y: Math.floor(i / W) };
  }

  holds(id: number) {
    return this.away.has(id) || this.moving.has(id);
  }
  private atCamp(p: PlayerState) {
    return Math.max(Math.abs(p.x - this.camp.x), Math.abs(p.y - this.camp.y)) <= REACH;
  }
  private queueOf(id: number): Queue | null {
    return this.queues.war.has(id) ? 'war' : this.queues.rival.has(id) ? 'rival' : null;
  }

  /* ----- the muster ----- */

  /** Forgemaster Ulla has been spoken to. */
  talk(p: PlayerState, d: PlayerData, npc: string) {
    if (npc !== FORGEWAR_NPC.key) return false;
    if (this.gp.npcBeside(p, npc, FORGEWAR_NPC.hub)) this.sendCamp(p, d, true);
    return true;
  }
  private sendCamp(p: PlayerState, d: PlayerData, open = false) {
    const queued = this.queueOf(p.id), at = this.countdown[queued ?? 'war'];
    p.send({
      t: 'fwcamp', ...(open ? { open } : {}), queued, war: this.queues.war.size, rival: this.queues.rival.size, min: this.min,
      countdown: at === null ? 0 : Math.max(0, Math.ceil(((at - this.engine.tick) * TICK_MS) / 1000)), busy: !!this.match,
      marks: d.counters.get('fw_marks') ?? 0, owned: FORGE_SHOP.filter((s) => d.counters.get(`fw_own:${s.id}`)).map((s) => s.id),
    });
  }
  private tellQueues() {
    for (const q of [this.queues.war, this.queues.rival]) for (const p of q.values()) {
      const d = this.gp.data.get(p.id);
      if (d) this.sendCamp(p, d);
    }
  }

  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'fw') return false;
    this.atMuster(p, d, pk);
    return true;
  }
  private atMuster(p: PlayerState, d: PlayerData, pk: Extract<ClientPacket, { t: 'fw' }>) {
    if (pk.a === 'open') return this.sendCamp(p, d);
    if (pk.a === 'leave') {
      if (this.queues.war.delete(p.id) || this.queues.rival.delete(p.id)) this.gp.say(p, 'You step back from the muster.');
      this.sendCamp(p, d);
      return this.tellQueues();
    }
    if (pk.a === 'buy' && this.atCamp(p)) return this.gp.bg(p, this.buy(p, d, pk.arg ?? ''));
    if (pk.a !== 'join' && pk.a !== 'rival') return;
    if (!this.atCamp(p)) return this.gp.say(p, `Find ${FORGEWAR_NPC.name} at the muster south of ${FORGEWAR_NPC.hub}.`, 'bad');
    if (this.gp.underAttack(p.id) || this.gp.pvp.inCombat(p.id)) return this.gp.say(p, 'Not while you are fighting.', 'bad');
    if (this.gp.minigames.of(p.id)) return;
    const q: Queue = pk.a === 'join' ? 'war' : 'rival';
    if (this.queues[q].has(p.id)) return this.sendCamp(p, d);
    if (this.queues[q].size >= (q === 'war' ? FORGEWAR_MAX : FORGEWAR_RIVAL_MAX)) return this.gp.say(p, 'That crew is full. Wait for the next crossing.', 'bad');
    this.queues.war.delete(p.id);
    this.queues.rival.delete(p.id);
    this.queues[q].set(p.id, p);
    this.gp.say(p, this.match ? 'A race is being run. You are down for the next: stay by the muster.'
      : q === 'rival' ? 'You will race the Iron Rival, a yard worked by the computer. Others may join you for a few seconds.' : `Your name is down for the war: ${this.queues.war.size} of the ${this.min} needed. Stay by the muster.`, 'good');
    this.tellQueues();
    if (q === 'war' && !this.match && this.queues.war.size < this.min && this.engine.tick - this.calledAt > ticks(300)) {
      this.calledAt = this.engine.tick;
      for (const other of this.engine.players.values()) if (other !== p) other.send({ t: 'chat', from: 'Wyrdmere', channel: 'system', text: `${p.name} waits at the Forge War muster south of ${FORGEWAR_NPC.hub}. It needs ${this.min - this.queues.war.size} more.` });
    }
  }

  /** A mantle for Forge Marks. One bought and since lost is handed back for nothing. */
  private async buy(p: PlayerState, d: PlayerData, id: string) {
    const s = FORGE_SHOP.find((x) => x.id === id);
    if (!s) return;
    await this.gp.queue(p, d, async () => {
      const owned = !!d.counters.get(`fw_own:${s.id}`), price = owned ? 0 : s.marks;
      if (owned && this.gp.holds(d, s.id)) return this.gp.say(p, `You already carry the ${s.name}.`, 'bad');
      if ((d.counters.get('fw_marks') ?? 0) < price) return this.gp.say(p, `The ${s.name} costs ${s.marks} Forge Marks.`, 'bad');
      await this.gp.pay(p, d, (c) => {
        const at = c.inventory.indexOf(null);
        if (at < 0) throw new L.ItemError('inventory_full', 'Your pack is full.');
        c.inventory[at] = { item: s.id, qty: 1 };
      }, 'fw_marks', -price);
      if (!owned) await this.gp.addCounter(d, `fw_own:${s.id}`, 1);
      this.gp.say(p, `The ${s.name} is yours.`, 'good');
      this.sendCamp(p, d);
    });
  }

  /** `/forge start|min N|status` from the chat box. True if it was ours. */
  command(p: PlayerState, role: string, text: string): boolean {
    const [cmd, a, b] = text.slice(1).trim().split(/\s+/);
    if (cmd?.toLowerCase() !== 'forge') return false;
    if (role !== 'admin') return this.gp.say(p, 'Only an admin can do that.', 'bad'), true;
    if (a === 'min' && b) {
      const n = Math.round(Number(b));
      if (!(n >= 2 && n <= FORGEWAR_MAX)) return this.gp.say(p, `Give a number from 2 to ${FORGEWAR_MAX}.`, 'bad'), true;
      this.min = n;
      this.gp.say(p, `The war now starts once ${n} are waiting, until the next restart.`, 'good');
      this.tellQueues();
    } else if (a === 'start') {
      if (this.match) this.gp.say(p, 'A race is already being run.', 'bad');
      else if (this.queues.war.size < 2) this.gp.say(p, 'A war needs at least two waiting. Alone, race the Iron Rival.', 'bad');
      else this.begin('war');
    } else this.gp.say(p, `Waiting for the war: ${this.queues.war.size} of ${this.min}. Waiting to race the rival: ${this.queues.rival.size}.`);
    return true;
  }

  /* ----- going over ----- */

  private ready(p: PlayerState) {
    return this.engine.players.get(p.id) === p && this.gp.data.has(p.id) && this.atCamp(p) && !this.gp.underAttack(p.id) && !this.gp.minigames.of(p.id);
  }
  private begin(q: Queue) {
    const going = [...this.queues[q].values()].filter((p) => this.ready(p)).slice(0, q === 'war' ? FORGEWAR_MAX : FORGEWAR_RIVAL_MAX);
    this.countdown[q] = null;
    if (!going.length || (q === 'war' && going.length < 2)) return;
    for (const p of going) this.queues[q].delete(p.id);
    const rival = q === 'rival';
    const size = rival ? going.length : Math.ceil(going.length / 2);
    const m = new ForgeMatch(this.engine, rival, size, this.rand, (p, text, kind) => this.gp.say(p, text, kind));
    this.match = m;
    const count: [number, number] = [0, 0];
    going.forEach((p, i) => {
      // turn about, in the order they put their names down
      const side: ForgeSide = rival ? 0 : ((i % 2) as ForgeSide);
      const to = m.spawnOf(side, count[side]++);
      this.away.set(p.id, null);
      this.who.set(p.id, this.gp.data.get(p.id)!.characterId);
      this.transit(p.id, () => this.cross(m, p, side, to));
    });
    this.tellQueues();
  }

  private async cross(m: ForgeMatch, p: PlayerState, side: ForgeSide, to: { x: number; y: number }) {
    let taken: Away | null = null;
    try {
      taken = await this.safe.takeAway(p, (a) => this.away.set(p.id, a));
    } finally {
      // nothing was written down, or they have gone: nobody is taken anywhere
      if (!taken) this.away.delete(p.id), this.gp.say(p, 'Your things could not be written down, so you stay ashore. Try again.', 'bad');
    }
    if (!taken || this.engine.players.get(p.id) !== p) return;
    this.engine.teleport(p.id, to.x, to.y);
    if (this.match !== m) return this.send(p);
    m.add(p, side);
    this.gp.say(p, `You muster with the ${side === 0 ? 'Cinder' : 'Crow'} Yard. Your own things are held safe until you return.`, 'level');
  }

  private transit(id: number, work: () => Promise<unknown>) {
    const run: Promise<void> = (this.moving.get(id) ?? Promise.resolve()).then(work).then(() => {}).catch((err: unknown) => this.log(err, 'forge war crossing failed'));
    this.moving.set(id, run);
    void run.finally(() => this.moving.get(id) === run && this.moving.delete(id));
  }
  private async send(p: PlayerState) {
    const a = this.away.get(p.id);
    if (!a) return;
    p.send({ t: 'fw', on: false });
    await this.safe.bringBack(a);
    this.away.delete(p.id);
  }
  /** Waits for every crossing under way (tests, and a clean shutdown). */
  async settle() {
    while (this.moving.size) await Promise.all(this.moving.values());
  }

  /* ----- on the island ----- */

  moved(id: number) {
    this.match?.moved(id);
  }
  act(p: PlayerState, pk: ClientPacket) {
    const m = this.match;
    if (!m?.smiths.has(p.id)) return;
    if (pk.t === 'fw' && pk.a === 'forfeit') {
      const f = m.smiths.get(p.id)!;
      this.report(f, 'left', 'forfeit');
      m.remove(p.id);
      return this.transit(p.id, () => this.send(p));
    }
    m.act(p, pk);
  }

  private report(f: Smith, result: 'won' | 'lost' | 'drawn' | 'left', how: 'gate' | 'time' | 'forfeit') {
    const m = this.match!, s = f.stats;
    const did = s.mined + s.cut + s.smelted + s.forged + s.delivered + s.shots * 4 + s.wrecked * 4 + s.felled * 4 + Math.floor(s.damage / 20);
    // one address on both sides of a war earns nobody anything
    const marks = result === 'left' || (!m.rival && this.oneAddress(m)) ? 0 : forgeMarks(result === 'won', m.rival, did);
    f.p.send({
      t: 'fwend', result, how, rival: m.rival, side: f.side, seconds: Math.max(0, Math.round(((this.engine.tick - m.liveTick) * TICK_MS) / 1000)), struck: [m.yards[0].struck, m.yards[1].struck],
      rows: [['Ore and timber won', s.mined + s.cut], ['Iron smelted', s.smelted], ['Pieces forged', s.forged], ['Delivered to the engine', s.delivered], ['Shots loosed', s.shots], ['Engines wrecked', s.wrecked], ['Rivals felled', s.felled]], marks,
    } satisfies ServerPacket);
    // written straight to the character: they are not loaded while they are over there
    const who = this.who.get(f.id);
    if (marks && who !== undefined) this.transit(f.id, () => this.counters.addCounter(who, 'fw_marks', marks));
  }
  private oneAddress(m: ForgeMatch) {
    const marks = [...m.smiths.values()].map((f) => f.p.ipMark ?? String(f.id));
    return new Set(marks).size < 2;
  }
  /** The character behind each player who is away. */
  private readonly who = new Map<number, number>();

  /* ----- the engine ----- */

  quit(id: number): Promise<void> | undefined {
    if (this.queues.war.delete(id) || this.queues.rival.delete(id)) this.tellQueues();
    return this.holds(id) ? this.quitting(id) : undefined;
  }
  private async quitting(id: number) {
    // a crossing part done is let finish first
    await this.moving.get(id);
    const a = this.away.get(id);
    if (!a) return;
    this.match?.remove(id);
    this.away.delete(id);
    await this.safe.release(a).catch((err: unknown) => this.log(err, 'vault not released'));
  }

  tick() {
    const now = this.engine.tick;
    for (const q of ['war', 'rival'] as const) for (const [id, p] of this.queues[q]) {
      if (this.engine.players.get(id) === p && this.atCamp(p)) continue;
      this.queues[q].delete(id);
      if (this.engine.players.get(id) === p) this.gp.say(p, 'You have wandered from the muster and lost your place.', 'bad');
      this.tellQueues();
    }
    const m = this.match;
    if (!m) return this.muster(now);
    m.tick();
    if (m.over && now >= m.over.homeAt) {
      for (const f of m.smiths.values()) {
        this.report(f, m.over.winner === null ? 'drawn' : m.over.winner === f.side ? 'won' : 'lost', m.over.how);
        this.transit(f.id, () => this.send(f.p));
      }
      this.match = null;
      this.tellQueues();
    } else if (!m.smiths.size && !this.moving.size) this.match = null;
  }

  private muster(now: number) {
    // a war that has its numbers goes before a race against the computer
    for (const q of ['war', 'rival'] as const) {
      const enough = this.queues[q].size >= (q === 'war' ? this.min : 1);
      if (!enough) {
        if (this.countdown[q] !== null) (this.countdown[q] = null), this.tellQueues();
        continue;
      }
      if (q === 'rival' && this.countdown.war !== null) continue;
      if (this.countdown[q] === null) {
        const s = q === 'war' ? FORGEWAR_COUNTDOWN_S : SOLO_COUNTDOWN_S;
        this.countdown[q] = now + ticks(s);
        for (const p of this.queues[q].values()) this.gp.say(p, `The horn is raised. You go over in ${s} seconds.`, 'level');
        this.tellQueues();
      } else if (now >= this.countdown[q]!) return this.begin(q);
    }
  }
}
