import { describe, expect, it } from 'vitest';
import { makeApp, startSmtp } from './helpers.js';

describe('a restart', () => {
  it('keeps what was on the ground and on the brokers shelves', async () => {
    const smtp = await startSmtp();
    const first = await makeApp(smtp.url);
    first.gameplay.spawnGround('coins', 123, 10, 11, 7);
    first.gameplay.market.entries.set('iron_bar', { stock: 3, drift: 1.25 });
    first.gameplay.sinkFund = 55;
    await first.gameplay.saveWorld();
    await first.app.close();

    const second = await makeApp(smtp.url);
    expect([...second.gameplay.ground.values()].map((g) => [g.item, g.qty, g.x, g.y, g.owner])).toContainEqual(['coins', 123, 10, 11, 7]);
    expect(second.gameplay.market.entries.get('iron_bar')).toEqual({ stock: 3, drift: 1.25 });
    expect(second.gameplay.sinkFund).toBe(55);
    // once only: it is now in this server's hands, not waiting in the database
    expect(await second.gameplay.worldStore!.takeGround()).toEqual([]);
    second.gameplay.ground.clear();
    await second.app.close();
    await smtp.close();
  });
});
