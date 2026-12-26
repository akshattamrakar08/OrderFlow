import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, CacheConnection } from '@datastore';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { DEPENDENCY_STATUS, HEALTH_STATUS } from './enums/health.enum';
import { HealthCheckResult, ReadinessResult } from './interfaces/health.interface';
import { ShutdownCoordinator } from './shutdown.coordinator';

const PROBE_TIMEOUT_MS = 2_000;

@Injectable()
export class HealthService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(DATASTORE_TOKEN.CACHE) private readonly cache: CacheConnection,
    private readonly shutdown: ShutdownCoordinator,
  ) {}

  /** Liveness: the process is up. Checks no dependencies. */
  check(): HealthCheckResult {
    return { status: HEALTH_STATUS.OK };
  }

  /** Readiness: the dependencies this API needs are reachable. */
  async checkReadiness(): Promise<ReadinessResult> {
    if (this.shutdown.isShuttingDown()) {
      // Dependencies may already be closing; do not probe them.
      return {
        status: HEALTH_STATUS.SHUTTING_DOWN,
        database: DEPENDENCY_STATUS.UNKNOWN,
        cache: DEPENDENCY_STATUS.UNKNOWN,
      };
    }
    const [database, cache] = await Promise.all([
      this.probe(() => this.database.ping()),
      this.probe(() => this.cache.ping()),
    ]);
    const ready = database === DEPENDENCY_STATUS.UP && cache === DEPENDENCY_STATUS.UP;
    return { status: ready ? HEALTH_STATUS.OK : HEALTH_STATUS.UNAVAILABLE, database, cache };
  }

  private async probe(check: () => Promise<void>): Promise<DEPENDENCY_STATUS> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('probe timed out')), PROBE_TIMEOUT_MS);
    });
    try {
      await Promise.race([check(), timeout]);
      return DEPENDENCY_STATUS.UP;
    } catch {
      return DEPENDENCY_STATUS.DOWN;
    } finally {
      clearTimeout(timer);
    }
  }
}
