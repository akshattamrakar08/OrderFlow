import type { IDENTITY_GROUP } from '../enums/auth.enum';
import type { CreateUserInput, TokenSet } from '../interfaces/auth.interface';

/**
 * Everything the API needs from an identity provider, and nothing Cognito-specific. Services
 * depend on this class; `CognitoIdentityProvider` is the only implementation, so another
 * provider can replace Cognito without touching a service.
 */
export abstract class IdentityProvider {
  /** Creates a user who can sign in, without the provider sending any email or message. */
  abstract createUser(input: CreateUserInput): Promise<{ subject: string }>;
  /** A disabled user cannot sign in. Users wait in this state until they confirm their email. */
  abstract disableUser(username: string): Promise<void>;
  /** Lets the user sign in and marks their email verified. */
  abstract enableUser(username: string): Promise<void>;
  abstract addToGroup(username: string, group: IDENTITY_GROUP): Promise<void>;
  abstract signIn(username: string, password: string): Promise<TokenSet>;
  abstract refresh(refreshToken: string): Promise<TokenSet>;
  abstract signOut(accessToken: string): Promise<void>;
  abstract revokeRefreshToken(refreshToken: string): Promise<void>;
  abstract deleteUser(username: string): Promise<void>;
}
