import { ClassSerializerInterceptor, Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ApiInfoModule } from './api-info/api-info.module';
import { validationExceptionFactory } from '@utility/errors';
import { AllExceptionsFilter } from '@utility/http';
import { AppI18nModule } from '@utility/i18n';
import { AccessModule } from './access/access.module';
import { UsersModule } from './users/users.module';
import { ConfigModule } from './config/config.module';
import { CustomersModule } from './customers/customers.module';
import { GraphqlApiModule } from './graphql/graphql-api.module';
import { HealthModule } from './health/health.module';
import { LoggingModule } from './logging/logging.module';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    AppI18nModule,
    UsersModule,
    AccessModule,
    CustomersModule,
    HealthModule,
    GraphqlApiModule,
    ApiInfoModule,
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
