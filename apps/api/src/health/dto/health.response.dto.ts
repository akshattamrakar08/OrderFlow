import { ApiProperty } from '@nestjs/swagger';
import { HEALTH_STATUS } from '../enums/health.enum';

export class HealthResponseDto {
  @ApiProperty({ enum: HEALTH_STATUS, enumName: 'HEALTH_STATUS', example: HEALTH_STATUS.OK })
  status!: HEALTH_STATUS;
}
