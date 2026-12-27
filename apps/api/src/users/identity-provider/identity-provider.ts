import type { IDENTITY_GROUP } from '../enums/auth.enum';
import type { SignUpInput, TokenSet } from '../interfaces/auth.interface';

/**
 * Everything the API needs from an identity provider, and nothing Cognito-specific. Services
 * depend on this class; `CognitoIdentityProvider` is the only implementation, so another
 * provider can replace Cognito without touching a service.
 */
export abstract class IdentityProvider {
  abstract signUp(input: SignUpInput): Promise<{ subject: string }>;
  abstract confirmSignUp(username: string, code: string): Promise<void>;
  abstract adminConfirmSignUp(username: string): Promise<void>;
  abstract addToGroup(username: string, group: IDENTITY_GROUP): Promise<void>;
  abstract signIn(username: string, password: string): Promise<TokenSet>;
  abstract refresh(refreshToken: string): Promise<TokenSet>;
  abstract signOut(accessToken: string): Promise<void>;
  abstract revokeRefreshToken(refreshToken: string): Promise<void>;
  abstract deleteUser(username: string): Promise<void>;
}
