import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { JwtVerifier } from '@utility/auth';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { AuthenticatedRequest, SessionUser } from '../users/interfaces/users.interface';
import { SessionCookies } from '../users/session-cookies.service';
import { UserSessionService } from '../users/user-session.service';
import type { AccessRule } from './access-rule.interface';
import { ACCESS_MODE, ACCESS_TOKEN } from './access.enum';
import { findAccessRule } from './find-access-rule';

/**
 * Authentication and authorization for every request to the API. This is the only place that
 * decides who may call what: no module has a guard, and a new module adds none.
 *
 * For each request, in order:
 * 1. Find the rule for the method and path (`findAccessRule`). A route with no rule needs a
 *    signed-in user of any kind.
 * 2. PUBLIC routes pass straight through (health, docs, login, register, confirm).
 * 3. Authenticate. Read the access cookie, verify the JWT (signature against Cognito's keys,
 *    issuer, client id, expiry), then look the user up in our own database (`UserSessionService`).
 *    The token says who the user is; the database says whether they may still act: known,
 *    confirmed, not disabled, not deleted, with a profile of the kind the token's Cognito group
 *    names, and that profile not suspended. No cookie, or a bad one, is a 401 with its own code.
 * 4. Authorize. If the rule limits the route to some kinds of user (`personas`), the user's
 *    kind must be one of them, otherwise 403 AUTH_ROLE_NOT_ALLOWED.
 * 5. Put the user on `request.user`. Controllers read it (for example `@CurrentCustomer()`);
 *    they never take an id from the URL, so a user can only reach their own data.
 *
 * Routes marked OPTIONAL (GraphQL, for now) try steps 3 to 5 but never refuse: a missing or
 * invalid session just means no `request.user`. Anything thrown here is a `DomainError`, which
 * the global exception filter turns into the standard error body.
 */
@Injectable()
export class AccessMiddleware implements NestMiddleware {
  constructor(
    @Inject(ACCESS_TOKEN.RULES) private readonly rules: AccessRule[],
    private readonly cookies: SessionCookies,
    private readonly verifier: JwtVerifier,
    private readonly sessions: UserSessionService,
  ) {}

  async use(request: AuthenticatedRequest, _response: Response, next: NextFunction): Promise<void> {
    const rule = findAccessRule(this.rules, request.method, request.path);
    if (rule.mode === ACCESS_MODE.PUBLIC) {
      return next();
    }
    const user = await this.authenticate(request, rule.mode === ACCESS_MODE.OPTIONAL);
    if (user && rule.personas && !rule.personas.includes(user.persona)) {
      throw new DomainError(
        ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
        `${user.persona} may not use this route`,
      );
    }
    request.user = user;
    next();
  }

  private async authenticate(
    request: AuthenticatedRequest,
    optional: boolean,
  ): Promise<SessionUser | undefined> {
    // Only sign-in problems are forgiven on OPTIONAL routes. A real failure (the database being
    // down) still surfaces, so it cannot silently turn into "anonymous".
    try {
      const accessToken = this.cookies.readAccessToken(request);
      if (!accessToken) {
        throw new DomainError(ERROR_CODE.AUTH_TOKEN_MISSING, 'No access token cookie');
      }
      return await this.sessions.resolve(await this.verifier.verify(accessToken));
    } catch (error) {
      if (optional && error instanceof DomainError) {
        return undefined;
      }
      throw error;
    }
  }
}
