import { createHmac } from 'node:crypto';
import {
  NOTIFICATION_CHANNEL,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
  VERIFICATION_STATUS,
} from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { VerificationService } from './verification.service';

const PEPPER = 'test-pepper-test-pepper';
const ACTOR = 7;
const TRANSACTION = { transaction: true } as never;
const SUBJECT = {
  resourceType: VERIFICATION_RESOURCE_TYPE.USER_IDENTITY,
  resourceId: 42,
  purpose: VERIFICATION_PURPOSE.EMAIL_CONFIRMATION,
};
const NOW = new Date('2027-01-01T10:00:00Z');
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000);
const seconds = (count: number) => new Date(NOW.getTime() + count * 1_000);

const hashOf = (code: string) =>
  createHmac('sha256', PEPPER).update(`USER_IDENTITY:42:EMAIL_CONFIRMATION:${code}`).digest('hex');

function challenge(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    status: VERIFICATION_STATUS.PENDING,
    codeHash: hashOf('123456'),
    attempts: 0,
    maxAttempts: 5,
    sendCount: 1,
    lastSentAt: NOW,
    expiresAt: minutes(10),
    ...overrides,
  };
}

function setup(latest?: Record<string, unknown>) {
  const dao = {
    getLatest: jest.fn().mockResolvedValue(latest),
    add: jest.fn((row: Record<string, unknown>, transaction?: unknown) => {
      void transaction;
      return Promise.resolve({ id: 2, ...row });
    }),
    update: jest.fn().mockResolvedValue(true),
    updateAttempts: jest.fn().mockResolvedValue(1),
  };
  const database = { dao: { verificationChallenges: dao } };
  const config = { auth: { verificationPepper: PEPPER } };
  const service = new VerificationService(database as never, config as never);
  return { service, dao };
}

describe('VerificationService.issue', () => {
  it('makes a six digit code, stores only its hash, and says when it ends', async () => {
    const { service, dao } = setup();
    const issued = await service.issue(
      SUBJECT,
      { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR },
      TRANSACTION,
      NOW,
    );
    expect(issued.code).toMatch(/^\d{6}$/);
    expect(issued.expiresAt).toEqual(minutes(10));
    const row = dao.add.mock.calls[0][0];
    expect(row).toMatchObject({
      ...SUBJECT,
      channel: NOTIFICATION_CHANNEL.EMAIL,
      maxAttempts: 5,
      sendCount: 1,
      lastSentAt: NOW,
      expiresAt: minutes(10),
      createdBy: ACTOR,
      updatedBy: ACTOR,
    });
    expect(row.codeHash).toBe(hashOf(issued.code));
    expect(JSON.stringify(row)).not.toContain(issued.code);
    expect(dao.add.mock.calls[0][1]).toBe(TRANSACTION);
  });

  it('gives different codes, not a fixed one', async () => {
    const { service } = setup();
    const options = { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR };
    const codes = new Set<string>();
    for (let count = 0; count < 20; count++) {
      codes.add((await service.issue(SUBJECT, options, TRANSACTION, NOW)).code);
    }
    expect(codes.size).toBeGreaterThan(1);
  });

  it('replaces a pending code once the cooldown has passed, and counts the send', async () => {
    const { service, dao } = setup(challenge({ sendCount: 2 }));
    await service.issue(
      SUBJECT,
      { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR },
      TRANSACTION,
      seconds(61),
    );
    expect(dao.update).toHaveBeenCalledWith(
      1,
      { status: VERIFICATION_STATUS.SUPERSEDED },
      ACTOR,
      TRANSACTION,
    );
    expect(dao.add).toHaveBeenCalledWith(expect.objectContaining({ sendCount: 3 }), TRANSACTION);
  });

  it('refuses a new code within a minute of the last one', async () => {
    const { service, dao } = setup(challenge());
    await expect(
      service.issue(
        SUBJECT,
        { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR },
        TRANSACTION,
        seconds(30),
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON });
    expect(dao.add).not.toHaveBeenCalled();
    expect(dao.update).not.toHaveBeenCalled();
  });

  it('refuses a sixth code within the hour, and starts counting again after it', async () => {
    const { service, dao } = setup(challenge({ sendCount: 5 }));
    const options = { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR };
    await expect(service.issue(SUBJECT, options, TRANSACTION, minutes(30))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_RESEND_LIMIT,
    });
    await service.issue(SUBJECT, options, TRANSACTION, minutes(61));
    expect(dao.add).toHaveBeenCalledWith(expect.objectContaining({ sendCount: 1 }), TRANSACTION);
  });

  it('does not touch a code that is no longer pending', async () => {
    const { service, dao } = setup(challenge({ status: VERIFICATION_STATUS.LOCKED }));
    await service.issue(
      SUBJECT,
      { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: ACTOR },
      TRANSACTION,
      seconds(61),
    );
    expect(dao.update).not.toHaveBeenCalled();
    expect(dao.add).toHaveBeenCalled();
  });
});

describe('VerificationService.verify', () => {
  it('returns the challenge for the right code', async () => {
    const { service } = setup(challenge());
    await expect(service.verify(SUBJECT, '123456', ACTOR, seconds(5))).resolves.toMatchObject({
      id: 1,
    });
  });

  it('counts a wrong code and says it is wrong', async () => {
    const { service, dao } = setup(challenge());
    await expect(service.verify(SUBJECT, '000000', ACTOR, seconds(5))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    expect(dao.updateAttempts).toHaveBeenCalledWith(1, ACTOR);
    expect(dao.update).not.toHaveBeenCalled();
  });

  it('locks the code at the fifth wrong guess', async () => {
    const { service, dao } = setup(challenge({ attempts: 4 }));
    dao.updateAttempts.mockResolvedValue(5);
    await expect(service.verify(SUBJECT, '000000', ACTOR, seconds(5))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_LOCKED,
    });
    expect(dao.update).toHaveBeenCalledWith(1, { status: VERIFICATION_STATUS.LOCKED }, ACTOR);
  });

  it('refuses even the right code once locked, without counting', async () => {
    const { service, dao } = setup(challenge({ status: VERIFICATION_STATUS.LOCKED }));
    await expect(service.verify(SUBJECT, '123456', ACTOR, seconds(5))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_LOCKED,
    });
    expect(dao.updateAttempts).not.toHaveBeenCalled();
  });

  it('marks an old code expired and says so, even for the right code', async () => {
    const { service, dao } = setup(challenge());
    await expect(service.verify(SUBJECT, '123456', ACTOR, minutes(11))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_EXPIRED,
    });
    expect(dao.update).toHaveBeenCalledWith(1, { status: VERIFICATION_STATUS.EXPIRED }, ACTOR);
  });

  it.each([VERIFICATION_STATUS.VERIFIED, VERIFICATION_STATUS.SUPERSEDED])(
    'refuses a code that is %s',
    async (status) => {
      const { service } = setup(challenge({ status }));
      await expect(service.verify(SUBJECT, '123456', ACTOR, seconds(5))).rejects.toMatchObject({
        code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
      });
    },
  );

  it('refuses when no code was ever sent', async () => {
    const { service } = setup(undefined);
    await expect(service.verify(SUBJECT, '123456', ACTOR)).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
  });

  it('does not accept a code made for another subject', async () => {
    const { service } = setup(challenge());
    await expect(
      service.verify({ ...SUBJECT, resourceId: 43 }, '123456', ACTOR, seconds(5)),
    ).rejects.toMatchObject({ code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID });
  });
});

describe('VerificationService.consume', () => {
  it('marks the code used in the transaction and says whether it did', async () => {
    const { service, dao } = setup();
    await expect(service.consume(challenge() as never, ACTOR, TRANSACTION, NOW)).resolves.toBe(
      true,
    );
    expect(dao.update).toHaveBeenCalledWith(
      1,
      { status: VERIFICATION_STATUS.VERIFIED, consumedAt: NOW },
      ACTOR,
      TRANSACTION,
    );
    dao.update.mockResolvedValue(false);
    await expect(service.consume(challenge() as never, ACTOR, TRANSACTION)).resolves.toBe(false);
  });
});
