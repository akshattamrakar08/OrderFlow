import { Injectable, Logger } from '@nestjs/common';
import { JwtVerifier } from '@utility/auth';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { Inject } from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { USER_IDENTITY_STATUS } from '@datastore';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { IDENTITY_PROVIDER_FAILURE } from './enums/auth.enum';
import { IdentityProvider } from './identity-provider/identity-provider';
import { IdentityProviderError } from './identity-provider/identity-provider.error';
import { toDomainError } from './identity-provider/provider-failure.mapper';
import type { TokenSet } from './interfaces/auth.interface';
import type { SessionUser } from './interfaces/users.interface';
import { UserSessionService } from './user-session.service';

export interface LoginResult {
  tokens: TokenSet;
  user: SessionUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    private readonly provider: IdentityProvider,
    private readonly verifier: JwtVerifier,
    private readonly sessions: UserSessionService,
  ) {}

  /**
   * How a user signs in:
   * 1. Cognito checks the email or phone number and the password (a wrong password and an
   *    unknown user give the same error, so nobody can probe which addresses are registered).
   * 2. We verify the access token Cognito returns, then run the same lookup the access
   *    middleware runs on every request (`UserSessionService`), so a deleted, disabled,
   *    unconfirmed or suspended user is refused here and not handed a cookie.
   * The controller then sets the cookies. The tokens never appear in a response body.
   */
  async login(identifier: string, password: string): Promise<LoginResult> {
    const tokens = await this.provider
      .signIn(identifier.trim(), password)
      .catch(async (error: unknown) => {
        throw await this.explainDisabled(identifier, error);
      });
    const user = await this.sessions.resolve(await this.verifier.verify(tokens.accessToken));
    return { tokens, user };
  }

  /**
   * Cognito keeps a user disabled until they confirm their email, and says only "disabled". We
   * know why: a user waiting for their code gets the "confirm your account" answer, so the web
   * app can take them to the code screen; anyone else gets what Cognito meant.
   */
  private async explainDisabled(identifier: string, error: unknown): Promise<unknown> {
    if (
      !(error instanceof IdentityProviderError) ||
      error.failure !== IDENTITY_PROVIDER_FAILURE.ACCOUNT_DISABLED
    ) {
      return toDomainError(error);
    }
    const value = identifier.trim();
    const { userIdentities } = this.database.dao;
    const identity = value.includes('@')
      ? await userIdentities.getByEmail(value.toLowerCase())
      : await userIdentities.getByPhoneNumber(value);
    if (identity?.status === USER_IDENTITY_STATUS.PENDING_CONFIRMATION) {
      return new DomainError(ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED, 'Account is not confirmed');
    }
    return toDomainError(error);
  }

  /**
   * Gets a new access token from the refresh cookie, so the user stays signed in without the
   * password. Cognito returns no new refresh token; the old one keeps working until it expires
   * or is revoked at logout. The user is looked up again, so a user suspended or deleted since
   * the last request is not given a new session.
   */
  async refresh(refreshToken: string | undefined): Promise<TokenSet> {
    if (!refreshToken) {
      throw new DomainError(ERROR_CODE.AUTH_TOKEN_MISSING, 'No refresh token cookie');
    }
    const tokens = await this.provider.refresh(refreshToken).catch((error: unknown) => {
      throw toDomainError(error);
    });
    await this.sessions.resolve(await this.verifier.verify(tokens.accessToken));
    return tokens;
  }

  /**
   * Signs out everywhere. Cognito's global sign-out revokes the refresh tokens, so the session
   * cannot be renewed. It needs a valid access token; when that has already expired we revoke
   * the refresh token directly. Failures here are logged, never thrown: the cookies are cleared
   * regardless, and a user must always be able to sign out.
   * An access token is a signed JWT, so a copy of it stays valid until it expires.
   */
  async logout(accessToken: string | undefined, refreshToken: string | undefined): Promise<void> {
    try {
      if (accessToken) {
        await this.provider.signOut(accessToken);
      } else if (refreshToken) {
        await this.provider.revokeRefreshToken(refreshToken);
      }
    } catch (error) {
      this.logger.warn(`Sign-out at the identity provider failed: ${(error as Error).message}`);
      if (refreshToken) {
        await this.provider.revokeRefreshToken(refreshToken).catch(() => undefined);
      }
    }
  }
}
