import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HEALTH_STATUS } from './enums/health.enum';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns the health status from the service', () => {
    expect(controller.check()).toEqual({ status: HEALTH_STATUS.OK });
  });
});
