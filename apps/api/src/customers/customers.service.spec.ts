import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, USER_IDENTITY_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { CustomersService } from './customers.service';

const API_ACTOR = 80_000_000_000_001;
const SESSION = {
  identityId: 80_000_000_000_500,
  customerId: 90_000_000_000_500,
  cognitoSub: 'sub-1',
};
const TRANSACTION = { transaction: true };
const identity = {
  id: SESSION.identityId,
  status: USER_IDENTITY_STATUS.ACTIVE,
  email: 'ada@example.com',
  phoneNumber: null,
  fullName: 'Ada Lovelace',
  dateOfBirth: null,
  locale: 'en-US',
  currencyCode: null,
  timeZone: null,
};
const customer = {
  id: SESSION.customerId,
  marketingOptIn: false,
  notifyByEmail: true,
  notifyBySms: false,
};

function setup() {
  const dao = {
    customers: {
      add: jest.fn().mockResolvedValue(customer),
      getById: jest.fn().mockResolvedValue(customer),
      update: jest.fn().mockResolvedValue(customer),
      delete: jest.fn().mockResolvedValue(true),
    },
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const users = {
    register: jest.fn(
      async (
        _input: unknown,
        createProfile: (transaction: unknown, context: unknown) => Promise<number>,
      ) => {
        const profileId = await createProfile(TRANSACTION, { identity, actorId: API_ACTOR });
        return { identity, profileId };
      },
    ),
    confirm: jest.fn().mockResolvedValue(undefined),
    getIdentity: jest.fn().mockResolvedValue(identity),
    updateIdentity: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn(
      async (_user: unknown, removeProfile: (transaction: unknown) => Promise<void>) =>
        removeProfile(TRANSACTION),
    ),
  };
  const service = new CustomersService(database as unknown as DatabaseConnection, users as never);
  return { service, dao, database, users };
}

describe('CustomersService.register', () => {
  it('asks the users service to register a customer, adds the customer row as part of it, and returns its id', async () => {
    const { service, dao, users } = setup();
    const customerId = await service.register({
      email: 'ada@example.com',
      password: 'correct-horse-9',
      fullName: 'Ada Lovelace',
      locale: 'en-US',
      marketingOptIn: true,
    });
    expect(users.register).toHaveBeenCalledWith(
      expect.objectContaining({
        persona: BEHAVIOUR_TYPE.CUSTOMER,
        email: 'ada@example.com',
        password: 'correct-horse-9',
        fullName: 'Ada Lovelace',
        locale: 'en-US',
      }),
      expect.any(Function),
    );
    expect(dao.customers.add).toHaveBeenCalledWith(
      {
        createdBy: API_ACTOR,
        updatedBy: API_ACTOR,
        marketingOptIn: true,
        notifyByEmail: undefined,
        notifyBySms: undefined,
      },
      TRANSACTION,
    );
    expect(customerId).toBe(SESSION.customerId);
  });

  it('does not put the customer details in the user registration, only the customer row', async () => {
    const { service, users } = setup();
    await service.register({
      email: 'a@b.co',
      password: 'x'.repeat(12),
      fullName: 'A',
      notifyBySms: true,
    });
    expect(JSON.stringify(users.register.mock.calls[0][0])).not.toContain('notifyBySms');
  });
});

describe('CustomersService.confirm', () => {
  it('hands the identifier and code to the users service', async () => {
    const { service, users } = setup();
    await service.confirm({ identifier: 'a@b.co', code: '123456' });
    expect(users.confirm).toHaveBeenCalledWith('a@b.co', '123456');
  });
});

describe('CustomersService.get, update and delete', () => {
  it('returns the customer with the user details from the users service', async () => {
    const { service, users } = setup();
    await expect(service.get(SESSION)).resolves.toMatchObject({
      id: SESSION.customerId,
      fullName: 'Ada Lovelace',
      notifyByEmail: true,
    });
    expect(users.getIdentity).toHaveBeenCalledWith(SESSION.identityId);
  });

  it('fails when the customer row is gone', async () => {
    const { service, dao } = setup();
    dao.customers.getById.mockResolvedValue(undefined);
    await expect(service.get(SESSION)).rejects.toMatchObject({
      code: ERROR_CODE.CUSTOMER_NOT_FOUND,
    });
  });

  it('updates user details through the users service and customer details here, in one transaction', async () => {
    const { service, dao, database, users } = setup();
    await service.update(SESSION, {
      fullName: 'Ada King',
      currencyCode: 'GBP',
      marketingOptIn: true,
    });
    expect(database.runInTransaction).toHaveBeenCalledTimes(1);
    expect(users.updateIdentity).toHaveBeenCalledWith(
      SESSION.identityId,
      { fullName: 'Ada King', currencyCode: 'GBP' },
      SESSION.identityId,
      TRANSACTION,
    );
    expect(dao.customers.update).toHaveBeenCalledWith(
      SESSION.customerId,
      { marketingOptIn: true },
      SESSION.identityId,
      TRANSACTION,
    );
  });

  it('deletes through the users service, removing the customer row as part of it', async () => {
    const { service, dao, users } = setup();
    await service.delete(SESSION);
    expect(users.delete).toHaveBeenCalledWith(
      { identityId: SESSION.identityId, cognitoSub: 'sub-1', persona: BEHAVIOUR_TYPE.CUSTOMER },
      expect.any(Function),
    );
    expect(dao.customers.delete).toHaveBeenCalledWith(
      SESSION.customerId,
      SESSION.identityId,
      TRANSACTION,
    );
  });
});
