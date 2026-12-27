import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, DatabaseError, USER_IDENTITY_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { IDENTITY_GROUP, IDENTITY_PROVIDER_FAILURE } from './enums/auth.enum';
import { IdentityProviderError } from './identity-provider/identity-provider.error';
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
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const provider = {
    signUp: jest.fn().mockResolvedValue({ subject: 'sub-1' }),
    confirmSignUp: jest.fn().mockResolvedValue(undefined),
    adminConfirmSignUp: jest.fn().mockResolvedValue(undefined),
    addToGroup: jest.fn().mockResolvedValue(undefined),
    deleteUser: jest.fn().mockResolvedValue(undefined),
  };
  const actors = { getApiActorId: jest.fn().mockResolvedValue(API_ACTOR) };
  const config = { auth: { cognito: { autoConfirm } } } as AppConfig;
  const service = new UsersService(
    database as unknown as DatabaseConnection,
    config,
    provider as never,
    actors as never,
  );
  jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  const createProfile = jest.fn().mockResolvedValue(PROFILE_ID);
  return { service, dao, database, provider, createProfile };
}

const registration = {
  persona: BEHAVIOUR_TYPE.CUSTOMER as const,
  email: 'Ada@Example.com ',
  password: 'correct-horse-9',
  fullName: 'Ada Lovelace',
  locale: 'en-US',
};

describe('UsersService.register', () => {
  it('saves the identity, the profile and their link in one transaction, as the API', async () => {
    const { service, dao, database, provider, createProfile } = setup();
    const result = await service.register(registration, createProfile);
    expect(database.runInTransaction).toHaveBeenCalledTimes(1);
    expect(dao.userIdentities.add).toHaveBeenCalledWith(
      expect.objectContaining({
        cognitoSub: 'sub-1',
        email: 'ada@example.com',
        fullName: 'Ada Lovelace',
        locale: 'en-US',
        status: USER_IDENTITY_STATUS.ACTIVE,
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
    expect(provider.signUp).toHaveBeenCalledWith({
      username: 'ada@example.com',
      password: 'correct-horse-9',
      email: 'ada@example.com',
      phoneNumber: undefined,
    });
    expect(provider.addToGroup).toHaveBeenCalledWith('ada@example.com', IDENTITY_GROUP.CUSTOMER);
    expect(result).toEqual({ identity: identityRow(), profileId: PROFILE_ID });
  });

  it('confirms at once only when auto-confirm is on, and otherwise waits for a code', async () => {
    const on = setup(true);
    await on.service.register(registration, on.createProfile);
    expect(on.provider.adminConfirmSignUp).toHaveBeenCalledWith('ada@example.com');

    const off = setup(false);
    await off.service.register(registration, off.createProfile);
    expect(off.provider.adminConfirmSignUp).not.toHaveBeenCalled();
    expect(off.dao.userIdentities.add).toHaveBeenCalledWith(
      expect.objectContaining({ status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION }),
      TRANSACTION,
    );
  });

  it('signs up with a phone number as the username when there is no email', async () => {
    const { service, provider, createProfile } = setup();
    await service.register(
      { persona: BEHAVIOUR_TYPE.CUSTOMER, password: 'x'.repeat(12), phoneNumber: '+14155550123' },
      createProfile,
    );
    expect(provider.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ username: '+14155550123', phoneNumber: '+14155550123' }),
    );
  });

  it('needs an email or a phone number, and does nothing without one', async () => {
    const { service, provider, createProfile } = setup();
    await expect(
      service.register(
        { persona: BEHAVIOUR_TYPE.CUSTOMER, password: 'x'.repeat(12) },
        createProfile,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.USER_CONTACT_REQUIRED });
    expect(provider.signUp).not.toHaveBeenCalled();
  });

  it('refuses a taken email or phone number before touching the identity provider', async () => {
    const email = setup();
    email.dao.userIdentities.getByEmail.mockResolvedValue(identityRow());
    await expect(email.service.register(registration, email.createProfile)).rejects.toMatchObject({
      code: ERROR_CODE.USER_EMAIL_TAKEN,
    });
    expect(email.provider.signUp).not.toHaveBeenCalled();

    const phone = setup();
    phone.dao.userIdentities.getByPhoneNumber.mockResolvedValue(identityRow());
    await expect(
      phone.service.register(
        { persona: BEHAVIOUR_TYPE.CUSTOMER, password: 'x'.repeat(12), phoneNumber: '+14155550123' },
        phone.createProfile,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.USER_PHONE_TAKEN });
  });

  it('maps a user the identity provider already has to the right "taken" code', async () => {
    const exists = new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.USER_EXISTS);
    const byEmail = setup();
    byEmail.provider.signUp.mockRejectedValue(exists);
    await expect(
      byEmail.service.register(registration, byEmail.createProfile),
    ).rejects.toMatchObject({
      code: ERROR_CODE.USER_EMAIL_TAKEN,
    });
    const byPhone = setup();
    byPhone.provider.signUp.mockRejectedValue(exists);
    await expect(
      byPhone.service.register(
        { persona: BEHAVIOUR_TYPE.CUSTOMER, password: 'x'.repeat(12), phoneNumber: '+14155550123' },
        byPhone.createProfile,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.USER_PHONE_TAKEN });
  });

  it('reports a password the provider refuses as a validation error on the password field', async () => {
    const { service, provider, createProfile } = setup();
    provider.signUp.mockRejectedValue(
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
  it('confirms at the provider and marks the identity active, as that identity', async () => {
    const { service, dao, provider } = setup(false);
    dao.userIdentities.getByEmail.mockResolvedValue(identityRow());
    await service.confirm(' Ada@Example.com', '123456');
    expect(provider.confirmSignUp).toHaveBeenCalledWith('Ada@Example.com', '123456');
    expect(dao.userIdentities.getByEmail).toHaveBeenCalledWith('ada@example.com');
    expect(dao.userIdentities.update).toHaveBeenCalledWith(
      IDENTITY_ID,
      { status: USER_IDENTITY_STATUS.ACTIVE },
      IDENTITY_ID,
    );
  });

  it('finds a phone number as well', async () => {
    const { service, dao } = setup(false);
    dao.userIdentities.getByPhoneNumber.mockResolvedValue(identityRow());
    await service.confirm('+14155550123', '1');
    expect(dao.userIdentities.getByPhoneNumber).toHaveBeenCalledWith('+14155550123');
  });

  it('maps a wrong or expired code', async () => {
    const wrong = setup(false);
    wrong.provider.confirmSignUp.mockRejectedValue(
      new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.CODE_MISMATCH),
    );
    await expect(wrong.service.confirm('a@b.co', '0')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID,
    });
    const expired = setup(false);
    expired.provider.confirmSignUp.mockRejectedValue(
      new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.CODE_EXPIRED),
    );
    await expect(expired.service.confirm('a@b.co', '0')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_CONFIRMATION_CODE_EXPIRED,
    });
  });

  it('says so when no user has that identifier', async () => {
    const { service } = setup(false);
    await expect(service.confirm('a@b.co', '1')).rejects.toMatchObject({
      code: ERROR_CODE.USER_NOT_FOUND,
    });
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
