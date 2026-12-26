import { HEALTH_STATUS } from './enums/health.enum';
import { HealthService } from './health.service';

describe('HealthService', () => {
  it('reports OK', () => {
    expect(new HealthService().check()).toEqual({ status: HEALTH_STATUS.OK });
  });
});
