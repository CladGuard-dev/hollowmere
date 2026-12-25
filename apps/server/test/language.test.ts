import { describe, expect, it } from 'vitest';
import { isOffensiveName, maskLanguage } from '../src/lib/language.js';

describe('bad language', () => {
  it('stars out swearing and slurs, however they are dressed up', () => {
    for (const s of ['fuck', 'FUCKING', 'fuuuuck', 'f.u.c.k', 'f u c k', 'i f-u-c-k', 'sh1t!', '$hit', 'sh\u200bit', 'ｓｈｉｔ', 'shít', 'c u n t', 'n1gg3r', 'faggots', 'bullshit', 'arsehole', 'kys', 'kill yourself', 'killurself', 'paki', 'retarded', 'wanker']) {
      expect(maskLanguage(s), s).toContain('*');
    }
  });

  it('stars only the word, and keeps the rest of the line', () => {
    expect(maskLanguage('that is shit, mate')).toBe('that is ****, mate');
    expect(maskLanguage('oh f u c k off')).toBe('oh * * * * off');
    expect(maskLanguage('just kill yourself')).toBe('just **** ********');
  });

  it('leaves ordinary words alone', () => {
    for (const s of ['Scunthorpe', 'assassin', 'class', 'grass', 'bass', 'saltwater', 'wristwatch', 'swanky', 'shiitake', 'mishit', 'as hit', 'push it', 'Cockburn', 'cockatrice', 'Dickens', 'niger', 'snigger', 'title', 'Essex', 'raccoon', 'analyse', 'therapist', 'selling 455 ore', 'I have 5 hp!', 'kill your first boar', 'a b c d', 'bloody hell, damn', 'gravecarp and barrow sturgeon', 'Stone Warden']) {
      expect(maskLanguage(s), s).toBe(s);
    }
  });

  it('refuses offensive character names, and allows ordinary ones', () => {
    for (const n of ['Fuck', 'xXcuntXx', 'Sh1t Lord', 'big_ass', 'BigAss', 'f u c k', 'Hitler88', 'N1gger']) expect(isOffensiveName(n), n).toBe(true);
    for (const n of ['John', 'Grasshopper', 'Assassin 1', 'Scunthorpe', 'Cassandra', 'Dickon', 'Wanda', 'Mara', 'Shiitake']) expect(isOffensiveName(n), n).toBe(false);
  });
});
