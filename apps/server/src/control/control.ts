/*
 * Deepwild control and the supply wagon. The server keeps who holds what, and writes down each holder and
 * vault so that a restart loses neither. Fighting over a site is the Deepwild's own PvP and pays no combat XP.
 */
import {
  CARAVAN_CARGO, CARAVAN_FROM_LEVEL, CARAVAN_GUARDS, CARAVAN_HP, CARAVAN_MAX_S, CARAVAN_MIN_S, CONTROL_CAPTURE_S, CONTROL_LAPSE_S, CONTROL_RADIUS, CONTROL_SITES,
  CONTROL_VAULT_S, CONTROL_XP_BONUS, TICK_MS, type ClientPacket, type ServerPacket,
} from '@hollowmere/shared';
import type { GameData, Npc } from '@hollowmere/game-data';
import { controlSites, deepwildRow, inDeepwild, openNear, type ControlSite } from '@hollowmere/world';
import type { GameEngine, PlayerState } from '../engine/engine.js';
import type { Gameplay, PlayerData } from '../engine/gameplay.js';
import type { Monster } from '../engine/combat.js';
import * as L from '../items/logic.js';
import type { ControlStore } from './store.js';

const ticks = (s: number) => Math.round((s * 1000) / TICK_MS);
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

interface Site {
  at: ControlSite; def: (typeof CONTROL_SITES)[number];
  holder: { id: number; name: string } | null;
  /** Since when the holder has been out of the game. */
  gone: number | null;
  taker: { id: number; name: string } | null;
  progress: number; contested: boolean;
  vault: number; fillAt: number;
  /** Writes for this site, one after another. */
  writing: Promise<unknown>;
}
interface Wagon { m: Monster; guards: Monster[]; route: number[]; at: number; stuck: number }

export class Control {
  readonly sites: Site[];
  wagon: Wagon | null = null;
  nextWagon: number;
  private readonly sent = new Map<number, string>();

  constructor(private readonly engine: GameEngine, private readonly gp: Gameplay, private readonly game: GameData,
    /** True when two players are on the same side: each has the other as a friend. */
    private readonly allies: (a: number, b: number) => boolean, private readonly rand: () => number = Math.random, private readonly store: ControlStore | null = null) {
    this.sites = controlSites(engine.world).map((at) => ({ at, def: CONTROL_SITES.find((s) => s.key === at.key)!, holder: null, gone: null, taker: null, progress: 0, contested: false, vault: 0, fillAt: 0, writing: Promise.resolve() }));
    this.nextWagon = engine.tick + this.wait();
  }

  /** Takes up where the last run left off. A holder who does not come back loses the site in the usual time. */
  async start() {
    for (const row of (await this.store?.load()) ?? []) {
      const s = this.sites.find((q) => q.at.key === row.site);
      if (!s) continue;
      s.holder = row.holderId === null ? null : { id: row.holderId, name: row.holderName ?? 'someone' };
      s.vault = Math.max(0, Math.min(s.def.cap, row.vault));
      s.fillAt = this.engine.tick + ticks(CONTROL_VAULT_S);
    }
  }

  /** Runs after whatever is already being written for this site. */
  private write<T>(s: Site, work: () => Promise<T>) {
    const run = s.writing.then(work);
    s.writing = run.catch(() => {});
    return run;
  }

  private save(s: Site) {
    const store = this.store;
    if (!store) return;
    const row = { site: s.at.key, holderId: s.holder?.id ?? null, holderName: s.holder?.name ?? null, vault: s.vault };
    this.gp.bg(null, this.write(s, () => store.save(row)));
  }

  private wait() {
    return ticks(CARAVAN_MIN_S + this.rand() * (CARAVAN_MAX_S - CARAVAN_MIN_S));
  }
  private side(a: number, b: number) {
    return a === b || this.allies(a, b);
  }

  /** The gathering bonus of any site this player's side holds, felt only in the Deepwild. */
  boost(id: number, skill: string) {
    const p = this.engine.players.get(id);
    if (!p || !inDeepwild(this.engine.world, p.x, p.y)) return 1;
    return this.sites.some((s) => s.def.skill === skill && s.holder && this.side(s.holder.id, id)) ? 1 + CONTROL_XP_BONUS : 1;
  }

  /** Who is on their feet inside a site's ring. */
  private within(s: Site) {
    return this.engine.playersWithin(s.at.x, s.at.y, CONTROL_RADIUS).filter((p) => {
      const d = this.gp.data.get(p.id);
      return !!d && d.hp > 0 && !this.gp.minigames.of(p.id);
    });
  }

  private everyone(text: string) {
    for (const p of this.engine.players.values()) if (this.gp.data.has(p.id)) this.gp.say(p, text, 'level');
  }

  tick() {
    const now = this.engine.tick;
    for (const s of this.sites) this.contest(s, now);
    if (this.wagon) this.haul(this.wagon);
    else if (now >= this.nextWagon) this.setOut();
    if (now % 3 === 0) this.tell();
  }

  private contest(s: Site, now: number) {
    if (s.holder) {
      s.gone = this.engine.players.has(s.holder.id) ? null : s.gone ?? now;
      if (s.gone !== null && now - s.gone >= ticks(CONTROL_LAPSE_S)) (s.holder = null), (s.gone = null), this.save(s);
      else if (s.vault < s.def.cap && now >= s.fillAt) (s.vault++, (s.fillAt = now + ticks(CONTROL_VAULT_S)), this.save(s));
    }
    const here = this.within(s);
    const first = here.find((p) => p.id === s.taker?.id) ?? here[0];
    s.contested = !!first && here.some((p) => !this.side(first.id, p.id));
    if (s.contested) return;
    // nobody, or only the side that already holds it: what others had begun drains away
    if (!first || (s.holder && this.side(s.holder.id, first.id))) {
      if (s.progress) s.progress--;
      if (!s.progress) s.taker = null;
      return;
    }
    if (s.taker && !this.side(s.taker.id, first.id)) s.progress = 0;
    if (!s.taker || !this.side(s.taker.id, first.id) || !here.some((p) => p.id === s.taker!.id)) s.taker = { id: first.id, name: first.name };
    if (++s.progress < ticks(CONTROL_CAPTURE_S)) return;
    s.holder = s.taker;
    s.taker = null;
    s.progress = 0;
    s.gone = null;
    s.fillAt = now + ticks(CONTROL_VAULT_S);
    this.save(s);
    this.everyone(`${s.holder.name} has taken ${s.at.name} in the Deepwild.`);
  }

  handle(p: PlayerState, d: PlayerData, pk: ClientPacket) {
    if (pk.t !== 'ctl') return false;
    const s = this.sites.find((q) => q.at.key === pk.site);
    if (!s || far(p, s.at) > CONTROL_RADIUS) return true;
    if (!s.holder || !this.side(s.holder.id, p.id)) this.gp.say(p, 'Its vault is shut to you. Take the site first.', 'bad');
    else if (s.contested) this.gp.say(p, 'Not while it is fought over.', 'bad');
    else if (!s.vault) this.gp.say(p, 'The vault is empty yet.');
    else this.gp.bg(p, this.empty(p, d, s));
    return true;
  }

  /** For staff: `/wagon` puts one on the road now (`/wagon here` starts it beside you), `/vaults` fills them. */
  command(p: PlayerState, role: string, text: string) {
    const [cmd, how] = text.trim().toLowerCase().split(/\s+/);
    if (role !== 'admin' || (cmd !== '/wagon' && cmd !== '/vaults')) return false;
    if (cmd === '/vaults') for (const s of this.sites) (s.vault = s.def.cap), this.save(s);
    else if (this.wagon) this.gp.say(p, 'A wagon is on the road already.');
    else if (!this.setOut(how === 'here' && inDeepwild(this.engine.world, p.x, p.y) ? p : undefined)) this.gp.say(p, 'No road could be found for a wagon.', 'bad');
    return true;
  }

  private async empty(p: PlayerState, d: PlayerData, s: Site) {
    const n = s.vault;
    if (!n) return;
    // taken before the wait, so that two presses cannot both have it
    s.vault = 0;
    s.fillAt = this.engine.tick + ticks(CONTROL_VAULT_S);
    try {
      await this.gp.queue(p, d, async () => {
        const store = this.store;
        const give = () => this.gp.pay(p, d, (c) => L.addToInventory(this.game, c, s.def.item, n), undefined, 0, store ? async (tx) => {
          if (!(await store.take(tx, s.at.key, n))) throw new L.ItemError('empty_slot', 'The vault is empty yet.');
        } : undefined);
        await (store ? this.write(s, give) : give());
        this.gp.say(p, `You empty the vault: ${n} ${this.game.itemMap.get(s.def.item)?.name.toLowerCase() ?? s.def.item}.`, 'good');
      });
    } catch (err) {
      s.vault = Math.min(s.def.cap, s.vault + n);
      if (!(err instanceof L.ItemError)) throw err;
      this.gp.say(p, err.message, 'bad');
    }
  }

  /* ----- the supply wagon ----- */

  /** Sets a wagon on the road now. False if no road could be found. */
  setOut(beside?: { x: number; y: number }) {
    const world = this.engine.world, W = world.W;
    this.nextWagon = this.engine.tick + this.wait();
    const base = this.game.npcs.find((n) => n.key === 'deepwild_poacher');
    if (!base || !this.engine.players.size) return false;
    const x = beside?.x ?? Math.round(W * [0.3, 0.5, 0.7][Math.floor(this.rand() * 3)]!);
    const from = openNear(world, x, beside ? beside.y - 6 : Math.round(deepwildRow(world, CARAVAN_FROM_LEVEL)));
    const to = openNear(world, x, world.data.deepwildY - 4);
    const route = from && to ? world.pathTo(from.x, from.y, to.x, to.y, 400_000) : null;
    if (!from || !route?.length) return false;
    const life = ticks(CARAVAN_MAX_S);
    const wagon: Npc = { ...base, key: 'caravan_wagon', name: 'Deepwild supply wagon', combatLevel: 40, hitpoints: CARAVAN_HP, maxHit: 0, range: 1, aggressive: false, drops: [], quest: undefined };
    const m = this.gp.combat.place(wagon, from.x, from.y, life);
    if (!m) return false;
    const guard: Npc = { ...base, key: 'event_deepwild_poacher', aggressive: true, drops: [], quest: undefined };
    const guards = Array.from({ length: CARAVAN_GUARDS }, () => this.gp.combat.place(guard, from.x, from.y, life)).filter((g): g is Monster => !!g);
    this.wagon = { m, guards, route, at: 0, stuck: 0 };
    this.everyone('A horn sounds in the Deepwild: a supply wagon is making for the border. Break it and its cargo is yours.');
    return true;
  }

  private haul(w: Wagon) {
    const m = w.m, W = this.engine.world.W;
    if (m.hp <= 0 || m.dead) return this.broken(w);
    if (!this.gp.combat.monsters.has(m.id)) return this.done(w);
    // a wagon does not fight back or give chase; its guards go for whoever lays a hand on it
    m.target = null;
    const foe = [...m.damage.keys()].find((id) => this.engine.players.has(id));
    if (foe !== undefined) for (const g of w.guards) if (!g.dead && g.target === null && this.gp.combat.monsters.has(g.id)) this.gp.combat.engage(g, foe);
    if (this.engine.tick % 3) return;
    const next = w.route[w.at]!, x = next % W, y = Math.floor(next / W);
    this.gp.combat.march(m, x, y);
    if (far(m, { x, y }) <= 1) (w.at++, (w.stuck = 0));
    else if (++w.stuck > 20) (w.at += 3), (w.stuck = 0);
    for (const g of w.guards) if (!g.dead && g.target === null && this.gp.combat.monsters.has(g.id)) this.gp.combat.march(g, m.x, m.y);
    if (w.at >= w.route.length) {
      this.everyone('The supply wagon has reached the border.');
      this.done(w);
    }
  }

  private broken(w: Wagon) {
    const { x, y } = w.m;
    for (const [item, least, most] of CARAVAN_CARGO) {
      if (this.game.itemMap.has(item) || item === 'coins') this.gp.strew(item, least + Math.floor(this.rand() * (most - least + 1)), x, y);
    }
    this.everyone('The supply wagon is broken open. Its cargo lies in the road for whoever can carry it off.');
    this.done(w);
  }

  private done(w: Wagon) {
    for (const m of [w.m, ...w.guards]) if (this.gp.combat.monsters.get(m.id) === m) this.gp.combat.remove(m);
    this.wagon = null;
  }

  /* ----- what is told ----- */

  private tell() {
    const w = this.wagon?.m;
    const wagon = w ? ([w.x, w.y, Math.max(0, Math.round((w.hp / CARAVAN_HP) * 100))] as [number, number, number]) : undefined;
    const full = ticks(CONTROL_CAPTURE_S);
    for (const p of this.engine.players.values()) {
      // in a minigame there is nothing of the Deepwild to show: they are told so once
      const away = !!this.gp.minigames.of(p.id);
      if (!away && !this.gp.data.has(p.id)) continue;
      const pk: ServerPacket = {
        t: 'ctl', ...(wagon && !away ? { wagon } : {}),
        sites: away ? [] : this.sites.map((s) => [s.at.key, s.at.x, s.at.y, s.holder?.name ?? '', Math.round((s.progress / full) * 100), s.taker?.name ?? '', s.contested ? 1 : 0,
          s.vault, s.holder && this.side(s.holder.id, p.id) ? 1 : 0]),
      };
      const key = JSON.stringify(pk);
      if (this.sent.get(p.id) !== key) this.sent.set(p.id, key), p.send(pk);
    }
  }

  leave(id: number) {
    this.sent.delete(id);
  }
}
