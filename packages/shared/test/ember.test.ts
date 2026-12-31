import { describe, expect, it } from 'vitest';
import { emberStatus } from '../src/ember.js';

const at = (iso: string) => Date.parse(iso);

describe('the Ember Hour clock', () => {
  it('runs 4pm to 8pm in winter, when the UK is on GMT', () => {
    expect(emberStatus(at('2026-12-30T15:59:59Z'))).toMatchObject({ isActive: false, secondsUntilStart: 1 });
    expect(emberStatus(at('2026-12-30T16:00:00Z'))).toMatchObject({ isActive: true, secondsUntilEnd: 4 * 3600 });
    expect(emberStatus(at('2026-12-30T19:59:59Z')).isActive).toBe(true);
    expect(emberStatus(at('2026-12-30T20:00:00Z'))).toMatchObject({ isActive: false, secondsUntilStart: 20 * 3600 });
  });
  it('keeps to UK time on British Summer Time', () => {
    expect(emberStatus(at('2027-07-01T14:59:59Z')).isActive).toBe(false);
    expect(emberStatus(at('2027-07-01T15:00:00Z')).isActive).toBe(true);
    expect(emberStatus(at('2027-07-01T19:00:00Z')).isActive).toBe(false);
  });
  it('counts the right wait over the nights the clocks change', () => {
    // 28 March 2027: an hour is skipped, so 8pm to the next 4pm is 19 hours
    expect(emberStatus(at('2027-03-27T20:00:00Z')).secondsUntilStart).toBe(19 * 3600);
    expect(emberStatus(at('2027-03-28T15:00:00Z')).isActive).toBe(true);
    // 31 October 2027: an hour comes round twice, so the wait is 21 hours
    expect(emberStatus(at('2027-10-30T19:00:00Z')).secondsUntilStart).toBe(21 * 3600);
    expect(emberStatus(at('2027-10-31T15:30:00Z')).isActive).toBe(false);
    expect(emberStatus(at('2027-10-31T16:00:00Z')).isActive).toBe(true);
  });
  it('names each hub beat for half an hour', () => {
    expect(emberStatus(at('2026-12-30T16:29:00Z')).activeBeatLabel).toBeUndefined();
    expect(emberStatus(at('2026-12-30T16:30:00Z')).activeBeatLabel).toBe('Timber Rush');
    expect(emberStatus(at('2026-12-30T17:45:00Z')).activeBeatLabel).toBe('Ward Alert');
    expect(emberStatus(at('2026-12-30T18:30:00Z')).activeBeatLabel).toBe('Crucible call');
    expect(emberStatus(at('2026-12-30T19:30:00Z')).activeBeatLabel).toBe('Last watch');
  });
});
