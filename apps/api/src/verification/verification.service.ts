import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, Transaction, VerificationChallengeRow } from '@datastore';
import { VERIFICATION_STATUS } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import {
  TIME_UNIT,
  VERIFICATION_CODE,
  VERIFICATION_GUESS,
  VERIFICATION_RESEND,
  VERIFICATION_WINDOW,
} from './enums/verification.enum';
import type {
  IssuedCode,
  IssueOptions,
  VerificationSubject,
} from './interfaces/verification.interface';

/**
 * One-time codes that prove something to us (an email address now; a password reset or a new
 * email later: a new `VERIFICATION_PURPOSE` and no new table). It only creates and checks codes.
 * Sending one is the caller's business, through an outbox event in the same transaction.
 *
 * - A code is six digits, valid for ten minutes, stored only as an HMAC with a server secret.
 * - Only one code per subject and purpose can be pending. Asking for another replaces the old one.
 * - Five wrong guesses lock the code; a new code has to be asked for.
 * - A new code cannot be asked for within a minute of the last one, nor more than five times an hour.
 */
@Injectable()
export class VerificationService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Makes a new pending code, replacing any pending one. Call it inside the caller's transaction. */
  async issue(
    subject: VerificationSubject,
    options: IssueOptions,
    transaction: Transaction,
    now: Date = new Date(),
  ): Promise<IssuedCode> {
    const { verificationChallenges } = this.database.dao;
    const previous = await verificationChallenges.getLatest(
      subject.resourceType,
      subject.resourceId,
      subject.purpose,
      transaction,
    );
    const sendCount = this.nextSendCount(previous, now);
    if (previous?.status === VERIFICATION_STATUS.PENDING) {
      await verificationChallenges.update(
        previous.id,
        { status: VERIFICATION_STATUS.SUPERSEDED },
        options.actorId,
        transaction,
      );
    }
    const code = this.generateCode();
    const expiresAt = new Date(
      now.getTime() + VERIFICATION_CODE.TTL_MINUTES * TIME_UNIT.MILLIS_PER_MINUTE,
    );
    const challenge = await verificationChallenges.add(
      {
        ...subject,
        channel: options.channel,
        codeHash: this.hash(subject, code),
        maxAttempts: VERIFICATION_GUESS.MAX_WRONG,
        sendCount,
        lastSentAt: now,
        expiresAt,
        createdBy: options.actorId,
        updatedBy: options.actorId,
      },
      transaction,
    );
    return { code, challenge, expiresAt };
  }

  /**
   * Checks a code and returns its challenge; the caller then calls `consume` in its own
   * transaction. A wrong guess is counted and kept even though this throws.
   */
  async verify(
    subject: VerificationSubject,
    code: string,
    actorId: number,
    now: Date = new Date(),
  ): Promise<VerificationChallengeRow> {
    const { verificationChallenges } = this.database.dao;
    const challenge = await verificationChallenges.getLatest(
      subject.resourceType,
      subject.resourceId,
      subject.purpose,
    );
    if (!challenge || challenge.status === VERIFICATION_STATUS.VERIFIED) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'No code to check');
    }
    if (challenge.status === VERIFICATION_STATUS.LOCKED) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_LOCKED, 'Code is locked');
    }
    if (challenge.status === VERIFICATION_STATUS.EXPIRED || challenge.expiresAt <= now) {
      if (challenge.status === VERIFICATION_STATUS.PENDING) {
        await verificationChallenges.update(
          challenge.id,
          { status: VERIFICATION_STATUS.EXPIRED },
          actorId,
        );
      }
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_EXPIRED, 'Code expired');
    }
    if (challenge.status !== VERIFICATION_STATUS.PENDING) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'Code was replaced');
    }
    if (!this.matches(subject, code, challenge.codeHash)) {
      const attempts = await verificationChallenges.updateAttempts(challenge.id, actorId);
      if (attempts >= challenge.maxAttempts) {
        await verificationChallenges.update(
          challenge.id,
          { status: VERIFICATION_STATUS.LOCKED },
          actorId,
        );
        throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_LOCKED, 'Code is locked');
      }
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'Wrong code');
    }
    return challenge;
  }

  /** Marks a checked code as used, in the caller's transaction. False if it was already used. */
  async consume(
    challenge: VerificationChallengeRow,
    actorId: number,
    transaction: Transaction,
    now: Date = new Date(),
  ): Promise<boolean> {
    return this.database.dao.verificationChallenges.update(
      challenge.id,
      { status: VERIFICATION_STATUS.VERIFIED, consumedAt: now },
      actorId,
      transaction,
    );
  }

  private nextSendCount(previous: VerificationChallengeRow | undefined, now: Date): number {
    if (!previous) {
      return 1;
    }
    const sinceLast = now.getTime() - previous.lastSentAt.getTime();
    if (sinceLast < VERIFICATION_RESEND.COOLDOWN_SECONDS * TIME_UNIT.MILLIS_PER_SECOND) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON, 'Code sent a moment ago');
    }
    if (sinceLast >= VERIFICATION_WINDOW.RESEND_MINUTES * TIME_UNIT.MILLIS_PER_MINUTE) {
      return 1;
    }
    if (previous.sendCount >= VERIFICATION_RESEND.MAX_PER_WINDOW) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_RESEND_LIMIT, 'Too many codes asked for');
    }
    return previous.sendCount + 1;
  }

  private generateCode(): string {
    return randomInt(0, 10 ** VERIFICATION_CODE.LENGTH)
      .toString()
      .padStart(VERIFICATION_CODE.LENGTH, '0');
  }

  private hash(subject: VerificationSubject, code: string): string {
    return createHmac('sha256', this.config.auth.verificationPepper)
      .update(`${subject.resourceType}:${subject.resourceId}:${subject.purpose}:${code}`)
      .digest('hex');
  }

  private matches(subject: VerificationSubject, code: string, storedHash: string): boolean {
    const given = Buffer.from(this.hash(subject, code));
    const stored = Buffer.from(storedHash);
    return given.length === stored.length && timingSafeEqual(given, stored);
  }
}
