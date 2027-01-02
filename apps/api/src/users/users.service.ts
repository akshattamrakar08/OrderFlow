import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DatabaseConnection, Transaction, UserIdentityRow } from '@datastore';
import {
  DatabaseError,
  NOTIFICATION_CHANNEL,
  OUTBOX_EVENT_TYPE,
  RESOURCE_TYPE,
  USER_IDENTITY_STATUS,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
} from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { currentTraceparent } from '@utility/telemetry';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { VerificationService } from '../verification/verification.service';
import { VERIFICATION_CODE } from '../verification/enums/verification.enum';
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
    private readonly verification: VerificationService,
  ) {}

  /**
   * How a user is created:
   * 1. Refuse an email or phone number a live user already has, before touching Cognito.
   * 2. Create the Cognito user with the email as the username. Cognito stores the password (we
   *    never see it again) and sends nothing: every message to the user is ours, through the outbox.
   * 3. Add the user to the Cognito group for their kind. That group is the `cognito:groups`
   *    claim in their tokens, which is how every later request knows what kind of user it is.
   * 4. Unless `COGNITO_AUTO_CONFIRM` is on, disable the Cognito user until they confirm their
   *    email, so no token can exist for an unconfirmed user.
   * 5. One database transaction: the identity (PENDING_CONFIRMATION, or ACTIVE with auto
   *    confirm), the caller's profile (`createProfile`), the link between them, and the outbox
   *    event. `USER_REGISTERED` carries the one-time code for the email; with auto confirm there
   *    is no code and `USER_CONFIRMED` (the welcome email) is written instead. The rows are
   *    created by the API system user, since the new user does not exist yet to be the actor.
   * If step 3, 4 or 5 fails, the Cognito user is deleted again, so a failure leaves no half-made
   * user behind. The password and the code never reach a log or an error.
   */
  async register(input: RegisterUserInput, createProfile: ProfileFactory): Promise<RegisteredUser> {
    const email = input.email.trim().toLowerCase();
    const phoneNumber = input.phoneNumber?.trim();
    await this.assertContactIsFree(email, phoneNumber);

    const { subject } = await this.provider
      .createUser({ username: email, password: input.password, email, phoneNumber })
      .catch((error: unknown) => {
        throw toDomainError(error, ERROR_CODE.USER_EMAIL_TAKEN);
      });

    try {
      await this.provider.addToGroup(email, GROUP_BY_PERSONA[input.persona]);
      if (!this.config.auth.cognito.autoConfirm) {
        await this.provider.disableUser(email);
      }
      return await this.saveRows(input, createProfile, { subject, email, phoneNumber });
    } catch (error) {
      await this.provider
        .deleteUser(email)
        .catch((cleanupError: unknown) =>
          this.logger.error(
            `Could not remove identity provider user ${subject}: ${String(cleanupError)}`,
          ),
        );
      throw await this.translateRegistrationFailure(error, email, phoneNumber);
    }
  }

  /**
   * Finishes sign-up with the code we emailed. An unknown identifier, a user who is already
   * confirmed and a wrong code all answer the same, so nobody can probe which addresses exist.
   * 1. `VerificationService` checks the code (and counts a wrong guess, five lock it).
   * 2. The Cognito user is enabled first: if the next step fails, the code is still pending and
   *    the user can enter it again.
   * 3. One transaction: the code is marked used, the identity becomes ACTIVE, and `USER_CONFIRMED`
   *    (the welcome email) is written.
   */
  async confirm(identifier: string, code: string): Promise<void> {
    const identity = await this.findPending(identifier);
    if (!identity) {
      throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'No code to check');
    }
    const challenge = await this.verification.verify(this.subjectOf(identity), code, identity.id);
    await this.provider.enableUser(this.usernameOf(identity)).catch((error: unknown) => {
      throw toDomainError(error);
    });
    await this.database.runInTransaction(async (transaction) => {
      if (!(await this.verification.consume(challenge, identity.id, transaction))) {
        throw new DomainError(ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID, 'Code already used');
      }
      await this.database.dao.userIdentities.update(
        identity.id,
        { status: USER_IDENTITY_STATUS.ACTIVE },
        identity.id,
        transaction,
      );
      await this.addEvent(OUTBOX_EVENT_TYPE.USER_CONFIRMED, identity, identity.id, {}, transaction);
    });
  }

  /**
   * Sends a new code to someone who has not confirmed yet. It answers the same whether or not
   * the identifier belongs to such a user. The cooldown and the hourly limit are in
   * `VerificationService`.
   */
  async resendConfirmation(identifier: string): Promise<void> {
    const identity = await this.findPending(identifier);
    if (!identity) {
      return;
    }
    await this.database.runInTransaction(async (transaction) => {
      const issued = await this.verification.issue(
        this.subjectOf(identity),
        { channel: NOTIFICATION_CHANNEL.EMAIL, actorId: identity.id },
        transaction,
      );
      await this.addEvent(
        OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED,
        identity,
        identity.id,
        { code: issued.code },
        transaction,
      );
    });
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

  private async assertContactIsFree(email: string, phoneNumber?: string): Promise<void> {
    const { userIdentities } = this.database.dao;
    if (await userIdentities.getByEmail(email)) {
      throw new DomainError(ERROR_CODE.USER_EMAIL_TAKEN, 'Email already registered');
    }
    if (phoneNumber && (await userIdentities.getByPhoneNumber(phoneNumber))) {
      throw new DomainError(ERROR_CODE.USER_PHONE_TAKEN, 'Phone number already registered');
    }
  }

  private async saveRows(
    input: RegisterUserInput,
    createProfile: ProfileFactory,
    contact: { subject: string; email: string; phoneNumber?: string },
  ): Promise<RegisteredUser> {
    const actorId = await this.actors.getApiActorId();
    const audit = { createdBy: actorId, updatedBy: actorId };
    const { autoConfirm } = this.config.auth.cognito;
    const status = autoConfirm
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
      if (autoConfirm) {
        await this.addEvent(OUTBOX_EVENT_TYPE.USER_CONFIRMED, identity, actorId, {}, transaction);
      } else {
        const issued = await this.verification.issue(
          this.subjectOf(identity),
          { channel: NOTIFICATION_CHANNEL.EMAIL, actorId },
          transaction,
        );
        await this.addEvent(
          OUTBOX_EVENT_TYPE.USER_REGISTERED,
          identity,
          actorId,
          { code: issued.code },
          transaction,
        );
      }
      return { identity, profileId };
    });
  }

  private async findPending(identifier: string): Promise<UserIdentityRow | undefined> {
    const value = identifier.trim();
    const { userIdentities } = this.database.dao;
    const identity = value.includes('@')
      ? await userIdentities.getByEmail(value.toLowerCase())
      : await userIdentities.getByPhoneNumber(value);
    return identity?.status === USER_IDENTITY_STATUS.PENDING_CONFIRMATION ? identity : undefined;
  }

  private subjectOf(identity: UserIdentityRow) {
    return {
      resourceType: VERIFICATION_RESOURCE_TYPE.USER_IDENTITY,
      resourceId: identity.id,
      purpose: VERIFICATION_PURPOSE.EMAIL_CONFIRMATION,
    };
  }

  private usernameOf(identity: UserIdentityRow): string {
    return identity.email ?? (identity.phoneNumber as string);
  }

  /** Values are strings in events, as over HTTP. The code is removed from the event once it is sent. */
  private addEvent(
    type: OUTBOX_EVENT_TYPE,
    identity: UserIdentityRow,
    actorId: number,
    extra: { code?: string },
    transaction: Transaction,
  ): Promise<void> {
    return this.database.dao.outboxEvents.add(
      {
        resourceType: RESOURCE_TYPE.USER_IDENTITY,
        resourceId: identity.id,
        type,
        payload: {
          userIdentityId: String(identity.id),
          ...(extra.code && {
            code: extra.code,
            codeMinutes: VERIFICATION_CODE.TTL_MINUTES,
          }),
        },
        traceContext: currentTraceparent(),
        createdBy: actorId,
        updatedBy: actorId,
      },
      transaction,
    );
  }

  private async translateRegistrationFailure(
    error: unknown,
    email: string,
    phoneNumber?: string,
  ): Promise<unknown> {
    if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
      const emailTaken = Boolean(await this.database.dao.userIdentities.getByEmail(email));
      return new DomainError(
        emailTaken || !phoneNumber ? ERROR_CODE.USER_EMAIL_TAKEN : ERROR_CODE.USER_PHONE_TAKEN,
        'Contact already registered',
      );
    }
    return toDomainError(error);
  }
}
