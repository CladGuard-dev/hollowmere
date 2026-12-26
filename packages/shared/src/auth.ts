import { isWandererName } from './wanderers.js';
import { z } from 'zod';
import { lookSchema } from './packets.js';

export const DisplayName = z
  .string()
  .trim()
  .min(3)
  .max(12)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*[A-Za-z0-9]$/, 'letters, numbers, spaces, - and _ only');
/** Digits and marks that read as letters. */
const readsAs = (s: string) => s.toLowerCase().replace(/0/g, 'o').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/5|\$/g, 's').replace(/4|@/g, 'a');
const STAFF_WORD = /^(admins?|administrator|moderator|mods?)$/;

/**
 * Names that would pass for the game itself or its staff. Spacing and look-alike digits do not get round it.
 * "Admin John", "Mod_", "ModJohn" and "M 0 D" are refused; "Modwyn" and "Adminton" are ordinary names.
 */
export function isReservedName(name: string): boolean {
  const n = readsAs(name.replace(/[ _-]/g, ''));
  if (isWandererName(name)) return true;
  if (/^(wyrdmere|hollowmere)/.test(n) || /^(system|server|staff|support|official)$/.test(n)) return true;
  // "admin" or "moderator" anywhere, also written with l for i or rn for m
  if ([n, n.replace(/l/g, 'i'), n.replace(/rn/g, 'm')].some((v) => /admin(?!ton)|moderator|administrator/.test(v))) return true;
  // "mod" as a word of its own: split at spaces, dashes and a change to capitals, with any number on the end set aside
  const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').split(/[ _-]+/).filter(Boolean);
  const spelled = words.map((w) => (w.length === 1 ? w : ` ${w} `)).join('').split(' ').filter(Boolean); // "m o d"
  return [...words, ...spelled].some((w) => STAFF_WORD.test(readsAs(w)) || STAFF_WORD.test(readsAs(w.replace(/^\d+|\d+$/g, ''))));
}

/** Letters from other alphabets that pass for ours. */
const TWINS: Record<string, string> = { '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0456': 'i', '\u0501': 'd', '\u043c': 'm', '\u0442': 't', '\u043f': 'n', '\u03b1': 'a', '\u03bf': 'o', '\u03b9': 'i', '\u0251': 'a', '\u0131': 'i' };

/**
 * Chat that is dressed up as the staff badge: a crown or shield, "[Mod]", or a line that opens "Admin John:".
 * Talking about staff ("is a mod on?") is fine.
 */
export function imitatesStaff(text: string): boolean {
  if (/[\u2654\u2655\u265a\u265b\u26e8\u269c\u{1f451}\u{1f6e1}\u{1f531}]/u.test(text)) return true;
  const t = readsAs(text.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase().replace(/[^\x00-\x7f]/g, (c) => TWINS[c] ?? c));
  const word = '(?:a ?d ?m ?[il] ?n(?:istrator)?|m ?o ?d(?:erator)?)';
  return new RegExp(`[\\[({<\u00ab\u3010]\\s*${word}\\s*[\\])}>\u00bb\u3011]`).test(t)
    || new RegExp(`^\\W*(?:world\\W+)?${word}(?![a-z])(?:\\s*[:>\\]|\u2013\u2014-]|[ _][\\w-]{1,12}\\s*:)`).test(t);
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
