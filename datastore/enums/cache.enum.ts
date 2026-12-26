/**
 * Which cache implementation to use, chosen by configuration.
 * REDIS_PROTOCOL covers any server that speaks the Redis wire protocol
 * (Valkey, Redis, KeyDB, ...). Add a member and a driver to support another kind.
 */
export enum CACHE_DRIVER {
  REDIS_PROTOCOL = 'REDIS_PROTOCOL',
}
