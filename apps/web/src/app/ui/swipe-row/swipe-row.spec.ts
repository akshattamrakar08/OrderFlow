import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SwipeRow } from './swipe-row';

@Component({
  imports: [SwipeRow],
  template: `<div
    appSwipeRow
    [actionsWidth]="120"
    (opened)="states.push($event)"
    (click)="clicks = clicks + 1"
  >
    Row
  </div>`,
})
class Host {
  states: boolean[] = [];
  clicks = 0;
}

function pointer(type: string, x: number, pointerType = 'touch'): Event {
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    clientX: x,
    pointerId: 1,
    pointerType,
  });
}

describe('SwipeRow', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('div') as HTMLElement;
    return { fixture, row };
  }

  function drag(row: HTMLElement, from: number, to: number, kind = 'touch') {
    row.dispatchEvent(pointer('pointerdown', from, kind));
    row.dispatchEvent(pointer('pointermove', to, kind));
    row.dispatchEvent(pointer('pointerup', to, kind));
  }

  it('follows the finger and opens past halfway', () => {
    const { fixture, row } = render();
    row.dispatchEvent(pointer('pointerdown', 300));
    row.dispatchEvent(pointer('pointermove', 220));
    fixture.detectChanges();
    expect(row.style.transform).toBe('translateX(-80px)');

    row.dispatchEvent(pointer('pointerup', 220));
    fixture.detectChanges();
    expect(row.style.transform).toBe('translateX(-120px)');
    expect(fixture.componentInstance.states).toEqual([true]);
  });

  it('springs shut when released early', () => {
    const { fixture, row } = render();
    drag(row, 300, 270);
    fixture.detectChanges();
    expect(row.style.transform).toBe('');
    expect(fixture.componentInstance.states).toEqual([]);
  });

  it('closes again when dragged back', () => {
    const { fixture, row } = render();
    drag(row, 300, 200);
    drag(row, 200, 300);
    fixture.detectChanges();
    expect(fixture.componentInstance.states).toEqual([true, false]);
    expect(row.style.transform).toBe('');
  });

  it('ignores a mouse so the buttons are used instead', () => {
    const { fixture, row } = render();
    drag(row, 300, 100, 'mouse');
    fixture.detectChanges();
    expect(row.style.transform).toBe('');
    expect(fixture.componentInstance.states).toEqual([]);
  });

  it('does not count the end of a drag as a tap, but closing an open row is not a tap either', () => {
    const { fixture, row } = render();
    drag(row, 300, 200);
    row.click();
    expect(fixture.componentInstance.clicks).toBe(0);

    row.click();
    expect(fixture.componentInstance.clicks).toBe(0);
    expect(fixture.componentInstance.states).toEqual([true, false]);

    row.click();
    expect(fixture.componentInstance.clicks).toBe(1);
  });
});
