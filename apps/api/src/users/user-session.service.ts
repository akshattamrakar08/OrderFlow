import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, CUSTOMER_STATUS, USER_IDENTITY_STATUS } from '@datastore';
import type { VerifiedToken } from '@utility/auth';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { PERSONA_BY_GROUP } from './constants/auth.constant';
import type { SessionUser, SignInPersona } from './interfaces/users.interface';

type ProfileCheck = (database: DatabaseConnection, profileId: number) => Promise<void>;

// One check per kind of user. A new kind adds its own here, for example its own suspended state.
const PROFILE_CHECKS: Record<SignInPersona, ProfileCheck> = {
  [BEHAVIOUR_TYPE.CUSTOMER]: async (database, profileId) => {
    const customer = await database.dao.customers.getById(profileId);
    if (!customer) {
      throw new DomainError(ERROR_CODE.AUTH_ROLE_NOT_ALLOWED, 'Identity is not a customer');
    }
    if (customer.status === CUSTOMER_STATUS.SUSPENDED) {
      throw new DomainError(ERROR_CODE.CUSTOMER_SUSPENDED, 'Customer is suspended');
    }
  },
};

/**
 * Turns a verified token into the user the request acts as. The token alone is not enough: a
 * valid token can belong to someone deleted, disabled or suspended since it was issued, and
 * Cognito cannot tell us that. So every request checks our database:
 * 1. The token's Cognito group says what kind of user this is (`PERSONA_BY_GROUP`).
 * 2. The identity must exist (live rows only, so a deleted user is unknown) and be ACTIVE.
 * 3. The identity must have a profile of that kind (`user_identity_associations`).
 * 4. That profile must be allowed to act (`PROFILE_CHECKS`: a suspended customer is refused).
 * The result is the `SessionUser` the access middleware puts on the request.
 */
@Injectable()
export class UserSessionService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async resolve(token: VerifiedToken): Promise<SessionUser> {
    const persona = this.personaOf(token.groups);
    const { userIdentities, userIdentityAssociations } = this.database.dao;
    const identity = await userIdentities.getByCognitoSub(token.subject);
    if (!identity) {
      throw new DomainError(ERROR_CODE.AUTH_TOKEN_INVALID, 'No user for this token');
    }
    if (identity.status === USER_IDENTITY_STATUS.DISABLED) {
      throw new DomainError(ERROR_CODE.AUTH_ACCOUNT_DISABLED, 'Account is disabled');
    }
    if (identity.status === USER_IDENTITY_STATUS.PENDING_CONFIRMATION) {
      throw new DomainError(ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED, 'Account is not confirmed');
    }
    const link = await userIdentityAssociations.getByIdentityAndType(identity.id, persona);
    if (!link) {
      throw new DomainError(
        ERROR_CODE.AUTH_ROLE_NOT_ALLOWED,
        'Identity has no profile of this kind',
      );
    }
    await PROFILE_CHECKS[persona](this.database, link.resourceId);
    return {
      identityId: identity.id,
      cognitoSub: token.subject,
      persona,
      profileId: link.resourceId,
    };
  }

  private personaOf(groups: string[]): SignInPersona {
    const persona = groups.map((group) => PERSONA_BY_GROUP.get(group)).find(Boolean);
    if (!persona) {
      throw new DomainError(ERROR_CODE.AUTH_ROLE_NOT_ALLOWED, 'Token has no known role');
    }
    return persona;
  }
}
