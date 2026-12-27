import { INestApplication } from '@nestjs/common';
import { setupGracefulShutdown } from './graceful-shutdown';

type Handler = () => void;

describe('setupGracefulShutdown', () => {
  let handlers: Map<string, Handler>;
  let exit: jest.SpyInstance;
  const calls: string[] = [];

  const flush = async (): Promise<void> => {
    // let the async shutdown sequence run to its exit
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    calls.length = 0;
    handlers = new Map();
    jest.spyOn(process, 'once').mockImplementation(((signal: string, handler: Handler) => {
      handlers.set(signal, handler);
      return process;
    }) as never);
    exit = jest.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      calls.push(`exit:${code}`);
    }) as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const appThat = (close: () => Promise<void>): INestApplication =>
    ({ close }) as unknown as INestApplication;

  it('listens for SIGTERM and SIGINT only', () => {
    setupGracefulShutdown(
      appThat(async () => undefined),
      { timeoutMs: 1000 },
    );
    expect([...handlers.keys()].sort()).toEqual(['SIGINT', 'SIGTERM']);
  });

  it('closes the app, then runs afterClose, then exits cleanly, in that order', async () => {
    const app = appThat(async () => {
      calls.push('close');
    });
    setupGracefulShutdown(app, {
      timeoutMs: 1000,
      afterClose: async () => {
        calls.push('afterClose');
      },
    });

    handlers.get('SIGTERM')?.();
    await flush();

    expect(calls).toEqual(['close', 'afterClose', 'exit:0']);
  });

  it('does not run afterClose until the app has finished closing', async () => {
    let finishClose: () => void = () => undefined;
    const app = appThat(
      () =>
        new Promise<void>((resolve) => {
          finishClose = resolve;
        }),
    );
    const afterClose = jest.fn().mockResolvedValue(undefined);
    setupGracefulShutdown(app, { timeoutMs: 1000, afterClose });

    handlers.get('SIGINT')?.();
    await flush();
    expect(afterClose).not.toHaveBeenCalled();

    finishClose();
    await flush();
    expect(afterClose).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['exit:0']);
  });

  it('exits with code 1 when closing fails, without running afterClose', async () => {
    const afterClose = jest.fn();
    const app = appThat(async () => {
      throw new Error('boom');
    });
    setupGracefulShutdown(app, { timeoutMs: 1000, afterClose });

    handlers.get('SIGTERM')?.();
    await flush();

    expect(afterClose).not.toHaveBeenCalled();
    expect(calls).toEqual(['exit:1']);
  });

  it('forces exit with code 1 when shutting down takes longer than the timeout', async () => {
    const app = appThat(() => new Promise<void>(() => undefined)); // never closes
    setupGracefulShutdown(app, { timeoutMs: 5000 });

    handlers.get('SIGTERM')?.();
    await flush();
    expect(exit).not.toHaveBeenCalled();

    jest.advanceTimersByTime(5000);
    expect(calls).toEqual(['exit:1']);
  });
});
