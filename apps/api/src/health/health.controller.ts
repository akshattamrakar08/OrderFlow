import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthResponseDto } from './dto/health.response.dto';
import { ReadinessResponseDto } from './dto/readiness.response.dto';
import { HEALTH_ROUTE, HEALTH_STATUS } from './enums/health.enum';
import { HealthService } from './health.service';

@Controller(HEALTH_ROUTE.BASE)
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check(): HealthResponseDto {
    return this.healthService.check();
  }

  @Get(HEALTH_ROUTE.READY)
  async ready(): Promise<ReadinessResponseDto> {
    const result = await this.healthService.checkReadiness();
    if (result.status !== HEALTH_STATUS.OK) {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
