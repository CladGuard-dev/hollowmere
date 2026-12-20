import { z } from 'zod';

export const DisplayName = z
  .string()
  .trim()
  .min(3)
  .max(12)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*[A-Za-z0-9]$/, 'letters, numbers, spaces, - and _ only');
export const Email = z.string().trim().toLowerCase().email().max(254);
export const Password = z.string().min(10).max(128);

export const RegisterBody = z.object({ email: Email, password: Password, displayName: DisplayName });
export const LoginBody = z.object({ email: Email, password: z.string().min(1).max(128) });
export const VerifyEmailBody = z.object({ token: z.string().min(20).max(200) });
export const RequestResetBody = z.object({ email: Email });
export const ResetPasswordBody = z.object({ token: z.string().min(20).max(200), password: Password });
