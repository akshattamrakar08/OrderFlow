import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Spotlight } from './spotlight';

@Component({ imports: [Spotlight], template: `<div appSpotlight class="box"></div>` })
class Host {}

describe('Spotlight', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('.box') as HTMLElement;
    box.getBoundingClientRect = () => ({ left: 10, top: 20 }) as DOMRect;
    return box;
  }

  const move = (type: string, x: number, y: number) =>
    Object.assign(new MouseEvent(type, { clientX: x, clientY: y }), {});

  it('is a spotlight surface', () => {
    expect(setup().classList.contains('spot')).toBe(true);
  });

  it('follows the pointer and lights up, then goes dark when it leaves', () => {
    const box = setup();
    box.dispatchEvent(move('pointermove', 60, 90));
    expect(box.style.getPropertyValue('--mx')).toBe('50px');
    expect(box.style.getPropertyValue('--my')).toBe('70px');
    expect(box.classList.contains('lit')).toBe(true);
    box.dispatchEvent(move('pointerleave', 0, 0));
    expect(box.classList.contains('lit')).toBe(false);
  });
});
