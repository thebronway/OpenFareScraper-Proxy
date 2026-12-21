/** Admin password rules, the same as OpenFareScraper's. Shared by the server and the setup form. */
export const PASSWORD_MIN_LENGTH = 10;
/** A cap keeps scrypt's work per request bounded. */
export const PASSWORD_MAX_LENGTH = 128;
export const USERNAME_MAX_LENGTH = 64;
/** Letters, numbers and . _ @ - only. */
export const USERNAME_PATTERN = /^[A-Za-z0-9._@-]+$/;

export interface PasswordRule {
  label: string;
  message: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    label: `${PASSWORD_MIN_LENGTH}+ characters`,
    message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    label: 'Uppercase letter',
    message: 'Password must include at least one uppercase letter.',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    label: 'Lowercase letter',
    message: 'Password must include at least one lowercase letter.',
    test: (password) => /[a-z]/.test(password),
  },
  {
    label: 'Number or symbol',
    message: 'Password must include at least one number or symbol.',
    test: (password) => /[^A-Za-z]/.test(password),
  },
];

/** Returns the first rule the password breaks, or null if it meets them all. */
export function findPasswordProblem(password: string): string | null {
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password cannot exceed ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return PASSWORD_RULES.find((rule) => !rule.test(password))?.message ?? null;
}
