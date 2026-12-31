import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8080),
  HOST: z.string().default('0.0.0.0'),
  PUBLIC_ORIGIN: z.string().url(),
  /** Other addresses the same client is served from, comma separated. They may call the server; email links still use PUBLIC_ORIGIN. */
  EXTRA_ORIGINS: z.string().default('').transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)).pipe(z.array(z.string().url().refine((o) => new URL(o).origin === o, 'must be a bare origin'))),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  SMTP_URL: z.string().url(),
  /** Where to write when errors pile up. Unset, nothing is sent. */
  ALERT_EMAIL: z.string().email().optional(),
  /** Where the website's help form is sent. */
  SUPPORT_EMAIL: z.string().email().default('support@wyrdmere.co.uk'),
  MAIL_FROM: z.string().default('Wyrdmere <no-reply@wyrdmere.co.uk>'),
  ACCESS_TOKEN_TTL_S: z.coerce.number().int().default(900),
  REFRESH_TOKEN_TTL_S: z.coerce.number().int().default(60 * 60 * 24 * 30),
  LOGIN_RATE_LIMIT: z.coerce.number().int().default(10),
  /** Game connections open at once from one address: enough for a household or a school. */
  WS_MAX_PER_IP: z.coerce.number().int().default(30),
  /** Most wanderers out at once (wanderers/). 0 turns them off. Unset: 16 on the live server, none elsewhere. */
  /** The daily Ember Hour. Unset: on in production only, so that tests do not change with the time of day. */
  EMBER_HOUR: z.enum(['on', 'off']).optional(),
  WANDERERS_MAX: z.coerce.number().int().min(0).max(30).optional(),
  /** A game connection that has said nothing for this long is closed. */
  WS_SILENT_MS: z.coerce.number().int().default(30_000),
  /** The refresh cookie's SameSite mode. 'strict' works when the client and server share a site
   *  (same domain or subdomains of it). Split hosting on unrelated domains needs 'none' (+ HTTPS). */
  COOKIE_SAMESITE: z.enum(['strict', 'none']).default('strict'),
  /** Who may go to Palehythe: admins and moderators always may; 'members' adds Charter holders, 'open' everyone.
   *  Open for now: membership is free while the game is new. Set 'members' once it is charged for. */
  PALEHYTHE_ACCESS: z.enum(['staff', 'members', 'open']).default('open'),
  /** The password for Anthropic's API. Unset, every AI feature uses its pre-written words. Never commit it. */
  ANTHROPIC_API_KEY: z.string().default('').transform((s) => s.trim()),
  AI_MODEL: z.string().default('claude-haiku-5-5'),
  /** Most calls in one day, as a backstop. The limit on money is set in the Anthropic console. */
  AI_DAILY_CALLS: z.coerce.number().int().min(0).default(500),
  /**
   * The Wyrdmere Charter. 'free' is how the live game starts (apps/server/fly.toml): everyone holds the full Charter,
   * nothing is stored against any account, nothing can be bought and no Writs exist. 'on' is the paid Charter.
   * 'off' leaves every account with everything and shows nothing about it. 'staff' is a preview: players are exactly as with
   * 'free', while staff can buy it and live under its limits until they do. The first start with it 'on' notes what each
   * account keeps.
   */
  CHARTER: z.enum(['off', 'free', 'staff', 'on']).default('off'),
  /** Stripe's TEST keys, set as secrets and never committed. A live key stops the server: no real money is taken. */
  STRIPE_SECRET_KEY: z.string().default('').transform((s) => s.trim()).refine((s) => !s || /^(sk|rk)_test_/.test(s), 'only a Stripe test key (sk_test_…) is accepted'),
  STRIPE_WEBHOOK_SECRET: z.string().default('').transform((s) => s.trim()),
});
export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = Env.safeParse(env);
  if (!r.success) throw new Error('Invalid configuration:\n' + r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
  return r.data;
}
