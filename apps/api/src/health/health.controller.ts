import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthResponseDto } from './dto/health.response.dto';
import { ReadinessResponseDto } from './dto/readiness.response.dto';
import { HEALTH_ROUTE, HEALTH_STATUS } from './enums/health.enum';
import type { Response } from 'express';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller(HEALTH_ROUTE.BASE)
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness: the process is up' })
  @ApiOkResponse({ type: HealthResponseDto })
  check(): HealthResponseDto {
    return this.healthService.check();
  }

  @Get(HEALTH_ROUTE.READY)
  @ApiOperation({ summary: 'Readiness: MySQL and the cache are reachable' })
  @ApiOkResponse({ type: ReadinessResponseDto })
  @ApiServiceUnavailableResponse({
    description: 'A dependency is down, or shutdown has started',
    type: ReadinessResponseDto,
  })
  async ready(@Res({ passthrough: true }) response: Response): Promise<ReadinessResponseDto> {
    const result = await this.healthService.checkReadiness();
    if (result.status !== HEALTH_STATUS.OK) {
      // Same body as 200, so callers can see which dependency failed.
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return result;
  }
}
