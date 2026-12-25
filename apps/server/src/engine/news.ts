// The town crier: a few real events, told to everyone in pre-written words. No AI and no cost. A boss
// falling for the first time, a new Chronicle cape and a rush on the Exchange are news once each;
// whoever was on the road at the time hears the last day's news when they come back.
import type { ServerPacket } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import type { GameEngine, PlayerState } from './engine.js';
import type { PlayerData } from './gameplay.js';
import { QUIET, type NewsStore, type Told } from './newsStore.js';
import type { ProgressService } from './progress.js';

export const CRIER = 'Town Crier';
/** How dear the brokers' price must run, against its usual, before a rush is news. */
export const RUSH = 1.5;
/** Things worth less than this are not worth shouting about. */
const RUSH_FROM = 20;
const RECAP = 3;
const DAY = 24 * 3600_000;
const UNNAMED = 'one who would not be named';

/* {who} is a name, {what} the boss or the goods. Nothing here says how the story ends. */
export const LINES: Record<string, string[]> = {
  boss: [
    'Hear it: {who} has laid {what} in the dirt, where all before failed. Bar your doors a little less tonight.',
    '{what} is down, the first time in any telling. {who} walked back from it. Drink, but quietly.',
    'Grim good news: {who} has felled {what}, that none had felled before. Something will have noticed.',
    'Let it be marked that {who} stood against {what}, and only one of them rose again.',
  ],
  cape: [
    'Hear it: {who} has finished what few dared begin, and walks cloaked for it. Nobody will say what was seen.',
    'Mark this night. {who} goes by in a cloak none have worn so dearly, and does not look glad.',
    'Stand aside for {who}, who has come to the end of a very long road. Do not ask what waited there.',
  ],
  rush: [
    'Hark, traders: the price of {what} climbs like smoke off a pyre. Somebody is in great need.',
    'The brokers are smiling, and that is never good. The price of {what} has run wild.',
    'Coin bleeds at the Exchange. The price of {what} has bolted, and none will say who began it.',
    'Hoarders, your hour has come. The price of {what} stands far above its wont.',
  ],
};

/** Goods counted by weight or by the armful, which take no plural. */
const UNCOUNTED = /(pike|tunny|carp|sturgeon|sweetcorn|coal|ore|leather|cloth|fibre|thread|hide|silk|aether|bloodroot|nightcap|bane|gloomscale)$/;
/** An item's name as a trader would say it of many: "iron bars", "oak staves", "raw pike". */
export function many(name: string) {
  const s = name.toLowerCase();
  if (s.endsWith('s') || UNCOUNTED.test(s)) return s;
  if (s.endsWith('staff')) return `${s.slice(0, -2)}ves`;
  if (/(x|ch|sh)$/.test(s)) return `${s}es`;
  if (s.endsWith('potato')) return `${s}es`;
  return `${s}s`;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The words for one piece of news. The same news is always told the same way. */
export function cry(news: Pick<Told, 'kind' | 'key' | 'subject' | 'name'>): string | null {
  const lines = LINES[news.kind];
  if (!lines) return null;
  const line = lines[[...news.key].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % lines.length]!;
  return line.replaceAll('{who}', news.name ?? UNNAMED).replaceAll('{what}', news.subject)
    .replace(/(^|[.!?] )(\p{Ll})/gu, (_, gap: string, c: string) => gap + capital(c));
}

export class News {
  private readonly work = new Set<Promise<unknown>>();
  /** Rushes already looked at today, so that every purchase does not ask the database again. */
  private readonly rushed = new Set<string>();

  constructor(private readonly engine: GameEngine, private readonly game: GameData, private readonly store: NewsStore, private readonly progress: ProgressService,
    private readonly say: (detail: object, message: string) => void = () => {}, private readonly now: () => number = Date.now) {}

  private track(p: Promise<unknown>) {
    const run = p.catch((err: unknown) => this.say({ err }, 'news was not cried')).finally(() => this.work.delete(run));
    this.work.add(run);
  }
  async idle() {
    while (this.work.size) await Promise.all(this.work);
  }

  private line(text: string): ServerPacket {
    return { t: 'chat', from: CRIER, channel: 'system', text };
  }
  private async publish(kind: string, key: string, subject: string, characterId: number | null) {
    if (!(await this.store.add({ kind, key, subject, characterId, at: new Date(this.now()) }))) return;
    const told = (await this.store.recent(this.now() - DAY, 20)).find((t) => t.key === key);
    const text = told && cry(told);
    if (text) for (const p of this.engine.players.values()) p.send(this.line(text));
  }

  /** The first time this character has brought a boss down. News only if nobody ever had. */
  bossFelled(d: PlayerData, kind: string, name: string) {
    const id = d.characterId, subject = /^(Old |Ulgrath)/.test(name) ? name : `the ${name.replace(/^the /i, '')}`;
    this.track((async () => {
      if (!(await this.store.anyoneElse(`kill_${kind}`, id))) await this.publish('boss', `boss:${kind}`, subject, id);
    })());
  }
  cape(d: PlayerData) {
    this.track(this.publish('cape', `cape:${d.characterId}`, '', d.characterId));
  }
  /** After goods are bought from the brokers: `drift` is how dear they now run against their usual. */
  bought(item: string, drift: number) {
    const def = this.game.itemMap.get(item);
    if (!def || drift < RUSH || def.value < RUSH_FROM) return;
    const key = `rush:${item}:${new Date(this.now()).toISOString().slice(0, 10)}`;
    if (this.rushed.has(key)) return;
    this.rushed.add(key);
    this.track(this.publish('rush', key, many(def.name), null));
  }

  /** On arrival: the last day's news, and whether the crier may say this character's name. */
  async join(p: PlayerState, d: PlayerData) {
    p.send({ t: 'crier', quiet: !!d.counters.get(QUIET) });
    try {
      for (const t of await this.store.recent(this.now() - DAY, RECAP)) {
        const text = cry(t);
        if (text) p.send(this.line(text));
      }
    } catch (err) {
      this.say({ err }, 'the news could not be read');
    }
  }
  async setQuiet(p: PlayerState, d: PlayerData, quiet: boolean) {
    const now = d.counters.get(QUIET) ?? 0, want = quiet ? 1 : 0;
    if (now !== want) d.counters.set(QUIET, await this.progress.addCounter(d.characterId, QUIET, want - now));
    p.send({ t: 'crier', quiet });
  }
}
