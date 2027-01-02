import type { DatabaseConnection } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  DatabaseError,
  NOTIFICATION_CHANNEL,
  OUTBOX_EVENT_TYPE,
  RESOURCE_TYPE,
  USER_IDENTITY_STATUS,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
} from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { IDENTITY_GROUP, IDENTITY_PROVIDER_FAILURE } from './enums/auth.enum';
import { IdentityProviderError } from './identity-provider/identity-provider.error';
import { VERIFICATION_CODE } from '../verification/enums/verification.enum';
import { UsersService } from './users.service';

const API_ACTOR = 80_000_000_000_001;
const TRANSACTION = { transaction: true };
const IDENTITY_ID = 80_000_000_000_500;
const PROFILE_ID = 90_000_000_000_500;

function identityRow(overrides: Record<string, unknown> = {}) {
  return {
    id: IDENTITY_ID,
    cognitoSub: 'sub-1',
    status: USER_IDENTITY_STATUS.ACTIVE,
    email: 'ada@example.com',
    ...overrides,
  };
}

const CHALLENGE = { id: 1, status: 'PENDING' };

function setup(autoConfirm = true) {
  const dao = {
    userIdentities: {
      add: jest.fn().mockResolvedValue(identityRow()),
      getById: jest.fn().mockResolvedValue(identityRow()),
      getByEmail: jest.fn().mockResolvedValue(undefined),
      getByPhoneNumber: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(identityRow()),
      delete: jest.fn().mockResolvedValue(true),
    },
    userIdentityAssociations: {
      add: jest.fn().mockResolvedValue({ id: 1 }),
      getByIdentityAndType: jest.fn().mockResolvedValue({ id: 7 }),
      delete: jest.fn().mockResolvedValue(true),
    },
    outboxEvents: { add: jest.fn().mockResolvedValue(undefined) },
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const provider = {
    createUser: jest.fn().mockResolvedValue({ subject: 'sub-1' }),
    disableUser: jest.fn().mockResolvedValue(undefined),
    enableUser: jest.fn().mockResolvedValue(undefined),
    addToGroup: jest.fn().mockResolvedValue(undefined),
    deleteUser: jest.fn().mockResolvedValue(undefined),
  };
  const verification = {
    issue: jest.fn().mockResolvedValue({ code: '123456', challenge: CHALLENGE }),
    verify: jest.fn().mockResolvedValue(CHALLENGE),
    consume: jest.fn().mockResolvedValue(true),
  };
  const actors = { getApiActorId: jest.fn().mockResolvedValue(API_ACTOR) };
  const config = { auth: { cognito: { autoConfirm } } } as AppConfig;
  const service = new UsersService(
    database as unknown as DatabaseConnection,
    config,
    provider as never,
    actors as never,
    verification as never,
  );
  jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  const createProfile = jest.fn().mockResolvedValue(PROFILE_ID);
  return { service, dao, database, provider, verification, createProfile };
}

const registration = {
  persona: BEHAVIOUR_TYPE.CUSTOMER as const,
  email: 'Ada@Example.com ',
  password: 'correct-horse-9',
  fullName: 'Ada Lovelace',
  locale: 'en-US',
};

const SUBJECT = {
  resourceType: VERIFICATION_RESOURCE_TYPE.USER_IDENTITY,
  resourceId: IDENTITY_ID,
  purpose: VERIFICATION_PURPOSE.EMAIL_CONFIRMATION,
};

describe('UsersService.register', () => {
  it('saves the identity, the profile and their link in one transaction, as the API', async () => {
    const { service, dao, database, provider, createProfile } = setup(false);
    const result = await service.register(registration, createProfile);
    expect(database.runInTransaction).toHaveBeenCalledTimes(1);
    expect(dao.userIdentities.add).toHaveBeenCalledWith(
      expect.objectContaining({
        cognitoSub: 'sub-1',
        email: 'ada@example.com',
        fullName: 'Ada Lovelace',
        locale: 'en-US',
        status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION,
        createdBy: API_ACTOR,
        updatedBy: API_ACTOR,
      }),
      TRANSACTION,
    );
    expect(createProfile).toHaveBeenCalledWith(TRANSACTION, {
      identity: identityRow(),
      actorId: API_ACTOR,
    });
    expect(dao.userIdentityAssociations.add).toHaveBeenCalledWith(
      expect.objectContaining({
        userIdentityId: IDENTITY_ID,
        resourceType: BEHAVIOUR_TYPE.CUSTOMER,
        resourceId: PROFILE_ID,
        createdBy: API_ACTOR,
      }),
      TRANSACTION,
    );
    expect(provider.createUser).toHaveBeenCalledWith({
      username: 'ada@example.com',
      password: 'correct-horse-9',
      email: 'ada@example.com',
      phoneNumber: undefined,
    });
    expect(provider.addToGroup).toHaveBeenCalledWith('ada@example.com', IDENTITY_GROUP.CUSTOMER);
    expect(result).toEqual({ identity: identityRow(), profileId: PROFILE_ID });
  });

  it('keeps the user disabled at the provider and writes the code event when confirmation is needed', async () => {
    const { service, dao, provider, verification, createProfile } = setup(false);
    await service.register(registration, createProfile);
    expect(provider.disableUser).toHaveBeenCalledWith('ada@example.com');
    expect(verification.issue).toHaveBeenCalledWith(
      SUBJECT,
      { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: API_ACTOR },
      TRANSACTION,
    );
    expect(dao.outboxEvents.add).toHaveBeenCalledTimes(1);
    expect(dao.outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: RESOURCE_TYPE.USER_IDENTITY,
        resourceId: IDENTITY_ID,
        type: OUTBOX_EVENT_TYPE.USER_REGISTERED,
        payload: {
          userIdentityId: String(IDENTITY_ID),
          code: '123456',
          codeMinutes: VERIFICATION_CODE.TTL_MINUTES,
        },
        createdBy: API_ACTOR,
      }),
      TRANSACTION,
    );
  });

  it('with auto-confirm leaves the user enabled, active, with a welcome and no code', async () => {
    const { service, dao, provider, verification, createProfile } = setup(true);
    await service.register(registration, createProfile);
    expect(provider.disableUser).not.toHaveBeenCalled();
    expect(verification.issue).not.toHaveBeenCalled();
    expect(dao.userIdentities.add).toHaveBeenCalledWith(
      expect.objectContaining({ status: USER_IDENTITY_STATUS.ACTIVE }),
      TRANSACTION,
    );
    expect(dao.outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: OUTBOX_EVENT_TYPE.USER_CONFIRMED,
        payload: { userIdentityId: String(IDENTITY_ID) },
      }),
      TRANSACTION,
    );
  });

  it('keeps an optional phone number as an attribute, with the email still the username', async () => {
    const { service, provider, createProfile } = setup();
    await service.register({ ...registration, phoneNumber: ' +14155550123 ' }, createProfile);
    expect(provider.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'ada@example.com', phoneNumber: '+14155550123' }),
    );
  });

  it('refuses a taken email or phone number before touching the identity provider', async () => {
    const email = setup();
    email.dao.userIdentities.getByEmail.mockResolvedValue(identityRow());
    await expect(email.service.register(registration, email.createProfile)).rejects.toMatchObject({
      code: ERROR_CODE.USER_EMAIL_TAKEN,
    });
    expect(email.provider.createUser).not.toHaveBeenCalled();

    const phone = setup();
    phone.dao.userIdentities.getByPhoneNumber.mockResolvedValue(identityRow());
    await expect(
      phone.service.register({ ...registration, phoneNumber: '+14155550123' }, phone.createProfile),
    ).rejects.toMatchObject({ code: ERROR_CODE.USER_PHONE_TAKEN });
    expect(phone.provider.createUser).not.toHaveBeenCalled();
  });

  it('maps a user the identity provider already has to the "email taken" code', async () => {
    const { service, provider, createProfile } = setup();
    provider.createUser.mockRejectedValue(
      new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.USER_EXISTS),
    );
    await expect(service.register(registration, createProfile)).rejects.toMatchObject({
      code: ERROR_CODE.USER_EMAIL_TAKEN,
    });
  });

  it('reports a password the provider refuses as a validation error on the password field', async () => {
    const { service, provider, createProfile } = setup();
    provider.createUser.mockRejectedValue(
      new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED, 'needs a number'),
    );
    await expect(service.register(registration, createProfile)).rejects.toMatchObject({
      code: ERROR_CODE.VALIDATION_FAILED,
      details: [{ field: 'password', message: 'needs a number' }],
    });
  });

  it('removes the identity provider user again when the profile cannot be saved', async () => {
    const { service, provider, createProfile } = setup();
    createProfile.mockRejectedValue(new Error('disk full'));
    await expect(service.register(registration, createProfile)).rejects.toThrow('disk full');
    expect(provider.deleteUser).toHaveBeenCalledWith('ada@example.com');
  });

  it('removes the identity provider user again when the user cannot be disabled', async () => {
    const { service, provider, createProfile } = setup(false);
    provider.disableUser.mockRejectedValue(new Error('provider down'));
    await expect(service.register(registration, createProfile)).rejects.toThrow('provider down');
    expect(provider.deleteUser).toHaveBeenCalledWith('ada@example.com');
  });

  it('turns a duplicate found while saving into the matching "taken" error', async () => {
    const { service, dao, createProfile } = setup();
    dao.userIdentities.add.mockRejectedValue(
      new DatabaseError(ERROR_CODE.DATABASE_DUPLICATE_ENTRY, 'user_identities.add'),
    );
    dao.userIdentities.getByEmail
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(identityRow());
    await expect(service.register(registration, createProfile)).rejects.toMatchObject({
      code: ERROR_CODE.USER_EMAIL_TAKEN,
    });
  });

  it('keeps the original error when the clean-up also fails', async () => {
    const { service, provider, createProfile } = setup();
    createProfile.mockRejectedValue(new Error('disk full'));
    provider.deleteUser.mockRejectedValue(new Error('provider down'));
    await expect(service.register(registration, createProfile)).rejects.toThrow('disk full');
  });
});

describe('UsersService.confirm', () => {
  const pending = () => identityRow({ status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION });

  it('checks the code, enables the provider user, then in one transaction uses the code, activates the identity and writes the welcome event', async () => {
    const { service, dao, database, provider, verification } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(pending());
    const order: string[] = [];
    verification.verify.mockImplementation(async () => {
      order.push('verify');
      return CHALLENGE;
    });
    provider.enableUser.mockImplementation(async () => order.push('enable'));
    database.runInTransaction.mockImplementation(async (work) => {
      order.push('transaction');
      return work(TRANSACTION);
    });
    await service.confirm(' Ada@Example.com', '123456');
    expect(order).toEqual(['verify', 'enable', 'transaction']);
    expect(dao.userIdentities.getByEmail).toHaveBeenCalledWith('ada@example.com');
    expect(verification.verify).toHaveBeenCalledWith(SUBJECT, '123456', IDENTITY_ID);
    expect(provider.enableUser).toHaveBeenCalledWith('ada@example.com');
    expect(verification.consume).toHaveBeenCalledWith(CHALLENGE, IDENTITY_ID, TRANSACTION);
    expect(dao.userIdentities.update).toHaveBeenCalledWith(
      IDENTITY_ID,
      { status: USER_IDENTITY_STATUS.ACTIVE },
      IDENTITY_ID,
      TRANSACTION,
    );
    expect(dao.outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: OUTBOX_EVENT_TYPE.USER_CONFIRMED,
        resourceId: IDENTITY_ID,
        payload: { userIdentityId: String(IDENTITY_ID) },
        createdBy: IDENTITY_ID,
      }),
      TRANSACTION,
    );
  });

  it('finds a phone number as well', async () => {
    const { service, dao } = setup(false);
    dao.userIdentities.getByPhoneNumber.mockResolvedValue(pending());
    await service.confirm('+14155550123', '1');
    expect(dao.userIdentities.getByPhoneNumber).toHaveBeenCalledWith('+14155550123');
  });

  it('answers a wrong code like any other bad code, and changes nothing', async () => {
    const { service, dao, provider, verification } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(pending());
    verification.verify.mockRejectedValue(
      new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'Wrong code'),
    );
    await expect(service.confirm('a@b.co', '0')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    expect(provider.enableUser).not.toHaveBeenCalled();
    expect(dao.userIdentities.update).not.toHaveBeenCalled();
  });

  it('answers the same for an unknown identifier and for a user who is already confirmed', async () => {
    const unknown = setup(false);
    await expect(unknown.service.confirm('a@b.co', '1')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    const active = setup(false);
    active.dao.userIdentities.getByEmail.mockResolvedValue(identityRow());
    await expect(active.service.confirm('a@b.co', '1')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    expect(active.verification.verify).not.toHaveBeenCalled();
  });

  it('leaves the user unconfirmed, with the code still usable, when the provider cannot enable them', async () => {
    const { service, dao, database, provider } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(pending());
    provider.enableUser.mockRejectedValue(new Error('provider down'));
    await expect(service.confirm('a@b.co', '1')).rejects.toThrow('provider down');
    expect(database.runInTransaction).not.toHaveBeenCalled();
  });

  it('refuses a code that was used by another request a moment ago', async () => {
    const { service, dao, verification } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(pending());
    verification.consume.mockResolvedValue(false);
    await expect(service.confirm('a@b.co', '1')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    expect(dao.userIdentities.update).not.toHaveBeenCalled();
  });
});

describe('UsersService.resendConfirmation', () => {
  it('issues a new code and writes the event, as that user', async () => {
    const { service, dao, verification } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(
      identityRow({ status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION }),
    );
    await service.resendConfirmation('Ada@Example.com');
    expect(verification.issue).toHaveBeenCalledWith(
      SUBJECT,
      { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: IDENTITY_ID },
      TRANSACTION,
    );
    expect(dao.outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED,
        payload: expect.objectContaining({ code: '123456' }),
      }),
      TRANSACTION,
    );
  });

  it('does nothing, and says nothing, for an unknown or already confirmed user', async () => {
    const unknown = setup(false);
    await expect(unknown.service.resendConfirmation('a@b.co')).resolves.toBeUndefined();
    const active = setup(false);
    active.dao.userIdentities.getByEmail.mockResolvedValue(identityRow());
    await expect(active.service.resendConfirmation('a@b.co')).resolves.toBeUndefined();
    expect(unknown.verification.issue).not.toHaveBeenCalled();
    expect(active.verification.issue).not.toHaveBeenCalled();
    expect(active.dao.outboxEvents.add).not.toHaveBeenCalled();
  });

  it('writes no event when the code cannot be issued (too soon)', async () => {
    const { service, dao, verification } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(
      identityRow({ status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION }),
    );
    verification.issue.mockRejectedValue(
      new DomainError(ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON, 'soon'),
    );
    await expect(service.resendConfirmation('a@b.co')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON,
    });
    expect(dao.outboxEvents.add).not.toHaveBeenCalled();
  });
});

describe('UsersService identity access', () => {
  it('returns an identity and fails when it is gone', async () => {
    const { service, dao } = setup();
    await expect(service.getIdentity(IDENTITY_ID)).resolves.toMatchObject({ id: IDENTITY_ID });
    dao.userIdentities.getById.mockResolvedValue(undefined);
    await expect(service.getIdentity(IDENTITY_ID)).rejects.toMatchObject({
      code: ERROR_CODE.USER_NOT_FOUND,
    });
  });

  it("updates an identity inside the caller's transaction, as the given actor", async () => {
    const { service, dao } = setup();
    await service.updateIdentity(IDENTITY_ID, { fullName: 'Ada King' }, 5, TRANSACTION as never);
    expect(dao.userIdentities.update).toHaveBeenCalledWith(
      IDENTITY_ID,
      { fullName: 'Ada King' },
      5,
      TRANSACTION,
    );
  });
});

describe('UsersService.delete', () => {
  const user = {
    identityId: IDENTITY_ID,
    cognitoSub: 'sub-1',
    persona: BEHAVIOUR_TYPE.CUSTOMER as const,
  };

  it('soft deletes the link, lets the caller remove its profile, then the identity, then the provider user', async () => {
    const { service, dao, database, provider } = setup();
    const order: string[] = [];
    dao.userIdentityAssociations.delete.mockImplementation(async () => order.push('link'));
    dao.userIdentities.delete.mockImplementation(async () => order.push('identity'));
    await service.delete(user, async (transaction) => {
      expect(transaction).toBe(TRANSACTION);
      order.push('profile');
    });
    expect(database.runInTransaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['link', 'profile', 'identity']);
    expect(dao.userIdentityAssociations.delete).toHaveBeenCalledWith(7, IDENTITY_ID, TRANSACTION);
    expect(dao.userIdentities.delete).toHaveBeenCalledWith(IDENTITY_ID, IDENTITY_ID, TRANSACTION);
    expect(provider.deleteUser).toHaveBeenCalledWith('sub-1');
  });

  it('still succeeds when the provider user cannot be removed, and logs it for clean-up', async () => {
    const { service, provider } = setup();
    provider.deleteUser.mockRejectedValue(new Error('provider down'));
    await expect(service.delete(user, async () => undefined)).resolves.toBeUndefined();
    expect(service['logger'].error).toHaveBeenCalledWith(expect.stringContaining('sub-1'));
  });

  it('removes nothing from the provider when the database part fails', async () => {
    const { service, provider } = setup();
    await expect(service.delete(user, () => Promise.reject(new Error('db down')))).rejects.toThrow(
      'db down',
    );
    expect(provider.deleteUser).not.toHaveBeenCalled();
  });
});
