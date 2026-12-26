import { Module } from '@nestjs/common';
import { loadAppConfig } from './app-config';
import { CONFIG_TOKEN } from './enums/config.enum';

@Module({
  providers: [{ provide: CONFIG_TOKEN.APP_CONFIG, useFactory: () => loadAppConfig(process.env) }],
  exports: [CONFIG_TOKEN.APP_CONFIG],
})
export class ConfigModule {}
