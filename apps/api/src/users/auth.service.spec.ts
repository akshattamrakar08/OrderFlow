import { USER_IDENTITY_STATUS } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { AuthService } from './auth.service';
import { IDENTITY_PROVIDER_FAILURE } from './enums/auth.enum';
import { IdentityProviderError } from './identity-provider/identity-provider.error';

const TOKENS = { accessToken: 'access', refreshToken: 'refresh', expiresInSeconds: 3600 };
const USER = { identityId: 1, cognitoSub: 'sub-1', persona: 'CUSTOMER', profileId: 2 };

function setup() {
  const provider = {
    signIn: jest.fn().mockResolvedValue(TOKENS),
    refresh: jest.fn().mockResolvedValue({ accessToken: 'new', expiresInSeconds: 3600 }),
    signOut: jest.fn().mockResolvedValue(undefined),
    revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
  };
  const verifier = {
    verify: jest.fn().mockResolvedValue({ subject: 'sub-1', groups: ['customer'] }),
  };
  const sessions = { resolve: jest.fn().mockResolvedValue(USER) };
  const userIdentities = {
    getByEmail: jest.fn().mockResolvedValue(undefined),
    getByPhoneNumber: jest.fn().mockResolvedValue(undefined),
  };
  const database = { dao: { userIdentities } };
  const service = new AuthService(
    database as never,
    provider as never,
    verifier as never,
    sessions as never,
  );
  jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);
  return { service, provider, verifier, sessions, userIdentities };
}

describe('AuthService.login', () => {
  it('signs in, checks the token and the user, and returns both', async () => {
    const { service, provider, verifier, sessions } = setup();
    await expect(service.login('  ada@example.com ', 'pw')).resolves.toEqual({
      tokens: TOKENS,
      user: USER,
    });
    expect(provider.signIn).toHaveBeenCalledWith('ada@example.com', 'pw');
    expect(verifier.verify).toHaveBeenCalledWith('access');
    expect(sessions.resolve).toHaveBeenCalledWith({ subject: 'sub-1', groups: ['customer'] });
  });

  it.each([
    [IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS, ERROR_CODE.AUTH_INVALID_CREDENTIALS],
    [IDENTITY_PROVIDER_FAILURE.NOT_CONFIRMED, ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED],
    [IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS, ERROR_CODE.TOO_MANY_REQUESTS],
    [IDENTITY_PROVIDER_FAILURE.UNAVAILABLE, ERROR_CODE.SERVICE_UNAVAILABLE],
  ])('maps the provider failure %s to code %s', async (failure, code) => {
    const { service, provider } = setup();
    provider.signIn.mockRejectedValue(new IdentityProviderError(failure));
    await expect(service.login('a@b.co', 'pw')).rejects.toMatchObject({ code });
  });

  it('lets a suspended or unknown customer fail even though the provider accepted the password', async () => {
    const { service, sessions } = setup();
    sessions.resolve.mockRejectedValue(new DomainError(ERROR_CODE.CUSTOMER_SUSPENDED, 'suspended'));
    await expect(service.login('a@b.co', 'pw')).rejects.toMatchObject({
      code: ERROR_CODE.CUSTOMER_SUSPENDED,
    });
  });
});

describe('AuthService.login for a disabled provider user', () => {
  const disabled = () => new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.ACCOUNT_DISABLED);

  it('says "not confirmed" to a user who is waiting for their code', async () => {
    const { service, provider, userIdentities } = setup();
    provider.signIn.mockRejectedValue(disabled());
    userIdentities.getByEmail.mockResolvedValue({
      status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION,
    });
    await expect(service.login('Ada@Example.com', 'pw')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED,
    });
    expect(userIdentities.getByEmail).toHaveBeenCalledWith('ada@example.com');
  });

  it('says "disabled" to anyone else, and looks a phone number up as a phone number', async () => {
    const { service, provider, userIdentities } = setup();
    provider.signIn.mockRejectedValue(disabled());
    userIdentities.getByPhoneNumber.mockResolvedValue({ status: USER_IDENTITY_STATUS.ACTIVE });
    await expect(service.login('+14155550123', 'pw')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_ACCOUNT_DISABLED,
    });
    expect(userIdentities.getByPhoneNumber).toHaveBeenCalledWith('+14155550123');
  });
});

describe('AuthService.refresh', () => {
  it('needs a refresh token', async () => {
    const { service } = setup();
    await expect(service.refresh(undefined)).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_MISSING,
    });
  });

  it('returns the new tokens after checking the customer is still allowed in', async () => {
    const { service, provider, sessions } = setup();
    await expect(service.refresh('refresh')).resolves.toMatchObject({ accessToken: 'new' });
    expect(provider.refresh).toHaveBeenCalledWith('refresh');
    expect(sessions.resolve).toHaveBeenCalled();
  });

  it('maps a refresh token the provider rejects', async () => {
    const { service, provider } = setup();
    provider.refresh.mockRejectedValue(
      new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.TOKEN_INVALID),
    );
    await expect(service.refresh('old')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_INVALID,
    });
  });

  it('does not issue a session to a customer who has been suspended meanwhile', async () => {
    const { service, sessions } = setup();
    sessions.resolve.mockRejectedValue(new DomainError(ERROR_CODE.CUSTOMER_SUSPENDED, 'suspended'));
    await expect(service.refresh('refresh')).rejects.toMatchObject({
      code: ERROR_CODE.CUSTOMER_SUSPENDED,
    });
  });
});

describe('AuthService.logout', () => {
  it('signs out everywhere with the access token', async () => {
    const { service, provider } = setup();
    await service.logout('access', 'refresh');
    expect(provider.signOut).toHaveBeenCalledWith('access');
    expect(provider.revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('revokes the refresh token when the access token is already gone', async () => {
    const { service, provider } = setup();
    await service.logout(undefined, 'refresh');
    expect(provider.revokeRefreshToken).toHaveBeenCalledWith('refresh');
    expect(provider.signOut).not.toHaveBeenCalled();
  });

  it('falls back to revoking the refresh token when sign-out fails, and never throws', async () => {
    const { service, provider } = setup();
    provider.signOut.mockRejectedValue(new Error('access token expired'));
    await expect(service.logout('access', 'refresh')).resolves.toBeUndefined();
    expect(provider.revokeRefreshToken).toHaveBeenCalledWith('refresh');
    provider.revokeRefreshToken.mockRejectedValue(new Error('down'));
    await expect(service.logout('access', 'refresh')).resolves.toBeUndefined();
  });

  it('does nothing without any token', async () => {
    const { service, provider } = setup();
    await expect(service.logout(undefined, undefined)).resolves.toBeUndefined();
    expect(provider.signOut).not.toHaveBeenCalled();
    expect(provider.revokeRefreshToken).not.toHaveBeenCalled();
  });
});
