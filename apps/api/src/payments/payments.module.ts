import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { SystemActorService } from '../users/system-actor.service';
import { MessagingModule } from '../messaging/messaging.module';
import { PAYMENT_ADAPTER } from './enums/payments.enum';
import { PaymentMessageHandler } from './payment-message.handler';
import { createPaymentAdapter } from './payment-adapter.factory';
import { PaymentWebhooksController } from './payment-webhooks.controller';
import { PaymentStatusFeed } from './payment-status-feed.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [ConfigModule, DatastoreModule, MessagingModule],
  controllers: [PaymentsController, PaymentWebhooksController],
  providers: [
    {
      provide: PAYMENT_ADAPTER,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: (config: AppConfig) => createPaymentAdapter(config.payments),
    },
    SystemActorService,
    PaymentStatusFeed,
    PaymentsService,
    PaymentMessageHandler,
  ],
})
export class PaymentsModule {}
