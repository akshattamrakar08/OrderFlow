import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Draggable } from './draggable';

@Component({
  imports: [Draggable],
  template: `
    <div class="bin"></div>
    <div class="row" appDraggable dropOn=".bin" (dropped)="count = count + 1">Row</div>
  `,
})
class Host {
  count = 0;
}

describe('Draggable', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const row = root.querySelector('.row') as HTMLElement;
    const bin = root.querySelector('.bin') as HTMLElement;
    document.body.appendChild(root);
    bin.getBoundingClientRect = () => ({ left: 0, right: 100, top: 200, bottom: 260 }) as DOMRect;
    return { fixture, row, bin };
  }

  const pointer = (type: string, x: number, y: number) =>
    Object.assign(new MouseEvent(type, { clientX: x, clientY: y, button: 0 }), { pointerId: 1 });

  afterEach(() => document.body.classList.remove('dragging'));

  it('follows the pointer and lights the target while over it', () => {
    const { row, bin } = setup();
    row.dispatchEvent(pointer('pointerdown', 10, 10));
    expect(document.body.classList.contains('dragging')).toBe(true);
    row.dispatchEvent(pointer('pointermove', 50, 230));
    expect(row.style.translate).toBe('40px 220px');
    expect(bin.classList.contains('hot')).toBe(true);
  });

  it('reports a drop on the target', () => {
    const { fixture, row } = setup();
    row.dispatchEvent(pointer('pointerdown', 10, 10));
    row.dispatchEvent(pointer('pointermove', 50, 230));
    row.dispatchEvent(pointer('pointerup', 50, 230));
    expect(fixture.componentInstance.count).toBe(1);
    expect(document.body.classList.contains('dragging')).toBe(false);
  });

  it('springs back when let go anywhere else', () => {
    const { fixture, row } = setup();
    row.dispatchEvent(pointer('pointerdown', 10, 10));
    row.dispatchEvent(pointer('pointermove', 300, 20));
    row.dispatchEvent(pointer('pointerup', 300, 20));
    expect(fixture.componentInstance.count).toBe(0);
    expect(row.style.translate).toBe('');
    expect(row.style.transition).toContain('translate');
  });
});
