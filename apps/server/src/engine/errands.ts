// Daily errands: three small safe jobs, the same for everybody, changing at midnight UTC. The server
// picks the goods and the pay from a fixed list; the AI, if there is one, writes only the reason why,
// once per errand per day. Without it the written reasons in errandList.ts are used.
import type { GameData } from '@hollowmere/game-data';
import type { Writer } from '../ai/writer.js';
import { countOf } from '../items/logic.js';
import type { PlayerState } from './engine.js';
import { HOMES, POOL, type Goods } from './errandList.js';
import type { ErrandRow, ErrandStore } from './errandStore.js';
import type { Gameplay, PlayerData } from './gameplay.js';

/** Which day and which errands a character has handed in: a date as a number, and one bit a slot. */
const DAY = 'errand_day';
const DONE = 'errand_done';

export const ERRAND_SYSTEM = [
  'You write the reason behind one small errand in Wyrdmere, a grim low-fantasy village world.',
  'Write as an old dark chronicle would: two or three full sentences, 30 to 60 words, concrete and uneasy, a little dry, never cute.',
  'Say why the innkeeper of the village needs the goods. Keep it a small local matter: the house, the village, one need.',
  'Invent no names of people or places. Do not mention numbers, coins, rewards or yourself. Plain text only, no title.',
].join(' ');

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const dayNumber = (day: string) => Number(day.replaceAll('-', ''));

/** Which goods and whose door, for one day: settled by the date alone, with three different villages. */
export function pickDay(day: string): { slot: number; goods: Goods; home: string; story: string }[] {
  const homes = [...HOMES];
  return POOL.map((row, slot) => {
    const goods = row[hash(`${day}:${slot}:goods`) % row.length]!;
    const home = homes.splice(hash(`${day}:${slot}:home`) % homes.length, 1)[0]!;
    return { slot, goods, home, story: goods.why[hash(`${day}:${slot}:why`) % goods.why.length]!.replaceAll('{home}', home) };
  });
}

export class Errands {
  private readonly days = new Map<string, Promise<ErrandRow[]>>();
  private readonly work = new Set<Promise<unknown>>();
  private readonly stop = new AbortController();

  constructor(private readonly gp: Gameplay, private readonly game: GameData, private readonly store: ErrandStore, private readonly writer: Writer | null,
    /** The same check the tale's pages pass: nothing named that the facts did not name. */
    private readonly keeps: (text: string, facts: string) => boolean,
    private readonly say: (detail: object, message: string) => void = () => {}, private readonly now: () => number = Date.now) {}

  async idle() {
    while (this.work.size) await Promise.all(this.work);
  }
  async close() {
    this.stop.abort();
    await this.idle();
  }

  /** Today's three, made the first time they are asked for. */
  today(day = dayOf(this.now())): Promise<ErrandRow[]> {
    let rows = this.days.get(day);
    if (!rows) {
      rows = this.make(day);
      this.days.clear();
      this.days.set(day, rows);
      rows.catch(() => this.days.delete(day));
    }
    return rows;
  }

  private async make(day: string) {
    const have = await this.store.day(day);
    const missing = pickDay(day).filter((e) => !have.some((r) => r.slot === e.slot));
    for (const e of missing) await this.store.add({ day, slot: e.slot, item: e.goods.item, home: e.home, story: e.story, ai: false });
    const rows = missing.length ? await this.store.day(day) : have;
    if (this.writer) for (const r of rows) if (!r.ai) this.write(r);
    return rows;
  }

  private write(row: ErrandRow) {
    const goods = this.game.itemMap.get(row.item)!.name;
    const facts = `The innkeeper of the village of ${row.home} needs ${goods.toLowerCase()} brought to the inn.`;
    const run: Promise<unknown> = (async () => {
      const words = await this.writer!.write(ERRAND_SYSTEM, facts, this.stop.signal);
      if (!words || this.stop.signal.aborted) return;
      if (words.length > 500 || /\d/.test(words) || !this.keeps(words, facts)) return this.say({}, 'an AI errand story strayed and was dropped');
      await this.store.rewrite(row.day, row.slot, words);
      // the cached rows are shared, so everyone sees the new words from here on
      Object.assign(row, { story: words, ai: true });
    })().catch((err: unknown) => this.say({ err }, 'an errand story was not written')).finally(() => this.work.delete(run));
    this.work.add(run);
  }

  private done(d: PlayerData, day: string) {
    return d.counters.get(DAY) === dayNumber(day) ? d.counters.get(DONE) ?? 0 : 0;
  }
  private goods(row: ErrandRow) {
    return POOL[row.slot]?.find((g) => g.item === row.item);
  }
  private pay(g: Goods) {
    // a little under what the goods are called worth, so buying them to hand in earns nothing
    return Math.floor(this.game.itemMap.get(g.item)!.value * g.n * 0.8);
  }

  /** Everything the Journal shows. */
  async send(p: PlayerState, d: PlayerData) {
    const day = dayOf(this.now()), rows = await this.today(day), done = this.done(d, day);
    p.send({ t: 'errands', day: dayNumber(day), list: rows.flatMap((r) => {
      const g = this.goods(r);
      if (!g) return [];
      const name = this.game.itemMap.get(g.item)!.name;
      return [{ slot: r.slot, title: g.title, story: r.story, ai: r.ai, home: r.home, item: name, n: g.n, have: Math.min(g.n, countOf(d.inv, g.item)), coins: this.pay(g), xp: g.xp, skill: g.skill, done: !!(done & (1 << r.slot)) }];
    }) });
  }

  /** Hand one in, standing beside that village's innkeeper. `day` is the list the player was looking at. */
  async hand(p: PlayerState, d: PlayerData, day: number, slot: number) {
    const today = dayOf(this.now());
    const row = (await this.today(today)).find((r) => r.slot === slot), g = row && this.goods(row);
    if (day !== dayNumber(today)) {
      this.gp.say(p, 'That errand was for another day. Here are today\'s.', 'bad');
    } else if (row && g && !(this.done(d, today) & (1 << slot))) {
      const name = this.game.itemMap.get(g.item)!.name.toLowerCase();
      if (!this.gp.npcBeside(p, 'inn', row.home)) this.gp.say(p, `Take them to the innkeeper in ${row.home}.`, 'bad');
      else if (countOf(d.inv, g.item) < g.n) this.gp.say(p, `You need ${g.n} × ${name} in your pack.`, 'bad');
      else {
        const before = this.done(d, today);
        await this.gp.errandReward(p, d, { item: g.item, n: g.n, coins: this.pay(g), xp: g.xp, skill: g.skill }, { [DAY]: dayNumber(today), [DONE]: before | (1 << slot) });
      }
    }
    await this.send(p, d);
  }
}
