import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { DomainError, ERROR_CODE } from '../errors';
import { TOKEN_CLAIM, TOKEN_USE } from './auth.enum';

export interface JwtVerifierOptions {
  issuer: string;
  clientId: string;
  tokenUse: TOKEN_USE;
  keys: JWTVerifyGetKey;
}

export interface VerifiedToken {
  subject: string;
  groups: string[];
}

export function createRemoteKeys(jwksUrl: string): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(jwksUrl));
}

export class JwtVerifier {
  constructor(private readonly options: JwtVerifierOptions) {}

  async verify(token: string): Promise<VerifiedToken> {
    try {
      const { payload } = await jwtVerify(token, this.options.keys, {
        issuer: this.options.issuer,
      });
      const clientId =
        this.options.tokenUse === TOKEN_USE.ACCESS ? payload[TOKEN_CLAIM.CLIENT_ID] : payload.aud;
      if (
        payload[TOKEN_CLAIM.TOKEN_USE] !== this.options.tokenUse ||
        clientId !== this.options.clientId ||
        !payload.sub
      ) {
        throw new DomainError(ERROR_CODE.AUTH_TOKEN_INVALID, 'Token is not for this application');
      }
      const groups = payload[TOKEN_CLAIM.GROUPS];
      return { subject: payload.sub, groups: Array.isArray(groups) ? groups.map(String) : [] };
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      if (error instanceof errors.JWTExpired) {
        throw new DomainError(ERROR_CODE.AUTH_TOKEN_EXPIRED, 'Token has expired');
      }
      throw new DomainError(ERROR_CODE.AUTH_TOKEN_INVALID, 'Token could not be verified');
    }
  }
}
