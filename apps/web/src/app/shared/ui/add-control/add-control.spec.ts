import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AddControl } from './add-control';

@Component({
  imports: [AddControl],
  template: `<app-add-control
    label="Mug"
    [quantity]="quantity()"
    [max]="3"
    (changed)="moves.push($event)"
  />`,
})
class Host {
  quantity = signal(0);
  moves: number[] = [];
}

describe('AddControl', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      pill: root.querySelector('.pill') as HTMLElement,
      minus: root.querySelector('.minus') as HTMLButtonElement,
      plus: root.querySelector('.plus') as HTMLButtonElement,
    };
  }

  it('is one round button at zero, with minus unavailable', () => {
    const { pill, minus } = setup();
    expect(pill.classList.contains('has')).toBe(false);
    expect(minus.disabled).toBe(true);
  });

  it('asks for one more or one less', () => {
    const { fixture, minus, plus } = setup();
    plus.click();
    fixture.componentInstance.quantity.set(2);
    fixture.detectChanges();
    minus.click();
    expect(fixture.componentInstance.moves).toEqual([1, -1]);
  });

  it('grows once something is chosen', () => {
    const { fixture, pill } = setup();
    fixture.componentInstance.quantity.set(1);
    fixture.detectChanges();
    expect(pill.classList.contains('has')).toBe(true);
  });

  it('stops at the limit and turns plus into a check', () => {
    const { fixture, plus } = setup();
    fixture.componentInstance.quantity.set(3);
    fixture.detectChanges();
    expect(plus.disabled).toBe(true);
    expect(plus.querySelector('app-icon-morph')?.classList.contains('on')).toBe(true);
  });
});
