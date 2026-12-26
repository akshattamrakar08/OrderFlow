import type { DatabaseConnection, CacheConnection } from '@datastore';
import { DEPENDENCY_STATUS, HEALTH_STATUS } from './enums/health.enum';
import { HealthService } from './health.service';
import { ShutdownCoordinator } from './shutdown.coordinator';

const healthy = (): { ping: jest.Mock } => ({ ping: jest.fn().mockResolvedValue(undefined) });
const failing = (): { ping: jest.Mock } => ({
  ping: jest.fn().mockRejectedValue(new Error('connection refused')),
});

function build(
  database: { ping: jest.Mock },
  cache: { ping: jest.Mock },
  shuttingDown = false,
): HealthService {
  const shutdown = { isShuttingDown: () => shuttingDown } as unknown as ShutdownCoordinator;
  return new HealthService(
    database as unknown as DatabaseConnection,
    cache as unknown as CacheConnection,
    shutdown,
  );
}

describe('HealthService', () => {
  it('reports OK for liveness without touching dependencies', () => {
    const database = healthy();
    const cache = healthy();
    expect(build(database, cache).check()).toEqual({ status: HEALTH_STATUS.OK });
    expect(database.ping).not.toHaveBeenCalled();
    expect(cache.ping).not.toHaveBeenCalled();
  });

  it('is ready when the database and Cache answer', async () => {
    await expect(build(healthy(), healthy()).checkReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.OK,
      database: DEPENDENCY_STATUS.UP,
      cache: DEPENDENCY_STATUS.UP,
    });
  });

  it('is unavailable when the database is down', async () => {
    await expect(build(failing(), healthy()).checkReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.UNAVAILABLE,
      database: DEPENDENCY_STATUS.DOWN,
      cache: DEPENDENCY_STATUS.UP,
    });
  });

  it('is unavailable when Cache is down', async () => {
    await expect(build(healthy(), failing()).checkReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.UNAVAILABLE,
      database: DEPENDENCY_STATUS.UP,
      cache: DEPENDENCY_STATUS.DOWN,
    });
  });

  it('reports shutting down without probing dependencies once shutdown has started', async () => {
    const database = healthy();
    const cache = healthy();
    await expect(build(database, cache, true).checkReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.SHUTTING_DOWN,
      database: DEPENDENCY_STATUS.UNKNOWN,
      cache: DEPENDENCY_STATUS.UNKNOWN,
    });
    expect(database.ping).not.toHaveBeenCalled();
    expect(cache.ping).not.toHaveBeenCalled();
  });
});
