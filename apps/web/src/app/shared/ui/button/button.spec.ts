import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Haptics } from '@core/services/haptics';
import { Button } from './button';

@Component({
  imports: [Button],
  template: `<button appButton [variant]="variant()" [loading]="loading()">Save</button>`,
})
class Host {
  variant = signal<'primary' | 'danger'>('primary');
  loading = signal(false);
}

describe('Button', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture;
  }

  it('is a plain button with its label and variant', () => {
    const button = render().nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toContain('Save');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-variant')).toBe('primary');
  });

  it('can be a submit button', () => {
    @Component({ imports: [Button], template: `<button appButton type="submit">Go</button>` })
    class Submit {}
    const fixture = TestBed.createComponent(Submit);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button').getAttribute('type')).toBe('submit');
  });

  it('shows a spinner and marks itself busy while loading', () => {
    const fixture = render();
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.querySelector('app-spinner')).not.toBeNull();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.classList.contains('loading')).toBe(true);
  });

  it('gives a haptic tap on press', () => {
    const tap = vi.spyOn(TestBed.inject(Haptics), 'tap');
    const button = render().nativeElement.querySelector('button') as HTMLButtonElement;
    button.dispatchEvent(new Event('pointerdown'));
    expect(tap).toHaveBeenCalled();
  });
});
