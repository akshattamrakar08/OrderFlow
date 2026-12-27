import { Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { createDatabase, createCache } from '@datastore';
import type { DatabaseConnection, CacheConnection } from '@datastore';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from './enums/datastore.enum';

const cacheLogger = new Logger('Cache');

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: DATASTORE_TOKEN.DATABASE,
      inject: [CONFIG_TOKEN.APP_CONFIG, PinoLogger],
      useFactory: async (config: AppConfig, logger: PinoLogger): Promise<DatabaseConnection> => {
        logger.setContext('Database');
        const database = createDatabase({ ...config.database, logger });
        await database.ping(); // fail fast if MySQL is unreachable
        return database;
      },
    },
    {
      provide: DATASTORE_TOKEN.CACHE,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: async (config: AppConfig): Promise<CacheConnection> => {
        const cache = createCache({
          ...config.cache,
          onError: (error) => cacheLogger.error(error.message),
        });
        await cache.ping(); // fail fast if Cache is unreachable
        return cache;
      },
    },
  ],
  exports: [DATASTORE_TOKEN.DATABASE, DATASTORE_TOKEN.CACHE],
})
export class DatastoreModule implements OnApplicationShutdown {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(DATASTORE_TOKEN.CACHE) private readonly cache: CacheConnection,
  ) {}

  // Runs after the HTTP server has drained in-flight requests.
  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([this.database.close(), this.cache.close()]);
  }
}
