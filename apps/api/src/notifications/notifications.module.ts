import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { SystemActorService } from '../users/system-actor.service';
import { MessagingModule } from '../messaging/messaging.module';
import { EmailChannel } from './channels/email/email.channel';
import { EMAIL_TRANSPORT } from './channels/email/email.enum';
import type { EmailTransport } from './channels/email/email.interface';
import { EmailRenderer } from './channels/email/email-renderer.service';
import { GmailEmailTransport } from './channels/email/gmail-email-transport';
import { NOTIFICATION_CHANNELS, NOTIFICATION_HANDLERS } from './enums/notifications.enum';
import { AccountNotificationHandler } from './handlers/account-notification.handler';
import { OrderNotificationHandler } from './handlers/order-notification.handler';
import type {
  NotificationChannel,
  NotificationHandler,
} from './interfaces/notifications.interface';
import { NotificationHandlerFactory } from './notification-handler.factory';
import { NotificationMessageHandler } from './notification-message.handler';
import { NotificationsService } from './notifications.service';

/** Without an account the transport refuses to send, and the notification handler is not registered. */
const NO_ACCOUNT: EmailTransport = {
  send: () => Promise.reject(new Error('No email account is set')),
};

/**
 * To add a channel (a websocket push, a mobile push): write a class that implements
 * `NotificationChannel`, provide it here and add it to the `NOTIFICATION_CHANNELS` list below.
 * Nothing else changes: the service builds one notification and gives it to every channel.
 *
 * To handle a new group of events (shipping, invoices): write a class that implements
 * `NotificationHandler` (the events it knows and how to build the notification), provide it here
 * and add it to the `NOTIFICATION_HANDLERS` list. The factory finds it by event type.
 */
@Module({
  imports: [ConfigModule, DatastoreModule, MessagingModule],
  providers: [
    {
      provide: EMAIL_TRANSPORT,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: ({ notifications }: AppConfig): EmailTransport =>
        notifications.email
          ? new GmailEmailTransport(
              notifications.email.user,
              notifications.email.password,
              notifications.email.fromName,
            )
          : NO_ACCOUNT,
    },
    EmailRenderer,
    {
      provide: EmailChannel,
      inject: [CONFIG_TOKEN.APP_CONFIG, EmailRenderer, EMAIL_TRANSPORT],
      useFactory: (config: AppConfig, renderer: EmailRenderer, transport: EmailTransport) =>
        new EmailChannel(renderer, transport, config.notifications.email?.fromName ?? ''),
    },
    {
      provide: NOTIFICATION_CHANNELS,
      inject: [EmailChannel],
      useFactory: (email: EmailChannel): NotificationChannel[] => [email],
    },
    OrderNotificationHandler,
    AccountNotificationHandler,
    {
      provide: NOTIFICATION_HANDLERS,
      inject: [OrderNotificationHandler, AccountNotificationHandler],
      useFactory: (...handlers: NotificationHandler[]): NotificationHandler[] => handlers,
    },
    NotificationHandlerFactory,
    SystemActorService,
    NotificationsService,
    NotificationMessageHandler,
  ],
})
export class NotificationsModule {}
