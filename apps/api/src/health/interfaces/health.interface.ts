import { DEPENDENCY_STATUS, HEALTH_STATUS } from '../enums/health.enum';

export interface HealthCheckResult {
  status: HEALTH_STATUS;
}

export interface ReadinessResult extends HealthCheckResult {
  database: DEPENDENCY_STATUS;
  cache: DEPENDENCY_STATUS;
}
