import { TestBed } from '@angular/core/testing';
import { Spinner, SpinnerVariant } from './spinner';

describe('Spinner', () => {
  function render(variant?: SpinnerVariant, size?: number): HTMLElement {
    const fixture = TestBed.createComponent(Spinner);
    if (variant) fixture.componentRef.setInput('variant', variant);
    if (size) fixture.componentRef.setInput('size', size);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('is a ring by default and announces itself', () => {
    const element = render();
    expect(element.querySelector('.ring')).not.toBeNull();
    expect(element.getAttribute('role')).toBe('status');
  });

  it.each([
    ['dots', '.dot', 3],
    ['bars', '.bar', 4],
    ['pulse', '.pulse', 1],
  ] as const)('draws the %s variant', (variant, selector, count) => {
    expect(render(variant).querySelectorAll(selector)).toHaveLength(count);
  });

  it('takes its size from the input', () => {
    expect(render('ring', 36).style.getPropertyValue('--size')).toBe('36px');
  });
});
