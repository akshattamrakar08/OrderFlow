import { TestBed } from '@angular/core/testing';
import { Skeleton } from './skeleton';

describe('Skeleton', () => {
  it('is a hidden placeholder line by default', () => {
    const fixture = TestBed.createComponent(Skeleton);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.classList.contains('line')).toBe(true);
    expect(element.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes its shape and size from the inputs', () => {
    const fixture = TestBed.createComponent(Skeleton);
    fixture.componentRef.setInput('shape', 'block');
    fixture.componentRef.setInput('width', '50%');
    fixture.componentRef.setInput('height', '120px');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.classList.contains('block')).toBe(true);
    expect(element.style.width).toBe('50%');
    expect(element.style.height).toBe('120px');
  });
});
