import { getDb } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { resetAdminPassword } from '@/services/auth/resetPassword';
import { PASSWORD_RULES } from '@/services/auth/passwordRules';

/**
 * Resets the admin password:
 *   docker exec -it openfarescraper-proxy node dist/reset-password.cjs
 * Input is hidden on a terminal. Without one, the password is read twice from standard input.
 */

// docker exec runs as root. Switch to the node user so the database files keep their owner.
if (process.getuid?.() === 0 && process.setgid && process.setuid) {
  process.setgid('node');
  process.setuid('node');
}

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          stdin.setRawMode(false);
          process.stdout.write('\nCancelled. The password was not changed.\n');
          process.exit(130);
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
        } else if (char >= ' ') {
          value += char;
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function readPipedLines(): Promise<string[]> {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk;
  return text.split(/\r?\n/);
}

async function main(): Promise<void> {
  const db = getDb();
  const { username } = getAuthConfig(db);
  console.log('OpenFareScraper-Proxy admin password reset');
  console.log(`Username: ${username}`);
  console.log(`Rules: ${PASSWORD_RULES.map((rule) => rule.label).join(', ')}`);

  let password: string;
  let confirmPassword: string;
  if (process.stdin.isTTY) {
    password = await readHidden('New password: ');
    confirmPassword = await readHidden('Confirm new password: ');
  } else {
    [password = '', confirmPassword = ''] = await readPipedLines();
  }

  const result = await resetAdminPassword(db, password, confirmPassword, Date.now());
  db.close();
  if (!result.ok) {
    console.error(`Error: ${result.error} The password was not changed.`);
    process.exit(1);
  }
  console.log(
    `Password changed for ${result.username}. Signed out ${result.sessionsRevoked} session(s).`
  );
}

main().catch((error) => {
  console.error('Error: the password could not be reset.', error);
  process.exit(1);
});
