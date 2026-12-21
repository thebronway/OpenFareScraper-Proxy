import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '@/services/auth/password';
import { findPasswordProblem, PASSWORD_RULES } from '@/services/auth/passwordRules';

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const { passwordHash, passwordSalt } = await hashPassword('Correct-horse1');
    expect(passwordHash).toMatch(/^[0-9a-f]{128}$/);
    expect(passwordSalt).toMatch(/^[0-9a-f]{32}$/);
    expect(await verifyPassword('Correct-horse1', passwordHash, passwordSalt)).toBe(true);
    expect(await verifyPassword('correct-horse1', passwordHash, passwordSalt)).toBe(false);
  });

  it('uses a new salt each time', async () => {
    const a = await hashPassword('Same-password1');
    const b = await hashPassword('Same-password1');
    expect(a.passwordSalt).not.toBe(b.passwordSalt);
    expect(a.passwordHash).not.toBe(b.passwordHash);
  });

  it('rejects when nothing is stored or the stored hash is malformed', async () => {
    expect(await verifyPassword('Anything-1', null, null)).toBe(false);
    expect(await verifyPassword('Anything-1', 'abcd', 'salt')).toBe(false);
  });
});

describe('password rules', () => {
  it.each([
    ['Short1A', 'at least 10'],
    ['alllowercase1', 'uppercase'],
    ['ALLUPPERCASE1', 'lowercase'],
    ['OnlyLettersHere', 'number or symbol'],
    [`Aa1${'x'.repeat(126)}`, 'cannot exceed'],
  ])('rejects %s', (password, message) => {
    expect(findPasswordProblem(password)).toContain(message);
  });

  it('accepts a password meeting every rule, with a symbol in place of a number', () => {
    expect(findPasswordProblem('Long-enough-pass')).toBeNull();
    expect(findPasswordProblem('Abcdefghi1')).toBeNull();
    expect(PASSWORD_RULES.every((rule) => rule.test('Abcdefghi1'))).toBe(true);
  });
});
