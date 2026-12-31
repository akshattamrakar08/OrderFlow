import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Countdown } from './countdown';

@Component({
  imports: [Countdown],
  template: `<app-countdown [until]="until()" (elapsed)="elapsed = elapsed + 1" />`,
})
class Host {
  readonly until = signal(new Date(Date.now() + 125_000).toISOString());
  elapsed = 0;
}

describe('Countdown', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement.querySelector('app-countdown') as HTMLElement;
    return { fixture, element, host: fixture.componentInstance };
  }

  const shown = (element: HTMLElement) =>
    element.querySelector('app-counter')?.getAttribute('aria-label');

  it('shows the time left as m:ss and counts down each second', () => {
    const { fixture, element } = render();
    expect(shown(element)).toBe('2:05');
    vi.advanceTimersByTime(5_000);
    fixture.detectChanges();
    expect(shown(element)).toBe('2:00');
    expect(element.classList.contains('warn')).toBe(false);
  });

  it('turns to a warning for the last minute', () => {
    const { fixture, element } = render();
    vi.advanceTimersByTime(70_000);
    fixture.detectChanges();
    expect(shown(element)).toBe('0:55');
    expect(element.classList.contains('warn')).toBe(true);
  });

  it('says it is over once, at zero, and stays at 0:00', () => {
    const { fixture, element, host } = render();
    vi.advanceTimersByTime(130_000);
    fixture.detectChanges();
    expect(shown(element)).toBe('0:00');
    expect(element.classList.contains('done')).toBe(true);
    vi.advanceTimersByTime(5_000);
    fixture.detectChanges();
    expect(host.elapsed).toBe(1);
  });
});
