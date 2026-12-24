import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { describe, expect, it } from 'vitest';
import { registerSupportRoutes, SUPPORT_PER_DAY } from '../src/site/support.js';
import type { TokenService } from '../src/auth/tokens.js';

async function setup(opts: { fails?: boolean } = {}) {
  const mail: { subject: string; text: string; replyTo: string }[] = [];
  const app = Fastify();
  await app.register(rateLimit, { global: true, max: 1000, timeWindow: '1 minute' });
  const tokens = { verifyAccess: async (t: string) => (t === 'good' ? { sub: '7' } : null) } as unknown as TokenService;
  registerSupportRoutes(app, tokens, async (subject, text, replyTo) => {
    if (opts.fails) throw new Error('smtp down');
    mail.push({ subject, text, replyTo });
  });
  const post = (body: object, ip = '10.0.0.1', token?: string) => app.inject({ method: 'POST', url: '/support', payload: body, remoteAddress: ip, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) });
  return { app, mail, post };
}
const good = { topic: 'bug', email: 'player@example.test', character: 'Ash', message: 'The bank will not open for me.' };

describe('the help form', () => {
  it('mails the message with Reply going to the player', async () => {
    const { mail, post } = await setup();
    expect((await post(good, '10.0.0.1', 'good')).statusCode).toBe(200);
    expect(mail[0]).toMatchObject({ subject: 'Wyrdmere help: Bug in the game', replyTo: 'player@example.test' });
    expect(mail[0]!.text).toContain('Signed in as account #7');
    expect(mail[0]!.text).toContain('The bank will not open');
  });

  it('refuses a bad address, a short message or an unknown topic, and drops what a bot fills in', async () => {
    const { mail, post } = await setup();
    for (const [i, bad] of [{ email: 'a@b.test\r\nBcc: x@y.test' }, { message: 'hi' }, { topic: 'x' }].entries()) expect((await post({ ...good, ...bad }, `10.0.1.${i}`)).statusCode).toBe(400);
    expect((await post({ ...good, website: 'http://spam.test' })).statusCode).toBe(200);
    expect(mail.length).toBe(0);
  });

  it('limits one address, and everyone together', async () => {
    const { mail, post } = await setup();
    for (let i = 0; i < 3; i++) await post(good);
    expect((await post(good)).statusCode).toBe(429);
    for (let i = 0; i < SUPPORT_PER_DAY; i++) await post(good, `10.1.${i}.1`);
    expect((await post(good, '10.2.0.1')).statusCode).toBe(503);
    expect(mail.length).toBe(SUPPORT_PER_DAY);
  });

  it('says to email instead when the mail cannot be sent', async () => {
    const { post } = await setup({ fails: true });
    const r = await post(good);
    expect(r.statusCode).toBe(502);
    expect(r.json().message).toContain('support@wyrdmere.co.uk');
  });
});
