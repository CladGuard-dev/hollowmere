/**
 * Keeps swearing and slurs out of what players write. Players are 13 and over, so it runs on the
 * server, on public chat, forum posts and character names.
 *
 * It catches the usual dodges (l33t digits, stretched letters, s p a c e d letters). It will not catch
 * every one, which is why reports and staff moderation sit behind it. Words are matched whole where
 * a part-match would hit ordinary words (Scunthorpe, saltwater, assassin, shiitake).
 */

/** Found anywhere inside a word. Only words that almost never sit inside an innocent one. */
const INSIDE = ['fuck', 'phuck', 'motherfuck', 'cunt', 'nigger', 'nigga', 'faggot', 'arsehole', 'asshole', 'dickhead'];

/** Matched as a whole word, with the usual endings. */
const WHOLE = [
  'fuk', 'fck', 'shit', 'shite', 'bullshit', 'dipshit', 'horseshit', 'ass', 'arse', 'bastard', 'bitch', 'bollock', 'bollocks', 'bellend', 'knobhead',
  'cock', 'cocksucker', 'dick', 'prick', 'piss', 'twat', 'wank', 'wanker', 'tosser', 'tits', 'slut', 'whore', 'cum', 'porn', 'rape', 'rapist',
  'paedo', 'pedo', 'nonce', 'fag', 'dyke', 'tranny', 'paki', 'chink', 'gook', 'kike', 'spic', 'coon', 'wog', 'retard', 'spastic', 'spaz', 'kys',
];

/** Told to another player, in any spacing. */
const PHRASES = /\bk+i+l+[\s._-]*(?:y+o+u+r+|u+r+|y+o+)[\s._-]*s+e+l+f+\b/giu;

/** Never allowed anywhere in a character name, spaced or not. */
const IN_NAMES = [...INSIDE, 'shit', 'whore', 'wanker', 'paedo', 'hitler', 'nazi', 'rapist', 'slut', 'bitch', 'porn'];

/** Ordinary words that hold one of the above. */
const FINE = /scunthorpe|shiitake|shitake|mishit|snigger(?:s|ed|ing)?/g;

/** A letter written twice over still counts; a double letter must still be there ("niger" is a country). */
const stretched = (word: string) => [...word].map((c) => `${c}+`).join('');
const inside = new RegExp(INSIDE.map(stretched).join('|'));
const whole = new RegExp(`^(?:${WHOLE.map(stretched).join('|')})(?:s|es|ed|er|ers|ing|in|y|head|hole)?$`);
const inNames = new RegExp(IN_NAMES.map(stretched).join('|'));

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't' };

/** A word as it reads. A bare number is left as a number: "455 coins" is not a swear word. */
function reads(word: string): string {
  const w = word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/!+$/, '');
  return /\p{L}/u.test(w) ? w.replace(/[01!|34@5$7]/g, (c) => LEET[c]!) : w;
}

const bad = (word: string) => {
  const w = word.replace(FINE, ' ');
  return inside.test(w) || whole.test(w);
};

/** The text with every offending word starred out. */
export function maskLanguage(text: string): string {
  // Invisible characters would otherwise split a word in two without showing.
  const clean = text.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '');
  const words = [...clean.matchAll(/[\p{L}\p{M}\p{N}@$!|]+/gu)].map((m) => ({ from: m.index, to: m.index + m[0].length, raw: m[0] }));
  const hide: [number, number][] = [...clean.matchAll(PHRASES)].map((m) => [m.index, m.index + m[0].length]);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (bad(reads(w.raw))) hide.push([w.from, w.to]);
    // "f u c k" and "f.u.c.k": single letters in a row are read as one word.
    let j = i;
    while (words[j]!.raw.length === 1 && words[j + 1]?.raw.length === 1 && words[j + 1]!.from - words[j]!.to <= 2) j++;
    if (j - i >= 2) {
      if (bad(reads(words.slice(i, j + 1).map((x) => x.raw).join('')))) hide.push([w.from, words[j]!.to]);
      i = j;
    }
  }
  if (!hide.length) return clean;
  const out = clean.split('');
  for (const [from, to] of hide) for (let i = from; i < to; i++) if (!/\s/.test(out[i]!)) out[i] = '*';
  return out.join('');
}

/** Whether a character name is one nobody should have to read. */
export function isOffensiveName(name: string): boolean {
  const parts = name.replace(/([a-z])([A-Z])/g, '$1 $2');
  return maskLanguage(name) !== name || maskLanguage(parts.replace(/[_-]/g, ' ')) !== parts.replace(/[_-]/g, ' ')
    || inNames.test(reads(name.replace(/[ _-]/g, '')).replace(FINE, ' '));
}
