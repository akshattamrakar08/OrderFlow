import { DEPENDENCY_STATUS, HEALTH_STATUS } from '../enums/health.enum';

export class ReadinessResponseDto {
  status!: HEALTH_STATUS;
  database!: DEPENDENCY_STATUS;
  cache!: DEPENDENCY_STATUS;
}
