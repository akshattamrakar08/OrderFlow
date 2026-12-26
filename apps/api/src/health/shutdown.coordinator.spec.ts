import { AppConfig } from '../config/interfaces/app-config.interface';
import { ShutdownCoordinator } from './shutdown.coordinator';

const configWith = (shutdownDrainDelayMs: number): AppConfig =>
  ({ shutdownDrainDelayMs }) as AppConfig;

describe('ShutdownCoordinator', () => {
  afterEach(() => jest.useRealTimers());

  it('is not shutting down until the module is destroyed', () => {
    const coordinator = new ShutdownCoordinator(configWith(0));
    expect(coordinator.isShuttingDown()).toBe(false);
    coordinator.onModuleDestroy();
    expect(coordinator.isShuttingDown()).toBe(true);
  });

  it('does not wait when the drain delay is 0', async () => {
    jest.useFakeTimers();
    const coordinator = new ShutdownCoordinator(configWith(0));
    await expect(coordinator.beforeApplicationShutdown()).resolves.toBeUndefined();
  });

  it('waits for the drain delay before shutdown continues', async () => {
    jest.useFakeTimers();
    const coordinator = new ShutdownCoordinator(configWith(3_000));
    let done = false;
    const pending = coordinator.beforeApplicationShutdown().then(() => {
      done = true;
    });
    await jest.advanceTimersByTimeAsync(2_999);
    expect(done).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await pending;
    expect(done).toBe(true);
  });
});
