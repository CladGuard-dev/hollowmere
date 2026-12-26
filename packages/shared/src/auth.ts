import { isWandererName } from './wanderers.js';
import { z } from 'zod';
import { lookSchema } from './packets.js';

export const DisplayName = z
  .string()
  .trim()
  .min(3)
  .max(12)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*[A-Za-z0-9]$/, 'letters, numbers, spaces, - and _ only');
/** Names that would pass for the game itself or its staff in chat. Spacing and look-alike digits do not get round it. */
export function isReservedName(name: string): boolean {
  const n = name.toLowerCase().replace(/[ _-]/g, '').replace(/0/g, 'o').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/5/g, 's').replace(/4/g, 'a');
  return isWandererName(name) || /^(wyrdmere|hollowmere)/.test(n) || /^(admin|administrator|moderator|mod|system|server|staff|support|official)$/.test(n);
}
export const Email = z.string().trim().toLowerCase().email().max(254);
export const Password = z.string().min(10).max(128);

/**
 * How a character plays, chosen when the account is made.
 * - wayfarer: the standard way to play.
 * - lone_hearth: self-reliant. Can only pick up items they dropped or earned themselves.
 * - emberbound: one life. The first death puts their ember out and they carry on as a wayfarer.
 */
export const AccountMode = z.enum(['wayfarer', 'lone_hearth', 'emberbound']);
export type AccountMode = z.infer<typeof AccountMode>;
export const RegisterBody = z.object({ email: Email, password: Password, displayName: DisplayName, mode: AccountMode.default('wayfarer'), appearance: lookSchema.optional(),
  /** The player's own word that they are old enough (Terms, section 1). No account is made without it. */
  over13: z.literal(true, { errorMap: () => ({ message: 'You must be 13 or over to play. If you cannot see the tick box, reload the page.' }) }) });
export const LoginBody = z.object({ email: Email, password: z.string().min(1).max(128) });
export const VerifyEmailBody = z.object({ token: z.string().min(20).max(200) });
export const RequestResetBody = z.object({ email: Email });
export const ResetPasswordBody = z.object({ token: z.string().min(20).max(200), password: Password });
