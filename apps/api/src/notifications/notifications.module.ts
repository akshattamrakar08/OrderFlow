import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { SystemActorService } from '../users/system-actor.service';
import { EmailChannel } from './channels/email/email.channel';
import { EMAIL_TRANSPORT } from './channels/email/email.enum';
import type { EmailTransport } from './channels/email/email.interface';
import { EmailRenderer } from './channels/email/email-renderer.service';
import { GmailEmailTransport } from './channels/email/gmail-email-transport';
import { NOTIFICATION_CHANNELS } from './enums/notifications.enum';
import type { NotificationChannel } from './interfaces/notifications.interface';
import { NotificationsService } from './notifications.service';
import { OutboxPublisher } from './outbox-publisher.service';

/** Without an account the transport refuses to send, and the publisher never runs. */
const NO_ACCOUNT: EmailTransport = {
  send: () => Promise.reject(new Error('No email account is set')),
};

/**
 * To add a channel (a websocket push, a mobile push): write a class that implements
 * `NotificationChannel`, provide it here and add it to the `NOTIFICATION_CHANNELS` list below.
 * Nothing else changes: the service builds one notification and gives it to every channel.
 */
@Module({
  imports: [ConfigModule, DatastoreModule],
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
    SystemActorService,
    NotificationsService,
    OutboxPublisher,
  ],
})
export class NotificationsModule {}
