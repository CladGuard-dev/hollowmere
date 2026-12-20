import { describe, expect, it } from 'vitest';
import { xpForLevel, levelForXp, addXp, MAX_LEVEL, XP_CAP, parseClientPacket, PROTOCOL_VERSION } from '../src/index.js';

describe('xp curve', () => {
  it('starts at zero and is strictly increasing', () => {
    expect(xpForLevel(1)).toBe(0);
    for (let l = 2; l <= MAX_LEVEL; l++) expect(xpForLevel(l)).toBeGreaterThan(xpForLevel(l - 1));
  });
  it('round-trips every level boundary', () => {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      expect(levelForXp(xpForLevel(l))).toBe(l);
      if (l > 1) expect(levelForXp(xpForLevel(l) - 1)).toBe(l - 1);
    }
  });
  it('caps level and xp', () => {
    expect(levelForXp(XP_CAP)).toBe(MAX_LEVEL);
    expect(addXp(XP_CAP - 5, 100)).toBe(XP_CAP);
    expect(() => addXp(0, -1)).toThrow();
    expect(() => levelForXp(-1)).toThrow();
  });
});

describe('client packets', () => {
  it('accepts valid intents', () => {
    expect(parseClientPacket(JSON.stringify({ t: 'move', seq: 1, to: { x: 10, y: 20 }, run: true }))).toMatchObject({ t: 'move' });
    expect(parseClientPacket(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: 'x'.repeat(40) }))).not.toBeNull();
  });
  it('rejects malformed or out-of-range packets', () => {
    expect(parseClientPacket('not json')).toBeNull();
    expect(parseClientPacket(JSON.stringify({ t: 'move', seq: 1, to: { x: -1, y: 0 }, run: false }))).toBeNull();
    expect(parseClientPacket(JSON.stringify({ t: 'teleport', x: 1 }))).toBeNull();
    expect(parseClientPacket(JSON.stringify({ t: 'chat', seq: 1, channel: 'global', text: 'x'.repeat(500) }))).toBeNull();
  });
});
