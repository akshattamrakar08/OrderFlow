import './telemetry/bootstrap'; // must stay first: instruments libraries as they load
import { setupGracefulShutdown } from '@utility/shutdown';
import { shutdownTelemetry } from '@utility/telemetry';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { CONFIG_TOKEN } from './config/enums/config.enum';
import { AppConfig } from './config/interfaces/app-config.interface';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));
  configureApp(app);
  const config = app.get<AppConfig>(CONFIG_TOKEN.APP_CONFIG);
  setupGracefulShutdown(app, {
    timeoutMs: config.shutdownTimeoutMs,
    afterClose: shutdownTelemetry, // flush traces and logs last, once everything else has closed
  });
  await app.listen(config.port);
}

void bootstrap();
