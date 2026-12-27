import { TestBed } from '@angular/core/testing';
import { Icon } from './icon';

describe('Icon', () => {
  function render(name: string, size?: number): HTMLElement {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', name);
    if (size) fixture.componentRef.setInput('size', size);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws the shapes of the named icon', () => {
    const element = render('house');
    expect(element.querySelectorAll('svg > *').length).toBeGreaterThan(0);
    expect(element.querySelector('path')?.getAttribute('d')).toBeTruthy();
  });

  it('draws circles and lines for icons that use them', () => {
    expect(render('sun').querySelector('circle')).not.toBeNull();
    expect(render('plus').querySelector('path')).not.toBeNull();
  });

  it('uses the size and hides itself from screen readers', () => {
    const element = render('user', 30);
    expect(element.querySelector('svg')?.getAttribute('width')).toBe('30');
    expect(element.getAttribute('aria-hidden')).toBe('true');
  });
});
