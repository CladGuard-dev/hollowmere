import { BELL_ODDS, BLOCK_COST, CONTRACT_DROPS, ELDER_ODDS, MANTLE_LEVEL, MASTERS, MASTER_DROPS, SATCHEL_SIZE, SIGNATURE, SKIP_COST, WARDEN_BOSSES, masterOf, streakMultiplier, targetOf, type GameData, type Master, type PerkId } from '@hollowmere/game-data';
import { CHARTER, SHARDS_PER_AETHER, SHARD_OF, blockSlots, vialOf, type ClientPacket, type ServerPacket } from '@hollowmere/shared';
import * as L from '../items/logic.js';
import type { ItemService } from '../items/service.js';
import type { Monster } from './combat.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { WardenRow, WardenStore } from './wardenStore.js';

type WardenPacket = Extract<ClientPacket, { t: 'warden' }>;
/** How near a Warden Master you must stand to deal with them. */
const REACH = 4;
/** How much the Warden's Visor adds to accuracy and damage against the contract creature. */
const VISOR = 1.15;
/** Chance of a monster trophy from an ordinary contract kill; an Elder always leaves one. */
const TROPHY = 1 / 200;
/** Chance of a blank sigil from an Elder, without and with the Warden's Bell. */
const ELDER_SIGIL = 0.15, BELL_SIGIL = 0.3;
const ELDER_MARKS = 2;

const less = (from: Record<string, number>, key: string, n: number) => Object.fromEntries(Object.entries(from).map(([k, v]) => [k, k === key ? v - n : v] as const).filter(([, v]) => v > 0));

interface Mine { row: WardenRow; pass: boolean }

/**
 * Wardenry: contracts from the Warden Masters. The server picks every target and number, counts every kill and
 * pays every mark; the client is only told how things stand.
 */
export class Wardenry {
  private readonly mine = new Map<number, Mine>();
  /** The contract a player carries, if any. */
  contractOf(id: number) {
    return this.mine.get(id)?.row.contract ?? null;
  }
  /** Where each master stands. */
  private readonly posts = new Map<string, [number, number]>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly items: ItemService, private readonly game: GameData, private readonly store: WardenStore, private readonly rand: () => number = Math.random) {
    const { obj, W } = engine.world.data;
    obj.forEach((o, i) => { if (o?.t === 'npc' && o.k === 'warden' && o.master) this.posts.set(o.master, [i % W, Math.floor(i / W)]); });
  }

  async join(p: PlayerState, d: PlayerData) {
    const [row, pass] = await Promise.all([this.store.load(d.characterId), this.store.passed(p.id)]);
    if (this.gp.data.get(p.id) !== d) return;
    this.mine.set(p.id, { row, pass });
    this.send(p, d);
  }
  /** Contracts finished, ever. */
  contracts(id: number) {
    return this.mine.get(id)?.row.done ?? 0;
  }
  leave(id: number) {
    this.mine.delete(id);
  }
  state(id: number): WardenRow | undefined {
    return this.mine.get(id)?.row;
  }

  owns(id: number, perk: PerkId) {
    return this.mine.get(id)?.row.perks.includes(perk) ?? false;
  }
  /** What the visor multiplies an attack by: only while worn, and only against the creature named. */
  visor(id: number, d: PlayerData, creature: string) {
    const c = this.mine.get(id)?.row.contract;
    if (!c || !d.inv.equipment.some((s) => s?.item === 'wardens_visor')) return 1;
    return targetOf(c.master, c.key)?.kinds.includes(creature.replace(/^(elder|patrol)_/, '')) ? VISOR : 1;
  }

  /** Whether this creature is the one on this player's warrant. */
  onWarrant(id: number, creature: string) {
    const c = this.mine.get(id)?.row.contract;
    return !!c && !!targetOf(c.master, c.key)?.kinds.includes(creature.replace(/^(elder|patrol)_/, ''));
  }

  handle(p: PlayerState, d: PlayerData, pk: WardenPacket) {
    this.gp.bg(p, this.gp.queue(p, d, async () => this.act(p, d, pk)));
  }

  private near(p: PlayerState, master: string) {
    const at = this.posts.get(master);
    return !!at && Math.max(Math.abs(p.x - at[0]), Math.abs(p.y - at[1])) <= REACH;
  }

  /** Why this master will not deal with the character, or null. */
  private refusal(d: PlayerData, m: Master, pass: boolean): string | null {
    if (this.gp.combatLevelOf(d) < m.combat) return `${m.name} takes no one under combat level ${m.combat}.`;
    // Those who played before the 10-Renown gate are never held by it; higher bars still stand.
    if (this.gp.renownOf(d) < m.renown && !(pass && m.renown <= 10)) return `${m.name} takes no one under ${m.renown} Renown.`;
    return null;
  }

  private async act(p: PlayerState, d: PlayerData, pk: WardenPacket) {
    const mine = this.mine.get(p.id);
    if (!mine) return;
    const row = mine.row;
    const say = (text: string, kind: 'game' | 'good' | 'bad' = 'game') => this.gp.say(p, text, kind);
    const master = pk.master ? masterOf(pk.master) : undefined;
    switch (pk.act) {
      case 'open': {
        if (!master) return this.send(p, d);
        if (!this.near(p, master.id)) return;
        if (master.id === 'garrick' && !row.perks.includes('ledger')) {
          row.perks = [...row.perks, 'ledger'];
          await this.store.save(d.characterId, row);
          say('Garrick presses a Bounty Ledger into your hand. It hangs on your toolbelt.', 'good');
        }
        return this.send(p, d, master.id);
      }
      case 'take': {
        // the High Warden's contracts are the Charter's
        if (master?.id === CHARTER.highWarden && d.charter && !this.gp.patron(d)) return say(`${master.name} takes on only those who hold the Charter.`, 'bad');
        if (!master || !this.near(p, master.id)) return say('You need to speak to a Warden Master.', 'bad');
        const why = this.refusal(d, master, mine.pass);
        if (why) return say(why, 'bad');
        if (row.contract) return say('Finish the contract you carry, or throw it back, before asking for another.', 'bad');
        const level = this.gp.levelOf(d, 'wardenry');
        const open = master.targets.filter((t) => t.level <= level && !row.blocked.includes(t.kinds[0]!));
        const t = open[Math.floor(this.rand() * open.length)];
        if (!t) return say(`${master.name} has nothing for you that you have not struck from your list.`, 'bad');
        const total = t.count[0] + Math.floor(this.rand() * (t.count[1] - t.count[0] + 1));
        row.contract = { master: master.id, key: t.kinds[0]!, total, left: total };
        say(`Contract taken: ${total} × ${t.title.toLowerCase()}.`, 'good');
        break;
      }
      case 'cancel': {
        if (!row.contract) return;
        row.contract = null;
        row.streak = 0;
        say('You throw the contract back. Your streak is broken.');
        break;
      }
      case 'skip': {
        if (!row.contract) return;
        const cost = this.gp.has(d, 'cheap_skip') ? Math.ceil(SKIP_COST / 2) : SKIP_COST;
        if (row.marks < cost) return say(`It costs ${cost} Bounty Marks to pass a contract on.`, 'bad');
        row.marks -= cost;
        row.contract = null;
        say('The contract is passed on. Your streak holds.');
        break;
      }
      case 'block': {
        if (!row.contract) return say('You can only strike the creature you are contracted for.', 'bad');
        const slots = blockSlots(this.gp.renownOf(d)) + (this.gp.patron(d) ? CHARTER.extraBlocks : 0);
        if (row.blocked.length >= slots) return say(slots ? 'Every block slot is full.' : 'Block slots open at 15 Renown.', 'bad');
        if (row.marks < BLOCK_COST) return say(`Striking a creature from your list costs ${BLOCK_COST} Bounty Marks.`, 'bad');
        row.marks -= BLOCK_COST;
        row.blocked = [...row.blocked, row.contract.key];
        row.contract = null;
        say('Struck from your list. No master will name it to you again until you lift it.');
        break;
      }
      case 'buy': {
        const item = SIGNATURE.find((s) => s.id === pk.key && s.cost);
        if (!item) return;
        if (!MASTERS.some((m) => this.near(p, m.id))) return say('A Warden Master sells that. Go and stand before one.', 'bad');
        if (row.perks.includes(item.id)) return say('You have that already.', 'bad');
        if (row.marks < item.cost!) return say(`${item.name} costs ${item.cost} Bounty Marks.`, 'bad');
        row.marks -= item.cost!;
        row.perks = [...row.perks, item.id];
        say(item.id === 'visor' ? "You buy the visor pattern. Fit a Monster Trophy to a Basic Visor from your pack." : `${item.name} is yours.`, 'good');
        break;
      }
      case 'stow': return this.stow(p, d, row);
      case 'unstow': return this.unstow(p, d, row, pk.key);
      case 'coat': {
        const key = pk.key;
        if (!row.perks.includes('satchel') || !key || !(row.satchel[key]! > 0)) return;
        const coated = await this.gp.magic?.coat(p, d, key, async () => {
          row.satchel = less(row.satchel, key, 1);
          await this.store.save(d.characterId, row);
        });
        if (coated) this.send(p, d);
        return;
      }
      case 'claim': {
        if (!MASTERS.some((m) => this.near(p, m.id))) return;
        if (this.gp.levelOf(d, 'wardenry') < MANTLE_LEVEL) return say(`The Trophy Mantle is for Wardenry ${MANTLE_LEVEL}.`, 'bad');
        const has = [...d.inv.inventory, ...d.inv.bank, ...d.inv.equipment, ...d.inv.mount].some((s) => s?.item === 'trophy_mantle');
        if (has) return say('You have your mantle already.', 'bad');
        return this.move(p, d, (c) => L.addToInventory(this.game, c, 'trophy_mantle', 1), undefined, 'The Trophy Mantle is yours. Few ever wear it.');
      }
      case 'travel': {
        if (!master) return;
        if (!d.inv.equipment.some((s) => s?.item === 'trophy_mantle')) return say('Wear the Trophy Mantle to travel to a master.', 'bad');
        const today = `travel:${new Date().toISOString().slice(0, 10)}`;
        if (row.perks.includes(today)) return say('The mantle has carried you once today.', 'bad');
        const at = this.posts.get(master.id);
        if (!at || !this.gp.warp(p, d, at[0], at[1])) return;
        row.perks = [...row.perks.filter((k) => !k.startsWith('travel:')), today];
        say(`The mantle carries you to ${master.name}.`, 'good');
        break;
      }
      case 'unblock': {
        if (!pk.key || !row.blocked.includes(pk.key)) return;
        row.blocked = row.blocked.filter((k) => k !== pk.key);
        break;
      }
    }
    await this.store.save(d.characterId, row);
    this.send(p, d);
  }

  /** Moves goods between the pack and the satchel in one transaction: both change or neither does. */
  private async move(p: PlayerState, d: PlayerData, change: (c: L.Containers) => void, row: WardenRow | undefined, done: string) {
    try {
      const { state } = await this.items.mutate(d.characterId, change, 'wardenry', row ? (tx) => this.store.save(d.characterId, row, tx) : undefined);
      d.inv = state;
      this.gp.sendItems(p, d);
      this.gp.say(p, done, 'good');
      return true;
    } catch (err) {
      if (!(err instanceof L.ItemError)) throw err;
      this.gp.say(p, err.message, 'bad');
      return false;
    }
  }
  private async stow(p: PlayerState, d: PlayerData, row: WardenRow) {
    if (!row.perks.includes('satchel')) return;
    let room = SATCHEL_SIZE - Object.values(row.satchel).reduce((a, n) => a + n, 0);
    const next = { ...row, satchel: { ...row.satchel } };
    const take: [string, number][] = [];
    for (const s of d.inv.inventory) {
      if (!s || !vialOf(s.item) || room <= 0) continue;
      const n = Math.min(room, s.qty);
      take.push([s.item, n]);
      next.satchel[s.item] = (next.satchel[s.item] ?? 0) + n;
      room -= n;
    }
    if (!take.length) return this.gp.say(p, room > 0 ? 'You carry no leyline vials to put away.' : 'The satchel is full.', 'bad');
    const done = await this.move(p, d, (c) => { for (const [k, n] of take) L.removeFromInventory(c, k, n); }, next, 'You tuck your vials into the satchel.');
    if (done) row.satchel = next.satchel;
    this.send(p, d);
  }
  private async unstow(p: PlayerState, d: PlayerData, row: WardenRow, key?: string) {
    if (!key || !(row.satchel[key]! > 0)) return;
    const next = { ...row, satchel: less(row.satchel, key, 1) };
    const done = await this.move(p, d, (c) => L.addToInventory(this.game, c, key, 1), next, 'You take a vial from the satchel.');
    if (done) row.satchel = next.satchel;
    this.send(p, d);
  }

  /** A creature the player brought down. Counts only if the contract names it. */
  onKill(p: PlayerState, d: PlayerData, m: Monster) {
    const mine = this.mine.get(p.id);
    const c = mine?.row.contract;
    if (!mine || !c) return;
    const elder = m.def.key.startsWith('elder_'), mutant = m.def.key.startsWith('mutant_');
    const patrol = m.def.key.startsWith('patrol_');
    const kind = elder ? m.def.key.slice(6) : mutant || patrol ? m.def.key.slice(7) : m.def.key;
    const t = targetOf(c.master, c.key);
    if (!t?.kinds.includes(kind)) return;
    const at = { x: m.x, y: m.y };
    this.spoils(p, mine.row, c.master, kind, elder, at);
    const odds = mine.row.perks.includes('bell') || this.gp.has(d, 'elder_call') ? BELL_ODDS : ELDER_ODDS;
    // a mutated creature pays half a contract's marks again, and may leave a blank sigil
    if (mutant) {
      mine.row.marks += Math.ceil(masterOf(c.master)!.marks / 2);
      if (this.rand() < 0.25) this.gp.spawnGround('sigil_blank', 1, at.x, at.y, p.id);
    } else if (!elder && !patrol && this.gp.arena.mutate(p, kind, c.master, at.x, at.y)) {
      // one surprise at a time
    } else if (!elder && !patrol && !WARDEN_BOSSES.includes(kind) && kind !== 'stone_warden' && this.rand() < 1 / odds && this.gp.combat.spawnElder(kind, at.x, at.y)) this.gp.say(p, `Something older answers the noise. An Elder ${this.game.npcs.find((n) => n.key === kind)!.name.toLowerCase()} has come.`, 'level');
    if (elder) mine.row.marks += ELDER_MARKS;
    // Counted at once, so two kills in one tick cannot both be the last.
    c.left--;
    let paid: number | null = null, streak = 0;
    if (c.left <= 0) {
      const row = mine.row;
      row.contract = null;
      row.streak++;
      row.done++;
      streak = row.streak;
      // Warden's clothes add a share, with any part of a mark left to chance
      const due = masterOf(c.master)!.marks * streakMultiplier(row.streak) * (1 + this.gp.perk(d, 'marks') / 100) * Math.max(this.gp.living.marksFactor(p), this.gp.ember?.markTimes() ?? 1);
      paid = Math.floor(due) + (due % 1 > 1e-6 && this.rand() < due % 1 ? 1 : 0);
      row.marks += paid;
    }
    const xp = m.def.hitpoints;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      await this.store.save(d.characterId, mine.row);
      if (paid !== null) {
        this.gp.say(p, `Contract complete! +${paid} Bounty Marks. Streak: ${mine.row.streak}.`, 'good');
        if (d.charter && !d.charter.free) await this.gp.writs?.contractDone(p, d, c.master, streak);
      }
      this.send(p, d);
    }));
    this.gp.awardXp(p, d, 'wardenry', xp);
  }

  /** Marks earned outside a contract (a fight in the Deepwild). Only for those who carry a Bounty Ledger. */
  async award(p: PlayerState, d: PlayerData, marks: number) {
    const mine = this.mine.get(p.id);
    if (!mine?.row.perks.includes('ledger')) return false;
    mine.row.marks += marks;
    await this.gp.queue(p, d, () => this.store.save(d.characterId, mine.row));
    this.send(p, d);
    return true;
  }

  /** What a contract kill leaves on top of the creature's own table. */
  private spoils(p: PlayerState, row: WardenRow, master: string, kind: string, elder: boolean, at: { x: number; y: number }) {
    const leave = (item: string, qty: number) => this.gp.spawnGround(item, qty, at.x, at.y, p.id);
    for (const drop of [...(CONTRACT_DROPS[kind] ?? []), ...(MASTER_DROPS[master as keyof typeof MASTER_DROPS] ?? [])]) {
      const odds = drop.chance * (elder ? 4 : 1);
      if (this.rand() >= (this.gp.ember?.dropChance(drop.item, odds) ?? odds)) continue;
      let item = drop.item, qty = drop.min + Math.floor(this.rand() * (drop.max - drop.min + 1));
      // The Shard-Cutter Hook cuts aether into the shard the creature is weak to; astral where it is weak to stone.
      if (item === 'raw_aether' && row.perks.includes('hook')) {
        const weak = this.game.npcs.find((n) => n.key === kind)?.weakness;
        item = !weak || weak === 'earth' ? 'astral_shard' : SHARD_OF[weak];
        qty *= SHARDS_PER_AETHER;
      }
      leave(item, qty);
    }
    if (elder || this.rand() < (this.gp.ember?.dropChance('monster_trophy', TROPHY) ?? TROPHY)) leave('monster_trophy', 1);
    if (elder && this.rand() < (row.perks.includes('bell') ? BELL_SIGIL : ELDER_SIGIL)) leave('sigil_blank', 1);
  }

  /** The middle of the nearest ground of a creature, seen from where the player stands. */
  private ground(p: PlayerState, kinds: string[]): [number, number] | null {
    let best: [number, number] | null = null, dist = Infinity;
    for (const m of this.gp.combat.monsters.values()) {
      if (!kinds.includes(m.def.key)) continue;
      const far = Math.max(Math.abs(m.sx - p.x), Math.abs(m.sy - p.y));
      if (far < dist) (dist = far), (best = [m.sx, m.sy]);
    }
    return best;
  }

  send(p: PlayerState, d: PlayerData, open?: string) {
    const mine = this.mine.get(p.id);
    if (!mine) return;
    const { row } = mine, c = row.contract;
    const t = c ? targetOf(c.master, c.key) : undefined;
    p.send({
      t: 'warden', ...(open ? { open } : {}), marks: row.marks, streak: row.streak, done: row.done, renown: this.gp.renownOf(d),
      blocked: row.blocked, perks: row.perks,
      contract: c && t ? { master: c.master, key: c.key, left: c.left, total: c.total, at: this.ground(p, t.kinds) } : null,
      // What each master would say to this character, so the panel can tell them without asking.
      refusals: MASTERS.flatMap((m) => { const why = this.refusal(d, m, mine.pass); return why ? [[m.id, why] as [string, string]] : []; }),
      satchel: Object.entries(row.satchel),
    } satisfies ServerPacket);
  }
}
