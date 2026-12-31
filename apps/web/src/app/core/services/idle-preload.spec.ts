import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { IdlePreload, PRELOAD_DELAY_MS } from './idle-preload';

describe('IdlePreload', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits before loading a lazy route', () => {
    const load = vi.fn(() => of('loaded'));
    TestBed.inject(IdlePreload)
      .preload({ path: 'a', loadComponent: () => Promise.resolve(class {}) }, load)
      .subscribe();
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PRELOAD_DELAY_MS);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('ignores routes that are not lazy', () => {
    const load = vi.fn(() => of('loaded'));
    TestBed.inject(IdlePreload).preload({ path: 'b' }, load).subscribe();
    vi.advanceTimersByTime(PRELOAD_DELAY_MS * 2);
    expect(load).not.toHaveBeenCalled();
  });
});
