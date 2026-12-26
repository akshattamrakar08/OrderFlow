import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { DEPENDENCY_STATUS, HEALTH_STATUS } from './enums/health.enum';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { ShutdownCoordinator } from './shutdown.coordinator';

describe('HealthController', () => {
  const database = { ping: jest.fn() };
  const cache = { ping: jest.fn() };
  let controller: HealthController;

  beforeEach(async () => {
    database.ping.mockResolvedValue(undefined);
    cache.ping.mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: ShutdownCoordinator, useValue: { isShuttingDown: () => false } },
        { provide: DATASTORE_TOKEN.DATABASE, useValue: database },
        { provide: DATASTORE_TOKEN.CACHE, useValue: cache },
      ],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns OK for liveness', () => {
    expect(controller.check()).toEqual({ status: HEALTH_STATUS.OK });
  });

  it('returns readiness when dependencies are up', async () => {
    await expect(controller.ready()).resolves.toEqual({
      status: HEALTH_STATUS.OK,
      database: DEPENDENCY_STATUS.UP,
      cache: DEPENDENCY_STATUS.UP,
    });
  });

  it('responds 503 with the failing dependency when one is down', async () => {
    cache.ping.mockRejectedValue(new Error('down'));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
