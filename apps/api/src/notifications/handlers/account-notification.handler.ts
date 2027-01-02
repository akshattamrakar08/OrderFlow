import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow } from '@datastore';
import { NOTIFICATION_CHANNEL, OUTBOX_EVENT_TYPE } from '@datastore';
import { CONFIG_TOKEN } from '../../config/enums/config.enum';
import type { AppConfig } from '../../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../../datastore/enums/datastore.enum';
import { NOTIFICATION_SUBJECT, SKIP_REASON, WEB_PATH } from '../enums/notifications.enum';
import type { Notification, NotificationHandler } from '../interfaces/notifications.interface';

const FALLBACK_NAME = 'there';

/**
 * The events of a person's account: a new account (with the code to confirm the email), a new
 * code asked for, and the account confirmed. These are not optional for the person: they cannot
 * use the account without the code, so the customer's email preference does not apply.
 */
@Injectable()
export class AccountNotificationHandler implements NotificationHandler {
  readonly events = [
    OUTBOX_EVENT_TYPE.USER_REGISTERED,
    OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED,
    OUTBOX_EVENT_TYPE.USER_CONFIRMED,
  ] as const;

  /** The code is kept only until the email is sent. */
  readonly redact = ['code'] as const;

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async build(event: OutboxEventRow): Promise<Notification | SKIP_REASON> {
    const user = await this.database.dao.userIdentities.getById(event.resourceId);
    if (!user) {
      return SKIP_REASON.NO_RECIPIENT;
    }
    const { code, codeMinutes } = event.payload as { code?: string; codeMinutes?: number };
    if (event.type !== OUTBOX_EVENT_TYPE.USER_CONFIRMED && !code) {
      return SKIP_REASON.NO_CODE;
    }
    return {
      subject: NOTIFICATION_SUBJECT.ACCOUNT,
      recipient: {
        userIdentityId: user.id,
        name: user.fullName?.split(' ')[0] || FALLBACK_NAME,
        email: user.email ?? undefined,
        allows: { [NOTIFICATION_CHANNEL.EMAIL]: true },
      },
      code,
      codeMinutes,
      links: { home: `${this.config.notifications.webBaseUrl}${WEB_PATH.HOME}` },
    };
  }
}
