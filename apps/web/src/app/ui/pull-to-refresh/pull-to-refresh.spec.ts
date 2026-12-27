import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PullToRefresh } from './pull-to-refresh';

@Component({
  imports: [PullToRefresh],
  template: `<app-pull-to-refresh [busy]="busy()" (refresh)="refreshed = refreshed + 1"
    ><p>Content</p></app-pull-to-refresh
  >`,
})
class Host {
  busy = signal(false);
  refreshed = 0;
}

function touch(type: string, y: number): Event {
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    touches: [{ clientY: y }],
  });
}

describe('PullToRefresh', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement.querySelector('app-pull-to-refresh') as HTMLElement;
    return { fixture, element };
  }

  const scrollTo = (y: number) =>
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });

  beforeEach(() => scrollTo(0));

  it('shows its content', () => {
    expect(render().element.textContent).toContain('Content');
  });

  it('refreshes after a long pull at the top', () => {
    const { fixture, element } = render();
    element.dispatchEvent(touch('touchstart', 100));
    element.dispatchEvent(touch('touchmove', 260));
    fixture.detectChanges();
    expect(element.style.getPropertyValue('--pull')).toBe('80px');
    expect(element.style.getPropertyValue('--pull-n')).toBe('80');

    element.dispatchEvent(new Event('touchend'));
    expect(fixture.componentInstance.refreshed).toBe(1);
  });

  it('springs back without refreshing after a short pull', () => {
    const { fixture, element } = render();
    element.dispatchEvent(touch('touchstart', 100));
    element.dispatchEvent(touch('touchmove', 150));
    element.dispatchEvent(new Event('touchend'));
    fixture.detectChanges();
    expect(fixture.componentInstance.refreshed).toBe(0);
    expect(element.style.getPropertyValue('--pull')).toBe('0px');
  });

  it('does not start when the page is scrolled down', () => {
    scrollTo(200);
    const { fixture, element } = render();
    element.dispatchEvent(touch('touchstart', 100));
    element.dispatchEvent(touch('touchmove', 300));
    element.dispatchEvent(new Event('touchend'));
    expect(fixture.componentInstance.refreshed).toBe(0);
  });

  it('shows a spinner while busy', () => {
    const { fixture, element } = render();
    fixture.componentInstance.busy.set(true);
    fixture.detectChanges();
    expect(element.querySelector('app-spinner')).not.toBeNull();
  });
});
