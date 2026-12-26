import { buildPinoHttpOptions } from '@utility/logging';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { HEALTH_ROUTE } from '../health/enums/health.enum';

const NOISY_PATHS = [`/${HEALTH_ROUTE.BASE}`, `/${HEALTH_ROUTE.BASE}/${HEALTH_ROUTE.READY}`];

/** Structured JSON logs (Pino); the options are shared by every app from @utility/logging. */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: buildPinoHttpOptions({ level: config.logging.level, ignorePaths: NOISY_PATHS }),
      }),
    }),
  ],
})
export class LoggingModule {}
