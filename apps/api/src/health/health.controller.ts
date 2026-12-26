import { Controller, Get } from '@nestjs/common';
import { HealthResponseDto } from './dto/health.response.dto';
import { HEALTH_ROUTE } from './enums/health.enum';
import { HealthService } from './health.service';

@Controller(HEALTH_ROUTE.BASE)
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check(): HealthResponseDto {
    return this.healthService.check();
  }
}
