import { describe, expect, it, vi } from 'vitest';
import { createCountdown } from '../src/engine/countdown.js';

describe('the restart warning', () => {
  it('speaks as the time runs down, then says it is restarting', () => {
    vi.useFakeTimers();
    const said: string[] = [], c = createCountdown((t) => said.push(t));
    c.start(2);
    vi.advanceTimersByTime(120_000);
    expect(said.slice(1)).toEqual(['Restart in 1 minute.', 'Restart in 30 seconds.', 'Restart in 10 seconds.', 'The game is restarting. Come back in a minute or two.']);
    expect(c.ends()).toBeNull();
    vi.useRealTimers();
  });
});
