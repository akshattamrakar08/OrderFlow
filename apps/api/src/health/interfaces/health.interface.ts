import { HEALTH_STATUS } from '../enums/health.enum';

export interface HealthCheckResult {
  status: HEALTH_STATUS;
}
