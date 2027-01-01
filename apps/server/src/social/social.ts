/**
 * The Kinship Ledger (friends), the Ward List (ignore) and Missives (private messages). The server decides
 * everything: who can see whom, who may write to whom, and what is said about where someone is. Missives
 * pass only between two players who have each added the other.
 *
 * Missives are never written to the database. The last fifty with each person are held in memory while you
 * play (and a few minutes after, for a dropped signal), which is also the evidence a report carries.
 * Wanderers are not characters, so nothing here can find one.
 */
import {
  ADDED_NOTICE_MS, AWAY_MS, KIN_MAX, MISSIVE_BURST, MISSIVE_BURST_MS, MISSIVE_HISTORY, MISSIVE_KEEP_MS, MISSIVE_MAX,
  MISSIVE_REPEAT_MS, REALM_LABEL, WARD_MAX, depthTier, imitatesStaff, isWandererId, isWandererName,
  type ClientPacket, type KinshipEntry, type MissiveMessage,
} from '@hollowmere/shared';
import { courtyardOf, deepwildLevel, inCourtyard } from '@hollowmere/world';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay } from '../engine/gameplay.js';
import type { Moderation } from '../admin/moderation.js';
import type { ChatLine } from '../forum/chat-log.js';
import { maskLanguage } from '../lib/language.js';
import type { Link, Other, Person, SocialSettings, SocialStore } from './store.js';

type Packet = Extract<ClientPacket, { t: 'social' }>;

interface Live {
  settings: SocialSettings;
  kin: Map<number, number>;
  ward: Map<number, number>;
  activeAt: number;
  openedAt: number;
}
/** A Missive as delivered, and as it was typed (for staff, if it is reported). */
interface Kept { m: MissiveMessage; typed: string }
interface History { with: Map<number, Kept[]>; goneAt: number | null }

/** How long a report can quote what was sent, as for public chat. */
const EVIDENCE_MS = 15 * 60_000;
const EVIDENCE_LINES = 10;

const PLACES: Record<string, string> = { Crucible: 'The Ashen Crucible', 'night road': 'The night road', 'dice table': 'The dice table', 'Last Chapel': 'The Last Chapel' };

export class Social {
  private readonly live = new Map<number, Live>();
  private readonly history = new Map<number, History>();
  private readonly sent = new Map<number, number[]>();
  private readonly said = new Map<string, { text: string; at: number }>();
  /** One thing at a time for each player, so that two quick presses cannot pass a limit together. */
  private readonly turns = new Map<number, Promise<unknown>>();
  private line = 0;
  /** When each "added you" line was last said, by "adder:added". */
  private readonly told = new Map<string, number>();

  constructor(
    private readonly engine: GameEngine,
    private readonly gameplay: Gameplay,
    private readonly store: SocialStore,
    private readonly moderation: Moderation,
    private readonly failed: (err: unknown, what: string) => void,
    private readonly now: () => number = Date.now,
  ) {}

  private inTurn<T>(id: number, work: () => Promise<T>): Promise<T> {
    const run = (this.turns.get(id) ?? Promise.resolve()).then(work);
    const settled: Promise<unknown> = run.catch(() => {}).then(() => this.turns.get(id) === settled && this.turns.delete(id));
    this.turns.set(id, settled);
    return run;
  }

  /** Resolves once everything asked so far has been done (tests, and a restart). */
  async idle() {
    while (this.turns.size) await Promise.all([...this.turns.values()]);
  }

  /** True when `by` has `who` on their Ward List. Only known for players who are here. */
  wards(by: number, who: number) {
    return !!this.live.get(by)?.ward.has(who);
  }

  /** True when two players who are both here have each added the other. */
  allies(a: number, b: number) {
    return !!this.live.get(a)?.kin.has(b) && !!this.live.get(b)?.kin.has(a);
  }

  touch(id: number) {
    const me = this.live.get(id);
    if (me) me.activeAt = this.now();
  }

  join(p: PlayerState) {
    return this.inTurn(p.id, async () => {
      const [settings, links] = await Promise.all([this.store.settings(p.id), this.store.links(p.id)]);
      if (this.engine.players.get(p.id) !== p) return;
      const of = (kind: Link['kind']) => new Map(links.filter((l) => l.kind === kind).map((l) => [l.targetId, l.addedAt]));
      this.live.set(p.id, { settings, kin: of('kin'), ward: of('ward'), activeAt: this.now(), openedAt: 0 });
      this.sweep();
      const history = this.history.get(p.id);
      if (history) history.goneAt = null;
      await this.send(p, [...(history?.with.values() ?? [])].flat().map((k) => k.m).sort((a, b) => a.sentAtMs - b.sentAtMs));
      const waiting = await this.waiting(p.id);
      if (waiting.length && this.live.has(p.id)) this.say(p, `${waiting.length === 1 ? '1 player is' : `${waiting.length} players are`} waiting for you to add them back. Open Kin to see who.`);
    });
  }

  leave(id: number) {
    const me = this.live.get(id);
    this.live.delete(id);
    const history = this.history.get(id);
    if (history) history.goneAt = this.now();
    // a Veiled player's "last seen" stays where it was when they drew the veil
    if (me && me.settings.privacy !== 'VEILED') void this.inTurn(id, () => this.store.seen(id, new Date(this.now()))).catch((err: unknown) => this.failed(err, 'last seen not saved'));
  }

  private sweep() {
    const t = this.now();
    for (const [id, h] of this.history) if (h.goneAt !== null && t - h.goneAt > MISSIVE_KEEP_MS) this.history.delete(id);
    for (const [key, at] of this.told) if (t - at > ADDED_NOTICE_MS) this.told.delete(key);
    for (const [key, s] of this.said) if (t - s.at > MISSIVE_REPEAT_MS) this.said.delete(key);
    for (const [id, at] of this.sent) if (t - at[at.length - 1]! > MISSIVE_BURST_MS) this.sent.delete(id);
  }

  handle(p: PlayerState, pk: Packet) {
    const me = this.live.get(p.id);
    if (!me) return;
    if (pk.a === 'open') {
      // the open panel asks every few seconds; a faster asker is not answered
      if (this.now() - me.openedAt < 1_000) return;
      me.openedAt = this.now();
    }
    void this.inTurn(p.id, () => this.act(p, pk)).catch((err: unknown) => {
      this.failed(err, 'social packet failed');
      this.say(p, 'Something went wrong. Try that again in a moment.', 'bad');
    });
  }

  private say(p: PlayerState, text: string, kind: 'good' | 'bad' | 'game' = 'game') {
    this.gameplay.say(p, text, kind);
  }

  private async act(p: PlayerState, pk: Packet) {
    const me = this.live.get(p.id);
    if (!me) return;
    switch (pk.a) {
      case 'open': return this.send(p);
      case 'set': return this.set(p, me, pk);
      case 'read': {
        for (const k of this.history.get(p.id)?.with.get(pk.id ?? 0) ?? []) if (k.m.recipientAccountId === String(p.id)) k.m.read = true;
        return;
      }
      case 'remove': case 'unward': {
        const list = pk.a === 'remove' ? me.kin : me.ward;
        if (pk.id === undefined || !list.has(pk.id)) return;
        await this.store.removeLink(p.id, pk.id, pk.a === 'remove' ? 'kin' : 'ward');
        list.delete(pk.id);
        return this.send(p);
      }
      case 'add': case 'ward': case 'send': {
        const them = await this.who(p, pk);
        if (!them) return;
        if (pk.a === 'add') return this.add(p, me, them);
        if (pk.a === 'ward') return this.ward(p, me, them);
        return this.missive(p, me, them, pk.text ?? '');
      }
    }
  }

  /** The character a packet means, or null with the reason said. */
  private async who(p: PlayerState, pk: Packet): Promise<Person | null> {
    const name = pk.name?.trim();
    const them = pk.id !== undefined ? (isWandererId(pk.id) ? null : await this.store.find({ id: pk.id })) : name ? await this.store.find({ name }) : null;
    if (!them) {
      const wanderer = (pk.id !== undefined && isWandererId(pk.id)) || (!!name && isWandererName(name));
      this.say(p, wanderer ? 'Wanderers keep no ledger. They cannot be added or written to.' : name ? `There is nobody called ${name}.` : 'That player could not be found.', 'bad');
      return null;
    }
    if (them.id === p.id) {
      this.say(p, 'That is you.', 'bad');
      return null;
    }
    return them;
  }

  private async add(p: PlayerState, me: Live, them: Person) {
    if (me.kin.has(them.id)) return this.say(p, `${them.name} is already on your Kinship Ledger.`);
    if (me.ward.has(them.id)) return this.say(p, `Take ${them.name} off your Ward List first.`, 'bad');
    if (me.kin.size >= KIN_MAX) return this.say(p, `Your Kinship Ledger is full (${KIN_MAX}).`, 'bad');
    await this.store.setLink(p.id, them.id, 'kin');
    me.kin.set(them.id, this.now());
    this.say(p, `${them.name} is written into your Kinship Ledger.`, 'good');
    await this.send(p);
    await this.tell(p, them.id);
  }

  /** Lets someone who is here know they were added: once a day for each pair, and never past a Ward List. */
  private async tell(p: PlayerState, to: number) {
    const q = this.engine.players.get(to), them = this.live.get(to);
    if (!q || !them || them.ward.has(p.id)) return;
    const key = `${p.id}:${to}`, t = this.now();
    if (t - (this.told.get(key) ?? -Infinity) >= ADDED_NOTICE_MS) {
      this.told.set(key, t);
      this.say(q, them.kin.has(p.id)
        ? `${p.name} added you back. You can now send each other Missives.`
        : `${p.name} added you to their Kinship Ledger. Open Kin to add them back.`);
    }
    await this.send(q);
  }

  /** Who has added this player and waits to be added back: nobody already listed, and nobody warded. */
  private async waiting(id: number) {
    const by = await this.store.addedBy(id), me = this.live.get(id);
    return me ? by.filter(([who]) => !me.kin.has(who) && !me.ward.has(who)) : [];
  }

  private async ward(p: PlayerState, me: Live, them: Person) {
    if (them.role !== 'player') return this.say(p, 'Wyrdmere staff cannot be warded.', 'bad');
    if (me.ward.has(them.id)) return this.say(p, `${them.name} is already on your Ward List.`);
    if (me.ward.size >= WARD_MAX) return this.say(p, `Your Ward List is full (${WARD_MAX}).`, 'bad');
    await this.store.setLink(p.id, them.id, 'ward');
    me.ward.set(them.id, this.now());
    me.kin.delete(them.id);
    // an offer of theirs that is still waiting goes with them, and so does a trade already open
    if (this.gameplay.tradeRequests.get(p.id)?.from === them.id) this.gameplay.tradeRequests.delete(p.id);
    if (this.gameplay.trades.get(p.id) && [this.gameplay.trades.get(p.id)!.a, this.gameplay.trades.get(p.id)!.b].includes(them.id)) this.gameplay.cancelTrade(p.id);
    this.say(p, `${them.name} is on your Ward List. You will not see their chat, Missives or offers.`, 'good');
    await this.send(p);
  }

  private async set(p: PlayerState, me: Live, pk: Packet) {
    const before = me.settings;
    const next: SocialSettings = { privacy: pk.privacy ?? before.privacy, splitChat: pk.splitChat ?? before.splitChat, shareLocation: pk.shareLocation ?? before.shareLocation };
    await this.store.saveSettings(p.id, next, next.privacy === 'VEILED' && before.privacy !== 'VEILED' ? new Date(this.now()) : undefined);
    me.settings = next;
    await this.send(p);
  }

  private async missive(p: PlayerState, me: Live, them: Person, text: string) {
    const typed = text.replace(/[\u0000-\u001f]/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, MISSIVE_MAX);
    if (!typed) return;
    if (me.ward.has(them.id)) return this.say(p, `${them.name} is on your Ward List. Take them off it to write to them.`, 'bad');
    // the same mutes and blocked words as public chat
    const no = this.moderation.textRefusal(p.id, typed) ?? (!p.staff && imitatesStaff(typed) ? 'That was not sent: it looks like a message from staff.' : null);
    if (no) return this.say(p, no, 'bad');
    const t = this.now();
    const recent = (this.sent.get(p.id) ?? []).filter((at) => t - at < MISSIVE_BURST_MS);
    if (recent.length >= MISSIVE_BURST) return this.say(p, 'You are sending Missives too fast. Wait a few seconds.', 'bad');
    const key = `${p.id}:${them.id}`, last = this.said.get(key);
    if (last && last.text === typed.toLowerCase() && t - last.at < MISSIVE_REPEAT_MS) return this.say(p, 'You have just sent that.', 'bad');

    // Both must have added each other, staff included. Decided from the two ledgers alone and before looking
    // for them, so the answer says nothing about whether they are here, Veiled or have warded you.
    const other = (await this.store.others(p.id, [them.id])).get(them.id);
    if (!me.kin.has(them.id) || other?.link !== 'kin') {
      return this.say(p, `You and ${them.name} both need to add each other before you can send Missives.`, 'bad');
    }
    recent.push(t);
    this.sent.set(p.id, recent);

    // Not here, Veiled, kin only, or warding you: one answer for all of them, so none can be told apart.
    const q = this.engine.players.get(them.id), rec = this.live.get(them.id);
    if (!q || !rec || !this.visible(rec, p.id)) return this.say(p, `${them.name} cannot be reached just now.`, 'bad');
    this.said.set(key, { text: typed.toLowerCase(), at: t });
    const m: MissiveMessage = {
      messageId: `${t.toString(36)}-${++this.line}`, senderAccountId: String(p.id), senderDisplayName: p.name,
      recipientAccountId: String(q.id), recipientDisplayName: q.name, body: maskLanguage(typed), sentAtMs: t, read: false,
    };
    const mine: MissiveMessage = { ...m, read: true };
    this.keep(p.id, q.id, { m: mine, typed });
    this.keep(q.id, p.id, { m, typed });
    p.send({ t: 'missive', m: mine });
    q.send({ t: 'missive', m });
    if (me.settings.privacy === 'VEILED') this.say(p, 'You are Veiled, so their reply will not reach you.', 'bad');
  }

  private keep(owner: number, partner: number, kept: Kept) {
    let h = this.history.get(owner);
    if (!h) this.history.set(owner, (h = { with: new Map(), goneAt: null }));
    h.with.set(partner, [...(h.with.get(partner) ?? []), kept].slice(-MISSIVE_HISTORY));
  }

  /** What `from` has lately sent `to`, as typed: only ever read when `to` reports them. */
  evidence(to: number, from: number): ChatLine[] {
    const t = this.now();
    return (this.history.get(to)?.with.get(from) ?? [])
      .filter((k) => k.m.senderAccountId === String(from) && t - k.m.sentAtMs < EVIDENCE_MS)
      .slice(-EVIDENCE_LINES)
      .map((k) => ({ at: k.m.sentAtMs, channel: 'missive' as const, text: k.typed }));
  }

  /** Whether `viewer` may see that this player is here. */
  private visible(them: Live, viewer: number) {
    if (them.ward.has(viewer) || them.settings.privacy === 'VEILED') return false;
    return them.settings.privacy === 'ON' || them.kin.has(viewer);
  }

  /** Where they are, as much of it as their kin may know. */
  private whereabouts(q: PlayerState, them: Live, viewer: number): Pick<KinshipEntry, 'activityLabel' | 'zone'> {
    const game = this.gameplay.minigames.of(q.id);
    if (game) return { activityLabel: PLACES[game.name] ?? `The ${game.name}`, ...(game.name === 'Crucible' ? { zone: 'crucible' as const } : {}) };
    const world = this.engine.world;
    const level = deepwildLevel(world, q.x, q.y);
    if (level) return { zone: 'deepwild', activityLabel: them.settings.shareLocation && them.kin.has(viewer) ? `The Deepwild, Depth ${depthTier(level)}` : 'The Deepwild' };
    if (inCourtyard(courtyardOf(world.data), q.x, q.y)) return { activityLabel: 'The Courtyard' };
    return { activityLabel: world.settlementAt(q.x, q.y)?.name ?? 'Out in the wilds' };
  }

  private entry(viewer: number, id: number, addedAt: number, other: Other): KinshipEntry {
    const base = { targetAccountId: String(id), displayName: other.name, isMutual: other.link === 'kin', addedAtMs: addedAt };
    const q = this.engine.players.get(id), them = this.live.get(id);
    if (q && them && this.visible(them, viewer)) {
      return { ...base, status: this.now() - them.activeAt > AWAY_MS ? 'AWAY' : 'ONLINE', realmLabel: REALM_LABEL, ...this.whereabouts(q, them, viewer) };
    }
    // "last seen" is told only to those who could have seen them
    const { privacy } = other.settings;
    const told = other.link !== 'ward' && (other.link === 'kin' || privacy === 'ON') && other.lastSeenAt !== null;
    return { ...base, status: 'OFFLINE', ...(told ? { lastSeenAtMs: other.lastSeenAt! } : {}) };
  }

  private async send(p: PlayerState, history?: MissiveMessage[]) {
    const me = this.live.get(p.id);
    if (!me) return;
    const others = await this.store.others(p.id, [...me.kin.keys(), ...me.ward.keys()]);
    const added = await this.waiting(p.id);
    if (this.live.get(p.id) !== me) return;
    p.send({
      t: 'social',
      realm: REALM_LABEL,
      added,
      state: {
        privacyMode: me.settings.privacy, splitChatEnabled: me.settings.splitChat, shareExactLocationWithKin: me.settings.shareLocation,
        friends: [...me.kin].flatMap(([id, at]) => (others.has(id) ? [this.entry(p.id, id, at, others.get(id)!)] : [])),
        wardListIds: [...me.ward.keys()].map(String),
      },
      ward: [...me.ward.keys()].map((id) => [id, others.get(id)?.name ?? 'Departed adventurer'] as [number, string]),
      ...(history ? { history } : {}),
    });
  }
}
