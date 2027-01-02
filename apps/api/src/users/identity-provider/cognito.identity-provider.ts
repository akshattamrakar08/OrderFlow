import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AuthFlowType,
  CognitoIdentityProviderClient,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  RevokeTokenCommand,
  MessageActionType,
} from '@aws-sdk/client-cognito-identity-provider';
import { IDENTITY_GROUP, IDENTITY_PROVIDER_FAILURE } from '../enums/auth.enum';
import type { CreateUserInput, TokenSet } from '../interfaces/auth.interface';
import { IdentityProvider } from './identity-provider';
import { IdentityProviderError } from './identity-provider.error';

export interface CognitoOptions {
  userPoolId: string;
  clientId: string;
}

interface AuthenticationResult {
  AccessToken?: string;
  RefreshToken?: string;
  ExpiresIn?: number;
}

const FAILURE_BY_ERROR_NAME: Record<string, IDENTITY_PROVIDER_FAILURE> = {
  UsernameExistsException: IDENTITY_PROVIDER_FAILURE.USER_EXISTS,
  InvalidPasswordException: IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED,
  NotAuthorizedException: IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS,
  UserNotFoundException: IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS,
  UserNotConfirmedException: IDENTITY_PROVIDER_FAILURE.NOT_CONFIRMED,
  InvalidParameterException: IDENTITY_PROVIDER_FAILURE.INVALID_INPUT,
  LimitExceededException: IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS,
  TooManyRequestsException: IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS,
  TooManyFailedAttemptsException: IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS,
};

const DISABLED_MESSAGE = /disabled/i;

function toProviderError(error: unknown): IdentityProviderError {
  const { name = '', message } = error as { name?: string; message?: string };
  const disabled = name === 'NotAuthorizedException' && DISABLED_MESSAGE.test(message ?? '');
  const failure = disabled
    ? IDENTITY_PROVIDER_FAILURE.ACCOUNT_DISABLED
    : (FAILURE_BY_ERROR_NAME[name] ?? IDENTITY_PROVIDER_FAILURE.UNAVAILABLE);
  const detail = failure === IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED ? message : undefined;
  return new IdentityProviderError(failure, detail, error);
}

async function guard<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw toProviderError(error);
  }
}

/**
 * Cognito (Floci locally) behind `IdentityProvider`. It uses the end-user calls (sign-up,
 * password sign-in, refresh, sign-out) wherever it can, and the admin calls only where there is no
 * user token to use: confirming at once locally, adding to a group, and deleting a user.
 * Cognito's exceptions become an `IdentityProviderError` with a reason, so the rest of the
 * code never sees an AWS error.
 */
export class CognitoIdentityProvider extends IdentityProvider {
  constructor(
    private readonly client: CognitoIdentityProviderClient,
    private readonly options: CognitoOptions,
  ) {
    super();
  }

  async createUser(input: CreateUserInput): Promise<{ subject: string }> {
    const attributes = [
      { Name: 'email', Value: input.email },
      { Name: 'email_verified', Value: 'false' },
      ...(input.phoneNumber ? [{ Name: 'phone_number', Value: input.phoneNumber }] : []),
    ];
    const created = await guard(() =>
      this.client.send(
        new AdminCreateUserCommand({
          UserPoolId: this.options.userPoolId,
          Username: input.username,
          TemporaryPassword: input.password,
          MessageAction: MessageActionType.SUPPRESS,
          UserAttributes: attributes,
        }),
      ),
    );
    try {
      await guard(() =>
        this.client.send(
          new AdminSetUserPasswordCommand({
            UserPoolId: this.options.userPoolId,
            Username: input.username,
            Password: input.password,
            Permanent: true,
          }),
        ),
      );
    } catch (error) {
      await this.deleteUser(input.username).catch(() => undefined);
      throw error;
    }
    const subject = created.User?.Attributes?.find((attribute) => attribute.Name === 'sub')?.Value;
    if (!subject) {
      await this.deleteUser(input.username).catch(() => undefined);
      throw new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.UNAVAILABLE, 'No user id returned');
    }
    return { subject };
  }

  async disableUser(username: string): Promise<void> {
    const command = new AdminDisableUserCommand({
      UserPoolId: this.options.userPoolId,
      Username: username,
    });
    await guard(() => this.client.send(command));
  }

  async enableUser(username: string): Promise<void> {
    await guard(() =>
      this.client.send(
        new AdminUpdateUserAttributesCommand({
          UserPoolId: this.options.userPoolId,
          Username: username,
          UserAttributes: [{ Name: 'email_verified', Value: 'true' }],
        }),
      ),
    );
    await guard(() =>
      this.client.send(
        new AdminEnableUserCommand({ UserPoolId: this.options.userPoolId, Username: username }),
      ),
    );
  }

  async addToGroup(username: string, group: IDENTITY_GROUP): Promise<void> {
    const command = new AdminAddUserToGroupCommand({
      UserPoolId: this.options.userPoolId,
      Username: username,
      GroupName: group,
    });
    await guard(() => this.client.send(command));
  }

  async signIn(username: string, password: string): Promise<TokenSet> {
    const command = new InitiateAuthCommand({
      ClientId: this.options.clientId,
      AuthFlow: AuthFlowType.USER_PASSWORD_AUTH,
      AuthParameters: { USERNAME: username, PASSWORD: password },
    });
    const result = await guard(() => this.client.send(command));
    return this.toTokenSet(result.AuthenticationResult);
  }

  async refresh(refreshToken: string): Promise<TokenSet> {
    const command = new InitiateAuthCommand({
      ClientId: this.options.clientId,
      AuthFlow: AuthFlowType.REFRESH_TOKEN_AUTH,
      AuthParameters: { REFRESH_TOKEN: refreshToken },
    });
    try {
      const result = await guard(() => this.client.send(command));
      return this.toTokenSet(result.AuthenticationResult);
    } catch (error) {
      if (
        error instanceof IdentityProviderError &&
        error.failure === IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS
      ) {
        throw new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.TOKEN_INVALID, undefined, error);
      }
      throw error;
    }
  }

  async signOut(accessToken: string): Promise<void> {
    const command = new GlobalSignOutCommand({ AccessToken: accessToken });
    await guard(() => this.client.send(command));
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    const command = new RevokeTokenCommand({
      ClientId: this.options.clientId,
      Token: refreshToken,
    });
    await guard(() => this.client.send(command));
  }

  async deleteUser(username: string): Promise<void> {
    const command = new AdminDeleteUserCommand({
      UserPoolId: this.options.userPoolId,
      Username: username,
    });
    await guard(() => this.client.send(command));
  }

  private toTokenSet(result: AuthenticationResult | undefined): TokenSet {
    if (!result?.AccessToken) {
      throw new IdentityProviderError(IDENTITY_PROVIDER_FAILURE.UNAVAILABLE, 'No tokens returned');
    }
    return {
      accessToken: result.AccessToken,
      refreshToken: result.RefreshToken,
      expiresInSeconds: result.ExpiresIn ?? 0,
    };
  }
}
