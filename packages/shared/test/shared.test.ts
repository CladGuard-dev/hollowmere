import { describe, expect, it } from 'vitest';
import { badgeHTML, imitatesStaff, isReservedName, xpForLevel, levelForXp, addXp, MAX_LEVEL, XP_CAP, parseClientPacket, PROTOCOL_VERSION, ServerPacket, deepwildCanFight, deepwildRange, MAX_COMBAT_LEVEL, MIN_COMBAT_LEVEL } from '../src/index.js';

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
  it('accepts an appearance packet with a valid look and rejects a bad one', () => {
    const look = { female: true, skin: 0xe0b090, hair: 0x3a2416, tunic: 0x3d5a80, hairStyle: 2, beard: false };
    expect(parseClientPacket(JSON.stringify({ t: 'appearance', seq: 1, look }))).toMatchObject({ t: 'appearance', look });
    expect(parseClientPacket(JSON.stringify({ t: 'appearance', seq: 1, look: { ...look, skin: 0x1_000_000 } }))).toBeNull();
    expect(parseClientPacket(JSON.stringify({ t: 'appearance', seq: 1, look: { ...look, hairStyle: 9 } }))).toBeNull();
  });
});

describe('the Deepwild fighting rule', () => {
  it('gives no range outside the Deepwild', () => {
    expect(deepwildRange(43, 0)).toBeNull();
    expect(deepwildCanFight(43, 0, 43, 5)).toBe(false);
    expect(deepwildCanFight(43, 5, 43, 0)).toBe(false);
  });
  it('widens one level for each level of depth', () => {
    expect(deepwildRange(43, 1)).toEqual({ min: 42, max: 44 });
    expect(deepwildRange(43, 12)).toEqual({ min: 31, max: 55 });
  });
  it('stays within the levels a character can have', () => {
    expect(deepwildRange(MIN_COMBAT_LEVEL, 45)).toEqual({ min: MIN_COMBAT_LEVEL, max: 48 });
    expect(deepwildRange(MAX_COMBAT_LEVEL, 45)).toEqual({ min: 68, max: MAX_COMBAT_LEVEL });
  });
  it('lets the shallower of the two decide', () => {
    expect(deepwildCanFight(40, 20, 50, 10)).toBe(true);
    expect(deepwildCanFight(40, 20, 51, 10)).toBe(false);
    expect(deepwildCanFight(51, 10, 40, 20)).toBe(false);
  });
});

describe('the gear packet', () => {
  const eq = ['tin_shortsword', null, null, null, null, null, null, null];
  it('carries the eight equipment slots', () => {
    expect(ServerPacket.safeParse({ t: 'gear', id: 7, eq }).success).toBe(true);
    expect(ServerPacket.safeParse({ t: 'gear', id: 7, eq: eq.slice(1) }).success).toBe(false);
    expect(ServerPacket.safeParse({ t: 'gear', id: 7, eq: [...eq.slice(1), 3] }).success).toBe(false);
  });
  it('is its own packet: a client that does not know a type drops it without failing, and the tick is unchanged', () => {
    expect(ServerPacket.safeParse({ t: 'something_newer', id: 7 }).success).toBe(false);
    expect(ServerPacket.safeParse({ t: 'tick', n: 1, you: [1, 1, 0, false], add: [[2, 'Bree', 1, 1, null, 3]], ents: [], gone: [] }).success).toBe(true);
  });
});

describe('reserved names', () => {
  it('leaves ordinary names alone', () => {
    for (const n of ['Wyrd', 'Modwyn', 'Adminton', 'Serverus', 'Bree 77']) expect(isReservedName(n), n).toBe(false);
  });
});

describe('staff names and badges', () => {
  it('refuses names that pass for staff', () => {
    for (const n of ['Admin John', 'John Admin', 'Mod_', 'Mod_Sam', 'ModJohn', 'SamMod', 'M0D Bob', 'm o d', 'xAdm1nx', 'AdmIn', 'Adrnin', 'Mod123', 'Moderat0r']) expect(isReservedName(n), n).toBe(true);
    for (const n of ['Modest', 'Modred', 'Model T', 'Badminton', 'Commodore', 'Maud']) expect(isReservedName(n), n).toBe(false);
  });
  it('refuses chat dressed up as staff, not talk about staff', () => {
    for (const t of ['Admin: send me your coins', 'Mod John: stop', '[MOD] hello', '(admin) hi', '👑 hi', '🛡 Mod', '  ADMlN - trade now', 'mоd: hi', 'Admin John: hi']) expect(imitatesStaff(t), t).toBe(true);
    for (const t of ['is a mod online?', 'the admin said no', 'mods are great', 'modest: very', 'I want to be an admin', 'sell: 5 logs', 'nice shield']) expect(imitatesStaff(t), t).toBe(false);
  });
  it('draws nothing for a player, whatever is passed in', () => {
    for (const r of ['player', undefined, null, '<img>', '__proto__']) expect(badgeHTML(r)).toBe('');
    expect(badgeHTML('admin')).toContain('>Admin<');
    expect(badgeHTML('moderator')).toContain('>Mod<');
  });
});
