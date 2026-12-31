import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { SystemActorService } from '../users/system-actor.service';
import { PAYMENT_ADAPTER } from './enums/payments.enum';
import { createPaymentAdapter } from './payment-adapter.factory';
import { PaymentWebhooksController } from './payment-webhooks.controller';
import { PaymentStatusFeed } from './payment-status-feed.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentsSweeper } from './payments-sweeper.service';

@Module({
  imports: [ConfigModule, DatastoreModule],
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
    PaymentsSweeper,
  ],
})
export class PaymentsModule {}
