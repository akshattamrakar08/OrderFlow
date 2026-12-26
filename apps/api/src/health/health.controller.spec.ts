import type { Response } from 'express';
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
    const response = { status: jest.fn() } as unknown as Response;
    await expect(controller.ready(response)).resolves.toEqual({
      status: HEALTH_STATUS.OK,
      database: DEPENDENCY_STATUS.UP,
      cache: DEPENDENCY_STATUS.UP,
    });
  });

  it('answers 200 when everything is up', async () => {
    const response = { status: jest.fn() } as unknown as Response;
    await controller.ready(response);
    expect(response.status).not.toHaveBeenCalled();
  });

  it('responds 503 but still returns which dependency is down', async () => {
    cache.ping.mockRejectedValue(new Error('down'));
    const response = { status: jest.fn() } as unknown as Response;
    await expect(controller.ready(response)).resolves.toEqual({
      status: HEALTH_STATUS.UNAVAILABLE,
      database: DEPENDENCY_STATUS.UP,
      cache: DEPENDENCY_STATUS.DOWN,
    });
    expect(response.status).toHaveBeenCalledWith(503);
  });
});
