import { TestBed } from '@angular/core/testing';
import { Haptics } from './haptics';

describe('Haptics', () => {
  afterEach(() => vi.restoreAllMocks());

  it('vibrates briefly on a tap', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    TestBed.inject(Haptics).tap();
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  it('uses a pattern for success and warning', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const haptics = TestBed.inject(Haptics);
    haptics.success();
    haptics.warning();
    expect(vibrate).toHaveBeenNthCalledWith(1, [10, 40, 10]);
    expect(vibrate).toHaveBeenNthCalledWith(2, [30, 50, 30]);
  });

  it('does nothing when vibration is not supported', () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    expect(() => TestBed.inject(Haptics).tap()).not.toThrow();
  });
});
