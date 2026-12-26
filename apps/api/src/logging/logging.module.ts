import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { HEALTH_ROUTE } from '../health/enums/health.enum';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';

const NOISY_PATHS = new Set([
  `/${HEALTH_ROUTE.BASE}`,
  `/${HEALTH_ROUTE.BASE}/${HEALTH_ROUTE.READY}`,
]);

/** Structured JSON logs (Pino). Trace and span ids are added by the OpenTelemetry Pino instrumentation. */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.logging.level,
          redact: {
            paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
            censor: '[redacted]',
          },
          autoLogging: { ignore: (req: { url?: string }) => NOISY_PATHS.has(req.url ?? '') },
        },
      }),
    }),
  ],
})
export class LoggingModule {}
