import type { ExecutionContext } from '@nestjs/common';
import { BEHAVIOUR_TYPE } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { currentCustomerOf } from '../../customers/decorators/current-customer.decorator';
import { currentUserOf } from './current-user.decorator';

const USER = { identityId: 1, cognitoSub: 'sub-1', persona: BEHAVIOUR_TYPE.CUSTOMER, profileId: 2 };

const contextWith = (user?: unknown): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;

describe('current user and current customer', () => {
  it('read the user the access middleware set', () => {
    expect(currentUserOf(contextWith(USER))).toBe(USER);
    expect(currentCustomerOf(contextWith(USER))).toEqual({
      identityId: 1,
      cognitoSub: 'sub-1',
      customerId: 2,
    });
  });

  it('refuse a request that has no user', () => {
    expect(() => currentUserOf(contextWith())).toThrow(
      expect.objectContaining({ code: ERROR_CODE.AUTH_TOKEN_MISSING }),
    );
  });

  it('refuse a signed-in user who is not a customer, for the customer decorator', () => {
    const other = { ...USER, persona: BEHAVIOUR_TYPE.SYSTEM };
    expect(() => currentCustomerOf(contextWith(other))).toThrow(
      expect.objectContaining({ code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED }),
    );
    expect(() => currentCustomerOf(contextWith())).toThrow(
      expect.objectContaining({ code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED }),
    );
  });
});
