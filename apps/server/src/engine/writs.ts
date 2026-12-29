import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { staffRole, BANK_SLOTS, SHARD_RULES, WRIT_SHARDS, WRIT_TRADE_RENOWN, writOf, type ClientPacket } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { characterCounters } from '../db/schema.js';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import { audit } from '../lib/audit.js';
import type { CharterService } from './charter.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { PlayerState } from './engine.js';

type Packet = Extract<ClientPacket, { t: 'writ' }>;

/** The two Writs that shards and gifts deal in. */
const SHARD = 'writ_shard';
const CRAFTED = 'royal_writ_30d';

/**
 * Royal Writs. Each thing done with one is a single transaction: a Writ is spent in the same step that adds
 * its days, and leaves one pack in the same step that it reaches the other. Nothing here makes a Writ out of
 * anything but ten shards; bought ones will come only from a verified payment.
 */
export class Writs {
  constructor(private readonly gp: Gameplay, private readonly db: Db, private readonly items: ItemService, private readonly charter: CharterService) {}

  act(p: PlayerState, d: PlayerData, pk: Packet) {
    return this.gp.queue(p, d, () => (pk.action === 'redeem' ? this.redeem(p, d, pk.slot) : pk.action === 'gift' ? this.gift(p, d, pk.slot, pk.to ?? '') : this.craft(p, d)));
  }

  private inSlot(c: L.Containers, slot: number, item: string) {
    if (c.inventory[slot]?.item !== item) throw new L.ItemError('moved', 'That Writ is no longer there.');
  }

  private async redeem(p: PlayerState, d: PlayerData, slot: number) {
    const item = d.inv.inventory[slot]?.item;
    const writ = item ? writOf(item) : undefined;
    if (!writ?.durationDays) return this.gp.say(p, 'That is not a Royal Writ.', 'bad');
    const ref = `writ:${randomUUID()}`;
    await this.items.mutate(d.characterId, (c) => {
      this.inSlot(c, slot, writ.itemId);
      L.takeQty(c, slot, 1);
    }, 'writ_redeem', async (tx) => {
      await this.charter.grant(p.id, writ.durationDays, 'writ', ref, tx);
      await audit(tx, 'writ.redeem', { actor: p.id, target: String(d.characterId), data: { item: writ.itemId, ref } });
    });
    await this.gp.charterChanged(p.id);
    await this.refresh(p, d);
    this.gp.say(p, `The seal breaks. ${writ.durationDays} days of the Charter are yours.`, 'level');
  }

  private async gift(p: PlayerState, d: PlayerData, slot: number, to: string) {
    const item = d.inv.inventory[slot]?.item;
    const writ = item ? writOf(item) : undefined;
    if (!writ?.durationDays) return this.gp.say(p, 'Only a Royal Writ can be sent this way.', 'bad');
    if (d.mode === 'lone_hearth') return this.gp.say(p, 'A Lone Hearth sends nothing to anyone.', 'bad');
    if (d.writsBarred) return this.gp.say(p, 'A payment on this account was returned: you cannot deal in Writs. Write to support.', 'bad');
    if (this.gp.renownOf(d) < WRIT_TRADE_RENOWN) return this.gp.say(p, `Dealing in Royal Writs needs ${WRIT_TRADE_RENOWN} Renown.`, 'bad');
    if (this.gp.tooFast(p, d, 'requests')) return;
    const [other] = await this.db.execute<{ id: number; name: string; mode: string }>(sql`select id, name, mode from characters where lower(name) = lower(${to.trim()})`);
    if (!other) return this.gp.say(p, 'There is nobody by that name.', 'bad');
    const otherId = Number(other.id);
    if (this.gp.charterStaffOnly) {
      const [a] = await this.db.execute<{ role: string }>(sql`select a.role from accounts a join characters c on c.account_id = a.id where c.id = ${otherId}`);
      if (!staffRole(a?.role)) return this.gp.say(p, 'During the preview a Writ can only go to staff.', 'bad');
    }
    if (otherId === d.characterId) return this.gp.say(p, 'You cannot send a Writ to yourself.', 'bad');
    if (other.mode === 'lone_hearth') return this.gp.say(p, 'A Lone Hearth takes nothing from anyone.', 'bad');
    if (await this.gp.renownOfCharacter(otherId) < WRIT_TRADE_RENOWN) return this.gp.say(p, `${other.name} needs ${WRIT_TRADE_RENOWN} Renown before a Writ can reach them.`, 'bad');
    await this.items.mutatePair(d.characterId, otherId, (mine, theirs) => {
      this.inSlot(mine, slot, writ.itemId);
      L.takeQty(mine, slot, 1);
      this.stow(theirs, writ.itemId);
    }, 'writ_gift');
    await audit(this.db, 'writ.gift', { actor: p.id, target: String(otherId), data: { item: writ.itemId, from: d.characterId } });
    await this.flagPaidGift(d.characterId, otherId);
    await this.refresh(p, d);
    this.gp.say(p, `Your ${writ.name} is sent to ${other.name}.`, 'good');
    const there = this.gp.present(otherId);
    if (there) this.gp.bg(there.p, this.gp.queue(there.p, there.d, async () => {
      await this.refresh(there.p, there.d);
      this.gp.say(there.p, `A sealed ${writ.name} has come to your bank.`, 'good');
    }));
  }

  private async craft(p: PlayerState, d: PlayerData) {
    await this.items.mutate(d.characterId, (c) => {
      L.removeFromInventory(c, SHARD, WRIT_SHARDS);
      L.addToInventory(this.gp.gameData, c, CRAFTED, 1);
    }, 'writ_craft', (tx) => audit(tx, 'writ.craft', { actor: p.id, target: String(d.characterId), data: { shards: WRIT_SHARDS } }));
    await this.refresh(p, d);
    this.gp.say(p, 'Ten shards under one seal: a Royal Writ of thirty days.', 'level');
  }

  /*
   * A gift pays no wax seal, so two players could pass coins one way and a Writ the other. That cannot be
   * stopped, only seen: each coin trade is written down, and a pair who do both within a week is flagged for
   * staff. It does not catch coins that go round by a third person or by junk sold dear on the board.
   */
  private pair(a: number, b: number) {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }

  async noteCoinTrade(a: number, b: number, offerA: { item: string; qty: number }[], offerB: { item: string; qty: number }[]) {
    const coins = (o: { item: string; qty: number }[]) => o.reduce((n, s) => n + (s.item === 'coins' ? s.qty : 0), 0);
    const paid = { [a]: coins(offerA), [b]: coins(offerB) };
    if (!paid[a] && !paid[b]) return;
    await audit(this.db, 'trade.coins', { target: this.pair(a, b), data: paid });
    await this.flagPaidGift(a, b);
  }

  private async flagPaidGift(a: number, b: number) {
    const [hit] = await this.db.execute<{ both: boolean }>(sql`select
      exists(select 1 from audit_log where action = 'trade.coins' and target = ${this.pair(a, b)} and at > now() - interval '7 days')
      and exists(select 1 from audit_log where action = 'writ.gift' and at > now() - interval '7 days'
        and ((data->>'from' = ${String(a)} and target = ${String(b)}) or (data->>'from' = ${String(b)} and target = ${String(a)}))) as both`);
    if (hit?.both) await audit(this.db, 'writ.gift_and_coins', { target: this.pair(a, b), data: { days: 7 } });
  }

  /** Into the bank, or the pack if the bank has no room. */
  private stow(c: L.Containers, item: string) {
    try {
      L.addToInventory(this.gp.gameData, c, item, 1);
      L.deposit(this.gp.gameData, c, c.inventory.findIndex((s) => s?.item === item), 1);
    } catch (err) {
      if (!(err instanceof L.ItemError)) throw err;
      if (!c.inventory.some((s) => s?.item === item)) throw new L.ItemError('no_room', 'They have no room for it.');
    }
  }

  /** A Warden contract has just been finished, on this streak. Called from the player's queue. */
  async contractDone(p: PlayerState, d: PlayerData, master: string, streak: number) {
    if (!SHARD_RULES.masters.includes(master) || streak <= 0 || streak % SHARD_RULES.streak) return;
    await this.items.mutate(d.characterId, (c) => this.stowShard(c), 'writ_shard_streak');
    await this.refresh(p, d);
    this.gp.say(p, 'The Wardens press a Writ Shard into your hand.', 'level');
  }

  /** One shard for each Renown milestone reached, once each: the mark that it was paid is written with the shard. */
  async renownShards(p: PlayerState, d: PlayerData) {
    for (const at of SHARD_RULES.renown) {
      const key = `writ_ms_${at}`;
      if (this.gp.earnedRenown(d) < at || d.counters.get(key)) continue;
      let paid = false;
      await this.items.mutate(d.characterId, () => {}, 'writ_shard_renown', async (tx) => {
        const first = await tx.insert(characterCounters).values({ characterId: d.characterId, key, value: 1 }).onConflictDoNothing().returning({ key: characterCounters.key });
        if (!first.length) return;
        paid = true;
        await this.items.changeIn(tx, d.characterId, (c) => this.stowShard(c), 'writ_shard_renown');
      });
      d.counters.set(key, 1);
      if (!paid) continue;
      await this.refresh(p, d);
      this.gp.say(p, `${at} Renown. A Writ Shard is yours.`, 'level');
    }
  }

  private stowShard(c: L.Containers) {
    try {
      L.addToInventory(this.gp.gameData, c, SHARD, 1);
    } catch (err) {
      if (!(err instanceof L.ItemError)) throw err;
      const held = c.bank.find((s) => s?.item === SHARD);
      if (held) held.qty += 1;
      else {
        if (c.bank.filter(Boolean).length >= (c.bankCap ?? BANK_SLOTS)) throw new L.ItemError('no_room', 'Your pack and bank are full: a Writ Shard could not be given.');
        const gap = c.bank.indexOf(null);
        if (gap >= 0) c.bank[gap] = { item: SHARD, qty: 1 };
        else c.bank.push({ item: SHARD, qty: 1 });
      }
    }
  }

  /** The screen is brought level with what the database now holds. */
  private async refresh(p: PlayerState, d: PlayerData) {
    d.inv = await this.items.load(d.characterId);
    this.gp.showStores(p, d);
  }
}
