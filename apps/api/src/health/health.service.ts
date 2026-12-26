import { Injectable } from '@nestjs/common';
import { HEALTH_STATUS } from './enums/health.enum';
import { HealthCheckResult } from './interfaces/health.interface';

@Injectable()
export class HealthService {
  check(): HealthCheckResult {
    return { status: HEALTH_STATUS.OK };
  }
}
