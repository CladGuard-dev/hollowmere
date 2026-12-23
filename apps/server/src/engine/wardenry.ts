import { BLOCK_COST, CONTRACT_DROPS, ELDER_ODDS, MASTERS, SKIP_COST, blockSlots, masterOf, streakMultiplier, targetOf, type GameData, type Master } from '@hollowmere/game-data';
import type { ClientPacket, ServerPacket } from '@hollowmere/shared';
import type { Monster } from './combat.js';
import type { GameEngine, PlayerState } from './engine.js';
import type { Gameplay, PlayerData } from './gameplay.js';
import type { WardenRow, WardenStore } from './wardenStore.js';

type WardenPacket = Extract<ClientPacket, { t: 'warden' }>;
/** How near a Warden Master you must stand to deal with them. */
const REACH = 4;

interface Mine { row: WardenRow; pass: boolean }

/**
 * Wardenry: contracts from the Warden Masters. The server picks every target and number, counts every kill and
 * pays every mark; the client is only told how things stand.
 */
export class Wardenry {
  private readonly mine = new Map<number, Mine>();
  /** Where each master stands. */
  private readonly posts = new Map<string, [number, number]>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData, private readonly store: WardenStore, private readonly rand: () => number = Math.random) {
    const { obj, W } = engine.world.data;
    obj.forEach((o, i) => { if (o?.t === 'npc' && o.k === 'warden' && o.master) this.posts.set(o.master, [i % W, Math.floor(i / W)]); });
  }

  async join(p: PlayerState, d: PlayerData) {
    const [row, pass] = await Promise.all([this.store.load(d.characterId), this.store.passed(p.id)]);
    if (this.gp.data.get(p.id) !== d) return;
    this.mine.set(p.id, { row, pass });
    this.send(p, d);
  }
  leave(id: number) {
    this.mine.delete(id);
  }
  state(id: number): WardenRow | undefined {
    return this.mine.get(id)?.row;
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
        if (row.marks < SKIP_COST) return say(`It costs ${SKIP_COST} Bounty Marks to pass a contract on.`, 'bad');
        row.marks -= SKIP_COST;
        row.contract = null;
        say('The contract is passed on. Your streak holds.');
        break;
      }
      case 'block': {
        if (!row.contract) return say('You can only strike the creature you are contracted for.', 'bad');
        const slots = blockSlots(this.gp.renownOf(d));
        if (row.blocked.length >= slots) return say(slots ? 'Every block slot is full.' : 'Block slots open at 15 Renown.', 'bad');
        if (row.marks < BLOCK_COST) return say(`Striking a creature from your list costs ${BLOCK_COST} Bounty Marks.`, 'bad');
        row.marks -= BLOCK_COST;
        row.blocked = [...row.blocked, row.contract.key];
        row.contract = null;
        say('Struck from your list. No master will name it to you again until you lift it.');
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

  /** A creature the player brought down. Counts only if the contract names it. */
  onKill(p: PlayerState, d: PlayerData, m: Monster) {
    const mine = this.mine.get(p.id);
    const c = mine?.row.contract;
    if (!mine || !c) return;
    const elder = m.def.key.startsWith('elder_');
    const kind = elder ? m.def.key.slice(6) : m.def.key;
    const t = targetOf(c.master, c.key);
    if (!t?.kinds.includes(kind)) return;
    const at = { x: m.x, y: m.y };
    for (const drop of CONTRACT_DROPS[kind] ?? []) {
      // A drop another part of the game has not added yet is simply not there to find.
      if (!this.game.itemMap.has(drop.item) || this.rand() >= drop.chance * (elder ? 4 : 1)) continue;
      this.gp.spawnGround(drop.item, drop.min + Math.floor(this.rand() * (drop.max - drop.min + 1)), at.x, at.y, p.id);
    }
    if (!elder && this.rand() < 1 / ELDER_ODDS && this.gp.combat.spawnElder(kind, at.x, at.y)) this.gp.say(p, `Something older answers the noise. An Elder ${t.title.toLowerCase().replace(/s$/, '')} has come.`, 'level');
    // Counted at once, so two kills in one tick cannot both be the last.
    c.left--;
    let paid: number | null = null;
    if (c.left <= 0) {
      const row = mine.row;
      row.contract = null;
      row.streak++;
      row.done++;
      paid = masterOf(c.master)!.marks * streakMultiplier(row.streak);
      row.marks += paid;
    }
    const xp = m.def.hitpoints;
    this.gp.bg(p, this.gp.queue(p, d, async () => {
      await this.store.save(d.characterId, mine.row);
      if (paid !== null) this.gp.say(p, `Contract complete! +${paid} Bounty Marks. Streak: ${mine.row.streak}.`, 'good');
      this.send(p, d);
    }));
    this.gp.awardXp(p, d, 'wardenry', xp);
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
    } satisfies ServerPacket);
  }
}
