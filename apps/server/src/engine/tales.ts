// Your Tale: a page in the Journal about what a character really did. The server notes the facts as they
// happen and, when the player comes to read, has at most one page a day written from them. The AI (if
// there is a key) only chooses words; a page that strays from the facts is thrown away for a plain one.
// The model is never told the ending of the story, or the character's name.
import { FINALE_ID, type Deed, type GameData } from '@hollowmere/game-data';
import type { PlayerState } from './engine.js';
import type { PlayerData } from './gameplay.js';
import type { Writer } from '../ai/writer.js';
import type { Fact, Page, TaleStore } from './taleStore.js';

/** How many facts one page is made from; older ones past this are let go. */
const PER_PAGE = 10;
const SHOWN = 20;
/** The levels worth a line in a tale. */
const MARKS = [25, 50, 75, 99];

export const SYSTEM = [
  'You write one page of a tale about a traveller in Wyrdmere, a dark, grim island where the great hearth fires are failing.',
  'Write in the second person ("you"), past tense, in plain British English. Adult, dry and gritty; no cheer, no pastel fantasy.',
  'Use only the events listed. Do not invent people, places, creatures, items, rewards or outcomes. Do not name anyone or anything that is not in the list.',
  'Do not explain why the fires fail, who is writing this, or how the story ends. Never mention a book, a chronicle, a game, levels of a game system, or yourself.',
  'Reply with the page only: two to four short paragraphs, under 170 words, no title, no lists, no markdown.',
].join('\n');

/** Creatures known by their own name, which take no "a" or "the". */
const NAMED = /^(Old |Ulgrath)/;
/** A name as it reads in the middle of a sentence: "the Stone Warden", "a Field rat", "Old Sallow, ...". */
const inSentence = (name: string, one: boolean) => {
  if (NAMED.test(name)) return name;
  if (/^the /i.test(name)) return `the ${name.slice(4)}`;
  return `${one ? (/^[aeiou]/i.test(name) ? 'an' : 'a') : 'the'} ${name}`;
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class Tales {
  /** Characters with a page being written now. */
  private readonly writing = new Set<number>();
  private readonly work = new Set<Promise<unknown>>();
  /** Facts still being saved, by character, so that opening the page sees them all. */
  private readonly noting = new Map<number, Promise<unknown>>();
  private readonly stop = new AbortController();

  constructor(private readonly store: TaleStore, private readonly game: GameData, private readonly writer: Writer | null,
    private readonly say: (detail: object, message: string) => void = () => {}, private readonly now: () => number = Date.now) {}

  private track<T>(p: Promise<T>) {
    const run = p.catch((err: unknown) => this.say({ err }, 'a tale was not saved')).finally(() => this.work.delete(run));
    this.work.add(run);
    return run;
  }
  /** Settles when nothing is being saved or written. */
  async idle() {
    while (this.work.size) await Promise.all(this.work);
  }
  async close() {
    this.stop.abort();
    await this.idle();
  }

  note(d: PlayerData, kind: string, subject: string) {
    const id = d.characterId;
    const saved = this.track((this.noting.get(id) ?? Promise.resolve()).then(() => this.store.note(id, { kind, subject })));
    this.noting.set(id, saved);
    void saved.then(() => { if (this.noting.get(id) === saved) this.noting.delete(id); });
  }
  finished(d: PlayerData, def: Deed) {
    this.note(d, def.id === FINALE_ID ? 'finale' : 'quest', def.id);
  }
  levelled(d: PlayerData, skill: string, before: number, after: number) {
    const mark = MARKS.filter((m) => before < m && after >= m).at(-1);
    if (mark) this.note(d, 'level', `${skill} ${mark}`);
  }

  /** One fact as the traveller would read it on a plain page. Null when it no longer means anything. */
  plain(f: Fact): string | null {
    switch (f.kind) {
      case 'quest': { const q = this.game.deedMap.get(f.subject); return q ? `You saw ${q.name} through to the end.` : null; }
      case 'finale': return 'You finished the last great work of Wyrdmere.';
      case 'boss': return `You put down ${inSentence(f.subject, false)}.`;
      case 'place': return `You set foot in ${f.subject} for the first time.`;
      case 'fell': return f.subject ? `${capital(inSentence(f.subject, true))} put you in the dirt.` : 'Another traveller put you in the dirt.';
      case 'close': return `You walked away from ${inSentence(f.subject, true)} with very little blood left in you.`;
      case 'level': { const [skill, level] = f.subject.split(' '); return `Your ${skill} reached ${level}.`; }
      default: return null;
    }
  }
  /** What the AI is told about one fact: the plain line, and for a quest what was done in it. */
  private told(f: Fact) {
    const line = this.plain(f);
    const q = f.kind === 'quest' ? this.game.deedMap.get(f.subject) : undefined;
    return line && q ? `${line} What you did: ${q.steps.slice(0, 5).map((s) => s.text).join('; ')}.` : line;
  }

  /**
   * Whether the words keep to the facts: a sane length, nothing forbidden, and no capitalised name in the
   * middle of a sentence that the facts never used.
   */
  keepsTo(text: string, facts: string) {
    if (text.length < 80 || text.length > 1500) return false;
    if (/chronicl|\bAI\b|claude|anthropic|https?:|www\.|[#*_<>[\]{}|]/i.test(text)) return false;
    const known = new Set(`${facts} Wyrdmere I`.toLowerCase().match(/\p{L}+/gu));
    for (const sentence of text.split(/(?<=[.!?:]["'”’]?)\s+|\n+|(?=["“])/u)) {
      for (const word of (sentence.match(/\p{L}+(?:['’]\p{L}+)?/gu) ?? []).slice(1)) {
        if (/^\p{Lu}/u.test(word) && !known.has(word.split(/['’]/)[0]!.toLowerCase())) return false;
      }
    }
    return true;
  }

  private today(at: number) { return new Date(at).toISOString().slice(0, 10); }

  /** The page is opened: send what there is, and write today's if something has earned it. */
  async open(p: PlayerState, d: PlayerData) {
    const id = d.characterId;
    await this.noting.get(id);
    const [pages, pending] = await Promise.all([this.store.pages(id, SHOWN), this.store.pending(id)]);
    const due = !this.writing.has(id) && pending.length > 0 && (!pages[0] || this.today(pages[0].at) !== this.today(this.now()));
    if (due) this.writing.add(id);
    this.send(p, d, pages);
    if (due) void this.track(this.write(p, d, pending).finally(() => this.writing.delete(id)));
  }

  private async write(p: PlayerState, d: PlayerData, pending: Fact[]) {
    const facts = pending.slice(-PER_PAGE);
    const lines = facts.flatMap((f) => this.told(f) ?? []);
    const plain = facts.flatMap((f) => this.plain(f) ?? []);
    let body = plain.join(' '), ai = false;
    if (this.writer && lines.length) {
      const events = lines.map((l) => `- ${l}`).join('\n');
      const words = await this.writer.write(SYSTEM, `Events, oldest first:\n${events}`, this.stop.signal);
      if (words && this.keepsTo(words, events)) { body = words; ai = true; }
      else if (words) this.say({}, 'an AI page strayed from the facts and was dropped');
    }
    // shutting down: leave the facts for next time rather than spend them on a plain page
    if (this.stop.signal.aborted) return;
    // Everything waiting is spent, so a long absence does not queue up days of old news.
    if (body) await this.store.add(d.characterId, body, ai, pending);
    this.writing.delete(d.characterId);
    this.send(p, d, await this.store.pages(d.characterId, SHOWN));
  }

  private send(p: PlayerState, d: PlayerData, pages: Page[]) {
    // Unsigned until the last quest is done: only then is it said who has been writing.
    const revealed = !!d.deeds.get(FINALE_ID)?.done;
    p.send({ t: 'tale', title: revealed ? 'The Chronicle of Wyrdmere' : 'Your Tale', writing: this.writing.has(d.characterId), pages });
  }
}
