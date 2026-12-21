import { z } from 'zod';
import { findPasswordProblem, PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH, USERNAME_PATTERN } from './passwordRules';

const newPasswordSchema = z.string().superRefine((password, ctx) => {
  const problem = findPasswordProblem(password);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

const newUsernameSchema = z
  .string()
  .trim()
  .min(1, 'Username is required.')
  .max(USERNAME_MAX_LENGTH, `Username cannot exceed ${USERNAME_MAX_LENGTH} characters.`)
  .regex(USERNAME_PATTERN, 'Username may use letters, numbers, and . _ @ - only.');

export const authActionSchema = z
  .discriminatedUnion('action', [
    z.object({
      action: z.literal('setup'),
      username: newUsernameSchema,
      password: newPasswordSchema,
      confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
    }),
    z.object({
      action: z.literal('login'),
      username: z.string().trim().min(1, 'Username is required.').max(USERNAME_MAX_LENGTH),
      password: z.string().min(1, 'Password is required.').max(PASSWORD_MAX_LENGTH),
    }),
    z.object({ action: z.literal('logout') }),
    z.object({
      action: z.literal('updateCredentials'),
      username: newUsernameSchema,
      currentPassword: z.string().min(1, 'Current password is required.').max(PASSWORD_MAX_LENGTH),
      newPassword: newPasswordSchema,
      confirmNewPassword: z.string().max(PASSWORD_MAX_LENGTH),
    }),
  ])
  .superRefine((data, ctx) => {
    if (data.action === 'setup' && data.password !== data.confirmPassword) {
      ctx.addIssue({ code: 'custom', message: 'Passwords do not match.', path: ['confirmPassword'] });
    }
    if (data.action === 'updateCredentials' && data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({ code: 'custom', message: 'Passwords do not match.', path: ['confirmNewPassword'] });
    }
  });

export type AuthAction = z.infer<typeof authActionSchema>;
