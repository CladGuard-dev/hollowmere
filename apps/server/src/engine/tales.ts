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
  'You write one page about a traveller in Wyrdmere, a dark old island where the great hearth fires are failing and people bar their doors early.',
  'Voice: an old, grim record, set down by someone who has seen too many winters. Second person ("you"), past tense, British English.',
  'Full, rolling sentences with some weight to them, rich in weather, light, cold, smoke, mud and dread, but always easy to follow. Adult and unsentimental. Never cheerful, never modern, never purple for its own sake.',
  'The events listed are the only things that happened. Weather and mood may colour them, but do not invent deeds, wounds, people, places, creatures, items, rewards or outcomes, and name no one and nothing that is not in the list.',
  'Do not explain why the fires fail, who is writing this, or how the story ends. Never mention a book, a chronicle, a game, levels of a game system, or yourself.',
  'Where the same foe or place comes up more than once, tell it as one story and do not introduce it twice.',
  'Reply with the page only: two to four paragraphs, 120 to 220 words, no title, no lists, no markdown.',
  'For the cadence only, a page in the right voice (its events are not this traveller\'s, so take none of them): "Rain had been at the walls since before dawn when the gate gave you up to the road. You carried a dagger of your own making, crooked in the blade and cold in the hand, and no name that anyone would trouble to remember. It broke you once, and turned back to its long silence as though a leaf had fallen. But you rose from that dark, and went back along the same road with the taste of iron still in your mouth."',
].join('\n');

/* The pre-written voice, for when there is no AI. Each line claims only what its fact says; the rest is weather. */
const OPENINGS = [
  'Rain had been at the walls since before dawn, and the light never properly came. It was no day to be abroad, and you were abroad in it.',
  'The days are short now, and the great hearths of Wyrdmere burn lower than any living soul remembers. Still you went out into it.',
  'Frost lay hard along the road and the dark came early, as it does since the old fires began to fail. None of that kept you indoors.',
  'A smell of wet ash hangs over Wyrdmere, and sensible folk bar their doors before dusk. You were not among them.',
];
const CLOSINGS = [
  'The night closed in after it, cold and patient. You are still here to see it. Not everyone is.',
  'So it stands. The fires sink a little lower each evening, and the road is not done with you yet.',
  'Bank what warmth you have and sleep lightly. There is more dark ahead of you than behind.',
];
type Line = (x: string, y: string) => string;
const PROSE: Record<string, Line[]> = {
  quest: [
    (name, home) => `There was a matter in ${home} that would not settle itself. You took up ${name}, and you did not set it down until the last of it was done.`,
    (name, home) => `${name} began with a few low words in ${home}, the kind spoken with one eye on the window. It ended because you would not walk away from it.`,
    (name, home) => `Long after the smoke of ${home} has washed out of your cloak, you will remember ${name}, and that you saw it through to the end.`,
  ],
  boss: [
    (foe) => `When ${foe} came down at last, the quiet after it was so deep that you could hear your own blood, and you stood a long while in it before you turned for the road.`,
    (foe) => `And there was ${foe}, a name that folk speak low, with their backs to the wall. You stood your ground all the same, and when the noise stopped it was you still drawing breath.`,
    (foe) => `Let them argue over it by their dying fires: ${foe} has fallen, and by your hand. The dark is one horror the poorer tonight.`,
  ],
  place: [
    (town) => `You came to ${town} for the first time with the cold at your back and the mud of the road to your shins.`,
    (town) => `${town} rose out of the murk ahead of you, a place you had only heard named. Now your own boots know its ground.`,
  ],
  fell: [
    (foe) => `${foe} broke you once, and turned back to its own affairs as though a leaf had fallen. But you rose from that dark with the taste of iron still in your mouth.`,
    (foe) => `It was not all triumph. ${foe} put you down in the dirt, and the world went black and very quiet. You woke with the taste of it still in your mouth.`,
    (foe) => `${foe} got the better of you, and you learned again how cheaply a life is spent out here. You rose, colder than before, and did not speak of it.`,
  ],
  close: [
    (foe) => `Death leaned close while you fought ${foe}. You felt its breath on your neck, and slipped out from under it with next to nothing left.`,
    (foe) => `You came away from ${foe} with your life hanging by a thread, cold sweat on you and precious little blood to spare.`,
  ],
  level: [
    (skill, level) => `Long, thankless hours have left their mark. Your ${skill} now stands at ${level}, paid for in cold mornings and aching bones.`,
    (skill, level) => `Few will notice and fewer will care, but your hands know it: your ${skill} has reached ${level}.`,
  ],
  finale: [() => 'And then the last great work of Wyrdmere was done, and done by you, when there was hardly light enough left to do it in.'],
};
/* One foe met twice on one page is one story. `foe` reads "the Stone Warden" or "a Field rat". */
const AGAIN: Record<string, Line> = {
  /** beaten by it, then it was beaten */
  revenge: (foe) => `${foe} broke you once, and turned back to its own affairs as though a leaf had fallen. But you rose from that dark, went back with the taste of iron still in your mouth, and did not leave until it was finished.`,
  /** it was beaten, and another day got the better of you */
  turned: (foe) => `You had the better of ${foe} once. It was not the end of the matter, for on another day ${foe} put you down in the dirt, and the world went black and very quiet.`,
  /** never beaten: nearly, and once entirely */
  hounded: (foe) => `Twice you tested yourself against ${foe}, and it was no kind bargain: once you crept away with scarcely any blood left, and once you did not creep away at all.`,
};
const SCRAPE = ' You walked out of it with next to nothing left in you, and you know how near it was.';
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`);
const COURT = 'E00';
const COURT_LINE = 'The gate of the courtyard gave you up to the road at last. You carried a tin dagger of your own making, crooked in the blade and cold in the hand, and no name that anyone beyond that gate would yet trouble to remember.';
/** The same words for the same thing every time, different words for different things. */
const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % list.length]!;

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

  /** One fact, barely stated, for the AI to work from. Null when it no longer means anything. */
  private event(f: Fact): string | null {
    const one = !this.game.npcs.some((n) => n.name === f.subject && (n.quest || n.key === 'stone_warden'));
    switch (f.kind) {
      case 'quest': {
        const q = this.game.deedMap.get(f.subject);
        return q ? `You saw ${q.name}, a matter in ${q.giver.home}, through to the end. What you did: ${q.steps.slice(0, 5).map((s) => s.text).join('; ')}.` : null;
      }
      case 'finale': return 'You finished the last great work of Wyrdmere.';
      case 'boss': return `You put down ${inSentence(f.subject, false)}.`;
      case 'place': return `You set foot in ${f.subject} for the first time.`;
      case 'fell': return f.subject ? `${capital(inSentence(f.subject, one))} struck you down.` : 'Another traveller struck you down.';
      case 'close': return `You walked away from ${inSentence(f.subject, one)} with very little blood left in you.`;
      case 'level': { const [skill, level] = f.subject.split(' '); return `Your ${skill} reached ${level}.`; }
      default: return null;
    }
  }
  private isBoss(name: string) {
    return this.game.npcs.some((n) => n.name === name && (n.quest || n.key === 'stone_warden'));
  }
  /**
   * The facts as the pre-written page tells them, oldest first. A foe met more than once, several new
   * places and several level marks are each told once, and no sentence shape is used twice while
   * another is left.
   */
  private telling(facts: Fact[]): string[] {
    const known = facts.filter((f) => this.event(f));
    const used = new Set<Line>();
    const line = (kind: string, seed: string, x = '', y = '') => {
      const all = PROSE[kind]!, fresh = all.filter((l) => !used.has(l));
      const chosen = pick(fresh.length ? fresh : all, `${kind}:${seed}`);
      used.add(chosen);
      return chosen(x, y);
    };
    const told = new Set<Fact>(), out: string[] = [];
    for (const f of known) {
      if (told.has(f)) continue;
      let text: string;
      if ((f.kind === 'boss' || f.kind === 'fell' || f.kind === 'close') && f.subject) {
        const same = known.filter((g) => ['boss', 'fell', 'close'].includes(g.kind) && g.subject === f.subject);
        same.forEach((g) => told.add(g));
        const foe = inSentence(f.subject, !this.isBoss(f.subject));
        const at = (kind: string) => same.findIndex((g) => g.kind === kind);
        const boss = at('boss'), fell = at('fell'), close = at('close');
        if (boss >= 0 && fell >= 0) text = AGAIN[fell < boss ? 'revenge' : 'turned']!(foe, '') + (close >= 0 ? SCRAPE : '');
        else if (boss >= 0) text = line('boss', f.subject, foe) + (close >= 0 ? SCRAPE : '');
        else if (fell >= 0 && close >= 0) text = AGAIN.hounded!(foe, '');
        else text = line(f.kind, f.subject, foe);
      } else if (f.kind === 'place' || f.kind === 'level') {
        const same = known.filter((g) => g.kind === f.kind);
        same.forEach((g) => told.add(g));
        if (same.length === 1) {
          const [x, y] = f.kind === 'level' ? f.subject.split(' ') : [f.subject];
          text = line(f.kind, f.subject, x, y);
        } else if (f.kind === 'place') {
          text = `Your road took you to ${list(same.map((g) => g.subject))}, each for the first time, and each as grudging of its welcome as the last.`;
        } else {
          text = `Long, thankless hours have left their mark: ${list(same.map((g) => { const [skill, level] = g.subject.split(' '); return `your ${skill} now stands at ${level}`; }))}.`;
        }
      } else if (f.kind === 'quest' && f.subject === COURT) text = COURT_LINE; // the first page most players will read
      else if (f.kind === 'quest') { const q = this.game.deedMap.get(f.subject)!; text = line('quest', f.subject, q.name, q.giver.home); }
      else if (f.kind === 'fell') text = line('fell', '', 'another traveller');
      else text = line(f.kind, f.subject);
      // a line may open a sentence with a name's "a" or "the"
      out.push(text.replace(/(^|[.!?:] )(\p{Ll})/gu, (_, gap: string, c: string) => gap + c.toUpperCase()));
    }
    return out;
  }
  /** A whole pre-written page: how the world stood, what happened, and how it was left. */
  plainPage(facts: Fact[]) {
    const told = this.telling(facts);
    if (!told.length) return '';
    const seed = facts.map((f) => f.subject).join();
    // two happenings to a paragraph, so a long day is still readable on a phone
    const middle = told.flatMap((_, i) => (i % 2 ? [] : [told.slice(i, i + 2).join(' ')]));
    return [pick(OPENINGS, seed), ...middle, pick(CLOSINGS, `${seed}.`)].join('\n\n');
  }

  /**
   * Whether the words keep to the facts: a sane length, nothing forbidden, and no capitalised name in the
   * middle of a sentence that the facts never used.
   */
  keepsTo(text: string, facts: string) {
    if (text.length < 80 || text.length > 2000) return false;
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
    const lines = facts.flatMap((f) => this.event(f) ?? []);
    let body = this.plainPage(facts), ai = false;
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
