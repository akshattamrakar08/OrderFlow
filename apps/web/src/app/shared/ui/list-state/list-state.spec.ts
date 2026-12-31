import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ListState } from './list-state';

@Component({
  imports: [ListState],
  template: `
    <app-list-state
      [loading]="loading()"
      [error]="error()"
      [empty]="empty()"
      (retry)="retries = retries + 1"
    >
      <p empty class="none">Nothing here</p>
      <p class="rows">The list</p>
    </app-list-state>
  `,
})
class Host {
  readonly loading = signal(false);
  readonly error = signal('');
  readonly empty = signal(false);
  retries = 0;
}

describe('ListState', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return {
      fixture,
      element: fixture.nativeElement as HTMLElement,
      host: fixture.componentInstance,
    };
  }

  it('shows the list when there is something to show', () => {
    const { element } = render();
    expect(element.querySelector('.rows')).not.toBeNull();
    expect(element.querySelector('.none')).toBeNull();
  });

  it('shows placeholders while loading', () => {
    const { fixture, element, host } = render();
    host.loading.set(true);
    fixture.detectChanges();
    expect(element.querySelectorAll('app-skeleton')).toHaveLength(3);
    expect(element.querySelector('.rows')).toBeNull();
  });

  it('shows the empty message', () => {
    const { fixture, element, host } = render();
    host.empty.set(true);
    fixture.detectChanges();
    expect(element.querySelector('.none')?.textContent).toBe('Nothing here');
  });

  it('shows the error with a retry that asks the screen to load again', () => {
    const { fixture, element, host } = render();
    host.error.set('Cannot reach the server');
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Cannot reach');
    (element.querySelector('button') as HTMLButtonElement).click();
    expect(host.retries).toBe(1);
  });
});
