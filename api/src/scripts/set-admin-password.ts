import 'reflect-metadata';
import bcrypt from 'bcryptjs';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppModule } from '../app.module';
import { AccessCodeEntity } from '../database/entities';
import { UserRole } from '../common/enums';

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 12;

// Key codes compared by charCodeAt rather than escape-sequence literals, so
// no non-printable bytes sit in this file.
const ENTER_CODES = [10, 13]; // \n, \r
const EOT_CODE = 4; // Ctrl-D
const ETX_CODE = 3; // Ctrl-C
const BACKSPACE_CODES = [8, 127]; // \b, DEL

/**
 * One-off CLI to set (or provision) an organiser/super-admin login's
 * password. Replaces the deleted numeric-code seeding in auth.service.ts —
 * this is now the only way to create or rotate an admin login.
 *
 * The password is read from stdin, never from argv — a positional shell
 * argument lands in shell history and is visible to any other user on the
 * box via `ps`/`/proc`, which a password never should be.
 *
 * Interactive (masked — nothing is echoed to the terminal):
 *   node dist/scripts/set-admin-password.js "Aija" super_admin
 *   Password: ****************
 *
 * Piped (CI/scripted — no masking, since there's no terminal to mask):
 *   printf '%s' "$PASSWORD" | node dist/scripts/set-admin-password.js "Aija" super_admin
 *
 * The role argument is only used the first time a label is provisioned; it
 * is ignored (and the row's existing role kept) on every later re-run for
 * the same label, so rotating a password can't accidentally reassign who the
 * login belongs to. Setting a password always bumps `tokenVersion`, which
 * invalidates every JWT already issued to that login (see admin.guard.ts).
 */
function readPassword(): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;

    if (!stdin.isTTY) {
      // Piped input (e.g. a CI secret store): read everything, drop one
      // trailing newline if present.
      let data = '';
      stdin.setEncoding('utf8');
      stdin.on('data', (chunk) => { data += chunk; });
      stdin.on('end', () => resolve(data.replace(/\r?\n$/, '')));
      stdin.on('error', reject);
      return;
    }

    process.stdout.write('Password: ');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let input = '';
    const onData = (char: string) => {
      const code = char.charCodeAt(0);
      if (ENTER_CODES.includes(code) || code === EOT_CODE) {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(input);
        return;
      }
      if (code === ETX_CODE) {
        stdin.setRawMode(false);
        process.stdout.write('\n');
        process.exit(1);
      }
      if (BACKSPACE_CODES.includes(code)) {
        input = input.slice(0, -1);
        return;
      }
      input += char;
    };
    stdin.on('data', onData);
  });
}

async function run() {
  const [, , label, roleArg] = process.argv;
  if (!label) {
    console.error('Usage: node dist/scripts/set-admin-password.js <label> [super_admin|organizer]');
    console.error('The password is read from stdin (prompted if interactive), not passed as an argument.');
    process.exit(1);
  }

  const password = await readPassword();
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const codes = app.get<Repository<AccessCodeEntity>>(getRepositoryToken(AccessCodeEntity));

  try {
    let row = await codes.findOne({ where: { label } });

    if (row && row.role === UserRole.Guest) {
      console.error(`"${label}" is a guest login, not an admin login. Refusing to set a password on it.`);
      process.exitCode = 1;
      return;
    }

    if (!row) {
      const role = roleArg === UserRole.Organizer
        ? UserRole.Organizer
        : roleArg === UserRole.SuperAdmin
          ? UserRole.SuperAdmin
          : null;
      if (!role) {
        console.error(`No login named "${label}" exists yet. Pass a role to create one: super_admin or organizer.`);
        process.exitCode = 1;
        return;
      }
      // `code` stays required + unique by the existing schema, but is no
      // longer a usable credential for admin roles once passwordHash is set
      // (see auth.service.ts) — a random placeholder just satisfies the column.
      let placeholderCode: string | null = null;
      for (let attempt = 0; attempt < 5 && !placeholderCode; attempt++) {
        const candidate = String(Math.floor(1000 + Math.random() * 9000));
        const clash = await codes.findOne({ where: { code: candidate } });
        if (!clash) placeholderCode = candidate;
      }
      if (!placeholderCode) {
        console.error('Could not allocate a placeholder code, try again.');
        process.exitCode = 1;
        return;
      }
      row = codes.create({ label, code: placeholderCode, role, attending: true, active: true, tokenVersion: 0 });
    }

    row.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    row.tokenVersion = (row.tokenVersion ?? 0) + 1;
    await codes.save(row);
    console.log(`Password set for "${row.label}" (${row.role}). tokenVersion is now ${row.tokenVersion} — every session issued before this is now invalid.`);
  } finally {
    await app.close();
  }
}

run()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error) => { console.error(error); process.exit(1); });
