import { TestBed } from '@angular/core/testing';
import { ComingSoon } from './coming-soon';

describe('ComingSoon', () => {
  function render(icon?: string) {
    const fixture = TestBed.createComponent(ComingSoon);
    fixture.componentRef.setInput('title', 'Orders');
    fixture.componentRef.setInput('description', 'Place and follow orders.');
    if (icon) fixture.componentRef.setInput('icon', icon);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the title and description', () => {
    const element = render('shopping-bag');
    expect(element.querySelector('h1')?.textContent).toBe('Orders');
    expect(element.textContent).toContain('Place and follow orders.');
    expect(element.textContent).toContain('Coming soon');
  });

  it('falls back to a default icon for an unknown name', () => {
    expect(render('not-an-icon').querySelector('app-icon svg')).not.toBeNull();
  });
});
