import './telemetry/bootstrap'; // must stay first: instruments libraries as they load
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { SHUTDOWN_SIGNAL } from './common/enums/runtime.enum';
import { CONFIG_TOKEN } from './config/enums/config.enum';
import { AppConfig } from './config/interfaces/app-config.interface';

const FORCED_SHUTDOWN_EXIT_CODE = 1;

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));
  configureApp(app);
  const config = app.get<AppConfig>(CONFIG_TOKEN.APP_CONFIG);
  const signals = Object.values(SHUTDOWN_SIGNAL);

  // Nest closes the app on these signals: stops accepting connections,
  // waits for in-flight requests, then runs onModuleDestroy/onApplicationShutdown hooks
  // (which close the database and Cache connections).
  app.enableShutdownHooks(signals);

  for (const signal of signals) {
    process.once(signal, () => {
      logger.log(`${signal} received, draining (timeout ${config.shutdownTimeoutMs}ms)`);
      setTimeout(() => {
        logger.error('Shutdown timed out, forcing exit');
        process.exit(FORCED_SHUTDOWN_EXIT_CODE);
      }, config.shutdownTimeoutMs).unref();
    });
  }

  await app.listen(config.port);
}

void bootstrap();
