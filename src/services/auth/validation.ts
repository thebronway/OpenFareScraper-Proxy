import { z } from 'zod';
import { findPasswordProblem, PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH } from './passwordRules';

const newPasswordSchema = z.string().superRefine((password, ctx) => {
  const problem = findPasswordProblem(password);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

export const authActionSchema = z
  .discriminatedUnion('action', [
    z.object({
      action: z.literal('setup'),
      username: z
        .string()
        .trim()
        .min(1, 'Username is required.')
        .max(USERNAME_MAX_LENGTH, `Username cannot exceed ${USERNAME_MAX_LENGTH} characters.`)
        .regex(/^[A-Za-z0-9._@-]+$/, 'Username may use letters, numbers, and . _ @ - only.'),
      password: newPasswordSchema,
      confirmPassword: z.string().max(PASSWORD_MAX_LENGTH),
    }),
    z.object({
      action: z.literal('login'),
      username: z.string().trim().min(1, 'Username is required.').max(USERNAME_MAX_LENGTH),
      password: z.string().min(1, 'Password is required.').max(PASSWORD_MAX_LENGTH),
    }),
    z.object({ action: z.literal('logout') }),
  ])
  .superRefine((data, ctx) => {
    if (data.action === 'setup' && data.password !== data.confirmPassword) {
      ctx.addIssue({ code: 'custom', message: 'Passwords do not match.', path: ['confirmPassword'] });
    }
  });

export type AuthAction = z.infer<typeof authActionSchema>;
