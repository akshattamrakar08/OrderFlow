import { ApiProperty } from '@nestjs/swagger';
import { DEPENDENCY_STATUS, HEALTH_STATUS } from '../enums/health.enum';

export class ReadinessResponseDto {
  @ApiProperty({ enum: HEALTH_STATUS, enumName: 'HEALTH_STATUS', example: HEALTH_STATUS.OK })
  status!: HEALTH_STATUS;

  @ApiProperty({
    enum: DEPENDENCY_STATUS,
    enumName: 'DEPENDENCY_STATUS',
    example: DEPENDENCY_STATUS.UP,
  })
  database!: DEPENDENCY_STATUS;

  @ApiProperty({
    enum: DEPENDENCY_STATUS,
    enumName: 'DEPENDENCY_STATUS',
    example: DEPENDENCY_STATUS.UP,
  })
  cache!: DEPENDENCY_STATUS;
}
