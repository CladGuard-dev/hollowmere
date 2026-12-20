import { afterAll, beforeAll, expect, it } from 'vitest';
import { makeApp, startSmtp } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '3' });
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

it('rate limits login attempts per IP using Redis', async () => {
  const codes: number[] = [];
  for (let i = 0; i < 5; i++) codes.push((await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'a@example.com', password: 'whatever pass' } })).statusCode);
  expect(codes.slice(0, 3)).toEqual([401, 401, 401]);
  expect(codes.slice(3)).toEqual([429, 429]);
  expect(await ctx.redis.keys('hm:rl:*')).not.toHaveLength(0);
});
