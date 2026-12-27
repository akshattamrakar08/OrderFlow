import { BEHAVIOUR_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { AccessRule } from './access-rule.interface';
import { ACCESS_MODE, ROUTE_MATCH } from './access.enum';
import { AccessMiddleware } from './access.middleware';

const USER = { identityId: 1, cognitoSub: 'sub-1', persona: BEHAVIOUR_TYPE.CUSTOMER, profileId: 2 };
const RULES: AccessRule[] = [
  { path: '/open', match: ROUTE_MATCH.PREFIX, mode: ACCESS_MODE.PUBLIC },
  { path: '/maybe', match: ROUTE_MATCH.PREFIX, mode: ACCESS_MODE.OPTIONAL },
  {
    path: '/customers-only',
    match: ROUTE_MATCH.PREFIX,
    mode: ACCESS_MODE.AUTHENTICATED,
    personas: [BEHAVIOUR_TYPE.CUSTOMER],
  },
];

function setup() {
  const cookies = { readAccessToken: jest.fn().mockReturnValue('access-jwt') };
  const verifier = {
    verify: jest.fn().mockResolvedValue({ subject: 'sub-1', groups: ['customer'] }),
  };
  const sessions = { resolve: jest.fn().mockResolvedValue(USER) };
  const middleware = new AccessMiddleware(
    RULES,
    cookies as never,
    verifier as never,
    sessions as never,
  );
  const next = jest.fn();
  const run = (path: string, method = 'GET') => {
    const request = { method, path } as { method: string; path: string; user?: unknown };
    return { request, done: middleware.use(request as never, {} as never, next) };
  };
  return { run, next, cookies, verifier, sessions };
}

describe('AccessMiddleware', () => {
  it('lets a public route through without looking at the cookie', async () => {
    const { run, next, cookies } = setup();
    await run('/open/anything').done;
    expect(next).toHaveBeenCalledTimes(1);
    expect(cookies.readAccessToken).not.toHaveBeenCalled();
  });

  it('refuses a protected route with no access cookie', async () => {
    const { run, next, cookies } = setup();
    cookies.readAccessToken.mockReturnValue(undefined);
    await expect(run('/orders').done).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_MISSING,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('puts the signed-in user on the request for a route that needs any user', async () => {
    const { run, next, verifier } = setup();
    const { request, done } = run('/orders');
    await done;
    expect(verifier.verify).toHaveBeenCalledWith('access-jwt');
    expect(request.user).toEqual(USER);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('refuses a user of another kind on a route limited to customers, and lets a customer in', async () => {
    const other = setup();
    other.sessions.resolve.mockResolvedValue({ ...USER, persona: BEHAVIOUR_TYPE.SYSTEM });
    await expect(other.run('/customers-only/me').done).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
    });
    expect(other.next).not.toHaveBeenCalled();

    const customer = setup();
    const { request, done } = customer.run('/customers-only/me');
    await done;
    expect(request.user).toEqual(USER);
  });

  it.each([
    ['an invalid token', new DomainError(ERROR_CODE.AUTH_TOKEN_INVALID, 'bad')],
    ['an expired token', new DomainError(ERROR_CODE.AUTH_TOKEN_EXPIRED, 'old')],
  ])('refuses %s on a protected route, with its own code', async (_name, error) => {
    const { run, verifier } = setup();
    verifier.verify.mockRejectedValue(error);
    await expect(run('/orders').done).rejects.toBe(error);
  });

  it('refuses a user the session lookup rejects, such as a suspended customer', async () => {
    const { run, sessions } = setup();
    sessions.resolve.mockRejectedValue(new DomainError(ERROR_CODE.CUSTOMER_SUSPENDED, 'suspended'));
    await expect(run('/customers-only/me').done).rejects.toMatchObject({
      code: ERROR_CODE.CUSTOMER_SUSPENDED,
    });
  });

  describe('a route where a session is optional', () => {
    it('lets a request with no session through, without a user', async () => {
      const { run, next, cookies } = setup();
      cookies.readAccessToken.mockReturnValue(undefined);
      const { request, done } = run('/maybe', 'POST');
      await done;
      expect(next).toHaveBeenCalledTimes(1);
      expect(request.user).toBeUndefined();
    });

    it('attaches the user when the session is valid', async () => {
      const { run } = setup();
      const { request, done } = run('/maybe', 'POST');
      await done;
      expect(request.user).toEqual(USER);
    });

    it('lets a request with a bad token through as anonymous', async () => {
      const { run, verifier, next } = setup();
      verifier.verify.mockRejectedValue(new DomainError(ERROR_CODE.AUTH_TOKEN_EXPIRED, 'old'));
      const { request, done } = run('/maybe', 'POST');
      await done;
      expect(next).toHaveBeenCalledTimes(1);
      expect(request.user).toBeUndefined();
    });

    it('still fails when something other than a sign-in problem goes wrong', async () => {
      const { run, sessions } = setup();
      sessions.resolve.mockRejectedValue(new Error('database down'));
      await expect(run('/maybe', 'POST').done).rejects.toThrow('database down');
    });
  });
});
