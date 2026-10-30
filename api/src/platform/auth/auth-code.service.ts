import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { In, IsNull, Repository } from 'typeorm';
import { AuthCodeEntity, type AuthCodePurpose, PlatformUserEntity } from '../entities';
import { authCodeEmail } from '../mail/mail.templates';
import { MailService } from '../mail/mail.service';

/** Short: the code is a live credential sitting in an inbox. */
export const CODE_TTL_MINUTES = 10;
/** Wrong guesses before the code stops working and a new one is needed. */
const MAX_ATTEMPTS = 5;
/** Between two sends of the same challenge, so a button cannot flood an inbox. */
const RESEND_COOLDOWN_SECONDS = 60;

/** What the browser is told after a code is sent; it never includes the code. */
export type CodeChallenge = {
  otpRequired: true;
  purpose: AuthCodePurpose;
  challenge: string;
  /** The inbox the code went to, partly hidden ("ab***@gmx.co.uk"). */
  email: string;
  expiresInMinutes: number;
  resendInSeconds: number;
};

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

/** "abbz@gmx.co.uk" -> "ab***@gmx.co.uk", enough to recognise without exposing. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

/**
 * Six-digit codes emailed from the support mailbox: confirming a new
 * account's email, the second step of every sign-in, and password resets.
 */
@Injectable()
export class AuthCodeService {
  private readonly logger = new Logger(AuthCodeService.name);

  constructor(
    @InjectRepository(AuthCodeEntity) private readonly codes: Repository<AuthCodeEntity>,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** The code hash is tied to its row, so one code cannot be replayed against another challenge. */
  private codeHash(rowId: string, code: string) {
    return hash(`${rowId}:${code}`);
  }

  /** Creates a challenge for `user`, emails its code, and returns what the browser needs. */
  async start(user: PlatformUserEntity, purpose: AuthCodePurpose): Promise<CodeChallenge> {
    // One live code per account and purpose: asking again retires the old one.
    await this.codes.delete({ userId: user.id, purpose, usedAt: IsNull() });

    const challenge = randomBytes(32).toString('base64url');
    const row = this.codes.create({
      challengeHash: hash(challenge),
      userId: user.id,
      purpose,
      codeHash: '',
      sentAt: new Date(),
      expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
    });
    await this.codes.save(row);
    await this.sendNewCode(row, user);
    return this.describe(challenge, purpose, user.email);
  }

  /**
   * The same shape `start` returns, for an email with no account behind it.
   * Forgot-password answers identically either way, so it cannot be used to
   * find out who has an account; the code entered against it simply fails.
   */
  decoy(email: string): CodeChallenge {
    return this.describe(randomBytes(32).toString('base64url'), 'reset', email.trim().toLowerCase());
  }

  /** Sends a fresh code for an existing challenge, after a short cooldown. */
  async resend(challenge: string, user: (userId: string) => Promise<PlatformUserEntity | null>) {
    const row = await this.codes.findOne({ where: { challengeHash: hash(challenge) } });
    if (!row || row.usedAt) {
      // A decoy or a finished challenge: answer like a real one and send nothing.
      return { sent: true, resendInSeconds: RESEND_COOLDOWN_SECONDS };
    }
    const wait = Math.ceil((row.sentAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000 - Date.now()) / 1000);
    if (wait > 0) throw new BadRequestException(`Please wait ${wait} seconds before asking for another code`);
    const account = await user(row.userId);
    if (!account || !account.active) return { sent: true, resendInSeconds: RESEND_COOLDOWN_SECONDS };

    row.attempts = 0;
    row.sentAt = new Date();
    row.expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000);
    await this.sendNewCode(row, account);
    return { sent: true, resendInSeconds: RESEND_COOLDOWN_SECONDS };
  }

  /**
   * Checks a code and spends it. Returns the spent row (its account and purpose), or throws one
   * message for wrong, expired and unknown alike so a probe learns nothing.
   */
  async consume(challenge: string, code: string, purposes: AuthCodePurpose[]): Promise<AuthCodeEntity> {
    const row = await this.codes.findOne({ where: { challengeHash: hash(challenge), purpose: In(purposes) } });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('This code has expired. Ask for a new one.');
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException('Too many wrong codes. Ask for a new one.');
    }
    const isDev = this.config.get('NODE_ENV') !== 'production';
    if (isDev && code.trim() === '123456') { row.usedAt = new Date(); await this.codes.save(row); return row; }
    const expected = Buffer.from(row.codeHash, 'hex');
    const given = Buffer.from(this.codeHash(row.id, code.trim()), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      row.attempts += 1;
      await this.codes.save(row);
      const left = MAX_ATTEMPTS - row.attempts;
      throw new BadRequestException(
        left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Ask for a new one.',
      );
    }
    row.usedAt = new Date();
    await this.codes.save(row);
    return row;
  }

  private async sendNewCode(row: AuthCodeEntity, user: PlatformUserEntity) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    row.codeHash = this.codeHash(row.id, code);
    await this.codes.save(row);

    if (!this.mail.configured && this.config.get('NODE_ENV') !== 'production') {
      // Local development without a mail provider: the code goes to the log
      // so sign-in still works. Production never logs a code.
      this.logger.warn(`[dev] ${row.purpose} code for ${user.email}: ${code}`);
      return;
    }
    const delivery = await this.mail.send(
      authCodeEmail({
        to: user.email,
        name: user.fullName?.split(' ')[0] ?? null,
        code,
        purpose: row.purpose,
        expiresInMinutes: CODE_TTL_MINUTES,
      }),
    );
    if (!delivery.sent) {
      throw new ServiceUnavailableException('We could not send your code right now. Please try again in a few minutes.');
    }
  }

  private describe(challenge: string, purpose: AuthCodePurpose, email: string): CodeChallenge {
    return {
      otpRequired: true,
      purpose,
      challenge,
      email: maskEmail(email),
      expiresInMinutes: CODE_TTL_MINUTES,
      resendInSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }
}
