import { CACHE_DRIVER } from '../enums/cache.enum';
import { createRedisProtocolCache } from './drivers/redis-protocol.driver';
import type { CacheConnection, CacheOptions } from './interfaces/cache.interface';

/**
 * Builds the cache connection for the configured driver. Reads no environment
 * variables; callers pass validated config and close the connection on shutdown.
 */
export function createCache(options: CacheOptions): CacheConnection {
  switch (options.driver) {
    case CACHE_DRIVER.REDIS_PROTOCOL:
      return createRedisProtocolCache(options);
    default: {
      const unsupported: never = options.driver;
      throw new Error(`Unsupported cache driver: ${String(unsupported)}`);
    }
  }
}
