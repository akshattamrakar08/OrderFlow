import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Tilt } from './tilt';

@Component({ imports: [Tilt], template: '<div appTilt id="card"></div>' })
class Host {}

function pointer(type: string, init: PointerEventInit): PointerEvent {
  return new PointerEvent(type, { bubbles: true, ...init });
}

describe('Tilt', () => {
  function card(): HTMLElement {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#card')!;
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    return element;
  }

  it('leans toward the mouse and levels out when it leaves', () => {
    const element = card();
    expect(element.classList.contains('tilt')).toBe(true);
    element.dispatchEvent(
      pointer('pointermove', { pointerType: 'mouse', clientX: 100, clientY: 0 }),
    );
    expect(element.style.getPropertyValue('--ry')).toBe('8.00deg');
    expect(element.style.getPropertyValue('--rx')).toBe('8.00deg');
    element.dispatchEvent(pointer('pointerleave', { pointerType: 'mouse' }));
    expect(element.style.getPropertyValue('--ry')).toBe('');
  });

  it('ignores touch', () => {
    const element = card();
    element.dispatchEvent(
      pointer('pointermove', { pointerType: 'touch', clientX: 100, clientY: 0 }),
    );
    expect(element.style.getPropertyValue('--ry')).toBe('');
  });
});
