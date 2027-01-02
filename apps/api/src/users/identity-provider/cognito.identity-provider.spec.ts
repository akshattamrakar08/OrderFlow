import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { IDENTITY_GROUP, IDENTITY_PROVIDER_FAILURE } from '../enums/auth.enum';
import { CognitoIdentityProvider } from './cognito.identity-provider';
import { IdentityProviderError } from './identity-provider.error';

function setup() {
  const send = jest.fn();
  const provider = new CognitoIdentityProvider(
    { send } as unknown as CognitoIdentityProviderClient,
    {
      userPoolId: 'pool-1',
      clientId: 'client-1',
    },
  );
  return { provider, send };
}

const sentInput = (send: jest.Mock, call = 0): Record<string, unknown> =>
  send.mock.calls[call][0].input as Record<string, unknown>;

const cognitoError = (name: string, message = name): Error =>
  Object.assign(new Error(message), { name });

describe('CognitoIdentityProvider', () => {
  it('creates the user without sending a message, then sets the password for good', async () => {
    const { provider, send } = setup();
    send
      .mockResolvedValueOnce({ User: { Attributes: [{ Name: 'sub', Value: 'sub-1' }] } })
      .mockResolvedValueOnce({});
    await expect(
      provider.createUser({
        username: 'a@b.co',
        password: 'pw',
        email: 'a@b.co',
        phoneNumber: '+14155550123',
      }),
    ).resolves.toEqual({ subject: 'sub-1' });
    expect(sentInput(send, 0)).toEqual({
      UserPoolId: 'pool-1',
      Username: 'a@b.co',
      TemporaryPassword: 'pw',
      MessageAction: 'SUPPRESS',
      UserAttributes: [
        { Name: 'email', Value: 'a@b.co' },
        { Name: 'email_verified', Value: 'false' },
        { Name: 'phone_number', Value: '+14155550123' },
      ],
    });
    expect(sentInput(send, 1)).toEqual({
      UserPoolId: 'pool-1',
      Username: 'a@b.co',
      Password: 'pw',
      Permanent: true,
    });
  });

  it('deletes the user again when the password cannot be set', async () => {
    const { provider, send } = setup();
    send
      .mockResolvedValueOnce({ User: { Attributes: [{ Name: 'sub', Value: 'sub-1' }] } })
      .mockRejectedValueOnce(cognitoError('InvalidPasswordException', 'too short'))
      .mockResolvedValueOnce({});
    await expect(
      provider.createUser({ username: 'a@b.co', password: 'pw', email: 'a@b.co' }),
    ).rejects.toMatchObject({ failure: IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED });
    expect(send.mock.calls[2][0].constructor.name).toBe('AdminDeleteUserCommand');
  });

  it('disables a user, and enables one after marking the email verified', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({});
    await provider.disableUser('a@b.co');
    await provider.enableUser('a@b.co');
    expect(sentInput(send, 0)).toEqual({ UserPoolId: 'pool-1', Username: 'a@b.co' });
    expect(sentInput(send, 1)).toEqual({
      UserPoolId: 'pool-1',
      Username: 'a@b.co',
      UserAttributes: [{ Name: 'email_verified', Value: 'true' }],
    });
    expect(sentInput(send, 2)).toEqual({ UserPoolId: 'pool-1', Username: 'a@b.co' });
    expect(send.mock.calls.map(([command]) => command.constructor.name)).toEqual([
      'AdminDisableUserCommand',
      'AdminUpdateUserAttributesCommand',
      'AdminEnableUserCommand',
    ]);
  });

  it('signs in with the password flow and returns the tokens', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({
      AuthenticationResult: { AccessToken: 'a', RefreshToken: 'r', ExpiresIn: 3600 },
    });
    await expect(provider.signIn('a@b.co', 'pw')).resolves.toEqual({
      accessToken: 'a',
      refreshToken: 'r',
      expiresInSeconds: 3600,
    });
    expect(sentInput(send)).toMatchObject({
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: 'a@b.co', PASSWORD: 'pw' },
    });
  });

  it('refreshes with the refresh token and returns an access token only', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({ AuthenticationResult: { AccessToken: 'new', ExpiresIn: 60 } });
    await expect(provider.refresh('r')).resolves.toEqual({
      accessToken: 'new',
      refreshToken: undefined,
      expiresInSeconds: 60,
    });
    expect(sentInput(send)).toMatchObject({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      AuthParameters: { REFRESH_TOKEN: 'r' },
    });
  });

  it('sends the admin calls with the user pool', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({});
    await provider.addToGroup('a@b.co', IDENTITY_GROUP.CUSTOMER);
    await provider.deleteUser('sub-1');
    expect(sentInput(send, 0)).toEqual({
      UserPoolId: 'pool-1',
      Username: 'a@b.co',
      GroupName: 'customer',
    });
    expect(sentInput(send, 1)).toEqual({ UserPoolId: 'pool-1', Username: 'sub-1' });
  });

  it('signs out and revokes with the right token', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({});
    await provider.signOut('access');
    await provider.revokeRefreshToken('refresh');
    expect(sentInput(send, 0)).toEqual({ AccessToken: 'access' });
    expect(sentInput(send, 1)).toEqual({ ClientId: 'client-1', Token: 'refresh' });
  });

  it.each([
    ['UsernameExistsException', IDENTITY_PROVIDER_FAILURE.USER_EXISTS],
    ['InvalidPasswordException', IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED],
    ['NotAuthorizedException', IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS],
    ['UserNotFoundException', IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS],
    ['UserNotConfirmedException', IDENTITY_PROVIDER_FAILURE.NOT_CONFIRMED],
    ['InvalidParameterException', IDENTITY_PROVIDER_FAILURE.INVALID_INPUT],
    ['TooManyRequestsException', IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS],
    ['SomethingNewException', IDENTITY_PROVIDER_FAILURE.UNAVAILABLE],
  ])('maps the Cognito error %s to %s', async (name, failure) => {
    const { provider, send } = setup();
    send.mockRejectedValue(cognitoError(name));
    await expect(provider.signIn('a@b.co', 'pw')).rejects.toMatchObject({ failure });
  });

  it('keeps the policy text of a rejected password, and only that', async () => {
    const { provider, send } = setup();
    send.mockRejectedValue(cognitoError('InvalidPasswordException', 'Password needs a number'));
    await expect(
      provider.createUser({ username: 'a@b.co', password: 'pw', email: 'a@b.co' }),
    ).rejects.toMatchObject({
      failure: IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED,
      detail: 'Password needs a number',
    });
    send.mockRejectedValue(cognitoError('NotAuthorizedException', 'secret detail'));
    await expect(provider.signIn('a@b.co', 'pw')).rejects.toMatchObject({ detail: undefined });
  });

  it('tells a disabled user from a wrong password', async () => {
    const { provider, send } = setup();
    send.mockRejectedValue(cognitoError('NotAuthorizedException', 'User is disabled.'));
    await expect(provider.signIn('a@b.co', 'pw')).rejects.toMatchObject({
      failure: IDENTITY_PROVIDER_FAILURE.ACCOUNT_DISABLED,
    });
  });

  it('reports a refresh token Cognito refuses as an invalid token, not as bad credentials', async () => {
    const { provider, send } = setup();
    send.mockRejectedValue(cognitoError('NotAuthorizedException'));
    await expect(provider.refresh('old')).rejects.toMatchObject({
      failure: IDENTITY_PROVIDER_FAILURE.TOKEN_INVALID,
    });
  });

  it('fails when Cognito answers without tokens', async () => {
    const { provider, send } = setup();
    send.mockResolvedValue({});
    await expect(provider.signIn('a@b.co', 'pw')).rejects.toBeInstanceOf(IdentityProviderError);
  });
});
