import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Flip } from './flip';

@Component({
  imports: [Flip],
  template: `
    <ul appFlip>
      @for (id of ids(); track id) {
        <li [attr.data-flip]="id">{{ id }}</li>
      }
    </ul>
  `,
})
class Host {
  ids = signal(['a', 'b', 'c']);
}

describe('Flip', () => {
  const tops: Record<string, number> = { a: 0, b: 40, c: 80 };
  let animate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    animate = vi.fn().mockReturnValue({});
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        const order = Array.from(this.parentElement?.children ?? []).indexOf(this);
        return order * 40;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', { configurable: true, value: 0 });
    HTMLElement.prototype.animate = animate as never;
    HTMLElement.prototype.getAnimations = (() => []) as never;
  });

  it('slides only the rows that moved', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(animate).not.toHaveBeenCalled();

    fixture.componentInstance.ids.set(['c', 'a', 'b']);
    fixture.detectChanges();
    await fixture.whenStable();

    const moved = animate.mock.calls.map(([frames]) => frames[0].transform);
    expect(moved).toHaveLength(3);
    expect(moved).toContain(`translate(0px, ${tops['c'] - 0}px)`);
  });
});
