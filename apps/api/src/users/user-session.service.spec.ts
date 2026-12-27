import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, CUSTOMER_STATUS, USER_IDENTITY_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { UserSessionService } from './user-session.service';

const TOKEN = { subject: 'sub-1', groups: ['customer'] };

function setup() {
  const dao = {
    userIdentities: {
      getByCognitoSub: jest.fn().mockResolvedValue({ id: 11, status: USER_IDENTITY_STATUS.ACTIVE }),
    },
    userIdentityAssociations: {
      getByIdentityAndType: jest.fn().mockResolvedValue({ resourceId: 22 }),
    },
    customers: { getById: jest.fn().mockResolvedValue({ id: 22, status: CUSTOMER_STATUS.ACTIVE }) },
  };
  const service = new UserSessionService({ dao } as unknown as DatabaseConnection);
  return { service, dao };
}

describe('UserSessionService.resolve', () => {
  it("finds the user and the profile that matches the token's role", async () => {
    const { service, dao } = setup();
    await expect(service.resolve(TOKEN)).resolves.toEqual({
      identityId: 11,
      cognitoSub: 'sub-1',
      persona: BEHAVIOUR_TYPE.CUSTOMER,
      profileId: 22,
    });
    expect(dao.userIdentityAssociations.getByIdentityAndType).toHaveBeenCalledWith(
      11,
      BEHAVIOUR_TYPE.CUSTOMER,
    );
  });

  it('refuses a token with no known role, without touching the database', async () => {
    const { service, dao } = setup();
    await expect(service.resolve({ ...TOKEN, groups: ['visitor'] })).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
    });
    await expect(service.resolve({ ...TOKEN, groups: [] })).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
    });
    expect(dao.userIdentities.getByCognitoSub).not.toHaveBeenCalled();
  });

  it('refuses a token for someone we do not know, or who was deleted', async () => {
    const { service, dao } = setup();
    dao.userIdentities.getByCognitoSub.mockResolvedValue(undefined);
    await expect(service.resolve(TOKEN)).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_INVALID,
    });
  });

  it.each([
    [USER_IDENTITY_STATUS.DISABLED, ERROR_CODE.AUTH_ACCOUNT_DISABLED],
    [USER_IDENTITY_STATUS.PENDING_CONFIRMATION, ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED],
  ])('refuses an identity that is %s', async (status, code) => {
    const { service, dao } = setup();
    dao.userIdentities.getByCognitoSub.mockResolvedValue({ id: 11, status });
    await expect(service.resolve(TOKEN)).rejects.toMatchObject({ code });
  });

  it('refuses a suspended customer, and a profile row that is gone', async () => {
    const suspended = setup();
    suspended.dao.customers.getById.mockResolvedValue({
      id: 22,
      status: CUSTOMER_STATUS.SUSPENDED,
    });
    await expect(suspended.service.resolve(TOKEN)).rejects.toMatchObject({
      code: ERROR_CODE.CUSTOMER_SUSPENDED,
    });
    const gone = setup();
    gone.dao.customers.getById.mockResolvedValue(undefined);
    await expect(gone.service.resolve(TOKEN)).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
    });
  });

  it('refuses an identity with no profile of that kind', async () => {
    const { service, dao } = setup();
    dao.userIdentityAssociations.getByIdentityAndType.mockResolvedValue(undefined);
    await expect(service.resolve(TOKEN)).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
    });
  });
});
