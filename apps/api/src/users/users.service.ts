import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DatabaseConnection, Transaction, UserIdentityRow } from '@datastore';
import { DatabaseError, USER_IDENTITY_STATUS } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { GROUP_BY_PERSONA } from './constants/auth.constant';
import { IdentityProvider } from './identity-provider/identity-provider';
import { toDomainError } from './identity-provider/provider-failure.mapper';
import type {
  DeletableUser,
  ProfileFactory,
  RegisteredUser,
  RegisterUserInput,
  UserDetailsChanges,
} from './interfaces/users.interface';
import { SystemActorService } from './system-actor.service';

/**
 * Creating, confirming and deleting users, for every kind of user. The identity provider
 * (Cognito) keeps the credentials; our database keeps the person (`user_identities`), the
 * profile for their kind (for example `customers`) and the link between them
 * (`user_identity_associations`). A kind of user calls this service and supplies only its own
 * profile row, so it never touches Cognito.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly provider: IdentityProvider,
    private readonly actors: SystemActorService,
  ) {}

  /**
   * How a user is created:
   * 1. Refuse an email or phone number a live user already has, before touching Cognito.
   * 2. Cognito sign-up with the email (or phone number) as the username. Cognito stores the
   *    password; we never see it again.
   * 3. Add the user to the Cognito group for their kind. That group is the `cognito:groups`
   *    claim in their tokens, which is how every later request knows what kind of user it is.
   * 4. Local only: confirm at once (`COGNITO_AUTO_CONFIRM`), because Floci sends no email or SMS.
   *    Otherwise the user stays PENDING_CONFIRMATION until `confirm`.
   * 5. One database transaction: the identity, then the caller's profile (`createProfile`), then
   *    the link between them. The rows are created by the API system user, since the new user
   *    does not exist yet to be the actor.
   * If step 3, 4 or 5 fails, the Cognito user is deleted again, so a failure leaves no half-made
   * user behind. The password and any other secret never reach a log or an error.
   */
  async register(input: RegisterUserInput, createProfile: ProfileFactory): Promise<RegisteredUser> {
    const email = input.email?.trim().toLowerCase();
    const phoneNumber = input.phoneNumber?.trim();
    const username = email ?? phoneNumber;
    if (!username) {
      throw new DomainError(ERROR_CODE.USER_CONTACT_REQUIRED, 'Email or phone number required');
    }
    await this.assertContactIsFree(email, phoneNumber);

    const { subject } = await this.provider
      .signUp({ username, password: input.password, email, phoneNumber })
      .catch((error: unknown) => {
        throw toDomainError(
          error,
          email ? ERROR_CODE.USER_EMAIL_TAKEN : ERROR_CODE.USER_PHONE_TAKEN,
        );
      });

    try {
      await this.provider.addToGroup(username, GROUP_BY_PERSONA[input.persona]);
      if (this.config.auth.cognito.autoConfirm) {
        await this.provider.adminConfirmSignUp(username);
      }
      return await this.saveRows(input, createProfile, { subject, email, phoneNumber });
    } catch (error) {
      await this.provider
        .deleteUser(username)
        .catch((cleanupError: unknown) =>
          this.logger.error(
            `Could not remove identity provider user ${subject}: ${String(cleanupError)}`,
          ),
        );
      throw await this.translateRegistrationFailure(error, email, phoneNumber);
    }
  }

  /**
   * Finishes sign-up with the code Cognito sent. Cognito checks the code; we then mark the
   * identity ACTIVE, as that identity. Until then login answers AUTH_ACCOUNT_NOT_CONFIRMED.
   */
  async confirm(identifier: string, code: string): Promise<void> {
    const username = identifier.trim();
    await this.provider.confirmSignUp(username, code).catch((error: unknown) => {
      throw toDomainError(error);
    });
    const { userIdentities } = this.database.dao;
    const identity = username.includes('@')
      ? await userIdentities.getByEmail(username.toLowerCase())
      : await userIdentities.getByPhoneNumber(username);
    if (!identity) {
      throw new DomainError(ERROR_CODE.USER_NOT_FOUND, 'No user for this identifier');
    }
    await userIdentities.update(identity.id, { status: USER_IDENTITY_STATUS.ACTIVE }, identity.id);
  }

  async getIdentity(identityId: number): Promise<UserIdentityRow> {
    const identity = await this.database.dao.userIdentities.getById(identityId);
    if (!identity) {
      throw new DomainError(ERROR_CODE.USER_NOT_FOUND, 'User not found');
    }
    return identity;
  }

  async updateIdentity(
    identityId: number,
    changes: UserDetailsChanges,
    actorId: number,
    transaction?: Transaction,
  ): Promise<void> {
    await this.database.dao.userIdentities.update(identityId, changes, actorId, transaction);
  }

  /**
   * How a user is deleted: one transaction soft deletes the link, whatever the caller's
   * `removeProfile` removes, and the identity (status DELETED, `deleted_at`, `deleted_by`), all
   * as that user. Nothing is removed from the database. Only after the commit is the Cognito
   * user deleted, which ends the sign-in for good. If that last step fails the delete still
   * succeeds and the leftover is logged for clean-up: the user already cannot use the API,
   * because the access middleware looks the identity up on every request.
   */
  async delete(
    user: DeletableUser,
    removeProfile: (transaction: Transaction) => Promise<void>,
  ): Promise<void> {
    const { userIdentities, userIdentityAssociations } = this.database.dao;
    await this.database.runInTransaction(async (transaction) => {
      const link = await userIdentityAssociations.getByIdentityAndType(
        user.identityId,
        user.persona,
        transaction,
      );
      if (link) {
        await userIdentityAssociations.delete(link.id, user.identityId, transaction);
      }
      await removeProfile(transaction);
      await userIdentities.delete(user.identityId, user.identityId, transaction);
    });
    await this.provider
      .deleteUser(user.cognitoSub)
      .catch((error: unknown) =>
        this.logger.error(
          `User deleted but identity provider user ${user.cognitoSub} remains: ${String(error)}`,
        ),
      );
  }

  private async assertContactIsFree(email?: string, phoneNumber?: string): Promise<void> {
    const { userIdentities } = this.database.dao;
    if (email && (await userIdentities.getByEmail(email))) {
      throw new DomainError(ERROR_CODE.USER_EMAIL_TAKEN, 'Email already registered');
    }
    if (phoneNumber && (await userIdentities.getByPhoneNumber(phoneNumber))) {
      throw new DomainError(ERROR_CODE.USER_PHONE_TAKEN, 'Phone number already registered');
    }
  }

  private async saveRows(
    input: RegisterUserInput,
    createProfile: ProfileFactory,
    contact: { subject: string; email?: string; phoneNumber?: string },
  ): Promise<RegisteredUser> {
    const actorId = await this.actors.getApiActorId();
    const audit = { createdBy: actorId, updatedBy: actorId };
    const status = this.config.auth.cognito.autoConfirm
      ? USER_IDENTITY_STATUS.ACTIVE
      : USER_IDENTITY_STATUS.PENDING_CONFIRMATION;
    const { userIdentities, userIdentityAssociations } = this.database.dao;
    return this.database.runInTransaction(async (transaction) => {
      const identity = await userIdentities.add(
        {
          ...audit,
          cognitoSub: contact.subject,
          email: contact.email,
          phoneNumber: contact.phoneNumber,
          fullName: input.fullName,
          dateOfBirth: input.dateOfBirth,
          locale: input.locale,
          currencyCode: input.currencyCode,
          timeZone: input.timeZone,
          status,
        },
        transaction,
      );
      const profileId = await createProfile(transaction, { identity, actorId });
      await userIdentityAssociations.add(
        {
          ...audit,
          userIdentityId: identity.id,
          resourceType: input.persona,
          resourceId: profileId,
        },
        transaction,
      );
      return { identity, profileId };
    });
  }

  private async translateRegistrationFailure(
    error: unknown,
    email?: string,
    phoneNumber?: string,
  ): Promise<unknown> {
    if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
      const emailTaken = email
        ? Boolean(await this.database.dao.userIdentities.getByEmail(email))
        : false;
      return new DomainError(
        emailTaken || !phoneNumber ? ERROR_CODE.USER_EMAIL_TAKEN : ERROR_CODE.USER_PHONE_TAKEN,
        'Contact already registered',
      );
    }
    return toDomainError(error);
  }
}
