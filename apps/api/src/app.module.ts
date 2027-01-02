import { ClassSerializerInterceptor, Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { validationExceptionFactory } from '@utility/errors';
import { AllExceptionsFilter } from '@utility/http';
import { AppI18nModule } from '@utility/i18n';
import { AccessModule } from './access/access.module';
import { UsersModule } from './users/users.module';
import { ConfigModule } from './config/config.module';
import { CustomersModule } from './customers/customers.module';
import { HealthModule } from './health/health.module';
import { InventoryModule } from './inventory/inventory.module';
import { LoggingModule } from './logging/logging.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OutboxModule } from './outbox/outbox.module';
import { WorkflowModule } from './workflow/workflow.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    AppI18nModule,
    UsersModule,
    AccessModule,
    CustomersModule,
    InventoryModule,
    OrdersModule,
    PaymentsModule,
    RealtimeModule,
    OutboxModule,
    WorkflowModule,
    NotificationsModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: validationExceptionFactory,
      }),
    },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },
  ],
})
export class AppModule {}
